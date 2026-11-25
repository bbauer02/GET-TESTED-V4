// Écran QA « Inscription à une session (tunnel public) » (pc-session-enrollment) : /sessions/[id]

import { test, expect } from '@playwright/test';

import {
  json,
  EXAMS,
  money,
  mockPublicApi,
  referenceRoutes,
  makePublicSession,
} from '../support/factories-public';
import { inDays } from '../support/dates';

const SESSION_ID = 'pub-open';
const PAGE_URL = `/sessions/${SESSION_ID}`;
const CHECKOUT_URL = 'https://checkout.stripe.com/c/pay/cs_test_e2e';

const route = (path) => new RegExp(`${path.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}/?(\\?.*)?$`);
const apiPath = (path) => new RegExp(`^${path.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}/?$`);

const GUEST = {
  civility: 'Mme',
  civilityCode: 'MME',
  gender: 'Femme',
  firstname: 'Inès',
  lastname: 'Moreau',
  email: 'ines.moreau@exemple.fr',
  password: 'MotDePasse!2026',
  phone: '0698765432',
  address1: '8 rue Mercière',
  zipcode: '69002',
  city: 'Lyon',
};

/**
 * Ouvre la page d'une session. `overrides` : routes supplémentaires évaluées avant celles par défaut.
 */
async function openEnrollment(
  page,
  {
    session = makePublicSession({ id: SESSION_ID }),
    loggedIn = false,
    routes = [],
    url = PAGE_URL,
  } = {}
) {
  const mock = await mockPublicApi(page, {
    loggedIn,
    routes: [
      ...routes,
      [
        apiPath(`/api/sessions/${SESSION_ID}`),
        session ? json(session) : json({ detail: 'Not Found' }, 404),
      ],
      [
        apiPath(`/api/sessions/${SESSION_ID}/enroll`),
        json({ invoices: [{ '@id': '/api/invoices/inv-e2e', id: 'inv-e2e' }] }, 201),
      ],
      [apiPath('/api/invoices/inv-e2e/checkout'), json({ checkoutUrl: CHECKOUT_URL })],
      [apiPath('/api/auth/register'), json({ id: 'new-user', email: GUEST.email }, 201)],
      ...referenceRoutes,
    ],
  });
  await page.goto(url);
  await expect(page.locator('.MuiCard-root').first()).toBeVisible({ timeout: 60_000 });
  return mock;
}

const stepLabels = (page) => page.locator('.MuiStepLabel-label');
const examRow = (page, label) => page.locator('.MuiCard-root', { hasText: label }).last();
const optionCheckbox = (page) => examRow(page, EXAMS.cert.label).getByRole('checkbox');
const totalCard = (page) => page.locator('.MuiCard-root', { hasText: /^Total/ });
const field = (page, label) => page.getByLabel(label, { exact: true });
const callsTo = (calls, method, path) =>
  calls.filter((c) => c.method === method && path.test(c.path));

async function goToRegister(page) {
  await page.getByRole('button', { name: 'Continuer' }).click();
  await expect(page.getByText('Créer votre compte')).toBeVisible();
}

async function selectOption(page, label, option) {
  await page.getByRole('combobox', { name: label }).click();
  await page.getByRole('option', { name: option, exact: true }).click();
}

/** Remplit le formulaire « Créer votre compte » (les valeurs de dev préremplies sont remplacées). */
async function fillRegister(page, data = GUEST) {
  await selectOption(page, 'Civilité', data.civility);
  await selectOption(page, 'Genre', data.gender);
  await field(page, 'Prénom').fill(data.firstname);
  await field(page, 'Nom').fill(data.lastname);
  await field(page, 'Email').fill(data.email);
  await field(page, 'Mot de passe').fill(data.password);
  await field(page, 'Téléphone (optionnel)').fill(data.phone);
  await field(page, 'Adresse').fill(data.address1);
  await field(page, "Complément d'adresse (optionnel)").fill('');
  await field(page, 'Code postal').fill(data.zipcode);
  await field(page, 'Ville').fill(data.city);
}

/** Visiteur : épreuve optionnelle cochée, formulaire rempli, arrivée au récapitulatif. */
async function goToRecap(page, { withOption = true } = {}) {
  if (withOption) await optionCheckbox(page).check();
  await goToRegister(page);
  await fillRegister(page);
  await page.getByRole('button', { name: 'Continuer' }).click();
  await expect(page.getByRole('heading', { name: 'Récapitulatif' })).toBeVisible();
}

// ----------------------------------------------------------------------

test.describe('Inscription à une session (tunnel public)', () => {
  // Premier affichage lent en dev (compilation à la demande)
  test.describe.configure({ timeout: 120_000 });

  test('pc-session-enrollment-01 · En-tête : initiale de l’institut, test, institut et date', async ({
    page,
  }) => {
    await openEnrollment(page);
    const header = page.locator('.MuiCard-root').first();
    await expect(header).toContainText('A');
    await expect(header.getByRole('heading', { name: 'DELF Tout public' })).toBeVisible();
    const startLabel = new Intl.DateTimeFormat('fr-FR', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      timeZone: 'Europe/Paris',
    }).format(inDays(20, 9));
    await expect(header).toContainText(`Alliance Française de Lyon · ${startLabel}`);
  });

  test('pc-session-enrollment-02 · Session inexistante', async ({ page }) => {
    await mockPublicApi(page, {
      routes: [
        [apiPath('/api/sessions/inconnue'), json({ detail: 'Not Found' }, 404)],
        ...referenceRoutes,
      ],
    });
    await page.goto('/sessions/inconnue');
    await expect(page.getByText('Session introuvable')).toBeVisible({ timeout: 60_000 });
    await expect(
      page.getByText("Cette session n'existe pas ou n'est plus disponible.")
    ).toBeVisible();
  });

  test('pc-session-enrollment-03 · Session complète : alerte, tunnel masqué', async ({ page }) => {
    await openEnrollment(page, {
      session: makePublicSession({ id: SESSION_ID, placesAvailable: 12, enrollmentsCount: 12 }),
    });
    await expect(page.locator('.MuiAlert-root')).toContainText('Cette session est complète.');
    await expect(stepLabels(page)).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Continuer' })).toHaveCount(0);
  });

  test('pc-session-enrollment-04 · Date limite dépassée : alerte, tunnel masqué', async ({
    page,
  }) => {
    await openEnrollment(page, {
      session: makePublicSession({
        id: SESSION_ID,
        limitDateSubscribe: '2026-01-10T23:59:00+01:00',
      }),
    });
    await expect(page.locator('.MuiAlert-root')).toContainText(
      "La date limite d'inscription est dépassée."
    );
    await expect(stepLabels(page)).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Continuer' })).toHaveCount(0);
  });

  test('pc-session-enrollment-05 · Session non ouverte : alerte, tunnel masqué', async ({
    page,
  }) => {
    await openEnrollment(page, {
      session: makePublicSession({ id: SESSION_ID, status: 'LOCKED' }),
    });
    await expect(page.locator('.MuiAlert-root')).toContainText(
      "Cette session n'est pas ouverte aux inscriptions."
    );
    await expect(stepLabels(page)).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Continuer' })).toHaveCount(0);
  });

  test('pc-session-enrollment-06 · Stepper invité en 4 étapes', async ({ page }) => {
    await openEnrollment(page);
    await expect(stepLabels(page)).toHaveText([
      'Examens',
      'Inscription',
      'Récapitulatif',
      'Paiement',
    ]);
  });

  test('pc-session-enrollment-07 · Examens obligatoires : cochés, grisés, durée, Écrit/Oral, prix TTC', async ({
    page,
  }) => {
    await openEnrollment(page);
    await expect(page.getByText('Examens obligatoires')).toBeVisible();

    const ce = examRow(page, EXAMS.ce.label);
    await expect(ce).toContainText('(obligatoire)');
    await expect(ce.getByRole('checkbox')).toBeChecked();
    await expect(ce.getByRole('checkbox')).toBeDisabled();
    await expect(ce).toContainText('60 min');
    await expect(ce).toContainText('Écrit');
    await expect(ce).toContainText(money(120));
    await expect(ce).toContainText('TTC');

    const eo = examRow(page, EXAMS.eo.label);
    await expect(eo).toContainText('Oral');
    await expect(eo).toContainText(money(60));
  });

  test('pc-session-enrollment-07 · Aucun examen obligatoire', async ({ page }) => {
    await openEnrollment(page, {
      session: makePublicSession({ id: SESSION_ID, exams: [EXAMS.cert] }),
    });
    await expect(page.getByText('Aucun examen obligatoire pour cette session.')).toBeVisible();
  });

  test('pc-session-enrollment-08 · Cocher / décocher une option met à jour le total TTC', async ({
    page,
  }) => {
    await openEnrollment(page);
    await expect(page.getByText('Examens optionnels')).toBeVisible();
    await expect(totalCard(page)).toContainText(money(180));

    await optionCheckbox(page).check();
    await expect(totalCard(page)).toContainText(money(210));

    await optionCheckbox(page).uncheck();
    await expect(totalCard(page)).toContainText(money(180));
  });

  test('pc-session-enrollment-09 · « Continuer » → étape Inscription', async ({ page }) => {
    await openEnrollment(page);
    await goToRegister(page);
    await expect(page.locator('.MuiStepLabel-label.Mui-active')).toHaveText('Inscription');
  });

  test('pc-session-enrollment-10 · « Connectez-vous pour continuer » puis retour avec les options conservées', async ({
    page,
  }) => {
    await openEnrollment(page);
    await optionCheckbox(page).check();
    await goToRegister(page);

    await page.getByRole('link', { name: 'Connectez-vous pour continuer' }).click();
    await expect(page).toHaveURL(/\/auth\/jwt\/sign-in\/?\?returnTo=%2Fsessions%2Fpub-open/, {
      timeout: 60_000,
    });

    await page.getByLabel('Adresse email').fill('candidat@gettested.test');
    await page.getByLabel('Mot de passe').fill('Password123!');
    await page.getByRole('button', { name: 'Se connecter', exact: true }).click();

    // Retour sur la session, connecté, directement au récapitulatif avec l'option choisie
    await expect(page).toHaveURL(route(PAGE_URL), { timeout: 60_000 });
    await expect(page.getByRole('heading', { name: 'Récapitulatif' })).toBeVisible({
      timeout: 30_000,
    });
    await expect(page.getByText('Vos informations')).toBeVisible();
    await expect(page.getByText(EXAMS.cert.label)).toBeVisible();
  });

  test('pc-session-enrollment-11 · Formulaire « Créer votre compte » rempli → Récapitulatif', async ({
    page,
  }) => {
    await openEnrollment(page);
    await goToRecap(page, { withOption: false });

    await expect(
      page.getByText(`${GUEST.civility} ${GUEST.firstname} ${GUEST.lastname}`)
    ).toBeVisible();
    await expect(page.getByText(GUEST.email)).toBeVisible();
  });

  test('pc-session-enrollment-12 · Formulaire vide : messages d’erreur', async ({ page }) => {
    await openEnrollment(page);
    await goToRegister(page);

    // En dev, le formulaire est prérempli (DEV_DEFAULTS) : on vide les champs texte
    for (const label of [
      'Prénom',
      'Nom',
      'Email',
      'Mot de passe',
      'Adresse',
      'Code postal',
      'Ville',
    ]) {
      await field(page, label).fill('');
    }
    const country = page.getByRole('combobox', { name: 'Pays' });
    await country.hover();
    await page
      .locator('.MuiFormControl-root', { has: country })
      .getByRole('button', { name: /vider|clear/i })
      .click();
    await page.getByRole('button', { name: 'Continuer' }).click();

    for (const message of [
      'Prénom requis',
      'Nom requis',
      'Email requis',
      '8 caractères minimum',
      'Adresse requise',
      'Code postal requis',
      'Ville requise',
      'Pays requis',
    ]) {
      await expect(page.getByText(message, { exact: true })).toBeVisible();
    }
    await expect(page.getByText('Créer votre compte')).toBeVisible();
  });

  test('pc-session-enrollment-13 · Email mal formé', async ({ page }) => {
    await openEnrollment(page);
    await goToRegister(page);
    await field(page, 'Email').fill('ines.moreau@');
    await page.getByRole('button', { name: 'Continuer' }).click();
    await expect(page.getByText('Email invalide', { exact: true })).toBeVisible();
  });

  test('pc-session-enrollment-14 · Mot de passe de moins de 8 caractères', async ({ page }) => {
    await openEnrollment(page);
    await goToRegister(page);
    await field(page, 'Mot de passe').fill('Abc1234');
    await page.getByRole('button', { name: 'Continuer' }).click();
    await expect(page.getByText('8 caractères minimum', { exact: true })).toBeVisible();
  });

  test('pc-session-enrollment-15 · Afficher / masquer le mot de passe', async ({ page }) => {
    await openEnrollment(page);
    await goToRegister(page);

    const input = field(page, 'Mot de passe');
    const toggle = page.locator('.MuiFormControl-root', { has: input }).getByRole('button');
    await expect(input).toHaveAttribute('type', 'password');
    await toggle.click();
    await expect(input).toHaveAttribute('type', 'text');
    await toggle.click();
    await expect(input).toHaveAttribute('type', 'password');
  });

  test('pc-session-enrollment-16 · Pays : liste sans indicatif, code enregistré', async ({
    page,
  }) => {
    await openEnrollment(page);
    await goToRegister(page);
    await fillRegister(page);

    const country = page.getByRole('combobox', { name: 'Pays' });
    await country.fill('Belg');
    const option = page.getByRole('option', { name: /Belgium/ });
    await expect(option).toHaveText('Belgium (BE)');
    await expect(page.getByRole('listbox')).not.toContainText('+');
    await option.click();
    await expect(country).toHaveValue('Belgium');

    await page.getByRole('button', { name: 'Continuer' }).click();
    await expect(page.getByText(/69002 Lyon \(BE\)/)).toBeVisible();
  });

  test('pc-session-enrollment-17 · « Retour » à l’étape Inscription : sélection conservée', async ({
    page,
  }) => {
    await openEnrollment(page);
    await optionCheckbox(page).check();
    await goToRegister(page);

    await page.getByRole('button', { name: 'Retour' }).click();
    await expect(page.getByText('Examens obligatoires')).toBeVisible();
    await expect(optionCheckbox(page)).toBeChecked();
    await expect(totalCard(page)).toContainText(money(210));
  });

  test('pc-session-enrollment-18 · Récapitulatif : session, candidat, détail et totaux (TVA 20 %)', async ({
    page,
  }) => {
    await openEnrollment(page);
    await goToRecap(page);

    await expect(page.getByText('Candidat', { exact: true })).toBeVisible();
    await expect(
      page.getByText(`${GUEST.civility} ${GUEST.firstname} ${GUEST.lastname}`)
    ).toBeVisible();
    await expect(page.getByText(GUEST.email)).toBeVisible();
    await expect(page.getByText(GUEST.phone)).toBeVisible();
    await expect(
      page.getByText(`${GUEST.address1} — ${GUEST.zipcode} ${GUEST.city} (FR)`)
    ).toBeVisible();

    const details = page.locator('.MuiCard-root', { hasText: 'Détail des examens' });
    await expect(details).toContainText(EXAMS.ce.label);
    await expect(details).toContainText(EXAMS.eo.label);
    await expect(details).toContainText(`${EXAMS.cert.label}(option)`);
    await expect(details.locator('div', { hasText: /^Total HT/ }).last()).toContainText(money(175));
    await expect(details.locator('div', { hasText: /^TVA/ }).last()).toContainText(money(35));
    await expect(details).toContainText(money(210));
  });

  test('pc-session-enrollment-19 · « Retour » au récapitulatif : données conservées', async ({
    page,
  }) => {
    await openEnrollment(page);
    await goToRecap(page);

    await page.getByRole('button', { name: 'Retour' }).click();
    await expect(page.getByText('Créer votre compte')).toBeVisible();
    await expect(field(page, 'Prénom')).toHaveValue(GUEST.firstname);
    await expect(field(page, 'Email')).toHaveValue(GUEST.email);
  });

  test('pc-session-enrollment-20 · « Payer plus tard » : compte, connexion, inscription', async ({
    page,
  }) => {
    const { calls } = await openEnrollment(page);
    await goToRecap(page);

    await page.getByRole('button', { name: 'Payer plus tard' }).click();
    await expect(page.getByText('Inscription enregistrée', { exact: true })).toBeVisible();
    await expect(page.getByText('Inscription enregistrée. Paiement en attente.')).toBeVisible();

    const [register] = callsTo(calls, 'POST', apiPath('/api/auth/register'));
    expect(register.body).toEqual({
      email: GUEST.email,
      password: GUEST.password,
      civility: GUEST.civilityCode,
      firstname: GUEST.firstname,
      lastname: GUEST.lastname,
    });
    expect(callsTo(calls, 'POST', apiPath('/api/auth/login'))).toHaveLength(1);
    const [profile] = callsTo(calls, 'PATCH', apiPath('/api/users/me'));
    expect(profile.body).toMatchObject({
      phone: GUEST.phone,
      address: {
        address1: GUEST.address1,
        zipcode: GUEST.zipcode,
        city: GUEST.city,
        countryCode: 'FR',
      },
    });
    const [enroll] = callsTo(calls, 'POST', apiPath(`/api/sessions/${SESSION_ID}/enroll`));
    expect(enroll.body.scheduledExamIds).toEqual([
      `${SESSION_ID}-se0`,
      `${SESSION_ID}-se1`,
      `${SESSION_ID}-se2`,
    ]);
    expect(callsTo(calls, 'POST', /checkout/)).toHaveLength(0);
  });

  test('pc-session-enrollment-21 · « Payer maintenant » → Stripe Checkout', async ({ page }) => {
    await page.route('https://checkout.stripe.com/**', (r) =>
      r.fulfill({ contentType: 'text/html', body: '<h1>Stripe Checkout (simulé)</h1>' })
    );
    const { calls } = await openEnrollment(page);
    await goToRecap(page);

    await page.getByRole('button', { name: 'Payer maintenant' }).click();
    await expect(page).toHaveURL(CHECKOUT_URL);

    const [checkout] = callsTo(calls, 'POST', apiPath('/api/invoices/inv-e2e/checkout'));
    expect(checkout.body.successUrl).toMatch(/\/sessions\/pub-open\?payment=success$/);
    expect(checkout.body.cancelUrl).toMatch(/\/sessions\/pub-open\?payment=cancel$/);
  });

  test('pc-session-enrollment-22 · Retour Stripe ?payment=success, paiement confirmé', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      if (!sessionStorage.getItem('e2e_stripe')) {
        sessionStorage.setItem('stripe_return_invoiceId', 'inv-e2e');
        sessionStorage.setItem('e2e_stripe', '1');
      }
    });
    await openEnrollment(page, {
      loggedIn: true,
      url: `${PAGE_URL}?payment=success`,
      routes: [[apiPath('/api/invoices/inv-e2e/verify-payment'), json({ status: 'paid' })]],
    });

    await expect(
      page.getByText('Votre paiement a été confirmé. Votre inscription est validée !')
    ).toBeVisible();
    await expect(page.getByText('Inscription confirmée !')).toBeVisible();
    await expect(page.getByText('Paiement confirmé !')).toBeVisible();
  });

  test('pc-session-enrollment-22 · Retour Stripe ?payment=success, paiement pas encore confirmé', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      if (!sessionStorage.getItem('e2e_stripe')) {
        sessionStorage.setItem('stripe_return_invoiceId', 'inv-e2e');
        sessionStorage.setItem('e2e_stripe', '1');
      }
    });
    await openEnrollment(page, {
      loggedIn: true,
      url: `${PAGE_URL}?payment=success`,
      routes: [[apiPath('/api/invoices/inv-e2e/verify-payment'), json({ status: 'unpaid' })]],
    });

    await expect(page.getByText('Traitement en cours...')).toBeVisible();
    // 5 vérifications espacées de 2 s
    await expect(page.getByText('Paiement en cours de confirmation')).toBeVisible({
      timeout: 20_000,
    });
  });

  test('pc-session-enrollment-23 · Retour Stripe ?payment=cancel', async ({ page }) => {
    await openEnrollment(page, { loggedIn: true, url: `${PAGE_URL}?payment=cancel` });

    await expect(page.getByText('Le paiement a été annulé.', { exact: false })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Erreur' })).toBeVisible();
    await expect(
      page.getByText('Paiement annulé. Vous pouvez réessayer depuis votre espace.')
    ).toBeVisible();
  });

  test('pc-session-enrollment-24 · Échec de création de la session Stripe', async ({ page }) => {
    await openEnrollment(page, {
      routes: [
        [
          apiPath('/api/invoices/inv-e2e/checkout'),
          json({ detail: 'Invalid API Key provided' }, 500),
        ],
      ],
    });
    await goToRecap(page);

    await page.getByRole('button', { name: 'Payer maintenant' }).click();
    await expect(page.getByRole('heading', { name: 'Erreur' })).toBeVisible();
    await expect(
      page.getByText(
        'Inscription enregistrée, mais le paiement a échoué. Vous pouvez réessayer plus tard.'
      )
    ).toBeVisible();
  });

  test('pc-session-enrollment-25 · Email déjà utilisé et mauvais mot de passe', async ({
    page,
  }) => {
    const { calls } = await openEnrollment(page, {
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
        [apiPath('/api/auth/login'), json({ code: 401, message: 'Invalid credentials.' }, 401)],
      ],
    });
    await goToRecap(page);

    await page.getByRole('button', { name: 'Payer plus tard' }).click();
    await expect(
      page.getByText(
        'Un compte existe déjà avec cet email. Connectez-vous pour poursuivre votre inscription.'
      )
    ).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Récapitulatif' })).toBeVisible();
    expect(callsTo(calls, 'POST', apiPath(`/api/sessions/${SESSION_ID}/enroll`))).toHaveLength(0);
  });

  test('pc-session-enrollment-26 · « Voir mes inscriptions » → /dashboard/mes-inscriptions', async ({
    page,
  }) => {
    await openEnrollment(page);
    await goToRecap(page);
    await page.getByRole('button', { name: 'Payer plus tard' }).click();

    await page.getByRole('link', { name: 'Voir mes inscriptions' }).click();
    await expect(page).toHaveURL(route('/dashboard/mes-inscriptions'), { timeout: 60_000 });
  });

  test('pc-session-enrollment-27 · Pas de double soumission pendant l’envoi', async ({ page }) => {
    let release;
    const gate = new Promise((resolve) => {
      release = resolve;
    });
    const { calls } = await openEnrollment(page, {
      routes: [
        [
          apiPath('/api/auth/register'),
          async (r) => {
            await gate;
            return r.fulfill(json({ id: 'new-user' }, 201));
          },
        ],
      ],
    });
    await goToRecap(page);

    const payLater = page.getByRole('button', { name: 'Payer plus tard' });
    await payLater.click();

    // Pendant le traitement : boutons masqués ou désactivés
    for (const name of ['Retour', 'Payer plus tard', 'Payer maintenant']) {
      const button = page.getByRole('button', { name, exact: true });
      if (await button.count()) await expect(button).toBeDisabled();
    }
    await expect(page.getByText('Traitement en cours...')).toBeVisible();

    release();
    await expect(page.getByText('Inscription enregistrée', { exact: true })).toBeVisible();
    expect(callsTo(calls, 'POST', apiPath('/api/auth/register'))).toHaveLength(1);
    expect(callsTo(calls, 'POST', apiPath(`/api/sessions/${SESSION_ID}/enroll`))).toHaveLength(1);
  });
});
