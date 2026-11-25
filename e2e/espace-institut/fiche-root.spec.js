// Écran QA « Racine Espace institut » (ig-root) : /dashboard/espace-institut
// Redirection vers la fiche, menu latéral et garde des droits selon le rôle.

import { test, expect as baseExpect } from '@playwright/test';

import { mockFiche } from '../support/factories-fiche';

// Compilation Turbopack à froid : premier affichage parfois lent
test.describe.configure({ timeout: 120_000 });
const expect = baseExpect.configure({ timeout: 30_000 });

const ROOT = '/dashboard/espace-institut';

// L'appli ajoute un « / » final aux URL (trailingSlash)
const route = (path) => new RegExp(`${path.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}/?$`);

async function expectAccessDenied(page) {
  await expect(page.getByRole('heading', { name: 'Accès refusé' })).toBeVisible();
  await expect(page.getByText("Votre rôle ne permet pas d'accéder à cette page.")).toBeVisible();
  await expect(page.getByRole('link', { name: 'Retour au tableau de bord' })).toBeVisible();
}

// Entrées « Espace Institut » du menu latéral attendues par rôle
const NAV_ENTRIES = [
  'Fiche',
  'Équipe',
  'Sessions',
  'Mes épreuves',
  'Candidats',
  'Tests',
  'Banque de questions',
  'Documents',
  'Factures',
  'Stripe',
];
const NAV_BY_ROLE = {
  institute_admin: [
    'Fiche',
    'Équipe',
    'Sessions',
    'Candidats',
    'Tests',
    'Banque de questions',
    'Documents',
    'Factures',
    'Stripe',
  ],
  institute_staff: ['Fiche', 'Sessions', 'Candidats', 'Documents'],
  institute_teacher: ['Mes épreuves', 'Banque de questions'],
};

// ----------------------------------------------------------------------

test('ig-root-01 · La racine redirige vers la fiche (onglet Tableau de bord)', async ({ page }) => {
  await mockFiche(page);
  await page.goto(ROOT);

  await expect(page).toHaveURL(route(`${ROOT}/fiche`));
  await expect(page.getByRole('heading', { name: 'Fiche institut' })).toBeVisible({
    timeout: 60_000,
  });
  await expect(page.getByRole('tab', { name: 'Tableau de bord' })).toHaveAttribute(
    'aria-selected',
    'true'
  );
});

test('ig-root-02 · Enseignant : redirigé vers ses sessions (pas de « Accès refusé »)', async ({
  page,
}) => {
  await mockFiche(page, { role: 'institute_teacher' });
  await page.goto(ROOT);

  await expect(page).toHaveURL(route(`${ROOT}/sessions`));
  await expect(page.getByRole('heading', { name: 'Accès refusé' })).toHaveCount(0);
});

for (const [role, visible] of Object.entries(NAV_BY_ROLE)) {
  test(`ig-root-03 · Menu latéral « Espace Institut » : entrées visibles (${role})`, async ({
    page,
  }) => {
    await mockFiche(page, { role });
    // Page autorisée pour tous les rôles de l'institut
    await page.goto(`${ROOT}/sessions`);

    const nav = page.locator('nav').filter({ hasText: 'Espace Institut' }).first();
    await expect(nav).toBeVisible();

    for (const entry of NAV_ENTRIES) {
      const link = nav.getByRole('link', { name: entry, exact: true });
      if (visible.includes(entry)) await expect(link, `« ${entry} » visible`).toBeVisible();
      else await expect(link, `« ${entry} » masqué`).toHaveCount(0);
    }
  });
}

const FORBIDDEN_URLS = {
  institute_staff: `${ROOT}/membres`,
  institute_teacher: `${ROOT}/invoices`,
};

for (const [role, url] of Object.entries(FORBIDDEN_URLS)) {
  test(`ig-root-04 · URL directe non autorisée : « Accès refusé » sans redirection (${role})`, async ({
    page,
  }) => {
    await mockFiche(page, { role });
    await page.goto(url);

    await expectAccessDenied(page);
    await expect(page).toHaveURL(route(url));
  });
}
