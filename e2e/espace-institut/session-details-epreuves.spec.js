// Écran QA « Détail de session – onglet Épreuves planifiées » (ig-session-epreuves)
// /dashboard/espace-institut/sessions/[id], onglet « Épreuves planifiées ».

import { test, expect } from '@playwright/test';

import {
  iso,
  inDays,
  sameMonth,
  slashDate,
  dayOfMonth,
  typedDateTime,
  shortDateTime,
} from '../support/dates';
import {
  EXAMS,
  USERS,
  apiError,
  SESSION_ID,
  DETAIL_URL,
  INSTITUTE_ADDRESS,
  makeEnrollment,
  makeDetailSession,
  SESSION_DATES,
  makeScheduledExam,
  mockSessionBackend,
} from '../support/factories-session-details';

// Nouvelle épreuve : premier jour de la session, 14:00
const NEW_EXAM_START = inDays(20, 14, 0);

// Premier affichage lent sur le serveur de dev (compilation à la demande)
test.describe.configure({ timeout: 120_000 });
const FIRST_RENDER = { timeout: 45_000 };

const route = (path) => new RegExp(`${path.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}/?$`);
const toast = (page, text) => page.locator('[data-sonner-toast]', { hasText: text });
const examDialog = (page) =>
  page
    .getByRole('dialog')
    .filter({ hasText: /Ajouter une épreuve|Modifier l'épreuve|Modifier les examinateurs/ });
const centerDialog = (page) =>
  page.getByRole('dialog').filter({ hasText: "Nouveau centre d'examen" });

const planningCard = (page) =>
  page
    .locator('.MuiCard-root')
    .filter({ hasText: /Épreuves à planifier|Épreuves optionnelles disponibles/ });
const scheduledCard = (page) =>
  page.locator('.MuiCard-root', {
    has: page.locator('.MuiCardHeader-title', { hasText: 'Épreuves planifiées' }),
  });
const scheduledItems = (page) => scheduledCard(page).locator('.MuiCardHeader-root + div > div');
const scheduledItem = (page, label) => scheduledItems(page).filter({ hasText: label });
const addButton = (page) =>
  scheduledCard(page).getByRole('button', { name: 'Ajouter une épreuve' });

/** Brouillon : CO planifiée, CE (obligatoire) et EO (option) restent à planifier. */
const partialDraft = (overrides = {}) =>
  makeDetailSession({
    status: 'DRAFT',
    scheduledExams: [makeScheduledExam('co')],
    enrollments: [],
    ...overrides,
  });

async function openExams(page, options = {}) {
  const backend = await mockSessionBackend(page, options);
  await page.goto(DETAIL_URL);
  await expect(page.getByRole('heading', { name: 'Détail de la session' })).toBeVisible(
    FIRST_RENDER
  );
  await page.getByRole('tab', { name: 'Épreuves planifiées' }).click();
  await expect(scheduledCard(page)).toBeVisible();
  return backend;
}

async function typeDate(page, groupName, digits) {
  const field = examDialog(page).getByRole('group', { name: groupName });
  await field.locator('[role="spinbutton"]').first().click();
  await page.keyboard.type(digits);
}

// ----------------------------------------------------------------------

test.describe('Épreuves — à planifier', () => {
  test('ig-session-epreuves-01 · Carte « Épreuves à planifier »', async ({ page }) => {
    await openExams(page, { session: partialDraft() });

    const card = planningCard(page);
    await expect(card).toContainText('Épreuves à planifier');
    await expect(
      card.locator('.MuiTypography-h6', { hasText: 'Épreuves à planifier' }).locator('..')
    ).toContainText('1');
    await expect(card).toContainText('Compréhension écrite');
    await expect(card).toContainText('60 min · Écrit · Obligatoire');
    await expect(card).not.toContainText('Compréhension orale');
  });

  for (const status of ['DRAFT', 'OPEN']) {
    test(`ig-session-epreuves-02 · Carte « Épreuves optionnelles disponibles » (${status})`, async ({
      page,
    }) => {
      await openExams(page, { session: partialDraft({ status }) });
      const card = planningCard(page);
      await expect(card).toContainText('Épreuves optionnelles disponibles');
      await expect(card).toContainText('Expression orale');
      await expect(card).toContainText('12 min · Oral · Optionnelle');
    });
  }

  test('ig-session-epreuves-02 · Pas d’options proposées hors Brouillon/Ouverte', async ({
    page,
  }) => {
    await openExams(page, { session: partialDraft({ status: 'LOCKED' }) });
    await expect(page.getByText('Épreuves optionnelles disponibles')).toHaveCount(0);
  });

  test('ig-session-epreuves-03 · « Planifier » ouvre le dialogue avec l’épreuve présélectionnée', async ({
    page,
  }) => {
    await openExams(page, { session: partialDraft() });

    await planningCard(page).getByRole('button', { name: 'Planifier' }).first().click();
    await expect(examDialog(page)).toContainText('Ajouter une épreuve');
    await expect(examDialog(page).getByRole('combobox', { name: 'Épreuve *' })).toHaveValue(
      'Compréhension écrite'
    );
  });

  test('ig-session-epreuves-03 · « Planifier » absent hors Brouillon/Ouverte', async ({ page }) => {
    await openExams(page, { session: partialDraft({ status: 'LOCKED' }) });
    await expect(planningCard(page)).toContainText('Compréhension écrite');
    await expect(page.getByRole('button', { name: 'Planifier' })).toHaveCount(0);
  });

  test('ig-session-epreuves-04 · « + » ouvre le dialogue vide, épreuves déjà planifiées exclues', async ({
    page,
  }) => {
    await openExams(page, { session: partialDraft() });

    await addButton(page).click();
    const examField = examDialog(page).getByRole('combobox', { name: 'Épreuve *' });
    await expect(examField).toHaveValue('');
    await examField.click();
    await expect(page.getByRole('option')).toHaveCount(2);
    await expect(page.getByRole('option').nth(0)).toContainText('Compréhension écrite');
    await expect(page.getByRole('option').nth(1)).toContainText('Expression orale');
  });

  test('ig-session-epreuves-04 · « + » absent hors Brouillon/Ouverte', async ({ page }) => {
    await openExams(page, { session: makeDetailSession({ status: 'LOCKED' }) });
    await expect(addButton(page)).toHaveCount(0);
  });

  test('ig-session-epreuves-05 · Sous-titre de la carte', async ({ page }) => {
    await openExams(page, { session: partialDraft() });
    await expect(scheduledCard(page)).toContainText('1 / 2 obligatoire(s) planifiée(s)');
  });

  test('ig-session-epreuves-05 · Sous-titre sans épreuve obligatoire', async ({ page }) => {
    await openExams(page, {
      session: makeDetailSession({ scheduledExams: [makeScheduledExam('eo')], enrollments: [] }),
      assessmentExams: [EXAMS.eo],
    });
    await expect(scheduledCard(page)).toContainText('1 épreuve(s)');
  });
});

// ----------------------------------------------------------------------

test.describe('Épreuves — ajout', () => {
  test('ig-session-epreuves-06 · Ajouter une épreuve (formulaire complet)', async ({ page }) => {
    const backend = await openExams(page, { session: partialDraft() });

    await planningCard(page).getByRole('button', { name: 'Planifier' }).first().click();
    await typeDate(page, 'Date et heure *', typedDateTime(NEW_EXAM_START));
    await examDialog(page).getByRole('textbox', { name: 'Salle' }).fill('B204');
    await examDialog(page).getByRole('combobox', { name: 'Examinateurs' }).click();
    await page.getByRole('option', { name: /Paul Prof/ }).click();
    await examDialog(page).getByRole('button', { name: 'Ajouter', exact: true }).click();

    await expect(toast(page, 'Épreuve ajoutée')).toBeVisible();
    const request = backend.find(
      'POST',
      new RegExp(`/api/sessions/${SESSION_ID}/scheduled-exams$`)
    );
    expect(request.body).toEqual({
      exam: '/api/exams/exam-ce',
      startDate: iso(NEW_EXAM_START),
      room: 'B204',
      address: {
        address1: INSTITUTE_ADDRESS.address1,
        address2: INSTITUTE_ADDRESS.address2,
        zipcode: INSTITUTE_ADDRESS.zipcode,
        city: INSTITUTE_ADDRESS.city,
      },
      examinators: [`/api/users/${USERS.teacher.id}`],
    });

    await expect(scheduledItem(page, 'Compréhension écrite')).toContainText('Paul Prof');
    await expect(scheduledCard(page)).toContainText('2 / 2 obligatoire(s) planifiée(s)');
    await expect(page.getByText('Épreuves à planifier')).toHaveCount(0);
  });

  test('ig-session-epreuves-07 · Ajout sans épreuve ou sans date', async ({ page }) => {
    const backend = await openExams(page, { session: partialDraft() });

    await addButton(page).click();
    await examDialog(page).getByRole('button', { name: 'Ajouter', exact: true }).click();
    await expect(toast(page, "L'épreuve et la date sont requises")).toBeVisible();

    await examDialog(page).getByRole('combobox', { name: 'Épreuve *' }).click();
    await page.getByRole('option', { name: /Compréhension écrite/ }).click();
    await examDialog(page).getByRole('button', { name: 'Ajouter', exact: true }).click();
    // Nouveau toast (le précédent peut encore être affiché)
    await expect(toast(page, "L'épreuve et la date sont requises").last()).toBeVisible();
    expect(backend.find('POST', /scheduled-exams$/)).toBeUndefined();
  });

  test('ig-session-epreuves-08 · Sélecteur de date borné à la session', async ({ page }) => {
    await openExams(page, { session: partialDraft() });
    await addButton(page).click();

    await expect(examDialog(page)).toContainText(
      `Doit être comprise entre le ${slashDate(SESSION_DATES.start)} et le ${slashDate(SESSION_DATES.end)} Les jours en vert sont compris dans l'intervalle de la session.`
    );

    await examDialog(page)
      .getByRole('group', { name: 'Date et heure *' })
      .getByRole('button')
      .click();
    // Le calendrier s'ouvre sur le mois du début de session : on contrôle les jours de ce mois
    const day = (date) =>
      page.getByRole('gridcell', { name: String(dayOfMonth(date)), exact: true });
    const { start, end } = SESSION_DATES;
    const dayBefore = inDays(19);
    const dayAfter = inDays(22);
    if (sameMonth(dayBefore, start)) await expect(day(dayBefore)).toBeDisabled();
    await expect(day(start)).toBeEnabled();
    if (sameMonth(end, start)) await expect(day(end)).toBeEnabled();
    if (sameMonth(dayAfter, start)) await expect(day(dayAfter)).toBeDisabled();
  });

  test('ig-session-epreuves-09 · Champ « Centre d’examen »', async ({ page }) => {
    await openExams(page, { session: partialDraft() });
    await addButton(page).click();
    const dlg = examDialog(page);
    const center = dlg.getByRole('combobox', { name: "Centre d'examen" });

    await expect(center).toHaveText("Adresse de l'institut (par défaut)");
    await expect(dlg.getByRole('textbox', { name: 'Adresse', exact: true })).toHaveValue(
      INSTITUTE_ADDRESS.address1
    );
    await expect(dlg.getByRole('textbox', { name: 'Ville' })).toHaveValue('Paris');

    await center.click();
    await page.getByRole('option', { name: 'Centre Sorbonne — Paris' }).click();
    await expect(dlg).toContainText('1 place de la Sorbonne, 75005 Paris');
    await expect(dlg.getByRole('textbox', { name: 'Adresse', exact: true })).toHaveCount(0);

    await center.click();
    await page.getByRole('option', { name: 'Autre adresse…' }).click();
    for (const name of ['Adresse', 'Complément', 'Code postal', 'Ville']) {
      await expect(dlg.getByRole('textbox', { name, exact: true })).toHaveValue('');
    }

    await center.click();
    await page.getByRole('option', { name: "Adresse de l'institut (par défaut)" }).click();
    await expect(dlg.getByRole('textbox', { name: 'Adresse', exact: true })).toHaveValue(
      INSTITUTE_ADDRESS.address1
    );
  });

  test('ig-session-epreuves-10 · Liste des centres indisponible', async ({ page }) => {
    await openExams(page, {
      session: partialDraft(),
      overrides: [[/\/exam-centers$/, (r) => r.fulfill(apiError(500, 'Erreur')), 'GET']],
    });
    await addButton(page).click();
    await expect(examDialog(page)).toContainText("Liste des centres d'examen indisponible.");
  });

  test('ig-session-epreuves-11 · « Nouveau centre » pré-rempli avec l’adresse de l’institut', async ({
    page,
  }) => {
    await openExams(page, { session: partialDraft() });
    await addButton(page).click();
    await examDialog(page).getByRole('button', { name: 'Nouveau centre' }).click();

    const dlg = centerDialog(page);
    await expect(dlg.getByRole('textbox', { name: 'Nom du centre / de la salle' })).toHaveValue('');
    await expect(dlg.getByRole('textbox', { name: 'Adresse', exact: true })).toHaveValue(
      INSTITUTE_ADDRESS.address1
    );
    await expect(dlg.getByRole('textbox', { name: "Complément d'adresse" })).toHaveValue(
      INSTITUTE_ADDRESS.address2
    );
    await expect(dlg.getByRole('textbox', { name: 'Code postal' })).toHaveValue('75005');
    await expect(dlg.getByRole('textbox', { name: 'Ville' })).toHaveValue('Paris');
  });

  test('ig-session-epreuves-12 · Nouveau centre : nom requis', async ({ page }) => {
    const backend = await openExams(page, { session: partialDraft() });
    await addButton(page).click();
    await examDialog(page).getByRole('button', { name: 'Nouveau centre' }).click();

    await centerDialog(page).getByRole('button', { name: 'Créer' }).click();
    await expect(centerDialog(page)).toContainText('Le nom du centre est requis.');
    expect(backend.find('POST', /exam-centers$/)).toBeUndefined();
  });

  test('ig-session-epreuves-13 · Nouveau centre : création et sélection', async ({ page }) => {
    const backend = await openExams(page, { session: partialDraft() });
    await addButton(page).click();
    await examDialog(page).getByRole('button', { name: 'Nouveau centre' }).click();

    await centerDialog(page)
      .getByRole('textbox', { name: 'Nom du centre / de la salle' })
      .fill('Annexe Odéon');
    await centerDialog(page).getByRole('button', { name: 'Créer' }).click();

    await expect(toast(page, "Centre d'examen créé")).toBeVisible();
    expect(backend.find('POST', /exam-centers$/).body).toEqual({
      label: 'Annexe Odéon',
      address: {
        address1: INSTITUTE_ADDRESS.address1,
        address2: INSTITUTE_ADDRESS.address2,
        zipcode: '75005',
        city: 'Paris',
      },
    });
    await expect(centerDialog(page)).toHaveCount(0);
    await expect(examDialog(page).getByRole('combobox', { name: "Centre d'examen" })).toHaveText(
      'Annexe Odéon — Paris'
    );
  });

  test('ig-session-epreuves-14 · Examinateurs : administrateurs et enseignants, chips supprimables', async ({
    page,
  }) => {
    await openExams(page, { session: partialDraft() });
    await addButton(page).click();
    const field = examDialog(page).getByRole('combobox', { name: 'Examinateurs' });

    await field.click();
    await expect(page.getByRole('option')).toHaveCount(2);
    await expect(page.getByRole('option').nth(0)).toContainText('Camille Testeur');
    await expect(page.getByRole('option').nth(1)).toContainText('Paul Prof');
    await expect(page.getByRole('option', { name: /Sophie Staff/ })).toHaveCount(0);

    await page.getByRole('option', { name: /Paul Prof/ }).click();
    const chip = examDialog(page).locator('.MuiChip-root', { hasText: 'Paul Prof' });
    await expect(chip).toBeVisible();
    await chip.locator('.MuiChip-deleteIcon').click();
    await expect(chip).toHaveCount(0);
  });
});

// ----------------------------------------------------------------------

test.describe('Épreuves — menu d’une épreuve planifiée', () => {
  test('ig-session-epreuves-15 · « Composer le sujet » (admin)', async ({ page }) => {
    await openExams(page);
    await scheduledItem(page, 'Compréhension orale').getByRole('button').click();
    await page.getByRole('menuitem', { name: 'Composer le sujet' }).click();
    await expect(page).toHaveURL(route('/dashboard/espace-institut/subject/se-co'));
  });

  test('ig-session-epreuves-15 · Pas de « Composer le sujet » menant à « Accès refusé » (personnel)', async ({
    page,
  }) => {
    await openExams(page, { role: 'institute_staff' });
    await scheduledItem(page, 'Compréhension orale').getByRole('button').click();
    await expect(page.getByRole('menuitem', { name: 'Modifier' })).toBeVisible();

    // La composition du sujet est réservée à l'administrateur et à l'enseignant
    await expect(page.getByRole('menuitem', { name: 'Composer le sujet' })).toHaveCount(0);
  });

  test('ig-session-epreuves-16 · « Modifier » une épreuve (Brouillon / Ouverte)', async ({
    page,
  }) => {
    const backend = await openExams(page);
    await scheduledItem(page, 'Compréhension orale').getByRole('button').click();
    await page.getByRole('menuitem', { name: 'Modifier' }).click();

    const dlg = examDialog(page);
    await expect(dlg).toContainText("Modifier l'épreuve");
    await expect(dlg.getByRole('combobox', { name: 'Épreuve *' })).toHaveValue(
      'Compréhension orale'
    );
    await expect(dlg.getByRole('textbox', { name: 'Salle' })).toHaveValue('A101');

    await dlg.getByRole('textbox', { name: 'Salle' }).fill('C310');
    await dlg.getByRole('button', { name: 'Enregistrer' }).click();

    await expect(toast(page, 'Épreuve modifiée')).toBeVisible();
    const request = backend.find('PATCH', /\/api\/scheduled-exams\/se-co$/);
    expect(request.body).toMatchObject({ exam: '/api/exams/exam-co', room: 'C310' });
    await expect(scheduledItem(page, 'Compréhension orale')).toContainText('C310');
  });

  for (const status of ['LOCKED', 'VALIDATED']) {
    test(`ig-session-epreuves-17 · « Examinateurs » (${status})`, async ({ page }) => {
      const backend = await openExams(page, { session: makeDetailSession({ status }) });
      await scheduledItem(page, 'Compréhension orale').getByRole('button').click();
      await expect(page.getByRole('menuitem', { name: 'Modifier' })).toHaveCount(0);
      await page.getByRole('menuitem', { name: 'Examinateurs' }).click();

      const dlg = examDialog(page);
      await expect(dlg).toContainText('Modifier les examinateurs');
      await expect(dlg).toContainText('Épreuve : Compréhension orale');
      await expect(dlg.getByRole('combobox', { name: 'Épreuve *' })).toHaveCount(0);
      await expect(dlg.getByRole('textbox', { name: 'Salle' })).toHaveCount(0);

      await dlg.getByRole('combobox', { name: 'Examinateurs' }).click();
      await page.getByRole('option', { name: /Paul Prof/ }).click();
      await dlg.getByRole('button', { name: 'Enregistrer' }).click();

      await expect(toast(page, 'Examinateurs mis à jour')).toBeVisible();
      expect(backend.find('PATCH', /\/api\/scheduled-exams\/se-co$/).body).toEqual({
        examinators: [`/api/users/${USERS.teacher.id}`],
      });
    });
  }

  test('ig-session-epreuves-18 · « Supprimer » (Brouillon uniquement)', async ({ page }) => {
    const backend = await openExams(page, {
      session: makeDetailSession({ status: 'DRAFT', enrollments: [] }),
    });
    await scheduledItem(page, 'Compréhension orale').getByRole('button').click();
    await page.getByRole('menuitem', { name: 'Supprimer' }).click();

    const confirm = page.getByRole('dialog');
    await expect(confirm).toContainText('Compréhension orale');
    await confirm.getByRole('button', { name: 'Supprimer' }).click();

    await expect(toast(page, 'Épreuve supprimée')).toBeVisible();
    expect(backend.find('DELETE', /\/api\/scheduled-exams\/se-co$/)).toBeTruthy();
    await expect(scheduledItem(page, 'Compréhension orale')).toHaveCount(0);
  });

  test('ig-session-epreuves-18 · « Supprimer » absent sur une session ouverte', async ({
    page,
  }) => {
    await openExams(page);
    await scheduledItem(page, 'Compréhension orale').getByRole('button').click();
    await expect(page.getByRole('menuitem', { name: 'Modifier' })).toBeVisible();
    await expect(page.getByRole('menuitem', { name: 'Supprimer' })).toHaveCount(0);
  });

  test('ig-session-epreuves-19 · Supprimer une épreuve ayant des inscrits', async ({ page }) => {
    const backend = await openExams(page, {
      session: makeDetailSession({
        status: 'DRAFT',
        enrollments: [makeEnrollment({ exams: ['co'] })],
      }),
    });
    await scheduledItem(page, 'Compréhension orale').getByRole('button').click();
    await page.getByRole('menuitem', { name: 'Supprimer' }).click();

    await expect(
      toast(page, 'Impossible de supprimer cette épreuve : des candidats y sont inscrits.')
    ).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    expect(backend.find('DELETE', /scheduled-exams/)).toBeUndefined();
  });
});

// ----------------------------------------------------------------------

test.describe('Épreuves — états et affichage', () => {
  test('ig-session-epreuves-20 · Session annulée', async ({ page }) => {
    await openExams(page, { session: partialDraft({ status: 'CANCELLED' }) });

    await expect(page.getByRole('button', { name: 'Planifier' })).toHaveCount(0);
    await expect(addButton(page)).toHaveCount(0);

    // Menu éventuel limité à « Composer le sujet »
    const menu = scheduledItem(page, 'Compréhension orale').getByRole('button');
    if (await menu.count()) {
      await menu.click();
      await expect(page.getByRole('menuitem')).toHaveText(['Composer le sujet']);
    }
  });

  test('ig-session-epreuves-21 · Aucune épreuve planifiée (éditable)', async ({ page }) => {
    await openExams(page, { session: partialDraft({ scheduledExams: [] }) });
    await expect(scheduledCard(page)).toContainText('Aucune épreuve planifiée');
    await expect(scheduledCard(page)).toContainText(
      'Ajoutez des épreuves pour organiser cette session'
    );
  });

  test('ig-session-epreuves-21 · Aucune épreuve planifiée (non éditable)', async ({ page }) => {
    await openExams(page, { session: partialDraft({ status: 'CANCELLED', scheduledExams: [] }) });
    await expect(scheduledCard(page)).toContainText('Aucune épreuve planifiée');
    await expect(scheduledCard(page)).not.toContainText('Ajoutez des épreuves');
  });

  test('ig-session-epreuves-22 · Carte d’une épreuve planifiée', async ({ page }) => {
    await openExams(page, {
      session: makeDetailSession({
        scheduledExams: [
          makeScheduledExam('co', { examinators: [USERS.teacher, USERS.me] }),
          makeScheduledExam('eo', {
            room: 'Salle 3',
            examCenter: {
              '@id': '/api/exam-centers/center-1',
              id: 'center-1',
              label: 'Centre Sorbonne',
            },
            address: {
              address1: '1 place de la Sorbonne',
              address2: null,
              zipcode: '75005',
              city: 'Paris',
            },
          }),
        ],
      }),
    });

    const co = scheduledItem(page, 'Compréhension orale');
    await expect(co).toContainText(shortDateTime(SESSION_DATES.examStart));
    await expect(co).toContainText('A101');
    await expect(co).toContainText('12 rue des Écoles, Bâtiment A, 75005 Paris');
    await expect(co).toContainText('35 min');
    await expect(co.locator('.MuiChip-root')).toHaveText(['Paul Prof', 'Camille Testeur']);
    await expect(co).not.toContainText('Option');

    const eo = scheduledItem(page, 'Expression orale');
    await expect(eo).toContainText('Option');
    await expect(eo).toContainText('Centre Sorbonne');
    await expect(eo).toContainText('Salle 3');
    await expect(eo).toContainText('1 place de la Sorbonne, 75005 Paris');
  });

  test('ig-session-epreuves-23 · Enseignant : planification masquée, seul « Composer le sujet » reste', async ({
    page,
  }) => {
    // La planification (ajout, modification, examinateurs, suppression) est réservée à
    // l'administration et au personnel, comme dans l'API
    await openExams(page, { role: 'institute_teacher', session: partialDraft() });

    await expect(scheduledItems(page)).toHaveCount(1);
    await expect(addButton(page)).toHaveCount(0);
    await expect(planningCard(page)).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Planifier' })).toHaveCount(0);

    await scheduledItem(page, 'Compréhension orale').getByRole('button').click();
    await expect(page.getByRole('menuitem')).toHaveText(['Composer le sujet']);
  });
});
