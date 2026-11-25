// Écran QA « Modifier la fiche institut » (ig-fiche-edit) : /dashboard/espace-institut/fiche/edit

import { test, expect as baseExpect } from '@playwright/test';

import { json } from '../support/api-mock';
import { mockFiche, makeInstitute } from '../support/factories-fiche';

// Compilation Turbopack à froid : premier affichage parfois lent
test.describe.configure({ timeout: 120_000 });
const expect = baseExpect.configure({ timeout: 30_000 });

const FICHE = '/dashboard/espace-institut/fiche';
const EDIT = `${FICHE}/edit`;
const SUBMIT = 'Enregistrer les modifications';

const route = (path) => new RegExp(`${path.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}/?$`);
const field = (page, label) => page.getByLabel(label, { exact: true });

async function openEdit(page, options) {
  const mock = await mockFiche(page, options);
  await page.goto(EDIT);
  await expect(page.getByRole('heading', { name: 'Modifier la fiche' })).toBeVisible({
    timeout: 60_000,
  });
  // Formulaire pré-rempli une fois l'institut chargé
  await expect(field(page, "Nom de l'institut")).toHaveValue('Institut E2E');
  return mock;
}

// ----------------------------------------------------------------------

test('ig-fiche-edit-01 · Chargement puis formulaire pré-rempli', async ({ page }) => {
  let release;
  const gate = new Promise((resolve) => {
    release = resolve;
  });
  await mockFiche(page, { instituteDelay: gate });
  await page.goto(EDIT);

  await expect(page.getByRole('progressbar').first()).toBeVisible({ timeout: 60_000 });
  await expect(page.getByRole('button', { name: SUBMIT })).toHaveCount(0);
  release();

  const expected = {
    "Nom de l'institut": 'Institut E2E',
    'Email de contact': 'contact@institut-e2e.test',
    'Site web': 'www.institut-e2e.test',
    Adresse: '12 rue des Tests',
    'Code postal': '75011',
    Ville: 'Paris',
    Pays: 'France',
    'Forme juridique': 'SAS',
    'Capital social': '10 000 €',
    SIREN: '123456789',
    SIRET: '12345678900012',
    'Numéro de TVA': 'FR12345678901',
    'Ville RCS': 'Paris',
    Facebook: 'https://facebook.com/institut-e2e',
    Instagram: 'instagram.com/institut-e2e',
  };
  for (const [label, value] of Object.entries(expected)) {
    await expect(field(page, label), label).toHaveValue(value);
  }
});

test("ig-fiche-edit-02 · Fil d'Ariane « Fiche » : retour sans enregistrer", async ({ page }) => {
  const { state } = await openEdit(page);

  await field(page, "Nom de l'institut").fill('Nom non enregistré');
  await page
    .locator('.MuiBreadcrumbs-li')
    .getByRole('link', { name: 'Fiche', exact: true })
    .click();

  await expect(page).toHaveURL(route(FICHE));
  await expect(page.getByRole('heading', { name: 'Fiche institut' })).toBeVisible();
  expect(state.patches).toHaveLength(0);
});

test('ig-fiche-edit-02 · Bouton retour : retour à la fiche', async ({ page }) => {
  await openEdit(page);
  await page.getByRole('link', { name: 'Modifier la fiche' }).click();
  await expect(page).toHaveURL(route(FICHE));
});

test('ig-fiche-edit-03 · Enregistrer : PATCH, toast, redirection et données à jour', async ({
  page,
}) => {
  const { state } = await openEdit(page);

  await field(page, "Nom de l'institut").fill('Institut E2E Rénové');
  await field(page, 'Ville').fill('Lyon');
  await field(page, 'Numéro de TVA').fill('');
  await field(page, 'LinkedIn').fill('linkedin.com/company/institut-e2e');
  await page.getByRole('button', { name: SUBMIT }).click();

  await expect(page.getByText('Institut modifié avec succès !')).toBeVisible();
  await expect(page).toHaveURL(route(FICHE));

  expect(state.patches).toHaveLength(1);
  const [body] = state.patches;
  expect(body.label).toBe('Institut E2E Rénové');
  expect(body.address).toMatchObject({ city: 'Lyon', address2: null, countryCode: 'FR' });
  expect(body.vatNumber).toBeNull(); // champ vidé → null
  expect(body.socialNetworks).toMatchObject({
    linkedin: 'linkedin.com/company/institut-e2e',
    twitter: null,
  });

  // La fiche affiche les nouvelles données
  await expect(page.locator('.MuiBreadcrumbs-li').nth(1)).toHaveText('Institut E2E Rénové');
});

test('ig-fiche-edit-04 · Nom vide : « Le nom est requis ! », pas d’envoi', async ({ page }) => {
  const { state } = await openEdit(page);

  await field(page, "Nom de l'institut").fill('');
  await page.getByRole('button', { name: SUBMIT }).click();

  await expect(page.getByText('Le nom est requis !')).toBeVisible();
  await expect(page).toHaveURL(route(EDIT));
  expect(state.patches).toHaveLength(0);
});

test('ig-fiche-edit-05 · Email invalide refusé', async ({ page }) => {
  const { state } = await openEdit(page);

  await field(page, 'Email de contact').fill('pas-un-email');
  await page.getByRole('button', { name: SUBMIT }).click();

  await expect(page.getByText('Email invalide !')).toBeVisible();
  expect(state.patches).toHaveLength(0);
});

test('ig-fiche-edit-05 · Email vide accepté (envoyé à null)', async ({ page }) => {
  const { state } = await openEdit(page);

  await field(page, 'Email de contact').fill('');
  await page.getByRole('button', { name: SUBMIT }).click();

  await expect(page.getByText('Institut modifié avec succès !')).toBeVisible();
  expect(state.patches[0].email).toBeNull();
});

test('ig-fiche-edit-06 · SIREN limité à 9 caractères, SIRET à 14', async ({ page }) => {
  await openEdit(page);

  await field(page, 'SIREN').fill('');
  await field(page, 'SIREN').pressSequentially('123456789012');
  await expect(field(page, 'SIREN')).toHaveValue('123456789');

  await field(page, 'SIRET').fill('');
  await field(page, 'SIRET').pressSequentially('1234567890123456');
  await expect(field(page, 'SIRET')).toHaveValue('12345678901234');
});

test('ig-fiche-edit-07 · « Pays » : liste avec drapeaux, drapeau en préfixe, effaçable', async ({
  page,
}) => {
  const { state } = await openEdit(page);
  const country = field(page, 'Pays');
  const countryInput = page.locator('.MuiAutocomplete-root', { has: country });

  // Drapeau en préfixe de la valeur initiale (France)
  await expect(countryInput.locator('.MuiInputAdornment-root img')).toHaveAttribute('alt', 'FR');

  await country.fill('Belg');
  const option = page
    .getByRole('option', { name: 'Belgique' })
    .or(page.getByRole('option', { name: 'Belgium' }));
  await expect(option).toBeVisible();
  await expect(option.locator('img')).toHaveAttribute('alt', 'BE');
  await option.click();

  await expect(country).toHaveValue(/Belgi/);
  await expect(countryInput.locator('.MuiInputAdornment-root img')).toHaveAttribute('alt', 'BE');

  // Effacement
  await country.hover();
  await countryInput.getByRole('button', { name: /clear|effacer|vider/i }).click();
  await expect(country).toHaveValue('');
  await expect(countryInput.locator('.MuiInputAdornment-root img')).toHaveCount(0);

  await page.getByRole('button', { name: SUBMIT }).click();
  await expect(page.getByText('Institut modifié avec succès !')).toBeVisible();
  expect(state.patches[0].address.countryCode).toBeNull();
});

test("ig-fiche-edit-08 · Erreur API : toast d'erreur, on reste sur le formulaire", async ({
  page,
}) => {
  const message = 'siret: Ce SIRET est déjà utilisé.';
  await openEdit(page, {
    onPatch: (body, r) =>
      r.fulfill(json({ title: 'Validation', detail: message, 'hydra:description': message }, 422)),
  });

  await page.getByRole('button', { name: SUBMIT }).click();

  await expect(page.getByText(message)).toBeVisible();
  await expect(page).toHaveURL(route(EDIT));
  await expect(field(page, "Nom de l'institut")).toHaveValue('Institut E2E');
});

test('ig-fiche-edit-09 · Bouton en cours d’envoi : état loading, pas de double envoi', async ({
  page,
}) => {
  let release;
  const gate = new Promise((resolve) => {
    release = resolve;
  });
  const { state } = await openEdit(page, {
    onPatch: async (body, r) => {
      await gate;
      return r.fulfill(json(makeInstitute(body)));
    },
  });

  const submit = page.getByRole('button', { name: SUBMIT });
  await submit.click();
  await expect(submit).toBeDisabled();
  await submit.click({ force: true });

  release();
  await expect(page.getByText('Institut modifié avec succès !')).toBeVisible();
  expect(state.patches).toHaveLength(1);
});

for (const role of ['institute_staff', 'institute_teacher']) {
  test(`ig-fiche-edit-10 · Accès refusé (${role})`, async ({ page }) => {
    await mockFiche(page, { role });
    await page.goto(EDIT);

    await expect(page.getByRole('heading', { name: 'Accès refusé' })).toBeVisible({
      timeout: 60_000,
    });
    await expect(page.getByRole('button', { name: SUBMIT })).toHaveCount(0);
  });
}
