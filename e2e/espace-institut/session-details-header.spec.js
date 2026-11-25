// Écran QA « Détail de session – en-tête, cycle de vie et Informations » (ig-session-details)
// /dashboard/espace-institut/sessions/[id]

import { test, expect } from '@playwright/test';

import { json } from '../support/api-mock';
import {
  iso,
  inDays,
  shortDate,
  escapeRegExp,
  typedDateTime,
  shortDateTime,
} from '../support/dates';
import {
  apiError,
  SESSION_ID,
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

const SESSIONS_URL = '/dashboard/espace-institut/sessions';
const route = (path) => new RegExp(`${path.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}/?$`);

async function openDetail(page, options = {}) {
  const backend = await mockSessionBackend(page, options);
  await page.goto(DETAIL_URL);
  await expect(page.getByRole('heading', { name: 'Détail de la session' })).toBeVisible(
    FIRST_RENDER
  );
  return backend;
}

const transitionButton = (page, name) => page.getByRole('button', { name, exact: true });
const dialog = (page) => page.getByRole('dialog');
const toast = (page, text) => page.locator('[data-sonner-toast]', { hasText: text });

// ----------------------------------------------------------------------

test.describe('Détail de session — chargement', () => {
  test('ig-session-details-01 · Chargement puis affichage', async ({ page }) => {
    let release;
    const gate = new Promise((resolve) => {
      release = resolve;
    });
    await mockSessionBackend(page, {
      sessionHandler: async (r, request, { state }) => {
        await gate;
        return r.fulfill(json(state.session));
      },
    });

    await page.goto(DETAIL_URL);
    await expect(page.getByRole('progressbar').first()).toBeVisible();
    release();
    await expect(page.getByRole('heading', { name: 'Détail de la session' })).toBeVisible(
      FIRST_RENDER
    );
  });

  test('ig-session-details-01 · Erreur de chargement puis « Réessayer »', async ({ page }) => {
    let calls = 0;
    await mockSessionBackend(page, {
      sessionHandler: (r, request, { state }) => {
        calls += 1;
        return r.fulfill(
          calls === 1 ? apiError(500, 'Erreur serveur simulée') : json(state.session)
        );
      },
    });

    await page.goto(DETAIL_URL);
    await expect(page.getByText('Chargement impossible')).toBeVisible();
    await page.getByRole('button', { name: 'Réessayer' }).click();
    await expect(page.getByRole('heading', { name: 'Détail de la session' })).toBeVisible(
      FIRST_RENDER
    );
  });

  test('ig-session-details-01 · Session inexistante', async ({ page }) => {
    await mockSessionBackend(page, { session: null });
    await page.goto(DETAIL_URL);
    await expect(page.getByText(/introuvable/i).first()).toBeVisible();
    await expect(page.getByRole('button', { name: 'Réessayer' })).toHaveCount(0);
  });
});

// ----------------------------------------------------------------------

test.describe('Détail de session — en-tête', () => {
  test('ig-session-details-02 · Titre et fil d’Ariane', async ({ page }) => {
    await openDetail(page);

    const breadcrumbs = page.locator('.MuiBreadcrumbs-root');
    await expect(breadcrumbs).toContainText('Tableau de bord');
    await expect(breadcrumbs).toContainText('Institut E2E');
    await expect(breadcrumbs.getByRole('link', { name: 'Sessions' })).toHaveAttribute(
      'href',
      route(SESSIONS_URL)
    );
    await expect(breadcrumbs).toContainText('TCF Canada');
  });

  for (const role of ['institute_admin', 'institute_staff', 'institute_teacher']) {
    test(`ig-session-details-03 · « Résultats » mène à la saisie (${role})`, async ({ page }) => {
      await openDetail(page, { role });
      await page.getByRole('link', { name: 'Résultats' }).click();
      await expect(page).toHaveURL(route(RESULTS_URL));
    });
  }

  test('ig-session-details-04 · « Supprimer le brouillon » ouvre la confirmation (Brouillon, admin)', async ({
    page,
  }) => {
    await openDetail(page, { session: makeDetailSession({ status: 'DRAFT', enrollments: [] }) });

    await page.getByRole('button', { name: 'Supprimer le brouillon' }).click();
    await expect(dialog(page)).toContainText('Supprimer ce brouillon ?');
    await expect(dialog(page)).toContainText('irréversible');
  });

  test('ig-session-details-04 · « Supprimer le brouillon » visible pour le personnel, absent hors Brouillon', async ({
    page,
  }) => {
    await openDetail(page, {
      role: 'institute_staff',
      session: makeDetailSession({ status: 'DRAFT', enrollments: [] }),
    });
    await expect(page.getByRole('button', { name: 'Supprimer le brouillon' })).toBeVisible();
  });

  test('ig-session-details-04 · « Supprimer le brouillon » absent sur une session ouverte', async ({
    page,
  }) => {
    await openDetail(page);
    await expect(page.getByRole('button', { name: 'Supprimer le brouillon' })).toHaveCount(0);
  });

  test('ig-session-details-05 · Confirmer la suppression du brouillon', async ({ page }) => {
    const backend = await openDetail(page, {
      session: makeDetailSession({ status: 'DRAFT', enrollments: [] }),
    });

    await page.getByRole('button', { name: 'Supprimer le brouillon' }).click();
    await dialog(page).getByRole('button', { name: 'Supprimer le brouillon' }).click();

    await expect(toast(page, 'Brouillon supprimé')).toBeVisible();
    await expect(page).toHaveURL(route(SESSIONS_URL));
    expect(backend.find('DELETE', new RegExp(`/api/sessions/${SESSION_ID}$`))).toBeTruthy();
  });

  for (const status of ['DRAFT', 'OPEN']) {
    test(`ig-session-details-06 · « Modifier » visible et mène à l’édition (${status})`, async ({
      page,
    }) => {
      await openDetail(page, { session: makeDetailSession({ status }) });
      await page.getByRole('link', { name: 'Modifier' }).click();
      await expect(page).toHaveURL(route(`${DETAIL_URL}/edit`));
    });
  }

  for (const status of ['LOCKED', 'VALIDATED', 'CANCELLED']) {
    test(`ig-session-details-06 · « Modifier » absent (${status})`, async ({ page }) => {
      await openDetail(page, { session: makeDetailSession({ status }) });
      await expect(page.getByRole('link', { name: 'Modifier' })).toHaveCount(0);
    });
  }
});

// ----------------------------------------------------------------------

test.describe('Détail de session — cycle de vie', () => {
  const STEPS = ['Brouillon', 'Ouverte', 'Verrouillée', 'Validée'];

  for (const [index, status] of ['DRAFT', 'OPEN', 'LOCKED', 'VALIDATED'].entries()) {
    test(`ig-session-details-07 · Stepper : étape courante ${status}`, async ({ page }) => {
      await openDetail(page, { session: makeDetailSession({ status }) });

      const labels = page.locator('.MuiStepLabel-label');
      await expect(labels).toHaveText(STEPS);
      await expect(labels.nth(index)).toHaveClass(/Mui-active/);
      for (let i = 0; i < index; i += 1) {
        await expect(labels.nth(i)).toHaveClass(/Mui-completed/);
      }
    });
  }

  test('ig-session-details-07 · Session annulée : alerte « Annulée » à la place du stepper', async ({
    page,
  }) => {
    await openDetail(page, { session: makeDetailSession({ status: 'CANCELLED' }) });
    await expect(page.getByRole('alert').filter({ hasText: 'Annulée' })).toBeVisible();
    await expect(page.locator('.MuiStepper-root')).toHaveCount(0);
  });

  test('ig-session-details-08 · Aide « Comprendre les statuts »', async ({ page }) => {
    await openDetail(page);
    await page.getByText('Comprendre les statuts').hover();
    const tooltip = page.getByRole('tooltip');
    await expect(tooltip).toContainText('Verrouillée : inscriptions closes');
    await expect(tooltip).toContainText('Validée : session confirmée');
    await expect(page.getByText('Verrouillée automatiquement')).toHaveCount(0);
  });

  test('ig-session-details-08 · Mention du verrouillage automatique', async ({ page }) => {
    await openDetail(page, { session: makeDetailSession({ status: 'LOCKED', autoLocked: true }) });
    await expect(
      page.getByText("Verrouillée automatiquement (date limite d'inscription dépassée)")
    ).toBeVisible();
  });

  const TRANSITIONS = {
    DRAFT: ['Ouverte', 'Annulée'],
    OPEN: ['Verrouillée', 'Annulée'],
    LOCKED: ['Validée', 'Déverrouiller les inscriptions', 'Annulée'],
    VALIDATED: [],
    CANCELLED: ['Brouillon'],
  };

  for (const [status, buttons] of Object.entries(TRANSITIONS)) {
    test(`ig-session-details-09 · Boutons de transition en ${status} (admin)`, async ({ page }) => {
      await openDetail(page, { session: makeDetailSession({ status }) });
      const transitions = page.locator('.MuiCard-root').first().getByRole('button');
      await expect(transitions).toHaveText(buttons);
    });
  }

  test('ig-session-details-09 · Boutons de transition visibles pour le personnel', async ({
    page,
  }) => {
    await openDetail(page, { role: 'institute_staff' });
    await expect(transitionButton(page, 'Verrouillée')).toBeVisible();
    await expect(transitionButton(page, 'Annulée')).toBeVisible();
  });

  test('ig-session-details-09 · Enseignant : aucune transition, ni Modifier ni Supprimer', async ({
    page,
  }) => {
    for (const status of ['DRAFT', 'OPEN', 'LOCKED', 'CANCELLED']) {
      await mockSessionBackend(page, {
        role: 'institute_teacher',
        session: makeDetailSession({ status }),
      });
      await page.goto(DETAIL_URL);
      await expect(page.getByRole('heading', { name: 'Détail de la session' })).toBeVisible(
        FIRST_RENDER
      );
      await expect(page.locator('.MuiCard-root').first().getByRole('button')).toHaveCount(0);
      await expect(page.getByRole('link', { name: 'Modifier' })).toHaveCount(0);
      await expect(page.getByRole('button', { name: 'Supprimer le brouillon' })).toHaveCount(0);
      await page.unrouteAll({ behavior: 'ignoreErrors' });
    }
  });

  test('ig-session-details-10 · Ouvrir avec des épreuves obligatoires non planifiées', async ({
    page,
  }) => {
    const backend = await openDetail(page, {
      session: makeDetailSession({
        status: 'DRAFT',
        scheduledExams: [makeScheduledExam('co')],
        enrollments: [],
      }),
    });

    await transitionButton(page, 'Ouverte').click();
    await expect(
      toast(
        page,
        "Toutes les épreuves obligatoires doivent être planifiées avant d'ouvrir les inscriptions."
      )
    ).toBeVisible();
    await expect(dialog(page)).toHaveCount(0);
    expect(backend.find('PATCH', /\/transition$/)).toBeUndefined();
  });

  test('ig-session-details-11 · Brouillon → Ouverte (épreuves planifiées)', async ({ page }) => {
    const backend = await openDetail(page, {
      session: makeDetailSession({ status: 'DRAFT', enrollments: [] }),
    });

    await transitionButton(page, 'Ouverte').click();
    await expect(dialog(page)).toContainText('Ouvrir les inscriptions ?');
    await dialog(page).getByRole('button', { name: 'Ouvrir les inscriptions' }).click();

    await expect(toast(page, 'Statut mis à jour')).toBeVisible();
    expect(backend.find('PATCH', /\/transition$/).body).toEqual({ transition: 'open' });
    await expect(page.locator('.MuiStepLabel-label').nth(1)).toHaveClass(/Mui-active/);
    await expect(transitionButton(page, 'Verrouillée')).toBeVisible();
  });

  test('ig-session-details-12 · Institut en attente / suspendu : refus de l’API à l’ouverture', async ({
    page,
  }) => {
    await openDetail(page, {
      session: makeDetailSession({ status: 'DRAFT', enrollments: [] }),
      overrides: [
        [
          /\/transition$/,
          (r) => r.fulfill(apiError(422, "L'institut doit être validé pour ouvrir une session.")),
          'PATCH',
        ],
      ],
    });

    await transitionButton(page, 'Ouverte').click();
    await dialog(page).getByRole('button', { name: 'Ouvrir les inscriptions' }).click();

    await expect(toast(page, "L'institut doit être validé pour ouvrir une session.")).toBeVisible();
    await expect(page.locator('.MuiStepLabel-label').nth(0)).toHaveClass(/Mui-active/);
  });

  test('ig-session-details-13 · Ouverte → Verrouillée', async ({ page }) => {
    const backend = await openDetail(page);

    await transitionButton(page, 'Verrouillée').click();
    await expect(dialog(page)).toContainText('Clôturer les inscriptions ?');
    await expect(dialog(page)).toContainText('La session compte actuellement 2 inscrit(s)');
    await dialog(page).getByRole('button', { name: 'Clôturer les inscriptions' }).click();

    await expect(toast(page, 'Statut mis à jour')).toBeVisible();
    expect(backend.find('PATCH', /\/transition$/).body).toEqual({ transition: 'lock' });
    await expect(page.locator('.MuiStepLabel-label').nth(2)).toHaveClass(/Mui-active/);
  });

  test('ig-session-details-14 · Verrouillée → Ouverte : date limite obligatoire, future et avant le début', async ({
    page,
  }) => {
    const backend = await openDetail(page, { session: makeDetailSession({ status: 'LOCKED' }) });

    await transitionButton(page, 'Déverrouiller les inscriptions').click();
    await expect(dialog(page)).toContainText('Rouvrir les inscriptions ?');
    const confirm = dialog(page).getByRole('button', { name: 'Rouvrir les inscriptions' });
    await expect(confirm).toBeDisabled();

    const field = dialog(page).getByRole('group', { name: "Nouvelle date limite d'inscription" });

    // Après le début de la session (J+20 09:00) : refusé
    const afterStart = inDays(26, 10, 0);
    const beforeStart = inDays(16, 18, 0);
    await field.click();
    await page.keyboard.type(typedDateTime(afterStart));
    await expect(confirm).toBeDisabled();

    // Dans le futur et avant le début : accepté
    await field.locator('[role="spinbutton"]').first().click();
    await page.keyboard.type(typedDateTime(beforeStart));
    await expect(confirm).toBeEnabled();
    await confirm.click();

    await expect(toast(page, 'Statut mis à jour')).toBeVisible();
    const body = backend.find('PATCH', /\/transition$/).body;
    expect(body.transition).toBe('reopen_from_locked');
    expect(new Date(body.limitDateSubscribe).toISOString()).toBe(iso(beforeStart));
  });

  test('ig-session-details-15 · Verrouillée → Validée', async ({ page }) => {
    const backend = await openDetail(page, { session: makeDetailSession({ status: 'LOCKED' }) });

    await transitionButton(page, 'Validée').click();
    await expect(dialog(page)).toContainText('Valider la session ?');
    await expect(dialog(page)).toContainText('Étape définitive');
    await dialog(page).getByRole('button', { name: 'Valider définitivement' }).click();

    await expect(toast(page, 'Statut mis à jour')).toBeVisible();
    expect(backend.find('PATCH', /\/transition$/).body).toEqual({ transition: 'validate' });
    await expect(page.locator('.MuiStepLabel-label').nth(3)).toHaveClass(/Mui-active/);
    await expect(page.locator('.MuiCard-root').first().getByRole('button')).toHaveCount(0);
  });

  test('ig-session-details-16 · Annulée → Brouillon', async ({ page }) => {
    const backend = await openDetail(page, { session: makeDetailSession({ status: 'CANCELLED' }) });

    await transitionButton(page, 'Brouillon').click();
    await expect(dialog(page)).toContainText('Repasser la session en brouillon ?');
    await dialog(page).getByRole('button', { name: 'Repasser en brouillon' }).click();

    await expect(toast(page, 'Statut mis à jour')).toBeVisible();
    expect(backend.find('PATCH', /\/transition$/).body).toEqual({ transition: 'reopen' });
    await expect(page.locator('.MuiStepLabel-label').nth(0)).toHaveClass(/Mui-active/);
  });

  for (const [status, transition] of [
    ['DRAFT', 'cancel_from_draft'],
    ['OPEN', 'cancel_from_open'],
    ['LOCKED', 'cancel_from_locked'],
  ]) {
    test(`ig-session-details-17 · Annulation depuis ${status} : aperçu de l’impact`, async ({
      page,
    }) => {
      let release;
      const gate = new Promise((resolve) => {
        release = resolve;
      });
      const backend = await openDetail(page, {
        session: makeDetailSession({ status }),
        overrides: [
          [
            /\/cancel-preview$/,
            async (r) => {
              await gate;
              return r.fulfill(
                json({
                  enrollmentCount: 2,
                  paidEnrollmentCount: 1,
                  refundTotal: 120,
                  invoicesToCancel: 1,
                })
              );
            },
            'GET',
          ],
        ],
      });

      await transitionButton(page, 'Annulée').click();
      await expect(dialog(page)).toContainText('Annuler la session ?');
      await expect(dialog(page)).toContainText("Calcul de l'impact de l'annulation…");
      const confirm = dialog(page).getByRole('button', { name: "Confirmer l'annulation" });
      await expect(confirm).toBeDisabled();

      release();
      await expect(dialog(page)).toContainText(
        /2 inscrit\(s\), 1 paiement\(s\) seront remboursés via Stripe \(total 120[,.]00\s?€\), 1 facture\(s\) annulée\(s\)\./
      );
      await expect(confirm).toBeEnabled();
      await confirm.click();
      await expect(toast(page, 'Statut mis à jour')).toBeVisible();
      expect(backend.find('PATCH', /\/transition$/).body).toEqual({ transition });
    });
  }

  test('ig-session-details-18 · Aperçu d’annulation indisponible', async ({ page }) => {
    const backend = await openDetail(page, {
      overrides: [
        [/\/cancel-preview$/, (r) => r.fulfill(apiError(500, 'Stripe indisponible')), 'GET'],
      ],
    });

    await transitionButton(page, 'Annulée').click();
    await expect(dialog(page)).toContainText(
      "Impossible de calculer l'impact de l'annulation. Les remboursements seront tout de même tentés."
    );
    await dialog(page).getByRole('button', { name: "Confirmer l'annulation" }).click();
    await expect(toast(page, 'Statut mis à jour')).toBeVisible();
    expect(backend.find('PATCH', /\/transition$/).body).toEqual({ transition: 'cancel_from_open' });
  });

  test('ig-session-details-19 · Annulation avec remboursements en échec', async ({ page }) => {
    await openDetail(page, {
      overrides: [
        [
          /\/transition$/,
          (r, request, { state }) => {
            state.session.status = 'CANCELLED';
            return r.fulfill(
              json({ ...state.session, refundErrors: [{ paymentId: 'p1' }, { paymentId: 'p2' }] })
            );
          },
          'PATCH',
        ],
      ],
    });

    await transitionButton(page, 'Annulée').click();
    await dialog(page).getByRole('button', { name: "Confirmer l'annulation" }).click();

    await expect(toast(page, 'Statut mis à jour')).toBeVisible();
    await expect(
      toast(page, 'Session annulée, mais 2 remboursement(s) Stripe ont échoué')
    ).toBeVisible();
    await expect(page.getByRole('alert').filter({ hasText: 'Annulée' })).toBeVisible();
  });

  test('ig-session-details-20 · Fermer un dialogue de transition sans confirmer', async ({
    page,
  }) => {
    const backend = await openDetail(page);

    await transitionButton(page, 'Verrouillée').click();
    await dialog(page).getByRole('button', { name: 'Annuler' }).click();
    await expect(dialog(page)).toHaveCount(0);

    await transitionButton(page, 'Annulée').click();
    await expect(dialog(page)).toContainText('Annuler la session ?');
    await page.keyboard.press('Escape');
    await expect(dialog(page)).toHaveCount(0);

    expect(backend.find('PATCH', /\/transition$/)).toBeUndefined();
    await expect(page.locator('.MuiStepLabel-label').nth(1)).toHaveClass(/Mui-active/);
  });
});

// ----------------------------------------------------------------------

test.describe('Détail de session — onglets et informations', () => {
  test('ig-session-details-21 · Onglets', async ({ page }) => {
    await openDetail(page);

    await expect(page.getByRole('tab', { name: 'Informations' })).toHaveAttribute(
      'aria-selected',
      'true'
    );
    await expect(page.getByText('Limite inscription')).toBeVisible();

    await page.getByRole('tab', { name: 'Inscrits (2)' }).click();
    await expect(page.getByPlaceholder('Rechercher un candidat...')).toBeVisible();

    await page.getByRole('tab', { name: 'Épreuves planifiées' }).click();
    await expect(page.getByText('2 / 2 obligatoire(s) planifiée(s)')).toBeVisible();

    await page.getByRole('tab', { name: 'Documents' }).click();
    await expect(page.getByText('Règles de disponibilité')).toBeVisible();
  });

  test('ig-session-details-22 · Onglet Informations (places limitées)', async ({ page }) => {
    await openDetail(page);
    const info = page.locator('.MuiCard-root').nth(1);

    await expect(info).toContainText('TestTCF Canada');
    await expect(info).toContainText('NiveauB2');
    await expect(info).toContainText(`Date début${shortDateTime(SESSION_DATES.start)}`);
    await expect(info).toContainText(`Date fin${shortDateTime(SESSION_DATES.end)}`);
    await expect(info).toContainText(
      new RegExp(`Limite inscription${escapeRegExp(shortDate(SESSION_DATES.limitDateSubscribe))}`)
    );
    await expect(info).toContainText('Places2 / 20');
  });

  test('ig-session-details-22 · Onglet Informations (sans limite de places ni date limite)', async ({
    page,
  }) => {
    await openDetail(page, {
      session: makeDetailSession({
        placesAvailable: null,
        limitDateSubscribe: null,
        enrollments: [makeEnrollment()],
      }),
    });
    const info = page.locator('.MuiCard-root').nth(1);
    await expect(info).toContainText('Limite inscription—');
    await expect(info).toContainText('Places1 inscrit(s)');
  });
});
