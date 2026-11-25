// Écran QA « Devenir partenaire (création compte + institut) » (pc-devenir-partenaire) : /devenir-partenaire

import { test, expect } from '@playwright/test';

import { json, CANDIDATE, mockPublicApi } from '../support/factories-public';

const PAGE_URL = '/devenir-partenaire';
const apiPath = (path) => new RegExp(`^${path.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}/?$`);
const callsTo = (calls, method, path) =>
  calls.filter((c) => c.method === method && path.test(c.path));

const ACCOUNT = {
  civility: 'M.',
  civilityCode: 'M',
  firstname: 'Hugo',
  lastname: 'Bernard',
  email: 'hugo.bernard@langues-lyon.fr',
  password: 'Partenaire!2026',
};

const NEW_INSTITUTE = { '@id': '/api/institutes/inst-new', id: 'inst-new', label: 'Langues Lyon' };

// Après création : l'utilisateur est administrateur du nouvel institut
const PARTNER_USER = {
  ...CANDIDATE,
  email: ACCOUNT.email,
  firstname: ACCOUNT.firstname,
  lastname: ACCOUNT.lastname,
  memberships: [{ role: 'ADMIN', status: 'ACTIVE', institute: NEW_INSTITUTE }],
};

async function openPartner(page, { loggedIn = false, user = PARTNER_USER, routes = [] } = {}) {
  const mock = await mockPublicApi(page, {
    loggedIn,
    user,
    routes: [
      ...routes,
      [apiPath('/api/auth/register'), json({ id: 'new-user', email: ACCOUNT.email }, 201)],
      [
        /^\/api\/institutes\/?$/,
        (r, request) =>
          request.method() === 'POST' ? r.fulfill(json(NEW_INSTITUTE, 201)) : r.fallback(),
      ],
    ],
  });
  await page.goto(PAGE_URL);
  await expect(page.getByRole('heading', { name: 'Devenir partenaire' })).toBeVisible({
    timeout: 60_000,
  });
  return mock;
}

const field = (page, label) => page.getByLabel(label, { exact: true });
const activeStep = (page) => page.locator('.MuiStepLabel-label.Mui-active');

async function fillAccount(page, data = ACCOUNT) {
  // Le premier clic peut partir avant l'hydratation : on rouvre la liste jusqu'à voir l'option
  const option = page.getByRole('option', { name: data.civility, exact: true });
  await expect(async () => {
    await page.getByRole('combobox', { name: 'Civilité' }).click();
    await expect(option).toBeVisible({ timeout: 2000 });
  }).toPass({ timeout: 30_000 });
  await option.click();
  await field(page, 'Prénom').fill(data.firstname);
  await field(page, 'Nom').fill(data.lastname);
  await field(page, 'Adresse email').fill(data.email);
  await field(page, 'Mot de passe').fill(data.password);
  await field(page, 'Confirmer le mot de passe').fill(data.confirmPassword ?? data.password);
}

async function goToInstituteStep(page) {
  await fillAccount(page);
  await page.getByRole('button', { name: 'Suivant' }).click();
  await expect(page.getByText("Informations de l'institut")).toBeVisible();
}

// ----------------------------------------------------------------------

test.describe('Devenir partenaire', () => {
  // Premier affichage lent en dev (compilation à la demande)
  test.describe.configure({ timeout: 120_000 });

  test('pc-devenir-partenaire-01 · En-tête et stepper, étape 1 active', async ({ page }) => {
    await openPartner(page);
    await expect(page.locator('.MuiStepLabel-label')).toHaveText([
      'Votre compte',
      'Votre institut',
    ]);
    await expect(activeStep(page)).toHaveText('Votre compte');
    await expect(page.getByText('Informations personnelles')).toBeVisible();
  });

  test('pc-devenir-partenaire-02 · Étape « Votre compte » valide → « Votre institut »', async ({
    page,
  }) => {
    await openPartner(page);
    await goToInstituteStep(page);
    await expect(activeStep(page)).toHaveText('Votre institut');
  });

  test('pc-devenir-partenaire-02 · Mots de passe différents', async ({ page }) => {
    await openPartner(page);
    await fillAccount(page, { ...ACCOUNT, confirmPassword: 'Autre!2026xx' });
    await page.getByRole('button', { name: 'Suivant' }).click();
    await expect(page.getByText('Les mots de passe ne correspondent pas')).toBeVisible();
    await expect(activeStep(page)).toHaveText('Votre compte');
  });

  test('pc-devenir-partenaire-03 · « Suivant » avec les champs vides', async ({ page }) => {
    await openPartner(page);
    await page.getByRole('button', { name: 'Suivant' }).click();

    for (const message of [
      'La civilité est requise',
      'Le prénom est requis',
      'Le nom est requis',
      "L'email est requis",
      'Confirmez le mot de passe',
    ]) {
      await expect(page.getByText(message, { exact: true })).toBeVisible();
    }
    await expect(field(page, 'Mot de passe')).toHaveAttribute('aria-invalid', 'true');
    await expect(activeStep(page)).toHaveText('Votre compte');
  });

  test('pc-devenir-partenaire-04 · Email invalide à l’étape compte', async ({ page }) => {
    await openPartner(page);
    await fillAccount(page, { ...ACCOUNT, email: 'hugo.bernard@' });
    await page.getByRole('button', { name: 'Suivant' }).click();
    await expect(page.getByText('Email invalide', { exact: true })).toBeVisible();
  });

  test('pc-devenir-partenaire-05 · Mot de passe de 7 caractères refusé (8 minimum, comme l’API)', async ({
    page,
  }) => {
    await openPartner(page);
    await fillAccount(page, { ...ACCOUNT, password: 'Abc1234', confirmPassword: 'Abc1234' });
    await page.getByRole('button', { name: 'Suivant' }).click();
    await expect(
      page.locator('.MuiFormHelperText-root.Mui-error', { hasText: '8 caractères minimum' })
    ).toBeVisible();
    await expect(activeStep(page)).toHaveText('Votre compte');
  });

  test('pc-devenir-partenaire-06 · « Retour » : saisies conservées', async ({ page }) => {
    await openPartner(page);
    await goToInstituteStep(page);
    await field(page, "Nom de l'institut").fill('Langues Lyon');

    await page.getByRole('button', { name: 'Retour' }).click();
    await expect(activeStep(page)).toHaveText('Votre compte');
    await expect(field(page, 'Prénom')).toHaveValue(ACCOUNT.firstname);
    await expect(field(page, 'Adresse email')).toHaveValue(ACCOUNT.email);

    await page.getByRole('button', { name: 'Suivant' }).click();
    await expect(field(page, "Nom de l'institut")).toHaveValue('Langues Lyon');
  });

  test('pc-devenir-partenaire-07 · « Créer mon institut » : compte, connexion, institut, redirection', async ({
    page,
  }) => {
    const { calls } = await openPartner(page);
    await goToInstituteStep(page);

    await field(page, "Nom de l'institut").fill('Langues Lyon');
    await field(page, 'Email de contact (institut)').fill('contact@langues-lyon.fr');
    await field(page, 'Site web').fill('https://langues-lyon.fr');
    await field(page, 'Adresse').fill('12 quai Saint-Antoine');
    await field(page, 'Code postal').fill('69002');
    await field(page, 'Ville').fill('Lyon');
    await field(page, 'Forme juridique').fill('SAS');
    await field(page, 'SIREN').fill('123456789');
    await field(page, 'SIRET').fill('12345678900012');
    await field(page, 'Numéro de TVA').fill('FR12123456789');
    await field(page, 'Ville RCS').fill('Lyon');
    await page.getByRole('button', { name: 'Créer mon institut' }).click();

    await expect(
      page.getByText(
        'Bienvenue ! Votre institut a été créé ; il sera validé prochainement par la plateforme.'
      )
    ).toBeVisible();
    await expect(page).toHaveURL(/\/dashboard\/espace-institut/, { timeout: 60_000 });

    const [register] = callsTo(calls, 'POST', apiPath('/api/auth/register'));
    expect(register.body).toEqual({
      civility: ACCOUNT.civilityCode,
      firstname: ACCOUNT.firstname,
      lastname: ACCOUNT.lastname,
      email: ACCOUNT.email,
      password: ACCOUNT.password,
    });
    expect(callsTo(calls, 'POST', apiPath('/api/auth/login'))).toHaveLength(1);
    const [institute] = callsTo(calls, 'POST', apiPath('/api/institutes'));
    expect(institute.body).toEqual({
      label: 'Langues Lyon',
      email: 'contact@langues-lyon.fr',
      siteweb: 'https://langues-lyon.fr',
      address: {
        address1: '12 quai Saint-Antoine',
        address2: null,
        zipcode: '69002',
        city: 'Lyon',
        countryCode: 'FR',
      },
      legalForm: 'SAS',
      siren: '123456789',
      siret: '12345678900012',
      vatNumber: 'FR12123456789',
      rcsCity: 'Lyon',
    });
  });

  test('pc-devenir-partenaire-08 · Sans « Nom de l’institut »', async ({ page }) => {
    const { calls } = await openPartner(page);
    await goToInstituteStep(page);
    await page.getByRole('button', { name: 'Créer mon institut' }).click();

    await expect(page.getByText("Le nom de l'institut est requis")).toBeVisible();
    expect(callsTo(calls, 'POST', apiPath('/api/auth/register'))).toHaveLength(0);
  });

  test('pc-devenir-partenaire-09 · Email d’institut invalide (vide accepté)', async ({ page }) => {
    await openPartner(page);
    await goToInstituteStep(page);
    await field(page, "Nom de l'institut").fill('Langues Lyon');
    await field(page, 'Email de contact (institut)').fill('contact@');
    await page.getByRole('button', { name: 'Créer mon institut' }).click();

    const instituteEmail = page.locator('.MuiFormControl-root', {
      has: field(page, 'Email de contact (institut)'),
    });
    await expect(instituteEmail).toContainText('Email invalide');

    // Vide : accepté
    await field(page, 'Email de contact (institut)').fill('');
    await page.getByRole('button', { name: 'Créer mon institut' }).click();
    await expect(page).toHaveURL(/\/dashboard\/espace-institut/, { timeout: 60_000 });
  });

  test('pc-devenir-partenaire-10 · SIREN bloqué à 9 caractères, SIRET à 14', async ({ page }) => {
    await openPartner(page);
    await goToInstituteStep(page);

    await field(page, 'SIREN').pressSequentially('1234567890123');
    await field(page, 'SIRET').pressSequentially('123456789000123456');
    await expect(field(page, 'SIREN')).toHaveValue('123456789');
    await expect(field(page, 'SIRET')).toHaveValue('12345678900012');
  });

  test('pc-devenir-partenaire-11 · Email de compte déjà utilisé', async ({ page }) => {
    const { calls } = await openPartner(page, {
      routes: [
        [
          apiPath('/api/auth/register'),
          json(
            {
              detail: 'email: Cette adresse email est déjà utilisée.',
              violations: [
                { propertyPath: 'email', message: 'Cette adresse email est déjà utilisée.' },
              ],
            },
            422
          ),
        ],
      ],
    });
    await goToInstituteStep(page);
    await field(page, "Nom de l'institut").fill('Langues Lyon');
    await page.getByRole('button', { name: 'Créer mon institut' }).click();

    await expect(page.getByText('Corrigez les informations de votre compte.')).toBeVisible();
    await expect(activeStep(page)).toHaveText('Votre compte');
    await expect(page.getByText('Cette adresse email est déjà utilisée.')).toBeVisible();
    await expect(page).toHaveURL(/\/devenir-partenaire\/?$/);
    expect(callsTo(calls, 'POST', apiPath('/api/institutes'))).toHaveLength(0);
  });

  test('pc-devenir-partenaire-12 · « Se connecter » → connexion avec retour sur la page', async ({
    page,
  }) => {
    await openPartner(page);
    await page.getByRole('link', { name: 'Se connecter' }).click();
    await expect(page).toHaveURL(/\/auth\/jwt\/sign-in\/?\?returnTo=%2Fdevenir-partenaire/, {
      timeout: 60_000,
    });
  });

  test('pc-devenir-partenaire-13 · Déjà connecté : seul l’institut est créé', async ({ page }) => {
    const { calls } = await openPartner(page, { loggedIn: true, user: { ...CANDIDATE } });

    await expect(
      page.getByText('Vous êtes connecté en tant que Léa Martin', { exact: false })
    ).toBeVisible();
    await expect(page.locator('.MuiStepLabel-label')).toHaveText(['Votre institut']);
    await expect(page.getByText('Informations personnelles')).toBeHidden();
    await expect(page.getByRole('link', { name: 'Se connecter' })).toHaveCount(0);

    await field(page, "Nom de l'institut").fill('Langues Lyon');
    await page.getByRole('button', { name: 'Créer mon institut' }).click();

    await expect(
      page.getByText(
        'Bienvenue ! Votre institut a été créé ; il sera validé prochainement par la plateforme.'
      )
    ).toBeVisible();
    expect(callsTo(calls, 'POST', apiPath('/api/auth/register'))).toHaveLength(0);
    expect(callsTo(calls, 'POST', apiPath('/api/institutes'))).toHaveLength(1);
  });
});
