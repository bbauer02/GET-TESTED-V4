// Écran QA « Recherche de sessions (public) » (pc-sessions-search) : /sessions

import { test, expect } from '@playwright/test';

import {
  json,
  money,
  LEVELS,
  collection,
  ASSESSMENTS,
  mockPublicApi,
  referenceRoutes,
  makeOpenSessions,
  makePublicSession,
  publicSessionsHandler,
} from '../support/factories-public';

const SEARCH_URL = '/sessions';
const SESSIONS_API = /^\/api\/sessions\/?$/;
const IELTS = { '@id': '/api/assessments/as-ielts', id: 'as-ielts', label: 'IELTS', levels: [] };

const route = (path) => new RegExp(`${path.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}/?$`);

async function openSearch(
  page,
  { sessions = makeOpenSessions(15), loggedIn = false, sessionsRoute } = {}
) {
  const mock = await mockPublicApi(page, {
    loggedIn,
    routes: [
      [SESSIONS_API, sessionsRoute || publicSessionsHandler(sessions)],
      [/^\/api\/assessments\/?$/, collection([...Object.values(ASSESSMENTS), IELTS])],
      ...referenceRoutes,
    ],
  });
  await page.goto(SEARCH_URL);
  await expect(page.getByRole('heading', { name: 'Sessions de test de langue' })).toBeVisible({
    timeout: 60_000,
  });
  return { ...mock, sessions };
}

const cards = (page) => page.locator('.MuiCard-root');
const sessionRequests = (calls) =>
  calls.filter((c) => c.method === 'GET' && SESSIONS_API.test(c.path));
const lastSessionRequest = (calls) => sessionRequests(calls).at(-1)?.query;
const filter = (page, label) => page.getByRole('combobox', { name: label });

async function choose(page, label, option) {
  await filter(page, label).click();
  await page.getByRole('option', { name: option, exact: true }).click();
}

// ----------------------------------------------------------------------

test.describe('Recherche de sessions (public)', () => {
  // Premier affichage lent en dev (compilation à la demande)
  test.describe.configure({ timeout: 120_000 });

  test('pc-sessions-search-01 · Grille de cartes (3 colonnes, 12 par page) et contenu d’une carte', async ({
    page,
  }) => {
    const { calls } = await openSearch(page);

    await expect(cards(page)).toHaveCount(12);
    expect(lastSessionRequest(calls)).toMatchObject({
      status: 'OPEN',
      page: '1',
      itemsPerPage: '12',
      'order[start]': 'asc',
    });

    // 3 colonnes sur desktop : la 4e carte passe à la ligne
    const boxes = await Promise.all([0, 1, 2, 3].map((i) => cards(page).nth(i).boundingBox()));
    expect(new Set(boxes.slice(0, 3).map((b) => Math.round(b.y))).size).toBe(1);
    expect(boxes[3].y).toBeGreaterThan(boxes[0].y);

    // 1re carte : DELF B1, institut, ville, date, places, prix « À partir de » (épreuves obligatoires TTC)
    const first = cards(page).first();
    await expect(first).toContainText('DELF Tout public');
    await expect(first).toContainText('Niveau B1');
    await expect(first).toContainText('Alliance Française de Lyon');
    await expect(first).toContainText('Lyon');
    await expect(first).toContainText('1 janvier 2027');
    await expect(first).toContainText('16 places restantes');
    await expect(first).toContainText('À partir de');
    await expect(first).toContainText(money(180));
  });

  test('pc-sessions-search-02 · Chargement initial : six squelettes', async ({ page }) => {
    let release;
    const gate = new Promise((resolve) => {
      release = resolve;
    });
    const sessions = makeOpenSessions(3);
    await mockPublicApi(page, {
      routes: [
        [
          SESSIONS_API,
          async (r, request, url) => {
            await gate;
            return publicSessionsHandler(sessions)(r, request, url);
          },
        ],
        ...referenceRoutes,
      ],
    });
    await page.goto(SEARCH_URL);

    const skeletons = () =>
      page.evaluate(
        () =>
          [...document.querySelectorAll('main *')].filter((el) =>
            getComputedStyle(el).animationName.includes('pulse')
          ).length
      );
    await expect.poll(skeletons).toBe(6);
    await expect(cards(page)).toHaveCount(0);

    release();
    await expect(cards(page)).toHaveCount(3);
    await expect.poll(skeletons).toBe(0);
  });

  test('pc-sessions-search-03 · Filtre « Test » : rechargement, page 1, Niveau réinitialisé', async ({
    page,
  }) => {
    const { calls } = await openSearch(page);

    // Page 2, puis test choisi : retour en page 1
    await page.getByRole('button', { name: /page 2/i }).click();
    await expect.poll(() => lastSessionRequest(calls)?.page).toBe('2');
    await choose(page, 'Test', 'DELF Tout public');
    await expect
      .poll(() => lastSessionRequest(calls))
      .toMatchObject({
        assessment: ASSESSMENTS.delf['@id'],
        page: '1',
      });

    // Niveau choisi, puis changement de test : le niveau est réinitialisé
    await choose(page, 'Niveau', 'B2');
    await expect.poll(() => lastSessionRequest(calls)?.level).toBe(LEVELS.b2['@id']);
    await choose(page, 'Test', 'TCF Canada');

    await expect
      .poll(() => lastSessionRequest(calls))
      .toMatchObject({
        assessment: ASSESSMENTS.tcf['@id'],
        page: '1',
      });
    expect(lastSessionRequest(calls).level).toBeUndefined();
    await expect(filter(page, 'Niveau')).toHaveValue('');
    for (const card of await cards(page).all()) {
      await expect(card).toContainText('TCF Canada');
    }
  });

  test('pc-sessions-search-04 · Filtre « Niveau » : niveaux du test choisi uniquement', async ({
    page,
  }) => {
    const { calls } = await openSearch(page);

    await choose(page, 'Test', 'DELF Tout public');
    await filter(page, 'Niveau').click();
    await expect(page.getByRole('option')).toHaveText(['B1', 'B2']);
    await page.getByRole('option', { name: 'B1', exact: true }).click();

    await expect
      .poll(() => lastSessionRequest(calls))
      .toMatchObject({
        assessment: ASSESSMENTS.delf['@id'],
        level: LEVELS.b1['@id'],
        page: '1',
      });
    await expect(cards(page).first()).toBeVisible();
    for (const card of await cards(page).all()) {
      await expect(card).toContainText('Niveau B1');
    }
  });

  test('pc-sessions-search-05 · Effacer un filtre (croix)', async ({ page }) => {
    await openSearch(page);

    await choose(page, 'Test', 'TOEIC');
    await expect(cards(page)).toHaveCount(3);

    await filter(page, 'Test').hover();
    await page
      .getByRole('button', { name: /vider|clear/i })
      .first()
      .click();

    // Liste complète (servie par le cache SWR de la première requête)
    await expect(filter(page, 'Test')).toHaveValue('');
    await expect(cards(page)).toHaveCount(12);
  });

  test('pc-sessions-search-06 · Filtres sans résultat', async ({ page }) => {
    await openSearch(page);

    await choose(page, 'Test', 'IELTS');
    await expect(page.getByText('Aucune session disponible')).toBeVisible();
    await expect(page.getByText('Revenez plus tard ou modifiez vos filtres.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Réinitialiser les filtres' })).toBeVisible();
  });

  test('pc-sessions-search-07 · « Réinitialiser les filtres »', async ({ page }) => {
    await openSearch(page);

    await choose(page, 'Test', 'IELTS');
    await page.getByRole('button', { name: 'Réinitialiser les filtres' }).click();

    // Liste complète (servie par le cache SWR de la première requête), page 1
    await expect(cards(page)).toHaveCount(12);
    await expect(filter(page, 'Test')).toHaveValue('');
    await expect(page.getByRole('button', { name: /page 1/i })).toHaveAttribute(
      'aria-current',
      'page'
    );
  });

  test('pc-sessions-search-08 · Pagination : page suivante et retour en haut', async ({ page }) => {
    const { calls } = await openSearch(page);

    await page.getByRole('button', { name: /page 2/i }).scrollIntoViewIfNeeded();
    expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(0);

    await page.getByRole('button', { name: /page 2/i }).click();
    await expect.poll(() => lastSessionRequest(calls)?.page).toBe('2');
    await expect(cards(page)).toHaveCount(3);
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  });

  test('pc-sessions-search-09 · 5 places ou moins : mention en rouge et gras', async ({ page }) => {
    await openSearch(page, {
      sessions: [makePublicSession({ placesAvailable: 20, enrollmentsCount: 17 })],
    });

    const places = cards(page).first().getByText('3 places restantes');
    await expect(places).toBeVisible();
    await expect(places).toHaveCSS('font-weight', '700');
    // error.main du thème
    await expect(places).toHaveCSS('color', 'rgb(255, 86, 48)');
  });

  test('pc-sessions-search-09 · Une seule place : « 1 place restante » (singulier)', async ({
    page,
  }) => {
    await openSearch(page, {
      sessions: [makePublicSession({ placesAvailable: 20, enrollmentsCount: 19 })],
    });
    // Élément exact : dans le texte de la carte, la date (« … 2026 ») précède immédiatement « 1 place »
    await expect(cards(page).first().getByText('1 place restante', { exact: true })).toBeVisible();
  });

  test('pc-sessions-search-10 · Session complète : « Complet » et bouton désactivé', async ({
    page,
  }) => {
    await openSearch(page, {
      sessions: [makePublicSession({ placesAvailable: 20, enrollmentsCount: 20 })],
    });

    const card = cards(page).first();
    await expect(card.getByText('Complet', { exact: true }).first()).toBeVisible();
    const button = card.getByRole('link', { name: 'Complet' });
    await expect(button).toHaveAttribute('aria-disabled', 'true');
    await expect(card.getByRole('link', { name: "S'inscrire" })).toHaveCount(0);
  });

  test('pc-sessions-search-11 · « S’inscrire » non connecté → /sessions/[id]', async ({ page }) => {
    const { sessions } = await openSearch(page);
    await cards(page).first().getByRole('link', { name: "S'inscrire" }).click();
    await expect(page).toHaveURL(route(`/sessions/${sessions[0].id}`));
  });

  test('pc-sessions-search-12 · « S’inscrire » connecté → /dashboard/sessions/[id]', async ({
    page,
  }) => {
    const { sessions } = await openSearch(page, { loggedIn: true });
    await cards(page).first().getByRole('link', { name: "S'inscrire" }).click();
    await expect(page).toHaveURL(route(`/dashboard/sessions/${sessions[0].id}`), {
      timeout: 30_000,
    });
  });

  test('pc-sessions-search-13 · Erreur API puis « Réessayer »', async ({ page }) => {
    let failures = 0;
    const sessions = makeOpenSessions(3);
    const ok = publicSessionsHandler(sessions);
    await openSearch(page, {
      sessionsRoute: (r, request, url) => {
        if (failures === 0) {
          failures += 1;
          return r.fulfill(json({ title: 'Erreur', detail: 'Erreur serveur simulée' }, 500));
        }
        return ok(r, request, url);
      },
    });

    await expect(page.getByText('Chargement impossible')).toBeVisible();
    await page.getByRole('button', { name: 'Réessayer' }).click();
    await expect(cards(page)).toHaveCount(3);
  });
});
