// Écran QA « Équipe (membres de l'institut) » (ig-membres) : /dashboard/espace-institut/membres
// Chaque test porte l'identifiant de l'action correspondante dans l'inventaire QA.

import { test, expect } from '@playwright/test';

// Premier affichage lent (compilation Turbopack à froid du serveur de dev)
test.describe.configure({ timeout: 120_000 });

import { json, mockApi } from '../support/api-mock';
import { makeTeam, teamRoutes, makeMembership } from '../support/factories-membres';

const MEMBRES_URL = '/dashboard/espace-institut/membres';

async function openTeam(page, { role = 'institute_admin', members = makeTeam(), ...options } = {}) {
  const team = teamRoutes(members, options);
  await mockApi(page, { role, routes: team.routes });
  await page.goto(MEMBRES_URL);
  await expect(page.getByRole('heading', { name: 'Équipe pédagogique' })).toBeVisible({
    timeout: 60_000,
  });
  return team;
}

const toast = (page, text) => page.locator('[data-sonner-toast]').filter({ hasText: text });

const cards = (page) => page.locator('main .MuiCard-root');
const card = (page, name) => cards(page).filter({ hasText: name });
const drawer = (page) => page.locator('.MuiDrawer-paper').filter({ hasText: 'Détail du membre' });
const inviteDialog = (page) => page.getByRole('dialog').filter({ hasText: 'Inviter un membre' });

async function selectIn(page, combobox, option) {
  await combobox.click();
  await page.getByRole('option', { name: option, exact: true }).click();
}

async function openMember(page, name) {
  await card(page, name).click();
  await expect(drawer(page)).toBeVisible();
  await expect(drawer(page).getByRole('heading', { name })).toBeVisible();
}

async function fillInvite(page, { email = '', firstname = '', lastname = '' }) {
  const dialog = inviteDialog(page);
  await dialog.getByLabel('Adresse email').fill(email);
  await dialog.getByLabel('Prénom').fill(firstname);
  await dialog.getByLabel('Nom', { exact: true }).fill(lastname);
}

// ----------------------------------------------------------------------

test.describe('Équipe — affichage et filtres', () => {
  test('ig-membres-01 · Chargement', async ({ page }) => {
    let release;
    const gate = new Promise((resolve) => {
      release = resolve;
    });
    const team = teamRoutes(makeTeam(), { delayList: gate });
    await mockApi(page, { routes: team.routes });

    await page.goto(MEMBRES_URL);
    await expect(page.getByRole('progressbar').first()).toBeVisible();
    await expect(cards(page)).toHaveCount(0);

    release();
    await expect(cards(page)).toHaveCount(6);
    await expect(page.getByRole('progressbar')).toHaveCount(0);
  });

  test('ig-membres-02 · Titre et fil d’Ariane', async ({ page }) => {
    await openTeam(page);
    const breadcrumb = page
      .getByRole('navigation')
      .filter({ has: page.getByRole('link', { name: 'Tableau de bord' }) })
      .filter({ has: page.getByRole('link', { name: 'Institut E2E' }) });
    await expect(breadcrumb.getByRole('listitem')).toHaveText([
      'Tableau de bord',
      'Institut E2E',
      'Équipe pédagogique',
    ]);
    await expect(breadcrumb.getByRole('link', { name: 'Institut E2E' })).toHaveAttribute(
      'href',
      /\/dashboard\/espace-institut\/fiche\/?$/
    );
  });

  test('ig-membres-03 · Recherche sur nom, email et rôle (insensible à la casse)', async ({
    page,
  }) => {
    await openTeam(page);
    const search = page.getByPlaceholder('Rechercher un membre...');

    await search.fill('DUPONT');
    await expect(cards(page)).toHaveCount(1);
    await expect(cards(page)).toContainText('Bruno Dupont');

    await search.fill('david.petit@');
    await expect(cards(page)).toHaveCount(1);
    await expect(cards(page)).toContainText('David Petit');

    await search.fill('enseignant');
    await expect(cards(page)).toHaveCount(3);
  });

  test('ig-membres-04 · Filtre « Rôle »', async ({ page }) => {
    await openTeam(page);
    const roleSelect = page.getByRole('combobox', { name: 'Rôle' });

    await selectIn(page, roleSelect, 'Enseignant');
    await expect(cards(page)).toHaveCount(3);
    for (const item of await cards(page).all()) await expect(item).toContainText('Enseignant');

    await selectIn(page, roleSelect, 'Administrateur');
    await expect(cards(page)).toHaveCount(1);
    await expect(cards(page)).toContainText('Alice Martin');

    await selectIn(page, roleSelect, 'Personnel');
    await expect(cards(page)).toHaveCount(2);

    await selectIn(page, roleSelect, 'Tous');
    await expect(cards(page)).toHaveCount(6);
  });

  test('ig-membres-05 · Filtre « Statut »', async ({ page }) => {
    await openTeam(page);
    const statusSelect = page.getByRole('combobox', { name: 'Statut' });

    await selectIn(page, statusSelect, 'Actif');
    await expect(cards(page)).toHaveCount(3);

    await selectIn(page, statusSelect, 'Invitation en attente');
    await expect(cards(page)).toHaveCount(1);
    await expect(cards(page)).toContainText('Chloé Bernard');

    await selectIn(page, statusSelect, 'Archivé');
    await expect(cards(page)).toHaveCount(2);
  });

  test('ig-membres-06 · Compteur « N membre(s) » filtré, clients exclus', async ({ page }) => {
    await openTeam(page);
    // 7 adhésions dont 1 client (CUSTOMER) : 6 membres affichés
    await expect(page.getByText('6 membre(s)')).toBeVisible();
    await expect(page.getByText('Gaspard Client')).toHaveCount(0);

    await selectIn(page, page.getByRole('combobox', { name: 'Rôle' }), 'Enseignant');
    await expect(page.getByText('3 membre(s)')).toBeVisible();
  });

  test('ig-membres-07 · Aucun résultat avec filtres', async ({ page }) => {
    await openTeam(page);
    await page.getByPlaceholder('Rechercher un membre...').fill('zzz-inconnu');

    await expect(page.getByText('Aucun membre ne correspond')).toBeVisible();
    await expect(page.getByText(/« zzz-inconnu »/)).toBeVisible();
    await expect(page.getByText('Please enter keywords')).toHaveCount(0);

    await page.getByRole('button', { name: 'Réinitialiser les filtres' }).click();
    await expect(cards(page)).toHaveCount(6);
    await expect(page.getByPlaceholder('Rechercher un membre...')).toHaveValue('');
  });

  test('ig-membres-08 · Aucun membre', async ({ page }) => {
    await openTeam(page, { members: [] });

    await expect(page.getByText('Aucun membre', { exact: true })).toBeVisible();
    await expect(
      page.getByText('Invitez vos collaborateurs pour constituer votre équipe.')
    ).toBeVisible();

    // Deux boutons « Inviter un membre » : en-tête et état vide
    await page.getByRole('button', { name: 'Inviter un membre' }).last().click();
    await expect(inviteDialog(page)).toBeVisible();
  });

  test('ig-membres-09 · Carte membre : badge, avatar, nom, email, rôle ; archivée grisée', async ({
    page,
  }) => {
    await openTeam(page);

    const active = card(page, 'Bruno Dupont');
    await expect(active).toContainText('Actif');
    await expect(active).toContainText('bruno.dupont@institut-e2e.test');
    await expect(active).toContainText('Enseignant');
    await expect(active.locator('.MuiAvatar-root')).toHaveText('B');

    const pending = card(page, 'Chloé Bernard');
    const archived = card(page, 'Emma Leroy');
    await expect(pending).toContainText('Invitation en attente');
    await expect(archived).toContainText('Archivé');

    // Trois couleurs de badge distinctes (vert / orange / gris)
    const badgeColor = (locator) =>
      locator.locator('[class*="label__root"]').evaluate((el) => getComputedStyle(el).color);
    const colors = new Set([
      await badgeColor(active),
      await badgeColor(pending),
      await badgeColor(archived),
    ]);
    expect(colors.size).toBe(3);

    // Carte archivée grisée, carte active non
    await expect(archived).toHaveCSS('opacity', '0.56');
    await expect(active).toHaveCSS('opacity', '1');
  });

  test('ig-membres-10 · Clic sur la carte ou sur le crayon ouvre le tiroir', async ({ page }) => {
    await openTeam(page);

    await openMember(page, 'Bruno Dupont');
    await page.keyboard.press('Escape');
    await expect(drawer(page)).toHaveCount(0);

    await card(page, 'David Petit').getByRole('button', { name: 'Modifier le membre' }).click();
    await expect(drawer(page).getByRole('heading', { name: 'David Petit' })).toBeVisible();
  });
});

// ----------------------------------------------------------------------

test.describe('Équipe — invitation', () => {
  test('ig-membres-11 · « Inviter un membre » ouvre le dialogue réinitialisé', async ({ page }) => {
    await openTeam(page);

    await page.getByRole('button', { name: 'Inviter un membre' }).click();
    await expect(inviteDialog(page)).toBeVisible();
    await expect(inviteDialog(page).getByRole('combobox', { name: 'Rôle' })).toHaveText(
      'Personnel'
    );

    // Saisie abandonnée puis réouverture : champs vidés
    await fillInvite(page, {
      email: 'brouillon@test.fr',
      firstname: 'Brouillon',
      lastname: 'Test',
    });
    await inviteDialog(page).getByRole('button', { name: 'Annuler' }).click();
    await page.getByRole('button', { name: 'Inviter un membre' }).click();
    await expect(inviteDialog(page).getByLabel('Adresse email')).toHaveValue('');
    await expect(inviteDialog(page).getByLabel('Prénom')).toHaveValue('');
  });

  test('ig-membres-12 · Soumettre l’invitation', async ({ page }) => {
    const team = await openTeam(page);

    await page.getByRole('button', { name: 'Inviter un membre' }).click();
    await fillInvite(page, { email: 'nina.roux@test.fr', firstname: 'Nina', lastname: 'Roux' });
    await selectIn(page, inviteDialog(page).getByRole('combobox', { name: 'Rôle' }), 'Enseignant');
    await inviteDialog(page).getByRole('button', { name: "Envoyer l'invitation" }).click();

    await expect(toast(page, 'Invitation envoyée à nina.roux@test.fr')).toBeVisible();
    await expect(inviteDialog(page)).toHaveCount(0);
    expect(team.state.requests).toEqual([
      expect.objectContaining({
        method: 'POST',
        body: { email: 'nina.roux@test.fr', firstname: 'Nina', lastname: 'Roux', role: 'TEACHER' },
      }),
    ]);

    const invited = card(page, 'Nina Roux');
    await expect(invited).toBeVisible();
    await expect(invited).toContainText('Invitation en attente');
  });

  test('ig-membres-13 · Invitation : email vide ou invalide', async ({ page }) => {
    const team = await openTeam(page);
    await page.getByRole('button', { name: 'Inviter un membre' }).click();
    const send = inviteDialog(page).getByRole('button', { name: "Envoyer l'invitation" });

    await fillInvite(page, { email: '', firstname: 'Nina', lastname: 'Roux' });
    await send.click();
    await expect(inviteDialog(page).getByText("L'adresse email est requise")).toBeVisible();

    await inviteDialog(page).getByLabel('Adresse email').fill('pas-un-email');
    await send.click();
    await expect(inviteDialog(page).getByText('Adresse email invalide')).toBeVisible();
    expect(team.state.requests).toHaveLength(0);
  });

  test('ig-membres-14 · Invitation : prénom ou nom vide', async ({ page }) => {
    const team = await openTeam(page);
    await page.getByRole('button', { name: 'Inviter un membre' }).click();

    await fillInvite(page, { email: 'nina.roux@test.fr' });
    await inviteDialog(page).getByRole('button', { name: "Envoyer l'invitation" }).click();

    await expect(inviteDialog(page).getByText('Le prénom est requis')).toBeVisible();
    await expect(inviteDialog(page).getByText('Le nom est requis')).toBeVisible();
    expect(team.state.requests).toHaveLength(0);
  });

  test('ig-membres-15 · Invitation d’une personne déjà membre', async ({ page }) => {
    await openTeam(page, {
      failures: {
        POST: json(
          {
            title: 'Conflict',
            detail: 'Cet utilisateur est déjà membre de cet institut.',
            status: 409,
          },
          409
        ),
      },
    });

    await page.getByRole('button', { name: 'Inviter un membre' }).click();
    await fillInvite(page, {
      email: 'bruno.dupont@institut-e2e.test',
      firstname: 'Bruno',
      lastname: 'Dupont',
    });
    await inviteDialog(page).getByRole('button', { name: "Envoyer l'invitation" }).click();

    await expect(toast(page, "Cette personne est déjà membre de l'institut")).toBeVisible();
    await expect(inviteDialog(page)).toBeVisible();
  });

  test('ig-membres-16 · Invitation : « Annuler »', async ({ page }) => {
    const team = await openTeam(page);
    await page.getByRole('button', { name: 'Inviter un membre' }).click();
    await fillInvite(page, { email: 'nina.roux@test.fr', firstname: 'Nina', lastname: 'Roux' });

    await inviteDialog(page).getByRole('button', { name: 'Annuler' }).click();
    await expect(inviteDialog(page)).toHaveCount(0);
    expect(team.state.requests).toHaveLength(0);
  });
});

// ----------------------------------------------------------------------

test.describe('Équipe — tiroir du membre', () => {
  test('ig-membres-17 · Tiroir : informations du membre, X ferme', async ({ page }) => {
    await openTeam(page);
    await openMember(page, 'Bruno Dupont');

    const panel = drawer(page);
    await expect(panel.locator('.MuiAvatar-root')).toHaveText('B');
    await expect(panel).toContainText('Actif');
    await expect(panel).toContainText('Email');
    await expect(panel).toContainText('bruno.dupont@institut-e2e.test');
    await expect(panel).toContainText('Téléphone');
    await expect(panel).toContainText('+33612345678');
    await expect(panel).toContainText("Date d'arrivée");
    await expect(panel).toContainText(/12 mars? 2025/i);

    // Bouton X de l'en-tête du tiroir
    await panel.getByRole('button').first().click();
    await expect(drawer(page)).toHaveCount(0);
  });

  test('ig-membres-18 · Tiroir : changer le rôle puis « Enregistrer »', async ({ page }) => {
    const team = await openTeam(page);
    await openMember(page, 'David Petit');

    const save = drawer(page).getByRole('button', { name: 'Enregistrer' });
    await expect(save).toBeDisabled();

    await selectIn(page, drawer(page).getByRole('combobox'), 'Enseignant');
    await expect(save).toBeEnabled();
    await save.click();

    await expect(toast(page, 'Rôle modifié')).toBeVisible();
    const [patch] = team.state.requests;
    expect(patch).toMatchObject({ method: 'PATCH', body: { role: 'TEACHER' } });
    expect(patch.path).toMatch(/^\/api\/institute-memberships\/e2e-membership-\d+$/);
    expect(patch.contentType).toContain('application/merge-patch+json');

    await page.keyboard.press('Escape');
    await expect(card(page, 'David Petit')).toContainText('Enseignant');
  });

  test('ig-membres-19 · Tiroir : rôle d’un membre archivé non modifiable', async ({ page }) => {
    await openTeam(page);
    await openMember(page, 'Emma Leroy');

    await expect(drawer(page).getByRole('combobox')).toHaveAttribute('aria-disabled', 'true');
    await expect(drawer(page).getByRole('button', { name: 'Enregistrer' })).toBeDisabled();
  });

  test('ig-membres-20 · Tiroir : « Archiver »', async ({ page }) => {
    const team = await openTeam(page);
    await openMember(page, 'David Petit');

    await drawer(page).getByRole('button', { name: 'Archiver' }).click();

    await expect(toast(page, 'Membre archivé')).toBeVisible();
    expect(team.state.requests[0]).toMatchObject({ method: 'PATCH', body: { status: 'ARCHIVED' } });
    await expect(drawer(page)).toContainText('Archivé');
    await expect(drawer(page).getByRole('button', { name: 'Réactiver' })).toBeVisible();
    await expect(drawer(page).getByRole('button', { name: 'Archiver' })).toHaveCount(0);
  });

  test('ig-membres-21 · Tiroir : « Réactiver »', async ({ page }) => {
    const team = await openTeam(page);
    await openMember(page, 'Emma Leroy');

    await drawer(page).getByRole('button', { name: 'Réactiver' }).click();

    await expect(toast(page, 'Membre réactivé')).toBeVisible();
    expect(team.state.requests[0]).toMatchObject({ method: 'PATCH', body: { status: 'ACTIVE' } });
    await expect(drawer(page)).toContainText('Actif');
    await expect(drawer(page).getByRole('button', { name: 'Archiver' })).toBeVisible();
  });

  test('ig-membres-22 · Tiroir : « Supprimer définitivement » ouvre la confirmation', async ({
    page,
  }) => {
    const team = await openTeam(page);
    await openMember(page, 'David Petit');

    await drawer(page).getByRole('button', { name: 'Supprimer définitivement' }).click();
    const confirm = page.getByRole('dialog').filter({ hasText: 'Supprimer ce membre ?' });
    await expect(confirm).toBeVisible();
    await expect(confirm).toContainText(
      "David Petit sera définitivement retiré de l'équipe de l'institut. Cette action est irréversible."
    );
    expect(team.state.requests).toHaveLength(0);
  });

  test('ig-membres-23 · Confirmation « Supprimer »', async ({ page }) => {
    const team = await openTeam(page);
    await openMember(page, 'David Petit');

    await drawer(page).getByRole('button', { name: 'Supprimer définitivement' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Supprimer', exact: true }).click();

    await expect(toast(page, 'Membre supprimé')).toBeVisible();
    expect(team.state.requests[0]).toMatchObject({ method: 'DELETE' });
    expect(team.state.requests[0].path).toMatch(
      /^\/api\/institute-memberships\/e2e-membership-\d+$/
    );
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(drawer(page)).toHaveCount(0);
    await expect(card(page, 'David Petit')).toHaveCount(0);
  });

  test('ig-membres-23 · Confirmation « Supprimer » : erreur', async ({ page }) => {
    await openTeam(page, { failures: { DELETE: { status: 500, body: '' } } });
    await openMember(page, 'David Petit');

    await drawer(page).getByRole('button', { name: 'Supprimer définitivement' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Supprimer', exact: true }).click();

    await expect(toast(page, 'Erreur lors de la suppression du membre')).toBeVisible();
    await expect(card(page, 'David Petit')).toHaveCount(1);
  });

  test('ig-membres-24 · Erreur de mise à jour : message de l’API', async ({ page }) => {
    await openTeam(page, {
      failures: {
        PATCH: json({ title: 'Erreur', detail: 'Un institut doit garder un administrateur.' }, 422),
      },
    });
    await openMember(page, 'Alice Martin');

    await selectIn(page, drawer(page).getByRole('combobox'), 'Personnel');
    await drawer(page).getByRole('button', { name: 'Enregistrer' }).click();
    await expect(toast(page, 'Un institut doit garder un administrateur.')).toBeVisible();
  });

  test('ig-membres-24 · Erreur de mise à jour : message par défaut', async ({ page }) => {
    await openTeam(page, { failures: { PATCH: { status: 500, body: '' } } });
    await openMember(page, 'David Petit');

    await drawer(page).getByRole('button', { name: 'Archiver' }).click();
    await expect(toast(page, 'Erreur lors de la mise à jour du membre')).toBeVisible();
    await expect(drawer(page)).toContainText('Actif');
  });
});

// ----------------------------------------------------------------------

for (const role of ['institute_staff', 'institute_teacher']) {
  test(`ig-membres-25 · Accès refusé (${role})`, async ({ page }) => {
    const team = teamRoutes([makeMembership()]);
    await mockApi(page, { role, routes: team.routes });
    await page.goto(MEMBRES_URL);

    await expect(page.getByRole('heading', { name: 'Accès refusé' })).toBeVisible({
      timeout: 60_000,
    });
    await expect(page.getByRole('heading', { name: 'Équipe pédagogique' })).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Équipe', exact: true })).toHaveCount(0);
  });
}
