// Écran QA « Saisie des résultats de session » (ig-session-results)
// /dashboard/espace-institut/sessions/[id]/results

import { test, expect } from '@playwright/test';

import { json } from '../support/api-mock';
import { shortDate } from '../support/dates';
import {
  USERS,
  apiError,
  DETAIL_URL,
  RESULTS_URL,
  makeEnrollment,
  makeDetailSession,
  SESSION_DATES,
  makeScheduledExam,
  mockSessionBackend,
} from '../support/factories-session-details';

// Premier affichage lent sur le serveur de dev (compilation à la demande)
test.describe.configure({ timeout: 120_000 });
const FIRST_RENDER = { timeout: 45_000 };

const route = (path) => new RegExp(`${path.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}/?$`);
const toast = (page, text) => page.locator('[data-sonner-toast]', { hasText: text });
const saveButton = (page) => page.getByRole('button', { name: 'Enregistrer' });
const gridRow = (page, name) => page.locator('tbody tr').filter({ hasText: name });
// Colonnes : 0 = candidat, puis une colonne par épreuve planifiée affichée
const cell = (page, name, column) => gridRow(page, name).locator('td').nth(column);
const scoreInput = (page, name, column) => cell(page, name, column).getByRole('spinbutton');
const statusSelect = (page, name, column) => cell(page, name, column).getByRole('combobox');

const lockedSession = (overrides = {}) => makeDetailSession({ status: 'LOCKED', ...overrides });

async function openResults(page, options = {}) {
  const backend = await mockSessionBackend(page, { session: lockedSession(), ...options });
  await page.goto(RESULTS_URL);
  await expect(page.getByRole('heading', { name: 'Saisie des résultats' })).toBeVisible(
    FIRST_RENDER
  );
  return backend;
}

const eeId = (backend, firstname, key) =>
  backend.state.session.enrollments
    .find((e) => e.user.firstname === firstname)
    .enrollmentExams.find((ee) => ee.scheduledExam.id === `se-${key}`).id;

// ----------------------------------------------------------------------

test.describe('Résultats — affichage', () => {
  test('ig-session-results-01 · Chargement', async ({ page }) => {
    let release;
    const gate = new Promise((resolve) => {
      release = resolve;
    });
    await mockSessionBackend(page, {
      session: lockedSession(),
      sessionHandler: async (r, request, { state }) => {
        await gate;
        return r.fulfill(json(state.session));
      },
    });

    await page.goto(RESULTS_URL);
    await expect(page.getByRole('progressbar').first()).toBeVisible(FIRST_RENDER);
    release();
    await expect(page.getByRole('heading', { name: 'Saisie des résultats' })).toBeVisible(
      FIRST_RENDER
    );
  });

  test('ig-session-results-01 · Session introuvable', async ({ page }) => {
    await mockSessionBackend(page, { session: null });
    await page.goto(RESULTS_URL);
    await expect(page.getByRole('heading', { name: 'Session introuvable' })).toBeVisible(
      FIRST_RENDER
    );
  });

  test('ig-session-results-02 · Titre et fil d’Ariane', async ({ page }) => {
    await openResults(page);
    const breadcrumbs = page.locator('.MuiBreadcrumbs-root');
    await expect(breadcrumbs.getByRole('link', { name: 'Sessions' })).toHaveAttribute(
      'href',
      route('/dashboard/espace-institut/sessions')
    );
    await breadcrumbs.getByRole('link', { name: 'TCF Canada' }).click();
    await expect(page).toHaveURL(route(DETAIL_URL));
  });

  test('ig-session-results-03 · Enseignant : le lien « Tableau de bord » ne mène pas à « Accès refusé »', async ({
    page,
  }) => {
    await openResults(page, { role: 'institute_teacher' });
    await page
      .locator('.MuiBreadcrumbs-root')
      .getByRole('link', { name: 'Tableau de bord' })
      .click();
    await page.waitForURL((url) => !url.pathname.includes('/results'));

    const denied = await page
      .getByText('Accès refusé')
      .waitFor({ timeout: 20_000 })
      .then(() => true)
      .catch(() => false);
    expect(denied, 'le fil d’Ariane mène l’enseignant vers « Accès refusé »').toBe(false);
  });

  test('ig-session-results-04 · Bandeau récapitulatif', async ({ page }) => {
    await openResults(page);
    const banner = page.locator('.MuiCard-root').first();
    await expect(banner).toContainText('TCF Canada');
    await expect(banner).toContainText('B2');
    await expect(banner).toContainText(shortDate(SESSION_DATES.start));
    await expect(banner).toContainText('2 candidat(s)');
    await expect(banner).toContainText('Verrouillée');
  });

  test('ig-session-results-04 · Bandeau : session validée', async ({ page }) => {
    await openResults(page, { session: lockedSession({ status: 'VALIDATED' }) });
    await expect(page.locator('.MuiCard-root').first()).toContainText('Validée');
  });

  for (const status of ['DRAFT', 'OPEN']) {
    test(`ig-session-results-05 · Session ${status} : saisie désactivée`, async ({ page }) => {
      await openResults(page, { session: makeDetailSession({ status }) });

      await expect(
        page.getByText(
          'La saisie des résultats sera possible une fois les inscriptions clôturées (session verrouillée).'
        )
      ).toBeVisible();
      await expect(scoreInput(page, 'Alice Martin', 1)).toBeDisabled();
      await expect(statusSelect(page, 'Alice Martin', 1)).toHaveAttribute('aria-disabled', 'true');
      await expect(saveButton(page)).toBeDisabled();
    });
  }

  test('ig-session-results-06 · Grille de notes', async ({ page }) => {
    await openResults(page, {
      session: lockedSession({
        scheduledExams: [makeScheduledExam('co'), makeScheduledExam('ce'), makeScheduledExam('eo')],
        enrollments: [
          makeEnrollment({ firstname: 'Alice', lastname: 'Martin', exams: ['co', 'ce', 'eo'] }),
          makeEnrollment({ firstname: 'Bruno', lastname: 'Durand', exams: ['co'] }),
        ],
      }),
    });

    await expect(page.locator('thead th')).toHaveText([
      'Candidat',
      'Compréhension orale',
      'Compréhension écrite',
      'Expression oraleOpt.',
    ]);
    await page.locator('thead th').nth(1).getByText('Compréhension orale').hover();
    await expect(page.getByRole('tooltip')).toHaveText(/Compréhension orale \(\/39\) coeff\. 1/);

    await expect(scoreInput(page, 'Alice Martin', 3)).toBeVisible();
    await expect(cell(page, 'Bruno Durand', 2)).toHaveText('—');
    await expect(cell(page, 'Bruno Durand', 3)).toHaveText('—');
    await expect(gridRow(page, 'Bruno Durand')).toContainText('bruno.durand@candidat.test');
  });
});

// ----------------------------------------------------------------------

test.describe('Résultats — saisie', () => {
  test('ig-session-results-07 · Saisir un score', async ({ page }) => {
    await openResults(page);
    const input = scoreInput(page, 'Alice Martin', 1);

    await expect(input).toHaveAttribute('min', '0');
    await expect(input).toHaveAttribute('max', '39');
    await expect(saveButton(page)).toBeDisabled();
    await input.fill('31');
    await expect(saveButton(page)).toBeEnabled();
  });

  test('ig-session-results-08 · Changer le statut ; « Absent » vide et désactive le score', async ({
    page,
  }) => {
    const backend = await openResults(page, {
      session: lockedSession({
        enrollments: [
          makeEnrollment({ exams: [{ key: 'co', finalScore: 20, status: 'PASSED' }, 'ce'] }),
        ],
      }),
    });

    await expect(scoreInput(page, 'Alice Martin', 1)).toHaveValue('20');
    await statusSelect(page, 'Alice Martin', 1).click();
    await expect(page.getByRole('option')).toHaveText(['Inscrit', 'Réussi', 'Échoué', 'Absent']);
    await page.getByRole('option', { name: 'Absent' }).click();

    await expect(scoreInput(page, 'Alice Martin', 1)).toHaveValue('');
    await expect(scoreInput(page, 'Alice Martin', 1)).toBeDisabled();

    await saveButton(page).click();
    await expect(toast(page, 'Résultats enregistrés')).toBeVisible();
    expect(backend.find('PATCH', /\/score$/).body).toEqual({
      id: eeId(backend, 'Alice', 'co'),
      finalScore: null,
      status: 'ABSENT',
    });
  });

  test('ig-session-results-09 · « Enregistrer »', async ({ page }) => {
    const backend = await openResults(page);

    await expect(saveButton(page)).toBeDisabled();
    await scoreInput(page, 'Alice Martin', 1).fill('31');
    await saveButton(page).click();

    await expect(toast(page, 'Résultats enregistrés')).toBeVisible();
    const id = eeId(backend, 'Alice', 'co');
    const request = backend.find('PATCH', new RegExp(`/api/enrollment-exams/${id}/score$`));
    expect(request.body).toEqual({ id, finalScore: 31 });
    await expect(saveButton(page)).toBeDisabled();
    await expect(scoreInput(page, 'Alice Martin', 1)).toHaveValue('31');
  });

  test('ig-session-results-09 · « Enregistrer » possible sur une session validée', async ({
    page,
  }) => {
    await openResults(page, { session: lockedSession({ status: 'VALIDATED' }) });
    await scoreInput(page, 'Alice Martin', 1).fill('12');
    await expect(saveButton(page)).toBeEnabled();
  });

  test('ig-session-results-10 · Enregistrement partiel en échec', async ({ page }) => {
    let aliceCe;
    const backend = await openResults(page, {
      overrides: [
        [
          /^\/api\/enrollment-exams\/[^/]+\/score$/,
          (r, request, ctx) => {
            const id = new URL(request.url()).pathname.split('/')[3];
            aliceCe ??= ctx.state.session.enrollments[0].enrollmentExams[1].id;
            if (id === aliceCe)
              return r.fulfill(
                apiError(422, 'finalScore: Le score dépasse le nombre de questions.')
              );
            return r.fulfill(json({ id }));
          },
          'PATCH',
        ],
      ],
    });

    await scoreInput(page, 'Alice Martin', 1).fill('30');
    await scoreInput(page, 'Alice Martin', 2).fill('45');
    await saveButton(page).click();

    await expect(
      toast(
        page,
        '1 résultat(s) non enregistré(s) sur 2 : finalScore: Le score dépasse le nombre de questions.'
      )
    ).toBeVisible();
    await expect(scoreInput(page, 'Alice Martin', 2)).toHaveValue('45');
    await expect(saveButton(page)).toBeEnabled();
    expect(backend.requests.filter((r) => r.method === 'PATCH')).toHaveLength(2);
  });
});

// ----------------------------------------------------------------------

test.describe('Résultats — enseignant et états vides', () => {
  test('ig-session-results-11 · Enseignant : seulement ses épreuves', async ({ page }) => {
    await openResults(page, {
      role: 'institute_teacher',
      session: lockedSession({
        scheduledExams: [
          makeScheduledExam('co', { examinators: [USERS.me] }),
          makeScheduledExam('ce'),
        ],
      }),
    });

    await expect(
      page.getByText(
        'Vous voyez uniquement les épreuves auxquelles vous êtes assigné comme examinateur (1 / 2).'
      )
    ).toBeVisible();
    await expect(page.locator('thead th')).toHaveText(['Candidat', 'Compréhension orale']);
  });

  test('ig-session-results-12 · Enseignant non assigné', async ({ page }) => {
    await openResults(page, {
      role: 'institute_teacher',
      session: lockedSession({
        scheduledExams: [makeScheduledExam('co', { examinators: [USERS.teacher] })],
      }),
    });

    await expect(
      page.getByText("Vous n'êtes assigné comme examinateur à aucune épreuve de cette session.")
    ).toBeVisible();
    await expect(page.getByText('Aucune épreuve à afficher')).toBeVisible();
  });

  test('ig-session-results-13 · Aucun inscrit', async ({ page }) => {
    await openResults(page, { session: lockedSession({ enrollments: [] }) });
    await expect(page.getByText('Aucun inscrit')).toBeVisible();
    await expect(
      page.getByText("Il n'y a pas encore de candidat inscrit à cette session")
    ).toBeVisible();
  });
});
