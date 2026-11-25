// Écran QA « Page d'accueil » (pc-home) : /

import { test, expect } from '@playwright/test';

import { json, mockPublicApi } from '../support/factories-public';

const STATS = { sessions: 12, candidates: 340, tests: 0, institutes: 5 };
const statsRoute = (body = STATS) => [/^\/api\/public\/stats\/?$/, json(body)];

const route = (path) => new RegExp(`${path.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}/?(\\?.*)?$`);

async function openHome(page, options = {}) {
  const mock = await mockPublicApi(page, { routes: [statsRoute()], ...options });
  await page.goto('/');
  await expect(page.getByText('Plateforme de tests linguistiques')).toBeVisible({
    timeout: 60_000,
  });
  return mock;
}

const hero = (page) => page.locator('main > section').first();

// ----------------------------------------------------------------------

test.describe('Page d’accueil', () => {
  // Premier affichage lent en dev (compilation à la demande)
  test.describe.configure({ timeout: 120_000 });

  test('pc-home-01 · Les 6 blocs s’affichent', async ({ page }) => {
    await openHome(page);

    // Héros
    await expect(hero(page).getByRole('link', { name: 'Trouver une session' })).toBeVisible();

    // Fonctionnalités : 6 cartes
    await expect(page.getByText('Fonctionnalités', { exact: true })).toBeVisible();
    for (const title of [
      'Recherche de sessions',
      'Inscription en ligne',
      'Documents certifiés',
      'Espace institut',
      'Suivi des résultats',
      'Paiement sécurisé',
    ]) {
      await expect(page.getByText(title, { exact: true })).toBeVisible();
    }

    // Comment ça marche : 4 étapes
    await expect(page.getByText('Comment ça marche', { exact: true })).toBeVisible();
    for (const step of [
      'Trouvez votre session',
      'Inscrivez-vous',
      'Payez en ligne',
      'Recevez vos documents',
    ]) {
      await expect(page.getByText(step, { exact: true })).toBeVisible();
    }

    // Statistiques, Pour qui ?, appel à l'action final
    await expect(page.getByText('Sessions organisées')).toBeVisible();
    await expect(page.getByText('Pour qui ?', { exact: true })).toBeVisible();
    await expect(page.getByText('Candidats', { exact: true })).toBeVisible();
    await expect(page.getByText('Instituts', { exact: true })).toBeVisible();
    await expect(page.getByText('Prêt à passer votre test ?')).toBeVisible();
  });

  test('pc-home-02 · « Trouver une session » (héros) → /sessions', async ({ page }) => {
    await openHome(page);
    await hero(page).getByRole('link', { name: 'Trouver une session' }).click();
    await expect(page).toHaveURL(route('/sessions'));
  });

  test('pc-home-03 · « Créer un compte » (héros) → inscription', async ({ page }) => {
    await openHome(page);
    await hero(page).getByRole('link', { name: 'Créer un compte', exact: true }).click();
    await expect(page).toHaveURL(route('/auth/jwt/sign-up'));
  });

  test('pc-home-03 · « Créer un compte » connecté → renvoyé vers le dashboard', async ({
    page,
  }) => {
    await openHome(page, { loggedIn: true });
    await hero(page).getByRole('link', { name: 'Créer un compte', exact: true }).click();
    await expect(page).toHaveURL(/\/dashboard\/?$/, { timeout: 30_000 });
  });

  test('pc-home-04 · « Trouver une session » (carte Candidats) → /sessions', async ({ page }) => {
    await openHome(page);
    await page.getByRole('link', { name: 'Trouver une session' }).nth(1).click();
    await expect(page).toHaveURL(route('/sessions'));
  });

  test('pc-home-05 · « Devenir partenaire » (carte Instituts) → /devenir-partenaire', async ({
    page,
  }) => {
    await openHome(page);
    await page.locator('main').getByRole('link', { name: 'Devenir partenaire' }).click();
    await expect(page).toHaveURL(route('/devenir-partenaire'));
  });

  test('pc-home-06 · « Voir les sessions » (appel final) → /sessions', async ({ page }) => {
    await openHome(page);
    await page.getByRole('link', { name: 'Voir les sessions' }).click();
    await expect(page).toHaveURL(route('/sessions'));
  });

  test('pc-home-07 · « Créer un compte gratuitement » → inscription', async ({ page }) => {
    await openHome(page);
    await page.getByRole('link', { name: 'Créer un compte gratuitement' }).click();
    await expect(page).toHaveURL(route('/auth/jwt/sign-up'));
  });

  test('pc-home-08 · Statistiques issues de l’API, valeur à 0 masquée', async ({ page }) => {
    await openHome(page);

    const stats = page.locator('section', { hasText: 'Sessions organisées' });
    await stats.scrollIntoViewIfNeeded();
    await expect(stats.getByText('Candidats inscrits')).toBeVisible();
    await expect(stats.getByText('Instituts partenaires')).toBeVisible();
    await expect(stats.getByText('Tests proposés')).toHaveCount(0);

    // Fin de l'animation de comptage : valeurs de l'API
    await expect(stats.getByText('340', { exact: true })).toBeVisible();
    await expect(stats.getByText('12', { exact: true })).toBeVisible();
    await expect(stats.getByText('5', { exact: true })).toBeVisible();
  });

  test('pc-home-08 · Statistiques : bloc absent si l’API ne répond pas', async ({ page }) => {
    await mockPublicApi(page, {
      routes: [[/^\/api\/public\/stats\/?$/, json({ detail: 'Erreur simulée' }, 500)]],
    });
    await page.goto('/');
    await expect(page.getByText('Prêt à passer votre test ?')).toBeVisible();
    await expect(page.getByText('Sessions organisées')).toHaveCount(0);
  });

  test('pc-home-09 · Barre de progression de lecture et « Retour en haut »', async ({ page }) => {
    await openHome(page);

    const progress = page.locator('[class*="scroll__progress__linear"]');
    const backToTop = page.getByRole('button', { name: 'Back to top' });
    const scaleX = () =>
      progress.evaluate((el) => new DOMMatrixReadOnly(getComputedStyle(el).transform).a);

    await expect.poll(scaleX).toBeLessThan(0.05);

    // Défilement réel (molette) jusqu'en bas de page
    await page.mouse.move(400, 400);
    for (let i = 0; i < 12; i += 1) {
      await page.mouse.wheel(0, 1000);
    }
    await expect.poll(scaleX).toBeGreaterThan(0.9);
    await expect
      .poll(() =>
        backToTop.evaluate((el) => new DOMMatrixReadOnly(getComputedStyle(el).transform).a)
      )
      .toBe(1);

    await backToTop.click();
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  });

  for (const [device, width, height] of [
    ['mobile', 375, 812],
    ['tablette', 768, 1024],
    ['desktop', 1440, 900],
  ]) {
    test(`pc-home-10 · Responsive ${device} : pas de débordement horizontal`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await openHome(page);
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));

      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth
      );
      expect(overflow).toBeLessThanOrEqual(0);

      if (device === 'mobile') {
        // Boutons du héros empilés (mesurés en haut de page, une fois visibles)
        await page.evaluate(() => window.scrollTo(0, 0));
        const findLink = hero(page).getByRole('link', { name: 'Trouver une session' });
        const createLink = hero(page).getByRole('link', { name: 'Créer un compte', exact: true });
        await expect(findLink).toBeVisible();
        await expect(createLink).toBeVisible();
        const find = await findLink.boundingBox();
        const create = await createLink.boundingBox();
        expect(create.y).toBeGreaterThanOrEqual(find.y + find.height - 1);
      }
    });
  }
});
