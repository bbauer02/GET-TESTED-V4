// Écrans QA « Fiche institut – onglet Profil » (ig-fiche-profil) et « onglet Équipe » (ig-fiche-equipe)

import { test, expect as baseExpect } from '@playwright/test';

import { json } from '../support/api-mock';
import { mockFiche, makeInstitute, INSTITUTE_ID } from '../support/factories-fiche';

// Compilation Turbopack à froid : premier affichage parfois lent
test.describe.configure({ timeout: 120_000 });
const expect = baseExpect.configure({ timeout: 30_000 });

const FICHE = '/dashboard/espace-institut/fiche';

const card = (page, title) =>
  page.locator('.MuiCard-root', { has: page.getByText(title, { exact: true }) });

async function openTab(page, tab, options) {
  const mock = await mockFiche(page, options);
  await page.goto(`${FICHE}?tab=${tab}`);
  await expect(page.getByRole('heading', { name: 'Fiche institut' })).toBeVisible({
    timeout: 60_000,
  });
  return mock;
}

// ----------------------------------------------------------------------

test.describe('Onglet Profil', () => {
  test('ig-fiche-profil-01 · Carte « À propos » : toutes les informations', async ({ page }) => {
    await openTab(page, 'profile');

    const about = card(page, 'À propos');
    for (const text of [
      '12 rue des Tests, 75011, Paris',
      'contact@institut-e2e.test',
      'www.institut-e2e.test',
      'SAS — Capital : 10 000 €',
      'SIREN : 123456789 — SIRET : 12345678900012',
      'TVA : FR12345678901',
      'RCS : Paris',
    ]) {
      await expect(about.getByText(text, { exact: true })).toBeVisible();
    }
  });

  test('ig-fiche-profil-01 · Carte « À propos » : lignes vides masquées', async ({ page }) => {
    await openTab(page, 'profile', {
      institute: makeInstitute({
        email: null,
        siteweb: null,
        legalForm: null,
        shareCapital: null,
        siren: null,
        siret: '12345678900012',
        vatNumber: null,
        rcsCity: null,
        address: { address1: null, address2: null, zipcode: null, city: 'Lyon', countryCode: 'FR' },
      }),
    });

    const about = card(page, 'À propos');
    await expect(about.getByText('Lyon', { exact: true })).toBeVisible();
    await expect(about.getByText('SIRET : 12345678900012', { exact: true })).toBeVisible();
    for (const hidden of ['@', 'SIREN', 'TVA', 'RCS', 'Capital', 'http']) {
      await expect(about).not.toContainText(hidden);
    }
  });

  test('ig-fiche-profil-02 · Lien email : mailto', async ({ page }) => {
    await openTab(page, 'profile');
    await expect(
      card(page, 'À propos').getByRole('link', { name: 'contact@institut-e2e.test' })
    ).toHaveAttribute('href', 'mailto:contact@institut-e2e.test');
  });

  test('ig-fiche-profil-03 · Lien site web : nouvel onglet, https:// ajouté', async ({ page }) => {
    await openTab(page, 'profile');

    const link = card(page, 'À propos').getByRole('link', { name: 'www.institut-e2e.test' });
    await expect(link).toHaveAttribute('href', 'https://www.institut-e2e.test');
    await expect(link).toHaveAttribute('target', '_blank');
  });

  test('ig-fiche-profil-04 · Carte « Réseaux sociaux » : réseaux renseignés, nouvel onglet', async ({
    page,
  }) => {
    await openTab(page, 'profile');

    const socials = card(page, 'Réseaux sociaux');
    const links = socials.locator('a[target="_blank"]');
    await expect(links).toHaveCount(2);
    await expect(links.nth(0)).toHaveAttribute('href', 'https://facebook.com/institut-e2e');
    await expect(links.nth(1)).toHaveAttribute('href', 'https://instagram.com/institut-e2e');
    for (const link of await links.all()) {
      await expect(link).toHaveAttribute('target', '_blank');
    }
  });

  test('ig-fiche-profil-04 · Carte « Réseaux sociaux » vide', async ({ page }) => {
    await openTab(page, 'profile', { institute: makeInstitute({ socialNetworks: null }) });
    await expect(
      card(page, 'Réseaux sociaux').getByText('Aucun réseau social renseigné')
    ).toBeVisible();
  });

  for (const tooltip of ['Modifier les informations', 'Modifier les réseaux sociaux']) {
    test(`ig-fiche-profil-05 · Crayon « ${tooltip} » (admin) → /fiche/edit`, async ({ page }) => {
      await openTab(page, 'profile');
      await page.getByRole('link', { name: tooltip }).click();
      await expect(page).toHaveURL(new RegExp(`${FICHE}/edit/?\\?tab=profile$`));
    });
  }

  test('ig-fiche-profil-06 · Personnel : aucun crayon dans les cartes', async ({ page }) => {
    await openTab(page, 'profile', { role: 'institute_staff' });

    await expect(card(page, 'À propos').getByText('contact@institut-e2e.test')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Modifier les informations' })).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Modifier les réseaux sociaux' })).toHaveCount(0);
  });
});

// ----------------------------------------------------------------------

test.describe('Onglet Équipe', () => {
  test("ig-fiche-equipe-01 · Affichage de l'onglet : titre, invitation, filtres, cartes membres", async ({
    page,
  }) => {
    await openTab(page, 'team');

    await expect(page.getByRole('heading', { name: 'Équipe pédagogique' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Inviter un membre' })).toBeVisible();
    await expect(page.getByPlaceholder('Rechercher un membre...')).toBeVisible();
    await expect(page.getByLabel('Rôle')).toBeVisible();
    await expect(page.getByLabel('Statut')).toBeVisible();

    for (const name of ['Camille Testeur', 'Hugo Martin', 'Léa Bernard', 'Nora Petit']) {
      await expect(page.getByRole('main').getByText(name, { exact: true })).toBeVisible();
    }

    // Même comportement que l'écran Équipe : la recherche filtre les cartes
    await page.getByPlaceholder('Rechercher un membre...').fill('martin');
    await expect(page.getByRole('main').getByText('Hugo Martin', { exact: true })).toBeVisible();
    await expect(page.getByRole('main').getByText('Léa Bernard', { exact: true })).toHaveCount(0);
  });

  test('ig-fiche-equipe-02 · Personnel : voit l’équipe, l’invitation est refusée par l’API (toast d’erreur)', async ({
    page,
  }) => {
    const refused = "Vous n'avez pas les droits pour gérer les membres de cet institut.";
    const invites = [];
    await openTab(page, 'team', {
      role: 'institute_staff',
      extraRoutes: [
        [
          new RegExp(`^/api/institutes/${INSTITUTE_ID}/memberships/invite$`),
          (r, request) => {
            invites.push(request.postDataJSON());
            return r.fulfill(
              json({ title: 'Forbidden', detail: refused, 'hydra:description': refused }, 403)
            );
          },
        ],
      ],
    });

    await expect(page.getByRole('heading', { name: 'Équipe pédagogique' })).toBeVisible();
    await expect(page.getByRole('main').getByText('Hugo Martin', { exact: true })).toBeVisible();

    await page.getByRole('button', { name: 'Inviter un membre' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Adresse email').fill('nouveau@test.fr');
    await dialog.getByLabel('Prénom').fill('Paul');
    await dialog.getByLabel('Nom', { exact: true }).fill('Durand');
    await dialog.getByRole('button', { name: "Envoyer l'invitation" }).click();

    await expect(page.getByText(refused)).toBeVisible();
    expect(invites).toHaveLength(1);
    await expect(page).toHaveURL(new RegExp(`${FICHE}/?\\?tab=team$`));
  });
});
