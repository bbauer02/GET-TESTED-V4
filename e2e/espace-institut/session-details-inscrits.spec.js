// Écran QA « Détail de session – onglet Inscrits » (ig-session-inscrits)
// /dashboard/espace-institut/sessions/[id], onglet « Inscrits », tiroir « Fiche candidat » et dialogues.

import { test, expect } from '@playwright/test';

import { json } from '../support/api-mock';
import { iso, inDays, shortDate, escapeRegExp, shortDateTime } from '../support/dates';
import {
  apiError,
  DETAIL_URL,
  OTHER_ASSESSMENT,
  makeEnrollment,
  makeListedSession,
  SESSION_DATES,
  makeDetailSession,
  mockSessionBackend,
} from '../support/factories-session-details';

const EXAM_START = escapeRegExp(shortDateTime(SESSION_DATES.examStart));
const SESSION_START = escapeRegExp(shortDateTime(SESSION_DATES.start));
const SESSION_DAY = escapeRegExp(shortDate(SESSION_DATES.start));

// Premier affichage lent sur le serveur de dev (compilation à la demande)
test.describe.configure({ timeout: 120_000 });
const FIRST_RENDER = { timeout: 45_000 };

const route = (path) => new RegExp(`${path.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}/?$`);
const dialog = (page) => page.getByRole('dialog');
const drawer = (page) => page.locator('.MuiDrawer-paper');
const toast = (page, text) => page.locator('[data-sonner-toast]', { hasText: text });
const rows = (page) => page.locator('tbody tr');
const row = (page, name) => rows(page).filter({ hasText: name });
const menuButton = (r) => r.locator('td').last().getByRole('button').nth(1);
const menuItem = (page, name) => page.getByRole('menuitem', { name });

async function openEnrolled(page, options = {}) {
  const backend = await mockSessionBackend(page, options);
  await page.goto(DETAIL_URL);
  await expect(page.getByRole('heading', { name: 'Détail de la session' })).toBeVisible(
    FIRST_RENDER
  );
  await page.getByRole('tab', { name: /^Inscrits/ }).click();
  return backend;
}

async function openMenu(page, name, item) {
  await menuButton(row(page, name)).click();
  if (item) await menuItem(page, item).click();
}

const enrollmentIdOf = (backend, firstname) =>
  backend.state.session.enrollments.find((e) => e.user.firstname === firstname).id;

/** Session avec une autre session ouverte du même test (cible de transfert). */
const withTransferTargets = {
  otherSessions: [
    makeListedSession({ id: 's-target', placesAvailable: 10, enrollmentsCount: 5 }),
    makeListedSession({ id: 's-draft', status: 'DRAFT' }),
    makeListedSession({ id: 's-other-test', assessment: OTHER_ASSESSMENT }),
  ],
};

// ----------------------------------------------------------------------

test.describe('Inscrits — liste', () => {
  test('ig-session-inscrits-01 · En-tête de carte', async ({ page }) => {
    await openEnrolled(page);
    const header = page.locator('.MuiCardHeader-root');
    await expect(header).toContainText('Inscrits');
    await expect(header).toContainText('2 inscription(s)');
  });

  test('ig-session-inscrits-02 · Recherche par nom, prénom, email, n° de dossier', async ({
    page,
  }) => {
    const backend = await openEnrolled(page);
    const search = page.getByPlaceholder('Rechercher un candidat...');
    const alice = backend.state.session.enrollments[0];

    const cases = [
      ['martin', 'Alice Martin'],
      ['DURAND bruno', 'Bruno Durand'],
      ['alice martin', 'Alice Martin'],
      ['bruno.durand@candidat.test', 'Bruno Durand'],
      [alice.referenceNumber, 'Alice Martin'],
    ];
    for (const [query, expected] of cases) {
      await search.fill(query);
      await expect(rows(page)).toHaveCount(1);
      await expect(rows(page).first()).toContainText(expected);
    }

    await search.fill('zzzz');
    await expect(page.getByText('Aucun résultat')).toBeVisible();
    await expect(page.locator('tbody')).toHaveCount(0);
  });

  test('ig-session-inscrits-03 · Aucun inscrit', async ({ page }) => {
    await openEnrolled(page, { session: makeDetailSession({ enrollments: [] }) });
    await expect(page.getByText('Aucun inscrit')).toBeVisible();
    await expect(page.getByPlaceholder('Rechercher un candidat...')).toHaveCount(0);
  });

  test('ig-session-inscrits-04 · Ligne inscrit', async ({ page }) => {
    const enrollments = [
      makeEnrollment({
        firstname: 'Alice',
        lastname: 'Martin',
        information: 'Tiers-temps accordé',
        exams: [
          { key: 'co', finalScore: 30, status: 'PASSED' },
          { key: 'ce', finalScore: 12, status: 'FAILED' },
        ],
      }),
      makeEnrollment({ firstname: 'Bruno', lastname: 'Durand', invoiceStatus: 'ISSUED' }),
      makeEnrollment({ firstname: 'Chloé', lastname: 'Petit', invoiceStatus: 'DRAFT' }),
      makeEnrollment({ firstname: 'David', lastname: 'Roux', invoiceStatus: 'CANCELLED' }),
      makeEnrollment({ firstname: 'Emma', lastname: 'Blanc', invoiceStatus: null }),
    ];
    await openEnrolled(page, { session: makeDetailSession({ enrollments }) });

    const alice = row(page, 'Alice Martin');
    await expect(alice.locator('.MuiAvatar-root')).toHaveText('A');
    await expect(alice.getByLabel('Tiers-temps accordé')).toBeVisible();
    await expect(alice).toContainText(
      `${enrollments[0].referenceNumber}·alice.martin@candidat.test`
    );
    await expect(alice.locator('td').nth(1)).toHaveText(/^02 oct\.? 2026$/i);
    await expect(alice.getByLabel('Payée')).toBeVisible();
    await expect(alice.locator('td').nth(3)).toHaveText('30/3912/39');
    await expect(alice.getByLabel('Compréhension orale — coeff. 1')).toBeVisible();

    await expect(row(page, 'Bruno Durand').getByLabel('En attente de paiement')).toBeVisible();
    await expect(row(page, 'Bruno Durand').locator('td').nth(3)).toHaveText('Non évalué');
    await expect(row(page, 'Bruno Durand').getByLabel('Tiers-temps accordé')).toHaveCount(0);
    await expect(row(page, 'Chloé Petit').getByLabel('Brouillon')).toBeVisible();
    await expect(row(page, 'David Roux').getByLabel('Annulée')).toBeVisible();
    await expect(row(page, 'Emma Blanc').getByLabel('Aucune facture')).toBeVisible();
  });

  for (const role of ['institute_admin', 'institute_teacher']) {
    test(`ig-session-inscrits-05 · Icône œil « Fiche candidat » (${role})`, async ({ page }) => {
      await openEnrolled(page, { role });
      await row(page, 'Alice Martin').getByRole('button', { name: 'Fiche candidat' }).click();

      await expect(drawer(page)).toContainText('Fiche candidat');
      await expect(drawer(page)).toContainText('Alice Martin');
      const actions = drawer(page).getByRole('button', { name: 'Transférer' });
      await expect(actions).toHaveCount(role === 'institute_teacher' ? 0 : 1);
    });
  }

  test('ig-session-inscrits-06 · Menu « ⋮ » visible pour admin et personnel', async ({ page }) => {
    await openEnrolled(page, { role: 'institute_staff' });
    await openMenu(page, 'Alice Martin');
    await expect(page.getByRole('menuitem')).toHaveText([
      'Fiche candidat',
      'Commentaire',
      'SMS',
      'Transférer',
      "Supprimer l'inscription",
    ]);
  });

  test('ig-session-inscrits-06 · Menu « ⋮ » absent pour l’enseignant', async ({ page }) => {
    await openEnrolled(page, { role: 'institute_teacher' });
    await expect(row(page, 'Alice Martin').locator('td').last().getByRole('button')).toHaveCount(1);
  });

  test('ig-session-inscrits-06 · Menu « ⋮ » absent sur une session annulée', async ({ page }) => {
    await openEnrolled(page, { session: makeDetailSession({ status: 'CANCELLED' }) });
    await expect(row(page, 'Alice Martin').locator('td').last().getByRole('button')).toHaveCount(1);
  });

  test('ig-session-inscrits-07 · Menu > « Fiche candidat »', async ({ page }) => {
    await openEnrolled(page);
    await openMenu(page, 'Bruno Durand', 'Fiche candidat');
    await expect(drawer(page)).toContainText('Bruno Durand');
  });
});

// ----------------------------------------------------------------------

test.describe('Inscrits — commentaire', () => {
  test('ig-session-inscrits-08 · Menu > « Commentaire » : modifier et enregistrer', async ({
    page,
  }) => {
    const backend = await openEnrolled(page);
    await openMenu(page, 'Alice Martin', 'Commentaire');

    await expect(dialog(page)).toContainText("Commentaire sur l'inscription — Alice Martin");
    const field = dialog(page).getByRole('textbox');
    await expect(field).toHaveValue('Tiers-temps accordé');

    await field.fill('Tiers-temps et salle au rez-de-chaussée');
    await dialog(page).getByRole('button', { name: 'Enregistrer' }).click();

    await expect(toast(page, 'Commentaire enregistré')).toBeVisible();
    await expect(dialog(page)).toHaveCount(0);
    const request = backend.find(
      'PATCH',
      new RegExp(`/api/enrollment-sessions/${enrollmentIdOf(backend, 'Alice')}$`)
    );
    expect(request.body).toEqual({ information: 'Tiers-temps et salle au rez-de-chaussée' });
    await expect(
      row(page, 'Alice Martin').getByLabel('Tiers-temps et salle au rez-de-chaussée')
    ).toBeVisible();
  });

  test('ig-session-inscrits-08 · Commentaire ajouté : icône bulle affichée ; « Annuler » ferme', async ({
    page,
  }) => {
    const backend = await openEnrolled(page);

    await openMenu(page, 'Bruno Durand', 'Commentaire');
    await expect(dialog(page).getByRole('textbox')).toHaveValue('');
    await dialog(page).getByRole('button', { name: 'Annuler' }).click();
    await expect(dialog(page)).toHaveCount(0);
    expect(backend.find('PATCH', /enrollment-sessions/)).toBeUndefined();

    await openMenu(page, 'Bruno Durand', 'Commentaire');
    await dialog(page).getByRole('textbox').fill('Malvoyant');
    await dialog(page).getByRole('button', { name: 'Enregistrer' }).click();
    await expect(row(page, 'Bruno Durand').getByLabel('Malvoyant')).toBeVisible();
  });
});

// ----------------------------------------------------------------------

test.describe('Inscrits — SMS et WhatsApp', () => {
  test('ig-session-inscrits-09 · « SMS » désactivé sans numéro', async ({ page }) => {
    await openEnrolled(page);
    await openMenu(page, 'Bruno Durand');

    const sms = menuItem(page, 'SMS');
    await expect(sms).toHaveAttribute('aria-disabled', 'true');
    await sms.locator('..').hover();
    await expect(page.getByRole('tooltip')).toHaveText('Aucun numéro de téléphone renseigné');
  });

  test('ig-session-inscrits-10 · Dialogue « Envoyer un SMS » (numéro vérifié)', async ({
    page,
  }) => {
    await openEnrolled(page);
    await openMenu(page, 'Alice Martin', 'SMS');

    await expect(dialog(page)).toContainText('Envoyer un SMS');
    await expect(dialog(page)).toContainText('Alice Martin · +33612345678');
    await expect(dialog(page)).toContainText('Numéro vérifié');
  });

  test('ig-session-inscrits-10 · Dialogue « Envoyer un SMS » (numéro non vérifié)', async ({
    page,
  }) => {
    await openEnrolled(page, {
      session: makeDetailSession({ enrollments: [makeEnrollment({ phoneVerifiedAt: null })] }),
    });
    await openMenu(page, 'Alice Martin', 'SMS');
    await expect(dialog(page)).toContainText('Numéro non vérifié');
  });

  test('ig-session-inscrits-11 · Modèles rapides', async ({ page }) => {
    await openEnrolled(page);
    await openMenu(page, 'Alice Martin', 'SMS');
    const message = dialog(page).getByRole('textbox', { name: 'Message' });

    await dialog(page).getByRole('button', { name: "Rappel d'épreuve" }).click();
    await expect(message).toHaveValue(
      new RegExp(
        `^Rappel : votre épreuve Compréhension orale a lieu le ${EXAM_START}\\. Merci de vous présenter`,
        'i'
      )
    );

    await dialog(page).getByRole('button', { name: 'Paiement en attente' }).click();
    await expect(message).toHaveValue(
      new RegExp(`^Votre paiement est en attente pour la session TCF Canada du ${SESSION_DAY}\\. `, 'i')
    );
  });

  test('ig-session-inscrits-12 · Compteur et limite de 480 caractères', async ({ page }) => {
    await openEnrolled(page);
    await openMenu(page, 'Alice Martin', 'SMS');
    const message = dialog(page).getByRole('textbox', { name: 'Message' });
    const send = dialog(page).getByRole('button', { name: 'Envoyer' });

    await message.fill('Bonjour');
    await expect(dialog(page)).toContainText('7 / 480 caractères');
    await expect(send).toBeEnabled();

    await message.fill('x'.repeat(481));
    await expect(dialog(page)).toContainText('Le message dépasse 480 caractères.');
    await expect(send).toBeDisabled();
  });

  test('ig-session-inscrits-13 · « Envoyer »', async ({ page }) => {
    const backend = await openEnrolled(page);
    await openMenu(page, 'Alice Martin', 'SMS');
    const send = dialog(page).getByRole('button', { name: 'Envoyer' });

    await expect(send).toBeDisabled();
    await dialog(page).getByRole('textbox', { name: 'Message' }).fill('  Rendez-vous à 9 h  ');
    await send.click();

    await expect(toast(page, 'SMS envoyé')).toBeVisible();
    await expect(dialog(page)).toHaveCount(0);
    const request = backend.find(
      'POST',
      new RegExp(`/api/enrollment-sessions/${enrollmentIdOf(backend, 'Alice')}/send-sms$`)
    );
    expect(request.body).toEqual({ message: 'Rendez-vous à 9 h' });
  });

  test('ig-session-inscrits-14 · « WhatsApp » : désactivé sans message, lien pré-rempli', async ({
    page,
  }) => {
    await openEnrolled(page);
    await openMenu(page, 'Alice Martin', 'SMS');
    const whatsapp = dialog(page)
      .getByRole('link', { name: 'WhatsApp' })
      .or(dialog(page).getByRole('button', { name: 'WhatsApp' }));

    await expect(whatsapp).toHaveAttribute('aria-disabled', 'true');
    await dialog(page).getByRole('textbox', { name: 'Message' }).fill('Bonjour Alice');
    await expect(whatsapp).not.toHaveAttribute('aria-disabled', 'true');
    await expect(whatsapp).toHaveAttribute(
      'href',
      'https://wa.me/33612345678?text=Bonjour%20Alice'
    );
    await expect(whatsapp).toHaveAttribute('target', '_blank');
  });
});

// ----------------------------------------------------------------------

test.describe('Inscrits — transfert', () => {
  test('ig-session-inscrits-15 · Dialogue de transfert : sessions ouvertes du même test', async ({
    page,
  }) => {
    await openEnrolled(page, withTransferTargets);
    await openMenu(page, 'Alice Martin', 'Transférer');

    await expect(dialog(page)).toContainText('Transférer vers une autre session');
    await dialog(page).getByRole('combobox', { name: 'Session cible' }).click();
    const options = page.getByRole('option');
    await expect(options).toHaveCount(1);
    await expect(options.first()).toContainText('TCF Canada · B2');
    await expect(options.first()).toContainText('5 place(s) restante(s)');
    await page.keyboard.press('Escape');

    await expect(dialog(page)).toContainText("Épreuves de l'inscrit");
    await expect(dialog(page)).toContainText('Compréhension orale');
    await expect(dialog(page)).toContainText('Compréhension écrite');
  });

  test('ig-session-inscrits-16 · Transfert : aucune session cible', async ({ page }) => {
    await openEnrolled(page);
    await openMenu(page, 'Alice Martin', 'Transférer');

    await expect(dialog(page).getByRole('alert')).toHaveText(
      'Aucune autre session ouverte pour ce test.'
    );
    await expect(dialog(page).getByRole('button', { name: 'Transférer' })).toBeDisabled();
  });

  test('ig-session-inscrits-17 · Transférer vers une session', async ({ page }) => {
    const backend = await openEnrolled(page, withTransferTargets);
    const enrollmentId = enrollmentIdOf(backend, 'Alice');
    await openMenu(page, 'Alice Martin', 'Transférer');

    await dialog(page).getByRole('combobox', { name: 'Session cible' }).click();
    await page.getByRole('option').first().click();
    await dialog(page).getByRole('button', { name: 'Transférer' }).click();

    await expect(toast(page, 'Inscription transférée')).toBeVisible();
    expect(backend.find('POST', new RegExp(`/${enrollmentId}/transfer$`)).body).toEqual({
      targetSessionId: 's-target',
    });
    await expect(row(page, 'Alice Martin')).toHaveCount(0);
    await expect(page.getByRole('tab', { name: 'Inscrits (1)' })).toBeVisible();
  });

  test('ig-session-inscrits-17 · Transfert refusé par l’API : alerte dans le dialogue', async ({
    page,
  }) => {
    await openEnrolled(page, {
      ...withTransferTargets,
      overrides: [
        [
          /\/transfer$/,
          (r) => r.fulfill(apiError(422, "La session cible n'a pas planifié les mêmes épreuves.")),
          'POST',
        ],
      ],
    });
    await openMenu(page, 'Alice Martin', 'Transférer');
    await dialog(page).getByRole('combobox', { name: 'Session cible' }).click();
    await page.getByRole('option').first().click();
    await dialog(page).getByRole('button', { name: 'Transférer' }).click();

    await expect(dialog(page).getByRole('alert')).toHaveText(
      "La session cible n'a pas planifié les mêmes épreuves."
    );
    await expect(row(page, 'Alice Martin')).toHaveCount(1);
  });
});

// ----------------------------------------------------------------------

test.describe('Inscrits — suppression', () => {
  for (const [label, session] of [
    ['session verrouillée', makeDetailSession({ status: 'LOCKED' })],
    ['date limite passée', makeDetailSession({ limitDateSubscribe: iso(inDays(-30, 23, 59)) })],
  ]) {
    test(`ig-session-inscrits-18 · « Supprimer l'inscription » désactivé hors période (${label})`, async ({
      page,
    }) => {
      await openEnrolled(page, { session });
      await openMenu(page, 'Alice Martin');

      const item = menuItem(page, "Supprimer l'inscription");
      await expect(item).toHaveAttribute('aria-disabled', 'true');
      await item.locator('..').hover();
      await expect(page.getByRole('tooltip')).toHaveText(
        "Possible uniquement pendant la période d'inscription (session ouverte, avant la date limite)."
      );
    });
  }

  test('ig-session-inscrits-19 · Aperçu : candidat ayant payé', async ({ page }) => {
    await openEnrolled(page);
    await openMenu(page, 'Alice Martin', "Supprimer l'inscription");

    await expect(dialog(page)).toContainText('Supprimer cette inscription ?');
    await expect(dialog(page)).toContainText(
      "L'inscription de Alice Martin sera supprimée de la session."
    );
    await expect(dialog(page)).toContainText(
      /Ce candidat a payé 120[,.]00\s?€ : un remboursement Stripe sera effectué et un avoir généré\./
    );
  });

  test('ig-session-inscrits-19 · Aperçu : aucun paiement', async ({ page }) => {
    await openEnrolled(page, {
      overrides: [
        [/\/refund-preview$/, (r) => r.fulfill(json({ paidAmount: 0, paymentCount: 0 })), 'GET'],
      ],
    });
    await openMenu(page, 'Alice Martin', "Supprimer l'inscription");
    await expect(dialog(page)).toContainText('Aucun paiement enregistré pour cette inscription.');
  });

  test('ig-session-inscrits-19 · Aperçu indisponible', async ({ page }) => {
    await openEnrolled(page, {
      overrides: [
        [/\/refund-preview$/, (r) => r.fulfill(apiError(500, 'Stripe indisponible')), 'GET'],
      ],
    });
    await openMenu(page, 'Alice Martin', "Supprimer l'inscription");
    await expect(dialog(page)).toContainText(
      'Impossible de vérifier les paiements. Pensez à contrôler manuellement le remboursement.'
    );
  });

  test('ig-session-inscrits-20 · Confirmer la suppression', async ({ page }) => {
    const backend = await openEnrolled(page);
    const enrollmentId = enrollmentIdOf(backend, 'Alice');
    await openMenu(page, 'Alice Martin', "Supprimer l'inscription");
    await dialog(page).getByRole('button', { name: 'Supprimer' }).click();

    await expect(toast(page, 'Inscription supprimée')).toBeVisible();
    expect(
      backend.find('DELETE', new RegExp(`/api/enrollment-sessions/${enrollmentId}$`))
    ).toBeTruthy();
    await expect(row(page, 'Alice Martin')).toHaveCount(0);
    await expect(page.getByRole('tab', { name: 'Inscrits (1)' })).toBeVisible();
  });
});

// ----------------------------------------------------------------------

test.describe('Inscrits — tiroir « Fiche candidat »', () => {
  test('ig-session-inscrits-21 · Contenu du tiroir', async ({ page }) => {
    const backend = await openEnrolled(page);
    const alice = backend.state.session.enrollments[0];
    await row(page, 'Alice Martin').getByRole('button', { name: 'Fiche candidat' }).click();

    const d = drawer(page);
    await expect(d).toContainText(`N° Dossier${alice.referenceNumber}`);
    await expect(d).toContainText(`N° Candidat${alice.user.candidateNumber}`);
    await expect(d).toContainText('Téléphone+33612345678');
    await expect(d.getByLabel('Numéro vérifié')).toBeVisible();
    await expect(d).toContainText(/Inscrit le02 oct\.? 2026/i);
    await expect(d).toContainText('TestTCF Canada');
    await expect(d).toContainText(new RegExp(`Session${SESSION_START}`, 'i'));
    await expect(d.getByRole('textbox')).toHaveValue('Tiers-temps accordé');
    await expect(d).toContainText(alice.invoices[0].invoiceNumber);
    await expect(d).toContainText(/120[,.]00\s?€/);
    await expect(d).toContainText('Payée');
    await expect(d).toContainText(
      new RegExp(`Compréhension orale.*${EXAM_START} • 35 min • Coeff\\. 1`, 'i')
    );

    await d.locator('button').first().click();
    await expect(drawer(page)).toHaveCount(0);
  });

  test('ig-session-inscrits-21 · Inscription annulée : alerte d’historique', async ({ page }) => {
    await openEnrolled(page, {
      session: makeDetailSession({ enrollments: [makeEnrollment({ status: 'CANCELLED' })] }),
    });
    await row(page, 'Alice Martin').getByRole('button', { name: 'Fiche candidat' }).click();

    await expect(drawer(page).getByRole('alert')).toContainText(
      'Inscription annulée : elle est conservée pour l’historique'
    );
    await expect(drawer(page).getByRole('button', { name: 'Transférer' })).toHaveCount(0);
  });

  test('ig-session-inscrits-22 · Actions du tiroir : SMS ouvre le même dialogue', async ({
    page,
  }) => {
    await openEnrolled(page, { role: 'institute_staff' });
    await row(page, 'Alice Martin').getByRole('button', { name: 'Fiche candidat' }).click();

    const d = drawer(page);
    await expect(d.getByRole('button', { name: 'SMS' })).toBeEnabled();
    await expect(d.getByRole('link', { name: 'WhatsApp' })).toHaveAttribute(
      'href',
      'https://wa.me/33612345678'
    );
    await d.getByRole('button', { name: 'SMS' }).click();
    await expect(dialog(page).filter({ hasText: 'Envoyer un SMS' })).toBeVisible();
  });

  test('ig-session-inscrits-22 · Actions du tiroir : le transfert ferme le tiroir', async ({
    page,
  }) => {
    const backend = await openEnrolled(page, withTransferTargets);
    await row(page, 'Alice Martin').getByRole('button', { name: 'Fiche candidat' }).click();

    await drawer(page).getByRole('button', { name: 'Transférer' }).click();
    const transfer = dialog(page).filter({ hasText: 'Transférer vers une autre session' });
    await transfer.getByRole('combobox', { name: 'Session cible' }).click();
    await page.getByRole('option').first().click();
    await transfer.getByRole('button', { name: 'Transférer' }).click();

    await expect(toast(page, 'Inscription transférée')).toBeVisible();
    await expect(drawer(page)).toHaveCount(0);
    expect(backend.find('POST', /\/transfer$/)).toBeTruthy();
  });

  test('ig-session-inscrits-22 · Actions du tiroir : la suppression ferme le tiroir', async ({
    page,
  }) => {
    const backend = await openEnrolled(page);
    await row(page, 'Alice Martin').getByRole('button', { name: 'Fiche candidat' }).click();

    await drawer(page).getByRole('button', { name: "Supprimer l'inscription" }).click();
    const confirm = dialog(page).filter({ hasText: 'Supprimer cette inscription ?' });
    await confirm.getByRole('button', { name: 'Supprimer' }).click();

    await expect(toast(page, 'Inscription supprimée')).toBeVisible();
    await expect(drawer(page)).toHaveCount(0);
    expect(backend.find('DELETE', /\/api\/enrollment-sessions\//)).toBeTruthy();
  });

  for (const [label, session] of [
    ['session verrouillée', makeDetailSession({ status: 'LOCKED' })],
    ['date limite passée', makeDetailSession({ limitDateSubscribe: iso(inDays(-30, 23, 59)) })],
  ]) {
    test(`ig-session-inscrits-23 · Tiroir : « Supprimer l'inscription » désactivé hors période (${label})`, async ({
      page,
    }) => {
      const backend = await openEnrolled(page, { session });
      await row(page, 'Alice Martin').getByRole('button', { name: 'Fiche candidat' }).click();

      // Même règle que le menu de la ligne (et que l'API) : pas de confirmation vouée à l'échec
      const button = drawer(page).getByRole('button', { name: "Supprimer l'inscription" });
      await expect(button).toBeDisabled();
      await button.locator('..').hover();
      await expect(page.getByRole('tooltip')).toHaveText(
        "Possible uniquement pendant la période d'inscription (session ouverte, avant la date limite)."
      );
      expect(backend.find('DELETE', /\/api\/enrollment-sessions\//)).toBeUndefined();
    });
  }

  test('ig-session-inscrits-23 · Tiroir : suppression refusée par l’API (message affiché)', async ({
    page,
  }) => {
    await openEnrolled(page, {
      overrides: [
        [
          /^\/api\/enrollment-sessions\/[^/]+$/,
          (r) =>
            r.fulfill(
              apiError(422, "Désinscription impossible en dehors de la période d'inscription.")
            ),
          'DELETE',
        ],
      ],
    });
    await row(page, 'Alice Martin').getByRole('button', { name: 'Fiche candidat' }).click();

    await drawer(page).getByRole('button', { name: "Supprimer l'inscription" }).click();
    await dialog(page)
      .filter({ hasText: 'Supprimer cette inscription ?' })
      .getByRole('button', { name: 'Supprimer' })
      .click();

    await expect(
      toast(page, "Désinscription impossible en dehors de la période d'inscription.")
    ).toBeVisible();
    await expect(row(page, 'Alice Martin')).toHaveCount(1);
  });

  test('ig-session-inscrits-24 · Tiroir : commentaire éditable', async ({ page }) => {
    const backend = await openEnrolled(page);
    await row(page, 'Alice Martin').getByRole('button', { name: 'Fiche candidat' }).click();

    const save = drawer(page).getByRole('button', { name: 'Enregistrer' });
    await expect(save).toBeDisabled();
    await drawer(page).getByRole('textbox').fill('Tiers-temps (justificatif reçu)');
    await expect(save).toBeEnabled();
    await save.click();

    await expect(toast(page, 'Commentaire enregistré')).toBeVisible();
    expect(backend.find('PATCH', /\/api\/enrollment-sessions\/[^/]+$/).body).toEqual({
      information: 'Tiers-temps (justificatif reçu)',
    });
  });

  test('ig-session-inscrits-25 · Tiroir enseignant : commentaire en lecture seule', async ({
    page,
  }) => {
    await openEnrolled(page, { role: 'institute_teacher' });

    await row(page, 'Alice Martin').getByRole('button', { name: 'Fiche candidat' }).click();
    const d = drawer(page);
    await expect(d).toContainText('Tiers-temps accordé');
    await expect(d.getByRole('textbox')).toHaveCount(0);
    await expect(d.getByRole('button', { name: 'Enregistrer' })).toHaveCount(0);
    await expect(d.getByRole('button', { name: 'SMS' })).toHaveCount(0);
    await d.locator('button').first().click();

    // Sans commentaire : section masquée
    await row(page, 'Bruno Durand').getByRole('button', { name: 'Fiche candidat' }).click();
    await expect(drawer(page)).toContainText('Bruno Durand');
    await expect(drawer(page).getByText('Commentaire', { exact: true })).toHaveCount(0);
  });

  test('ig-session-inscrits-26 · Tiroir : clic sur une facture (admin)', async ({ page }) => {
    const backend = await openEnrolled(page);
    const invoice = backend.state.session.enrollments[0].invoices[0];
    await row(page, 'Alice Martin').getByRole('button', { name: 'Fiche candidat' }).click();

    await drawer(page)
      .getByRole('link', { name: new RegExp(invoice.invoiceNumber) })
      .click();
    await expect(page).toHaveURL(route(`/dashboard/espace-institut/invoices/${invoice.id}`));
  });

  test('ig-session-inscrits-26 · Tiroir : pas de lien facture menant à « Accès refusé » (personnel)', async ({
    page,
  }) => {
    const backend = await openEnrolled(page, { role: 'institute_staff' });
    const invoice = backend.state.session.enrollments[0].invoices[0];
    await row(page, 'Alice Martin').getByRole('button', { name: 'Fiche candidat' }).click();
    await expect(drawer(page)).toContainText(invoice.invoiceNumber);

    // Les factures sont réservées à l'administrateur : le personnel ne doit pas être envoyé vers « Accès refusé »
    const link = drawer(page).getByRole('link', { name: new RegExp(invoice.invoiceNumber) });
    if (await link.count()) {
      await link.click();
      await expect(page).toHaveURL(route(`/dashboard/espace-institut/invoices/${invoice.id}`));
      const denied = await page
        .getByText('Accès refusé')
        .waitFor({ timeout: 20_000 })
        .then(() => true)
        .catch(() => false);
      expect(denied, 'le lien facture du tiroir mène le personnel vers « Accès refusé »').toBe(
        false
      );
    }
  });
});
