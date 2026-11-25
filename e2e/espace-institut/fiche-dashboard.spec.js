// Écran QA « Fiche institut – onglet Tableau de bord » (ig-fiche-dashboard) : /dashboard/espace-institut/fiche

import { test, expect as baseExpect } from '@playwright/test';

import { json } from '../support/api-mock';
import {
  makeInstitute,
  mockFiche,
  makeInvoice,
  INSTITUTE_ID,
  makeDashboardSessions,
} from '../support/factories-fiche';

// Compilation Turbopack à froid : premier affichage parfois lent
test.describe.configure({ timeout: 120_000 });
const expect = baseExpect.configure({ timeout: 30_000 });

const ROOT = '/dashboard/espace-institut';
const FICHE = `${ROOT}/fiche`;

const route = (path) => new RegExp(`${path.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}/?$`);
const routeWithQuery = (path, query) =>
  new RegExp(
    `${path.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}/?\\?${query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`
  );

// Montants au format fr-FR, espaces insécables normalisés
const normalize = (text) => text.replace(/[\s\u00a0\u202f]+/g, ' ').trim();
const euros = (value) =>
  normalize(
    new Intl.NumberFormat('fr-FR', {
      style: 'currency',
      currency: 'EUR',
      minimumFractionDigits: 2,
    }).format(value)
  );

const card = (page, title) =>
  page.locator('.MuiCard-root', { has: page.getByText(title, { exact: true }) });
const kpi = (page, title) =>
  page.locator('.MuiCard-root', { hasText: title }).filter({ has: page.locator('h3') });

async function openFiche(page, options) {
  const mock = await mockFiche(page, options);
  await page.goto(FICHE);
  await expect(page.getByRole('heading', { name: 'Fiche institut' })).toBeVisible({
    timeout: 60_000,
  });
  return mock;
}

async function expectAccessDenied(page) {
  await expect(page.getByRole('heading', { name: 'Accès refusé' })).toBeVisible();
}

// ----------------------------------------------------------------------

test.describe('En-tête, statut et couverture', () => {
  test('ig-fiche-dashboard-01 · Chargement plein écran', async ({ page }) => {
    let release;
    const gate = new Promise((resolve) => {
      release = resolve;
    });
    await mockFiche(page, { instituteDelay: gate });
    await page.goto(FICHE);

    await expect(page.getByRole('progressbar').first()).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Fiche institut' })).toHaveCount(0);

    release();
    await expect(page.getByRole('heading', { name: 'Fiche institut' })).toBeVisible({
      timeout: 60_000,
    });
    await expect(page.getByText('Sessions ouvertes')).toBeVisible();
  });

  test("ig-fiche-dashboard-02 · Titre et fil d'Ariane", async ({ page }) => {
    await openFiche(page);

    // Le dernier maillon suit l'onglet actif (Tableau de bord par défaut)
    const crumbs = page.locator('.MuiBreadcrumbs-li');
    await expect(crumbs).toHaveText(['Tableau de bord', 'Institut E2E', 'Tableau de bord']);
    await expect(crumbs.nth(1).getByRole('link')).toHaveAttribute('href', route(FICHE));
  });

  test('ig-fiche-dashboard-03 · « Modifier » (admin) mène à /fiche/edit', async ({ page }) => {
    await openFiche(page);
    await page.getByRole('link', { name: 'Modifier', exact: true }).click();
    await expect(page).toHaveURL(route(`${FICHE}/edit`));
  });

  test('ig-fiche-dashboard-04 · Personnel : ni « Modifier », ni « Modifier la fiche », ni crayons', async ({
    page,
  }) => {
    await openFiche(page, { role: 'institute_staff' });

    await expect(page.getByRole('link', { name: 'Modifier', exact: true })).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Modifier la fiche' })).toHaveCount(0);

    await page.getByRole('tab', { name: 'Profil' }).click();
    await expect(page.getByText('À propos')).toBeVisible();
    await expect(page.getByRole('link', { name: /^Modifier les/ })).toHaveCount(0);
  });

  test('ig-fiche-dashboard-05 · Bandeau « En attente de validation »', async ({ page }) => {
    await openFiche(page, { institute: makeInstitute({ status: 'PENDING_REVIEW' }) });

    const alert = page.locator('.MuiAlert-root');
    await expect(alert).toContainText('En attente de validation par la plateforme');
    await expect(alert).toContainText(
      "Votre institut est en cours de vérification par l'équipe GETTESTED"
    );
  });

  test('ig-fiche-dashboard-06 · Bandeau « Institut suspendu »', async ({ page }) => {
    await openFiche(page, { institute: makeInstitute({ status: 'SUSPENDED' }) });

    const alert = page.locator('.MuiAlert-root');
    await expect(alert).toContainText('Institut suspendu');
    await expect(alert).toContainText('support@gettested.fr');
  });

  test('ig-fiche-dashboard-05 · Aucun bandeau pour un institut actif', async ({ page }) => {
    await openFiche(page);
    await expect(page.locator('.MuiAlert-root')).toHaveCount(0);
  });

  const IMAGE = {
    name: 'image.png',
    mimeType: 'image/png',
    buffer: Buffer.from('89504e470d0a1a0a', 'hex'),
  };
  const uploadApi = (type) => new RegExp(`^/api/institutes/${INSTITUTE_ID}/${type}$`);

  for (const [id, type, tooltip, success] of [
    ['ig-fiche-dashboard-07', 'cover', 'Changer la couverture', 'Couverture mise à jour !'],
    ['ig-fiche-dashboard-11', 'logo', 'Modifier le logo', 'Logo mis à jour !'],
  ]) {
    test(`${id} · « ${tooltip} » : upload puis toast et rafraîchissement`, async ({ page }) => {
      const uploads = [];
      const { state } = await openFiche(page, {
        extraRoutes: [
          [
            uploadApi(type),
            (r, request) => {
              uploads.push(request.headers()['content-type']);
              return r.fulfill(
                json({ [type === 'logo' ? 'logo' : 'coverImage']: `/uploads/${type}.png` })
              );
            },
          ],
        ],
      });
      const getsBefore = state.instituteGets;

      const chooser = page.waitForEvent('filechooser');
      await page.getByRole('button', { name: tooltip }).click();
      const fileChooser = await chooser;
      expect(await fileChooser.element().getAttribute('accept')).toBe('image/*');
      await fileChooser.setFiles(IMAGE);

      await expect(page.getByText(success)).toBeVisible();
      expect(uploads).toHaveLength(1);
      expect(uploads[0]).toContain('multipart/form-data');
      await expect.poll(() => state.instituteGets).toBeGreaterThan(getsBefore);
    });

    test(`${id} · « ${tooltip} » : erreur d'upload`, async ({ page }) => {
      await openFiche(page, {
        extraRoutes: [[uploadApi(type), json({ detail: 'Invalid file type.' }, 422)]],
      });

      const chooser = page.waitForEvent('filechooser');
      await page.getByRole('button', { name: tooltip }).click();
      await (await chooser).setFiles(IMAGE);

      await expect(page.getByText("Erreur lors de l'upload de l'image.")).toBeVisible();
    });
  }

  test('ig-fiche-dashboard-12 · Personnel : pas d’icônes d’upload (refusé par l’API, réservé à l’admin)', async ({
    page,
  }) => {
    await openFiche(page, { role: 'institute_staff' });

    // L'API n'autorise l'upload qu'à l'admin (INSTITUTE_EDIT) : le personnel ne doit pas se voir proposer l'action
    await expect(page.getByRole('button', { name: 'Changer la couverture' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Modifier le logo' })).toHaveCount(0);
  });
});

// ----------------------------------------------------------------------

test.describe('Repositionnement de la couverture', () => {
  const withCover = () => makeInstitute({ coverImage: '/e2e/cover.jpg', coverPositionY: 50 });

  // Position verticale de l'image (2e couche du fond) en %
  async function coverPositionY(page) {
    return page.evaluate(() => {
      const el = [...document.querySelectorAll('.MuiCard-root *')].find((node) =>
        getComputedStyle(node).backgroundImage.includes('cover.jpg')
      );
      const layers = getComputedStyle(el).backgroundPositionY.split(',');
      return parseFloat(layers[layers.length - 1]);
    });
  }

  async function dragCover(page, deltaY) {
    const box = await page.getByText("Glissez l'image pour la repositionner").evaluate((node) => {
      const cover = node.parentElement.parentElement;
      const rect = cover.getBoundingClientRect();
      return { x: rect.left + 40, y: rect.top + rect.height / 2 };
    });
    await page.mouse.move(box.x, box.y);
    await page.mouse.down();
    await page.mouse.move(box.x, box.y + deltaY, { steps: 5 });
    await page.mouse.up();
  }

  test('ig-fiche-dashboard-08 · « Repositionner » puis glisser déplace l’image', async ({
    page,
  }) => {
    await openFiche(page, { institute: withCover() });

    await page.getByRole('button', { name: 'Repositionner' }).click();
    await expect(page.getByRole('button', { name: 'Enregistrer' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Annuler' })).toBeVisible();
    expect(await coverPositionY(page)).toBe(50);

    await dragCover(page, 80);
    expect(await coverPositionY(page)).toBeGreaterThan(50);
  });

  test('ig-fiche-dashboard-09 · « Enregistrer » : PATCH coverPositionY et toast', async ({
    page,
  }) => {
    const { state } = await openFiche(page, { institute: withCover() });

    await page.getByRole('button', { name: 'Repositionner' }).click();
    await dragCover(page, 80);
    const expected = Math.round(await coverPositionY(page));
    await page.getByRole('button', { name: 'Enregistrer' }).click();

    await expect(page.getByText('Position sauvegardée !')).toBeVisible();
    expect(state.patches).toEqual([{ coverPositionY: expected }]);
    await expect(page.getByRole('button', { name: 'Enregistrer' })).toHaveCount(0);
  });

  test('ig-fiche-dashboard-09 · « Enregistrer » : erreur de sauvegarde', async ({ page }) => {
    await openFiche(page, {
      institute: withCover(),
      onPatch: (body, r) => r.fulfill(json({ detail: 'Erreur' }, 500)),
    });

    await page.getByRole('button', { name: 'Repositionner' }).click();
    await dragCover(page, 60);
    await page.getByRole('button', { name: 'Enregistrer' }).click();

    await expect(page.getByText('Erreur lors de la sauvegarde de la position.')).toBeVisible();
  });

  test('ig-fiche-dashboard-10 · « Annuler » : position initiale restaurée, aucun appel API', async ({
    page,
  }) => {
    const { state } = await openFiche(page, { institute: withCover() });

    await page.getByRole('button', { name: 'Repositionner' }).click();
    await dragCover(page, 80);
    expect(await coverPositionY(page)).toBeGreaterThan(50);

    await page.getByRole('button', { name: 'Annuler' }).click();
    await expect(page.getByRole('button', { name: 'Repositionner' })).toBeVisible();
    expect(await coverPositionY(page)).toBe(50);
    expect(state.patches).toHaveLength(0);
  });
});

// ----------------------------------------------------------------------

test.describe('Onglets et indicateurs', () => {
  test('ig-fiche-dashboard-13 · Onglets : paramètre ?tab= et onglet conservé au rechargement', async ({
    page,
  }) => {
    await openFiche(page);

    await page.getByRole('tab', { name: 'Profil' }).click();
    await expect(page).toHaveURL(routeWithQuery(FICHE, 'tab=profile'));
    await expect(page.getByText('À propos')).toBeVisible();

    await page.getByRole('tab', { name: 'Équipe' }).click();
    await expect(page).toHaveURL(routeWithQuery(FICHE, 'tab=team'));

    await page.reload();
    await expect(page.getByRole('tab', { name: 'Équipe' })).toHaveAttribute(
      'aria-selected',
      'true'
    );
    await expect(page.getByRole('heading', { name: 'Équipe pédagogique' })).toBeVisible();

    await page.getByRole('tab', { name: 'Tableau de bord' }).click();
    await expect(page).toHaveURL(route(FICHE));
    await expect(page.getByText('Sessions ouvertes')).toBeVisible();
  });

  test('ig-fiche-dashboard-14 · KPI « Sessions ouvertes » : nombre de sessions OPEN, clic → /sessions', async ({
    page,
  }) => {
    await openFiche(page);

    const card4 = kpi(page, 'Sessions ouvertes');
    await expect(card4.locator('h3')).toHaveText('4');
    await card4.click();
    await expect(page).toHaveURL(route(`${ROOT}/sessions`));
  });

  test('ig-fiche-dashboard-15 · KPI « Inscriptions totales » : somme des inscrits, non cliquable', async ({
    page,
  }) => {
    await openFiche(page);

    const total = makeDashboardSessions().reduce((acc, s) => acc + s.enrollmentsCount, 0);
    const card15 = kpi(page, 'Inscriptions totales');
    await expect(card15.locator('h3')).toHaveText(String(total));
    await expect(page.getByRole('link', { name: /Inscriptions totales/ })).toHaveCount(0);
  });

  test('ig-fiche-dashboard-16 · KPI « Factures en attente » : émises non payées (ni brouillons, ni avoirs), clic → factures émises', async ({
    page,
  }) => {
    await openFiche(page);

    const card16 = kpi(page, 'Factures en attente');
    await expect(card16.locator('h3')).toHaveText('2');
    await card16.click();
    await expect(page).toHaveURL(
      routeWithQuery(`${ROOT}/invoices`, 'section=emises&status=ISSUED')
    );
  });

  test('ig-fiche-dashboard-16 · Avoirs exclus des KPI financières', async ({ page }) => {
    await openFiche(page, {
      invoices: [
        makeInvoice({ status: 'PAID', totalTTC: 120, daysAgo: 5 }),
        makeInvoice({ status: 'ISSUED', totalTTC: 100, daysAgo: 2 }),
        // Avoir émis après un remboursement : TTC négatif, statut ISSUED
        makeInvoice({ status: 'ISSUED', totalTTC: -120, invoiceType: 'CREDIT_NOTE', daysAgo: 1 }),
      ],
    });

    await expect(kpi(page, 'Factures en attente').locator('h3')).toHaveText('1');
    expect(normalize(await kpi(page, 'CA encaissé').locator('h3').innerText())).toBe(euros(120));
    await expect(card(page, 'Dernières factures émises').locator('tbody tr')).toHaveCount(2);
  });

  test('ig-fiche-dashboard-17 · Personnel : KPI financières masquées (factures réservées à l’administrateur)', async ({
    page,
  }) => {
    const invoiceRequests = [];
    page.on('request', (request) => {
      if (/\/api\/institutes\/[^/]+\/invoices/.test(request.url())) invoiceRequests.push(request.url());
    });
    await openFiche(page, { role: 'institute_staff' });

    await expect(kpi(page, 'Sessions ouvertes')).toBeVisible();
    await expect(kpi(page, 'Inscriptions totales')).toBeVisible();
    await expect(kpi(page, 'Factures en attente')).toHaveCount(0);
    await expect(kpi(page, 'CA encaissé')).toHaveCount(0);
    await expect(page.getByText(/non payée/)).toHaveCount(0);
    // Les factures ne sont même pas demandées à l'API
    expect(invoiceRequests).toEqual([]);
  });

  test('ig-fiche-dashboard-18 · KPI « CA encaissé » : TTC des factures payées hors commissions', async ({
    page,
  }) => {
    await openFiche(page);

    const value = kpi(page, 'CA encaissé').locator('h3');
    await expect(value).toBeVisible();
    expect(normalize(await value.innerText())).toBe(euros(390));
  });
});

// ----------------------------------------------------------------------

test.describe('Cartes du tableau de bord', () => {
  test('ig-fiche-dashboard-19 · « Prochaines sessions » – « Tout voir » → /sessions', async ({
    page,
  }) => {
    await openFiche(page);
    await card(page, 'Prochaines sessions').getByRole('link', { name: 'Tout voir' }).click();
    await expect(page).toHaveURL(route(`${ROOT}/sessions`));
  });

  test('ig-fiche-dashboard-20 · « Prochaines sessions » : 5 futures triées, places et barre colorée', async ({
    page,
  }) => {
    await openFiche(page);

    const rows = card(page, 'Prochaines sessions').locator('tbody tr');
    await expect(rows).toHaveCount(5);
    await expect(card(page, 'Prochaines sessions').locator('thead th')).toHaveText([
      'Test',
      'Date',
      'Places',
      'Statut',
    ]);

    // Tri par date : J+3, J+7, J+10, J+14, J+40
    const expected = [
      ['TCF Canada', '9/10', 'Ouverte', 'colorError'],
      ['DELF Tout public', '6/10', 'Ouverte', 'colorWarning'],
      ['DELF Tout public', '2/20', 'Verrouillée', 'colorPrimary'],
      ['TCF Canada', '4/∞', 'Ouverte', null],
      ['TOEIC', '0/∞', 'Brouillon', null],
    ];
    for (const [index, [label, places, status, barColor]] of expected.entries()) {
      const cells = rows.nth(index).locator('td');
      await expect(cells.nth(0)).toHaveText(label);
      await expect(cells.nth(2)).toContainText(places);
      await expect(cells.nth(3)).toHaveText(status);
      const bar = cells.nth(2).locator('.MuiLinearProgress-root');
      if (barColor) await expect(bar).toHaveClass(new RegExp(`MuiLinearProgress-${barColor}`));
      else await expect(bar).toHaveCount(0);
    }
  });

  test('ig-fiche-dashboard-21 · « Prochaines sessions » vide : message et « Créer une session »', async ({
    page,
  }) => {
    await openFiche(page, { sessions: [] });

    const upcoming = card(page, 'Prochaines sessions');
    await expect(upcoming.getByText('Aucune session à venir')).toBeVisible();
    await expect(upcoming.getByText('Créez une nouvelle session pour commencer')).toBeVisible();
    await upcoming.getByRole('link', { name: 'Créer une session' }).click();
    await expect(page).toHaveURL(route(`${ROOT}/sessions/new`));
  });

  test('ig-fiche-dashboard-22 · « Derniers dossiers inscrits » : 5 dernières, non annulées, 7 derniers jours', async ({
    page,
  }) => {
    await openFiche(page);

    const recent = card(page, 'Derniers dossiers inscrits');
    await expect(recent.locator('thead th')).toHaveText([
      'Candidat',
      'N° Dossier',
      'Session',
      'Inscrit le',
    ]);

    const rows = recent.locator('tbody tr');
    await expect(rows).toHaveCount(5);
    const names = ['Chloé Moreau', 'Alice Durand', 'Bruno Leroy', 'Emma Laurent', 'Félix Michel'];
    for (const [index, name] of names.entries()) {
      await expect(rows.nth(index).locator('td').first()).toContainText(name);
    }
    await expect(rows.nth(0)).toContainText('chloé.moreau@candidat.test');
    await expect(rows.nth(2).locator('td').nth(2)).toHaveText('TCF Canada');
    await expect(recent).not.toContainText('David Simon'); // annulée
    await expect(recent).not.toContainText('Henri Roux'); // > 7 jours
  });

  test('ig-fiche-dashboard-22 · « Derniers dossiers inscrits » vide', async ({ page }) => {
    await openFiche(page, { enrollments: [] });
    await expect(
      card(page, 'Derniers dossiers inscrits').getByText('Aucune inscription récente')
    ).toBeVisible();
  });

  test('ig-fiche-dashboard-23 · « Derniers dossiers inscrits » – « Tout voir » → /candidats', async ({
    page,
  }) => {
    await openFiche(page);
    await card(page, 'Derniers dossiers inscrits').getByRole('link', { name: 'Tout voir' }).click();
    await expect(page).toHaveURL(route(`${ROOT}/candidats`));
  });

  test('ig-fiche-dashboard-24 · « Dernières factures émises » : 5 dernières factures d’inscription', async ({
    page,
  }) => {
    await openFiche(page);

    const invoices = card(page, 'Dernières factures émises');
    await expect(invoices.locator('thead th')).toHaveText(['N°', 'Date', 'Montant TTC', 'Statut']);

    const rows = invoices.locator('tbody tr');
    await expect(rows).toHaveCount(5);
    // Plus récentes d'abord (J-1, J-2, J-3, J-4, J-6), commission exclue
    const amounts = [100, 120, 150, 50, 120];
    for (const [index, amount] of amounts.entries()) {
      expect(normalize(await rows.nth(index).locator('td').nth(2).innerText())).toBe(euros(amount));
    }
    await expect(invoices).not.toContainText(euros(999).split(',')[0]);
  });

  test('ig-fiche-dashboard-24 · « Dernières factures émises » : statut en libellé français', async ({
    page,
  }) => {
    await openFiche(page);

    const statuses = card(page, 'Dernières factures émises').locator('tbody tr td:nth-child(4)');
    await expect(statuses).toHaveText(['Émise', 'Payée', 'Émise', 'Brouillon', 'Payée']);
  });

  test('ig-fiche-dashboard-24 · « Dernières factures émises » vide', async ({ page }) => {
    await openFiche(page, { invoices: [] });
    await expect(card(page, 'Dernières factures émises').getByText('Aucune facture')).toBeVisible();
  });

  test('ig-fiche-dashboard-25 · « Dernières factures émises » – « Tout voir » → /invoices (admin)', async ({
    page,
  }) => {
    await openFiche(page);
    await card(page, 'Dernières factures émises').getByRole('link', { name: 'Tout voir' }).click();
    await expect(page).toHaveURL(route(`${ROOT}/invoices`));
    await expect(page.getByRole('heading', { name: 'Accès refusé' })).toHaveCount(0);
  });

  test('ig-fiche-dashboard-25 · Personnel : pas de carte « Dernières factures émises » (menant à « Accès refusé »)', async ({
    page,
  }) => {
    await openFiche(page, { role: 'institute_staff' });
    await expect(card(page, 'Derniers dossiers inscrits')).toBeVisible();
    await expect(card(page, 'Dernières factures émises')).toHaveCount(0);
  });

  test('ig-fiche-dashboard-26 · Actions rapides : « Créer une session » → /sessions/new', async ({
    page,
  }) => {
    await openFiche(page);
    await card(page, 'Actions rapides').getByRole('link', { name: 'Créer une session' }).click();
    await expect(page).toHaveURL(route(`${ROOT}/sessions/new`));
  });

  test('ig-fiche-dashboard-27 · Actions rapides : « Rechercher un dossier » → /candidats', async ({
    page,
  }) => {
    await openFiche(page);
    await card(page, 'Actions rapides')
      .getByRole('link', { name: 'Rechercher un dossier' })
      .click();
    await expect(page).toHaveURL(route(`${ROOT}/candidats`));
  });

  test('ig-fiche-dashboard-28 · Actions rapides : « Modifier la fiche » (admin) → /fiche/edit', async ({
    page,
  }) => {
    await openFiche(page);
    await card(page, 'Actions rapides').getByRole('link', { name: 'Modifier la fiche' }).click();
    await expect(page).toHaveURL(route(`${FICHE}/edit`));
  });

  test('ig-fiche-dashboard-28 · Actions rapides : « Modifier la fiche » masqué pour le personnel', async ({
    page,
  }) => {
    await openFiche(page, { role: 'institute_staff' });
    await expect(
      card(page, 'Actions rapides').getByRole('link', { name: 'Rechercher un dossier' })
    ).toBeVisible();
    await expect(
      card(page, 'Actions rapides').getByRole('link', { name: 'Modifier la fiche' })
    ).toHaveCount(0);
  });

  test('ig-fiche-dashboard-29 · Encart « X € en attente » : montant, nombre, clic → factures émises', async ({
    page,
  }) => {
    await openFiche(page);

    const banner = page.getByRole('link', { name: /en attente/ }).filter({ hasText: 'non payée' });
    expect(normalize(await banner.innerText())).toContain(`${euros(250)} en attente`);
    await expect(banner).toContainText('2 factures non payées');
    await banner.click();
    await expect(page).toHaveURL(
      routeWithQuery(`${ROOT}/invoices`, 'section=emises&status=ISSUED')
    );
  });

  test('ig-fiche-dashboard-29 · Encart masqué sans facture en attente', async ({ page }) => {
    await openFiche(page, { invoices: [] });
    await expect(page.getByText('Actions rapides')).toBeVisible();
    await expect(page.getByText(/non payée/)).toHaveCount(0);
  });
});
