// Écran QA « Liste des sessions » (ig-session-list) : /dashboard/espace-institut/sessions
// Chaque test porte l'identifiant de l'action correspondante dans l'inventaire QA.

import fs from 'node:fs';
import { test, expect } from '@playwright/test';

import { USER_ID, INSTITUTE_ID, json, mockApi, collection } from '../support/api-mock';
import { LEVELS, ASSESSMENTS, makeSession, makeSessionCatalog } from '../support/factories';

const LIST_URL = '/dashboard/espace-institut/sessions';
const SESSIONS_API = new RegExp(`^/api/institutes/${INSTITUTE_ID}/sessions$`);

async function openList(page, { role = 'institute_admin', sessions = makeSessionCatalog() } = {}) {
  await mockApi(page, { role, routes: [[SESSIONS_API, collection(sessions)]] });
  await page.goto(LIST_URL);
  await expect(page.getByRole('heading', { name: 'Sessions', exact: true })).toBeVisible();
  return sessions;
}

// L'appli ajoute un « / » final aux URL (trailingSlash)
const route = (path) => new RegExp(`${path.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}/?$`);

const rows = (page) => page.locator('tbody tr');
const tab = (page, label) => page.getByRole('tab', { name: new RegExp(`^${label}`) });
const select = (page, label) =>
  page
    .locator('.MuiFormControl-root', { has: page.locator('label', { hasText: label }) })
    .getByRole('combobox');

async function chooseOption(page, label, option) {
  await select(page, label).click();
  await page.getByRole('option', { name: option, exact: true }).click();
}

// ----------------------------------------------------------------------

test.describe('Liste des sessions — administrateur', () => {
  test('ig-session-list-01 · Chargement', async ({ page }) => {
    let release;
    const gate = new Promise((resolve) => {
      release = resolve;
    });
    await mockApi(page, {
      routes: [
        [
          SESSIONS_API,
          async (route) => {
            await gate;
            await route.fulfill(collection(makeSessionCatalog()));
          },
        ],
      ],
    });

    await page.goto(LIST_URL);
    await expect(page.getByRole('progressbar').first()).toBeVisible();
    await expect(page.getByRole('table')).toHaveCount(0);

    release();
    await expect(page.getByRole('table')).toBeVisible();
    await expect(page.getByRole('progressbar')).toHaveCount(0);
  });

  test('ig-session-list-02 · Erreur de chargement puis « Réessayer »', async ({ page }) => {
    let calls = 0;
    await mockApi(page, {
      routes: [
        [
          SESSIONS_API,
          (route) => {
            calls += 1;
            return route.fulfill(
              calls === 1
                ? json({ title: 'Erreur', detail: 'Erreur serveur simulée' }, 500)
                : collection(makeSessionCatalog())
            );
          },
        ],
      ],
    });

    await page.goto(LIST_URL);
    await expect(page.getByText('Chargement impossible')).toBeVisible();

    await page.getByRole('button', { name: 'Réessayer' }).click();
    await expect(page.getByRole('table')).toBeVisible();
    expect(calls).toBeGreaterThanOrEqual(2);
  });

  test('ig-session-list-03 · « Exporter » télécharge les sessions filtrées en CSV', async ({
    page,
  }) => {
    await openList(page);
    await tab(page, 'Ouverte').click();

    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Exporter' }).click();
    const download = await downloadPromise;

    expect(download.suggestedFilename()).toBe('sessions.csv');
    const content = fs.readFileSync(await download.path(), 'utf8').replace(/^﻿/, '');
    const [header, ...lines] = content.trim().split('\n');

    expect(header).toBe('"Test";"Niveau";"Date début";"Date fin";"Statut";"Places";"Inscrits"');
    expect(lines).toHaveLength(4);
    lines.forEach((line) => expect(line).toContain('"OPEN"'));
  });

  test('ig-session-list-04 · « Nouvelle session » mène au formulaire de création', async ({
    page,
  }) => {
    await openList(page);
    await page.getByRole('link', { name: 'Nouvelle session' }).click();
    await expect(page).toHaveURL(route(`${LIST_URL}/new`));
  });

  test('ig-session-list-07 · Onglets de statut : compteurs, filtre et retour page 1', async ({
    page,
  }) => {
    await openList(page);

    const expected = {
      Toutes: 12,
      Brouillon: 3,
      Ouverte: 4,
      Verrouillée: 2,
      Validée: 2,
      Annulée: 1,
    };
    for (const [label, count] of Object.entries(expected)) {
      await expect(tab(page, label)).toHaveText(`${label}${count}`);
    }

    // Page 2, puis changement d'onglet : retour à la page 1
    await page.getByRole('button', { name: /page suivante/i }).click();
    await expect(page.getByText('6–10 sur 12')).toBeVisible();

    await tab(page, 'Brouillon').click();
    await expect(rows(page)).toHaveCount(3);
    await expect(page.getByText('1–3 sur 3')).toBeVisible();
    for (const row of await rows(page).all()) {
      await expect(row).toContainText('Brouillon');
    }
  });

  test('ig-session-list-08 · Filtre « Test » : options, filtre, réinitialise Niveau et pagination', async ({
    page,
  }) => {
    await openList(page);

    await select(page, 'Test').click();
    await expect(page.getByRole('option')).toHaveText([
      'Tous',
      'TCF Canada',
      'DELF Tout public',
      'TOEIC',
    ]);
    await page.keyboard.press('Escape');

    // Niveau choisi, puis changement de test : le niveau revient à « Tous », page 1
    await chooseOption(page, 'Niveau', 'B1');
    await chooseOption(page, 'Test', 'DELF Tout public');
    await expect(select(page, 'Niveau')).toHaveText('Tous');
    await expect(page.getByText('1–4 sur 4')).toBeVisible();
    for (const row of await rows(page).all()) {
      await expect(row).toContainText('DELF Tout public');
    }
  });

  test('ig-session-list-09 · Filtre « Niveau » : visible seulement s’il existe des niveaux', async ({
    page,
  }) => {
    await openList(page);

    await chooseOption(page, 'Niveau', 'B2');
    await expect(rows(page)).toHaveCount(3);
    for (const row of await rows(page).all()) {
      await expect(row.locator('td').nth(1)).toHaveText('B2');
    }

    // TOEIC n'a pas de niveau : le filtre disparaît
    await chooseOption(page, 'Test', 'TOEIC');
    await expect(select(page, 'Niveau')).toHaveCount(0);
    await expect(rows(page)).toHaveCount(4);
  });

  test('ig-session-list-10 · Colonnes du tableau', async ({ page }) => {
    const session = makeSession({
      assessment: ASSESSMENTS.tcf,
      level: LEVELS.b2,
      status: 'VALIDATED',
      start: '2026-11-14T09:00:00+01:00',
      end: '2026-11-15T17:30:00+01:00',
      placesAvailable: 20,
      enrollmentsCount: 7,
    });
    await openList(page, { sessions: [session] });

    await expect(page.locator('thead th')).toHaveText([
      'Test',
      'Niveau',
      'Date début',
      'Date fin',
      'Inscrits',
      'Statut',
      '',
    ]);

    const cells = rows(page).first().locator('td');
    await expect(cells.nth(0)).toHaveText('TCF Canada');
    await expect(cells.nth(1)).toHaveText('B2');
    await expect(cells.nth(2)).toHaveText(/^14 nov\.? 2026 09:00$/i);
    await expect(cells.nth(3)).toHaveText(/^15 nov\.? 2026 17:30$/i);
    await expect(cells.nth(4)).toHaveText('7 / 20');
    await expect(cells.nth(5)).toHaveText('Validée');
  });

  test('ig-session-list-11 · Clic sur une ligne ouvre le détail', async ({ page }) => {
    const [first] = await openList(page);
    await rows(page).first().locator('td').first().click();
    await expect(page).toHaveURL(route(`${LIST_URL}/${first.id}`));
  });

  test('ig-session-list-12 · Menu « ⋮ » > « Voir »', async ({ page }) => {
    const [first] = await openList(page);
    await rows(page).first().getByRole('button', { name: 'Actions' }).click();
    await page.getByRole('menuitem', { name: 'Voir' }).click();
    await expect(page).toHaveURL(route(`${LIST_URL}/${first.id}`));
  });

  test('ig-session-list-13 · Menu « ⋮ » > « Modifier »', async ({ page }) => {
    const [first] = await openList(page);
    await rows(page).first().getByRole('button', { name: 'Actions' }).click();
    await page.getByRole('menuitem', { name: 'Modifier' }).click();
    await expect(page).toHaveURL(route(`${LIST_URL}/${first.id}/edit`));
  });

  test('ig-session-list-14 · Liste vide', async ({ page }) => {
    await openList(page, { sessions: [] });

    await expect(page.getByText('Aucune session')).toBeVisible();
    await expect(
      page.getByText('Créez votre première session pour accueillir des candidats')
    ).toBeVisible();
    await page.getByRole('link', { name: 'Créer une session' }).click();
    await expect(page).toHaveURL(route(`${LIST_URL}/new`));
  });

  test('ig-session-list-16 · Pagination (lignes par page, page suivante / précédente)', async ({
    page,
  }) => {
    await openList(page);

    await expect(rows(page)).toHaveCount(5);
    await expect(page.getByText('1–5 sur 12')).toBeVisible();

    await page.getByRole('button', { name: /page suivante/i }).click();
    await page.getByRole('button', { name: /page suivante/i }).click();
    await expect(rows(page)).toHaveCount(2);
    await expect(page.getByText('11–12 sur 12')).toBeVisible();

    await page.getByRole('button', { name: /page précédente/i }).click();
    await expect(page.getByText('6–10 sur 12')).toBeVisible();

    await page.getByRole('combobox', { name: /lignes par page/i }).click();
    await page.getByRole('option', { name: '25' }).click();
    await expect(rows(page)).toHaveCount(12);
  });
});

// ----------------------------------------------------------------------

test.describe('Liste des sessions — enseignant', () => {
  test('ig-session-list-05 · « Exporter » et « Nouvelle session » masqués', async ({ page }) => {
    await openList(page, { role: 'institute_teacher' });
    await expect(page.getByRole('button', { name: 'Exporter' })).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Nouvelle session' })).toHaveCount(0);
  });

  test('ig-session-list-06 · Ne voit que les sessions dont il est examinateur', async ({
    page,
  }) => {
    const sessions = await openList(page, { role: 'institute_teacher' });
    const mine = sessions.filter((s) =>
      s.scheduledExams.some((se) => se.examinators.includes(`/api/users/${USER_ID}`))
    );

    await expect(rows(page)).toHaveCount(mine.length);
    await expect(tab(page, 'Toutes')).toHaveText(`Toutes${mine.length}`);

    // Pas d'entrée « Modifier » dans le menu pour l'enseignant
    await rows(page).first().getByRole('button', { name: 'Actions' }).click();
    await expect(page.getByRole('menuitem', { name: 'Voir' })).toBeVisible();
    await expect(page.getByRole('menuitem', { name: 'Modifier' })).toHaveCount(0);
  });

  test('ig-session-list-15 · Liste vide : pas de bouton de création', async ({ page }) => {
    await openList(page, { role: 'institute_teacher', sessions: [] });

    await expect(page.getByText('Aucune session')).toBeVisible();
    // L'enseignant n'a pas accès à /sessions/new : l'état vide ne doit pas l'y envoyer
    await expect(page.getByRole('link', { name: 'Créer une session' })).toHaveCount(0);
  });
});
