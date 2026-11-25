// Écrans QA « Créer une session » (ig-session-new) et « Modifier une session » (ig-session-edit) :
// /dashboard/espace-institut/sessions/new et /dashboard/espace-institut/sessions/[id]/edit
// Chaque test porte l'identifiant de l'action correspondante dans l'inventaire QA.

import { test, expect } from '@playwright/test';

// Premier affichage lent (compilation Turbopack à froid du serveur de dev)
test.describe.configure({ timeout: 120_000 });

import { json, mockApi, collection, INSTITUTE_ID } from '../support/api-mock';
import { FORM_ASSESSMENTS, makeEditableSession } from '../support/factories-membres';

const SESSIONS_URL = '/dashboard/espace-institut/sessions';
const NEW_URL = `${SESSIONS_URL}/new`;
const editUrl = (id) => `${SESSIONS_URL}/${id}/edit`;

// L'appli ajoute un « / » final aux URL (trailingSlash)
const toast = (page, text) => page.locator('[data-sonner-toast]').filter({ hasText: text });

const route = (path) => new RegExp(`${path.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}/?$`);

/**
 * Simule les tests de l'institut, la création (POST) et la session à modifier (GET / PATCH).
 * `requests` enregistre les mutations reçues.
 */
function formRoutes({ session = null, createResponse, patchResponse, delaySession } = {}) {
  const requests = [];

  const record = (request) =>
    requests.push({
      method: request.method(),
      path: new URL(request.url()).pathname,
      body: request.postDataJSON(),
      contentType: request.headers()['content-type'],
    });

  const routes = [
    [new RegExp(`^/api/institutes/${INSTITUTE_ID}/assessments$`), collection(FORM_ASSESSMENTS)],
    [
      new RegExp(`^/api/institutes/${INSTITUTE_ID}/sessions$`),
      (r, request) => {
        if (request.method() !== 'POST') return r.fulfill(collection(session ? [session] : []));
        record(request);
        return r.fulfill(
          createResponse || json({ ...makeEditableSession(), id: 'e2e-session-new' }, 201)
        );
      },
    ],
    [
      /^\/api\/sessions\/[\w-]+$/,
      async (r, request) => {
        if (request.method() === 'PATCH') {
          record(request);
          return r.fulfill(patchResponse || json({ ...session, ...request.postDataJSON() }));
        }
        if (delaySession) await delaySession;
        return r.fulfill(session ? json(session) : json({ detail: 'Not Found' }, 404));
      },
    ],
  ];

  return { routes, requests };
}

async function openNew(page, { role = 'institute_admin', ...options } = {}) {
  const mocks = formRoutes(options);
  await mockApi(page, { role, routes: mocks.routes });
  await page.goto(NEW_URL);
  await expect(page.getByRole('heading', { name: 'Créer une session' })).toBeVisible({
    timeout: 60_000,
  });
  return mocks;
}

async function openEdit(page, session, { role = 'institute_admin', ...options } = {}) {
  const mocks = formRoutes({ session, ...options });
  await mockApi(page, { role, routes: mocks.routes });
  await page.goto(editUrl(session.id));
  await expect(page.getByRole('heading', { name: 'Modifier la session' })).toBeVisible({
    timeout: 60_000,
  });
  return mocks;
}

const dateField = (page, label) => page.getByRole('group', { name: label });

/** Saisit une date « JJ/MM/AAAA hh:mm » section par section dans un sélecteur MUI X. */
async function typeDate(page, label, value) {
  await dateField(page, label).getByRole('spinbutton', { name: 'Jour' }).click();
  await page.keyboard.type(value.replace(/\D/g, ''));
}

async function chooseAutocomplete(page, label, option) {
  await page.getByRole('combobox', { name: label }).click();
  await page.getByRole('option', { name: option, exact: true }).click();
}

const submitCreate = (page) => page.getByRole('button', { name: 'Créer la session' }).click();
const submitUpdate = (page) => page.getByRole('button', { name: 'Enregistrer' }).click();

async function fillValidSession(page, { places = '25' } = {}) {
  await chooseAutocomplete(page, 'Test', 'DELF Tout public');
  await chooseAutocomplete(page, 'Niveau', 'B1');
  await typeDate(page, 'Début de la session', '14/11/2030 09:00');
  await typeDate(page, 'Fin de la session', '14/11/2030 17:30');
  await typeDate(page, "Date limite d'inscription", '01/11/2030 12:00');
  await page.getByLabel('Places disponibles').fill(places);
}

// ----------------------------------------------------------------------

test.describe('Créer une session', () => {
  test('ig-session-new-01 · Fil d’Ariane et lien « Sessions »', async ({ page }) => {
    await openNew(page);
    await page.getByRole('main').getByRole('link', { name: 'Sessions', exact: true }).click();
    await expect(page).toHaveURL(route(SESSIONS_URL));
  });

  test('ig-session-new-02 · Remplir et soumettre « Créer la session »', async ({ page }) => {
    const mocks = await openNew(page);
    await fillValidSession(page);
    await submitCreate(page);

    await expect(toast(page, 'Session créée : planifiez maintenant ses épreuves.')).toBeVisible();
    await expect(page).toHaveURL(route(`${SESSIONS_URL}/e2e-session-new`));

    // Heures saisies en heure de Paris (UTC+1 en novembre)
    expect(mocks.requests).toEqual([
      expect.objectContaining({
        method: 'POST',
        path: `/api/institutes/${INSTITUTE_ID}/sessions`,
        body: {
          assessment: '/api/assessments/e2e-delf',
          level: '/api/levels/e2e-b1',
          start: '2030-11-14T08:00:00.000Z',
          end: '2030-11-14T16:30:00.000Z',
          limitDateSubscribe: '2030-11-01T11:00:00.000Z',
          placesAvailable: 25,
        },
      }),
    ]);
  });

  test('ig-session-new-03 · Sélection du Test ; « Niveau » seulement si le test a des niveaux', async ({
    page,
  }) => {
    await openNew(page);

    await page.getByRole('combobox', { name: 'Test' }).click();
    await expect(page.getByRole('option')).toHaveText(['DELF Tout public', 'TOEIC']);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('combobox', { name: 'Niveau' })).toHaveCount(0);

    await chooseAutocomplete(page, 'Test', 'DELF Tout public');
    await page.getByRole('combobox', { name: 'Niveau' }).click();
    await expect(page.getByRole('option')).toHaveText(['A2', 'B1']);
    await page.keyboard.press('Escape');

    await chooseAutocomplete(page, 'Test', 'TOEIC');
    await expect(page.getByRole('combobox', { name: 'Niveau' })).toHaveCount(0);
  });

  test('ig-session-new-04 · Test non renseigné', async ({ page }) => {
    const mocks = await openNew(page);
    await submitCreate(page);
    await expect(page.getByText('Le test est requis')).toBeVisible();
    expect(mocks.requests).toHaveLength(0);
  });

  test('ig-session-new-05 · Dates manquantes', async ({ page }) => {
    const mocks = await openNew(page);
    await chooseAutocomplete(page, 'Test', 'TOEIC');
    await submitCreate(page);

    await expect(page.getByText('La date de début est requise')).toBeVisible();
    await expect(page.getByText('La date de fin est requise')).toBeVisible();
    await expect(page.getByText("La date limite d'inscription est requise")).toBeVisible();
    expect(mocks.requests).toHaveLength(0);
  });

  test('ig-session-new-06 · Début : dates passées désactivées dans le sélecteur', async ({
    page,
  }) => {
    await openNew(page);
    await dateField(page, 'Début de la session')
      .getByRole('button', { name: 'Choisir la date' })
      .click();

    const today = new Date().getDate();
    const calendar = page.getByRole('grid');
    await expect(
      calendar.getByRole('gridcell', { name: String(today), exact: true })
    ).toBeEnabled();
    test.skip(today === 1, 'Aucun jour passé dans le mois courant');
    await expect(
      calendar.getByRole('gridcell', { name: String(today - 1), exact: true })
    ).toBeDisabled();
  });

  test('ig-session-new-07 · Fin avant le début', async ({ page }) => {
    const mocks = await openNew(page);
    await fillValidSession(page);

    await typeDate(page, 'Fin de la session', '13/11/2030 18:00');
    await submitCreate(page);
    await expect(page.getByText('La fin doit être postérieure au début')).toBeVisible();
    expect(mocks.requests).toHaveLength(0);
  });

  // Bug : ressaisir une date déjà remplie lui ajoute les secondes de l'heure courante
  // (09:00:xx), la fin « égale » au début passe donc la validation
  test('ig-session-new-07 · Fin égale au début', async ({ page }) => {
    const mocks = await openNew(page);
    await fillValidSession(page);

    await typeDate(page, 'Fin de la session', '14/11/2030 09:00');
    await submitCreate(page);
    await expect(page.getByText('La fin doit être postérieure au début')).toBeVisible();
    expect(mocks.requests).toHaveLength(0);
  });

  test('ig-session-new-08 · Date limite après le début', async ({ page }) => {
    const mocks = await openNew(page);
    await fillValidSession(page);

    await typeDate(page, "Date limite d'inscription", '15/11/2030 08:00');
    await submitCreate(page);
    await expect(
      page.getByText("La date limite d'inscription doit précéder le début de la session")
    ).toBeVisible();
    expect(mocks.requests).toHaveLength(0);
  });

  test('ig-session-new-09 · Places disponibles vides : acceptées et envoyées à null', async ({
    page,
  }) => {
    const mocks = await openNew(page);
    await expect(page.getByText('Laisser vide pour ne pas limiter.')).toBeVisible();

    await fillValidSession(page, { places: '' });
    await submitCreate(page);

    await expect(toast(page, 'Session créée : planifiez maintenant ses épreuves.')).toBeVisible();
    expect(mocks.requests[0].body.placesAvailable).toBeNull();
  });

  test('ig-session-new-10 · Erreur API : toast d’erreur, reste sur le formulaire', async ({
    page,
  }) => {
    await openNew(page, {
      createResponse: json(
        { title: 'Erreur', detail: "L'institut doit être validé pour créer une session." },
        422
      ),
    });
    await fillValidSession(page);
    await submitCreate(page);

    await expect(toast(page, "L'institut doit être validé pour créer une session.")).toBeVisible();
    await expect(page).toHaveURL(route(NEW_URL));
  });

  test('ig-session-new-11 · Accès refusé pour l’enseignant', async ({ page }) => {
    const mocks = formRoutes();
    await mockApi(page, { role: 'institute_teacher', routes: mocks.routes });
    await page.goto(NEW_URL);

    await expect(page.getByRole('heading', { name: 'Accès refusé' })).toBeVisible({
      timeout: 60_000,
    });
    await expect(page.getByRole('button', { name: 'Créer la session' })).toHaveCount(0);
  });
});

// ----------------------------------------------------------------------

test.describe('Modifier une session', () => {
  test('ig-session-edit-01 · Chargement puis formulaire pré-rempli', async ({ page }) => {
    let release;
    const gate = new Promise((resolve) => {
      release = resolve;
    });
    const session = makeEditableSession({ placesAvailable: 18 });
    const mocks = formRoutes({ session, delaySession: gate });
    await mockApi(page, { routes: mocks.routes });

    await page.goto(editUrl(session.id));
    await expect(page.getByRole('progressbar').first()).toBeVisible();
    await expect(page.getByRole('button', { name: 'Enregistrer' })).toHaveCount(0);

    release();
    await expect(page.getByRole('combobox', { name: 'Test' })).toHaveValue('DELF Tout public');
    await expect(page.getByRole('combobox', { name: 'Niveau' })).toHaveValue('B1');
    const start = dateField(page, 'Début de la session');
    await expect(start.getByRole('spinbutton', { name: 'Jour' })).toHaveText('14');
    await expect(start.getByRole('spinbutton', { name: 'Heures' })).toHaveText('09');
    await expect(page.getByLabel('Places disponibles')).toHaveValue('18');
  });

  test('ig-session-edit-02 · Champs Test et Niveau désactivés', async ({ page }) => {
    await openEdit(page, makeEditableSession());
    await expect(page.getByRole('combobox', { name: 'Test' })).toBeDisabled();
    await expect(page.getByRole('combobox', { name: 'Niveau' })).toBeDisabled();
  });

  test('ig-session-edit-03 · Modifier puis « Enregistrer »', async ({ page }) => {
    const session = makeEditableSession();
    const mocks = await openEdit(page, session);

    await page.getByLabel('Places disponibles').fill('30');
    await typeDate(page, 'Fin de la session', '14/11/2030 18:00');
    await submitUpdate(page);

    await expect(toast(page, 'Session modifiée')).toBeVisible();
    await expect(page).toHaveURL(route(`${SESSIONS_URL}/${session.id}`));

    expect(mocks.requests).toHaveLength(1);
    const [patch] = mocks.requests;
    // Comparaison à la minute : les secondes parasites sont couvertes par ig-session-edit-07
    const toMinute = (iso) => iso?.slice(0, 16);
    expect(patch).toMatchObject({
      method: 'PATCH',
      path: `/api/sessions/${session.id}`,
      body: {
        assessment: '/api/assessments/e2e-delf',
        level: '/api/levels/e2e-b1',
        start: '2030-11-14T08:00:00.000Z',
        limitDateSubscribe: '2030-11-01T11:00:00.000Z',
        placesAvailable: 30,
      },
    });
    expect(toMinute(patch.body.end)).toBe('2030-11-14T17:00');
    expect(patch.contentType).toContain('application/merge-patch+json');
  });

  test('ig-session-edit-04 · Session ouverte : bandeau d’information', async ({ page }) => {
    await openEdit(page, makeEditableSession({ status: 'OPEN' }));
    await expect(page.locator('.MuiAlert-root')).toContainText(
      "Session ouverte aux inscriptions : les dates de début et de fin sont figées et le nombre de places ne peut qu'augmenter."
    );
  });

  test('ig-session-edit-04 · Session brouillon : pas de bandeau', async ({ page }) => {
    await openEdit(page, makeEditableSession({ status: 'DRAFT' }));
    await expect(page.getByText('Session ouverte aux inscriptions')).toHaveCount(0);
  });

  test('ig-session-edit-05 · Session ouverte : Début et Fin désactivés', async ({ page }) => {
    await openEdit(page, makeEditableSession({ status: 'OPEN' }));

    for (const label of ['Début de la session', 'Fin de la session']) {
      await expect(
        dateField(page, label).getByRole('spinbutton', { name: 'Jour' })
      ).toHaveAttribute('aria-disabled', 'true');
      await expect(
        dateField(page, label).getByRole('button', { name: 'Choisir la date' })
      ).toBeDisabled();
    }
    await expect(
      dateField(page, "Date limite d'inscription").getByRole('button', { name: 'Choisir la date' })
    ).toBeEnabled();
  });

  test('ig-session-edit-06 · Session ouverte : diminuer les places', async ({ page }) => {
    const mocks = await openEdit(
      page,
      makeEditableSession({ status: 'OPEN', placesAvailable: 20 })
    );

    await page.getByLabel('Places disponibles').fill('10');
    await submitUpdate(page);

    await expect(
      page.getByText("Session ouverte : le nombre de places ne peut qu'augmenter (minimum 20)")
    ).toBeVisible();
    expect(mocks.requests).toHaveLength(0);
  });

  test('ig-session-edit-07 · Mêmes règles de dates qu’en création', async ({ page }) => {
    const mocks = await openEdit(page, makeEditableSession({ status: 'DRAFT' }));

    await typeDate(page, 'Fin de la session', '14/11/2030 08:00');
    await typeDate(page, "Date limite d'inscription", '20/11/2030 08:00');
    await submitUpdate(page);

    await expect(page.getByText('La fin doit être postérieure au début')).toBeVisible();
    await expect(
      page.getByText("La date limite d'inscription doit précéder le début de la session")
    ).toBeVisible();
    expect(mocks.requests).toHaveLength(0);
  });

  // Bug : ressaisir une date déjà remplie lui ajoute les secondes de l'heure courante
  test('ig-session-edit-07 · Fin égale au début refusée', async ({ page }) => {
    const mocks = await openEdit(page, makeEditableSession({ status: 'DRAFT' }));

    await typeDate(page, 'Fin de la session', '14/11/2030 09:00');
    await submitUpdate(page);

    await expect(page.getByText('La fin doit être postérieure au début')).toBeVisible();
    expect(mocks.requests).toHaveLength(0);
  });

  for (const status of ['LOCKED', 'VALIDATED', 'CANCELLED']) {
    test(`ig-session-edit-08 · URL directe d’une session ${status} : refus de l’API affiché`, async ({
      page,
    }) => {
      const session = makeEditableSession({ status });
      const mocks = await openEdit(page, session, {
        patchResponse: json(
          { title: 'Forbidden', detail: 'Cette session ne peut plus être modifiée.' },
          403
        ),
      });

      await page.getByLabel('Places disponibles').fill('25');
      await submitUpdate(page);

      await expect(toast(page, 'Cette session ne peut plus être modifiée.')).toBeVisible();
      await expect(page).toHaveURL(route(editUrl(session.id)));
      expect(mocks.requests).toHaveLength(1);
    });
  }

  test('ig-session-edit-09 · Accès refusé pour l’enseignant', async ({ page }) => {
    const session = makeEditableSession();
    const mocks = formRoutes({ session });
    await mockApi(page, { role: 'institute_teacher', routes: mocks.routes });
    await page.goto(editUrl(session.id));

    await expect(page.getByRole('heading', { name: 'Accès refusé' })).toBeVisible({
      timeout: 60_000,
    });
    await expect(page.getByRole('button', { name: 'Enregistrer' })).toHaveCount(0);
  });
});
