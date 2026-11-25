// Écran QA « Détail de session – onglet Documents » (ig-session-documents)
// /dashboard/espace-institut/sessions/[id], onglet « Documents ».

import { test, expect } from '@playwright/test';

import { json } from '../support/api-mock';
import {
  apiError,
  SESSION_ID,
  DETAIL_URL,
  makeDetailSession,
  mockSessionBackend,
} from '../support/factories-session-details';

// Premier affichage lent sur le serveur de dev (compilation à la demande)
test.describe.configure({ timeout: 120_000 });
const FIRST_RENDER = { timeout: 45_000 };

const toast = (page, text) => page.locator('[data-sonner-toast]', { hasText: text });
const publishedCard = (page) =>
  page.locator('.MuiCard-root').filter({ hasText: 'Documents publiés' });
const printCard = (page) => page.locator('.MuiCard-root').filter({ hasText: 'Imprimer par lot' });
const docRow = (page, label) =>
  publishedCard(page)
    .locator('.MuiStack-root')
    .filter({ hasText: label, has: page.locator('input[type="checkbox"]') })
    .last();
const docSwitch = (page, label) => docRow(page, label).locator('input[type="checkbox"]');
const printButton = (page) => printCard(page).getByRole('button', { name: /^Imprimer/ });

const PUBLICATIONS = [
  {
    '@id': '/api/session-document-publications/pub-confirm',
    id: 'pub-confirm',
    documentType: '/api/document-types/dt-confirm',
    isAutoPublished: true,
    availability: { available: true, reason: null, availableFrom: null },
  },
  {
    '@id': '/api/session-document-publications/pub-convoc',
    id: 'pub-convoc',
    documentType: '/api/document-types/dt-convoc',
    isAutoPublished: false,
    availability: {
      available: false,
      reason: 'SESSION_NOT_VALIDATED',
      availableFrom: '2026-11-20T00:00:00+01:00',
    },
  },
];

async function openDocuments(page, options = {}) {
  const backend = await mockSessionBackend(page, { publications: PUBLICATIONS, ...options });
  await page.goto(DETAIL_URL);
  await expect(page.getByRole('heading', { name: 'Détail de la session' })).toBeVisible(
    FIRST_RENDER
  );
  await page.getByRole('tab', { name: 'Documents' }).click();
  await expect(publishedCard(page)).toBeVisible();
  return backend;
}

async function selectForPrint(page, documentType, { all = true } = {}) {
  await printCard(page).getByRole('combobox', { name: 'Type de document' }).click();
  await page.getByRole('option', { name: documentType }).click();
  if (all) await printCard(page).getByRole('checkbox', { name: 'Tout sélectionner' }).check();
}

// ----------------------------------------------------------------------

test.describe('Documents — publication', () => {
  test('ig-session-documents-01 · Encart « Règles de disponibilité »', async ({ page }) => {
    await openDocuments(page);
    const rules = page.getByRole('alert').filter({ hasText: 'Règles de disponibilité' });
    await expect(rules).toContainText(
      "La confirmation et l'attestation d'inscription sont toujours disponibles."
    );
    await expect(rules).toContainText(
      'La convocation est disponible dès que la session est validée.'
    );
    await expect(rules).toContainText(
      "L'attestation de présence est disponible après la dernière épreuve."
    );
  });

  test('ig-session-documents-02 · Carte « Documents publiés »', async ({ page }) => {
    await openDocuments(page);

    await expect(docRow(page, "Confirmation d'inscription")).toContainText('Disponible');
    await expect(docRow(page, "Confirmation d'inscription")).toContainText('Auto');
    await expect(docSwitch(page, "Confirmation d'inscription")).toBeChecked();

    await expect(docRow(page, 'Convocation')).toContainText(
      /Non disponible — la session n'est pas encore validée \(Disponible à partir du 20 nov\.? 2026\)/i
    );
    await expect(docRow(page, 'Convocation')).not.toContainText('Auto');
    await expect(docSwitch(page, 'Convocation')).toBeChecked();

    await expect(docSwitch(page, 'Attestation de présence')).not.toBeChecked();
    await expect(docRow(page, 'Attestation de présence')).not.toContainText('Disponible');
  });

  test('ig-session-documents-02 · Aucun type de document configuré', async ({ page }) => {
    await openDocuments(page, { documentTypes: [] });
    await expect(publishedCard(page)).toContainText('Aucun type de document configuré.');
  });

  test('ig-session-documents-03 · Publier un document', async ({ page }) => {
    const backend = await openDocuments(page);

    await docSwitch(page, 'Attestation de présence').click();
    await expect(toast(page, 'Document publié')).toBeVisible();
    expect(
      backend.find('POST', new RegExp(`/api/sessions/${SESSION_ID}/document-publications$`)).body
    ).toEqual({
      documentType: '/api/document-types/dt-presence',
    });
    await expect(docSwitch(page, 'Attestation de présence')).toBeChecked();
  });

  test('ig-session-documents-04 · Dépublier un document', async ({ page }) => {
    const backend = await openDocuments(page);

    await docSwitch(page, 'Convocation').click();
    await expect(toast(page, 'Document dépublié')).toBeVisible();
    expect(
      backend.find('DELETE', /\/api\/session-document-publications\/pub-convoc$/)
    ).toBeTruthy();
    await expect(docSwitch(page, 'Convocation')).not.toBeChecked();
  });

  test('ig-session-documents-04 · Dépublication refusée par l’API', async ({ page }) => {
    await openDocuments(page, {
      overrides: [
        [
          /^\/api\/session-document-publications\/[^/]+$/,
          (r) => r.fulfill(apiError(422, 'Document déjà consulté par des candidats.')),
          'DELETE',
        ],
      ],
    });

    await docSwitch(page, 'Convocation').click();
    await expect(toast(page, 'Document déjà consulté par des candidats.')).toBeVisible();
    await expect(docSwitch(page, 'Convocation')).toBeChecked();
  });
});

// ----------------------------------------------------------------------

test.describe('Documents — impression par lot', () => {
  test('ig-session-documents-05 · Choisir le type de document', async ({ page }) => {
    await openDocuments(page);
    await printCard(page).getByRole('combobox', { name: 'Type de document' }).click();
    await expect(page.getByRole('option')).toHaveText([
      "Confirmation d'inscription",
      'Convocation',
      'Attestation de présence',
    ]);
    await page.getByRole('option', { name: 'Convocation' }).click();
    await expect(printCard(page).getByRole('combobox', { name: 'Type de document' })).toHaveText(
      'Convocation'
    );
  });

  test('ig-session-documents-06 · « Tout sélectionner » et cases individuelles', async ({
    page,
  }) => {
    await openDocuments(page);
    const card = printCard(page);
    const all = card.getByRole('checkbox', { name: 'Tout sélectionner' });

    await expect(card).toContainText('0 sélectionné(s)');
    await all.check();
    await expect(card).toContainText('2 sélectionné(s)');
    await expect(card.getByRole('checkbox', { name: /Alice Martin/ })).toBeChecked();

    await card.getByRole('checkbox', { name: /Bruno Durand/ }).uncheck();
    await expect(card).toContainText('1 sélectionné(s)');
    await expect(all).toHaveAttribute('data-indeterminate', 'true');

    await all.click();
    await expect(card).toContainText('2 sélectionné(s)');
    await all.uncheck();
    await expect(card).toContainText('0 sélectionné(s)');
  });

  test('ig-session-documents-06 · Aucun inscrit', async ({ page }) => {
    await openDocuments(page, { session: makeDetailSession({ enrollments: [] }) });
    await expect(printCard(page)).toContainText('Aucun inscrit dans cette session.');
  });

  test('ig-session-documents-07 · « Imprimer » : fenêtre d’impression et toast', async ({
    page,
  }) => {
    const backend = await openDocuments(page);
    await page.context().addInitScript(() => {
      window.print = () => {};
    });

    await expect(printButton(page)).toBeDisabled();
    await printCard(page).getByRole('combobox', { name: 'Type de document' }).click();
    await page.getByRole('option', { name: 'Convocation' }).click();
    await expect(printButton(page)).toBeDisabled();

    await printCard(page).getByRole('checkbox', { name: 'Tout sélectionner' }).check();
    await expect(printButton(page)).toHaveText('Imprimer (2)');

    const batchRequest = page.waitForRequest((r) =>
      r.url().includes(`/api/sessions/${SESSION_ID}/documents/batch`)
    );
    const popupPromise = page.waitForEvent('popup');
    await printButton(page).click();

    const request = await batchRequest;
    const params = new URL(request.url()).searchParams;
    expect(params.get('documentType')).toBe('CONVOCATION');
    expect(params.get('enrollmentIds').split(',')).toEqual(
      backend.state.session.enrollments.map((e) => e.id)
    );

    const popup = await popupPromise;
    await expect(popup.locator('body')).toContainText('Convocation');
    await expect(toast(page, "2 document(s) envoyé(s) à l'impression.")).toBeVisible();
  });

  test('ig-session-documents-07 · Inscrits ignorés (document non disponible)', async ({ page }) => {
    await openDocuments(page, {
      overrides: [
        [
          /\/documents\/batch$/,
          (r, request, { state }) =>
            r.fulfill(
              json({
                template: { content: '<p>Convocation</p>' },
                items: state.session.enrollments.map((enrollment, index) => ({
                  enrollment,
                  availability: { available: index === 0 },
                })),
              })
            ),
          'GET',
        ],
      ],
    });
    await page.context().addInitScript(() => {
      window.print = () => {};
    });

    await selectForPrint(page, 'Convocation');
    await printButton(page).click();
    await expect(toast(page, '1 inscrit(s) ignoré(s) : document non disponible.')).toBeVisible();
    await expect(toast(page, "1 document(s) envoyé(s) à l'impression.")).toBeVisible();
  });

  test('ig-session-documents-08 · Impression sans modèle', async ({ page }) => {
    await openDocuments(page, {
      overrides: [
        [/\/documents\/batch$/, (r) => r.fulfill(json({ template: null, items: [] })), 'GET'],
      ],
    });
    await selectForPrint(page, 'Convocation');
    await printButton(page).click();
    await expect(
      toast(page, "Aucun modèle de document n'est configuré pour ce type.")
    ).toBeVisible();
  });

  test('ig-session-documents-08 · Impression sans document disponible', async ({ page }) => {
    await openDocuments(page, {
      overrides: [
        [
          /\/documents\/batch$/,
          (r, request, { state }) =>
            r.fulfill(
              json({
                template: { content: '<p>Convocation</p>' },
                items: state.session.enrollments.map((enrollment) => ({
                  enrollment,
                  availability: { available: false, reason: 'SESSION_NOT_VALIDATED' },
                })),
              })
            ),
          'GET',
        ],
      ],
    });
    await selectForPrint(page, 'Convocation');
    await printButton(page).click();
    await expect(toast(page, 'Aucun document disponible pour la sélection.')).toBeVisible();
  });

  test('ig-session-documents-09 · Popup bloquée', async ({ page }) => {
    await openDocuments(page);
    await page.evaluate(() => {
      window.open = () => null;
    });

    await selectForPrint(page, 'Convocation');
    await printButton(page).click();
    await expect(
      toast(page, 'Popup bloquée : autorisez les fenêtres pour imprimer.')
    ).toBeVisible();
  });
});

// ----------------------------------------------------------------------

test.describe('Documents — enseignant', () => {
  test('ig-session-documents-10 · Enseignant : publication non proposée (réservée à l’administration et au personnel)', async ({
    page,
  }) => {
    await openDocuments(page, { role: 'institute_teacher' });

    // Statut de publication visible, mais pas d'interrupteur (l'API refuserait)
    await expect(publishedCard(page)).toContainText("Confirmation d'inscription");
    await expect(publishedCard(page)).toContainText('Disponible');
    await expect(publishedCard(page).locator('input[type="checkbox"]')).toHaveCount(0);
  });

  test('ig-session-documents-10 · Personnel : publication proposée', async ({ page }) => {
    await openDocuments(page, { role: 'institute_staff' });
    await expect(docSwitch(page, "Confirmation d'inscription")).toBeChecked();
    await expect(docSwitch(page, 'Attestation de présence')).not.toBeChecked();
  });

  test('ig-session-documents-10 · Impression par l’enseignant refusée par l’API', async ({
    page,
  }) => {
    await openDocuments(page, {
      role: 'institute_teacher',
      overrides: [
        [
          /\/documents\/batch$/,
          (r) => r.fulfill(apiError(403, "Vous n'avez pas accès aux documents de cette session.")),
          'GET',
        ],
      ],
    });

    await selectForPrint(page, 'Convocation');
    await printButton(page).click();
    await expect(
      toast(page, "Vous n'avez pas accès aux documents de cette session.")
    ).toBeVisible();
  });
});
