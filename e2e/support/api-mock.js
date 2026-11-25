// Simulation de l'API GetTested dans le navigateur : utilisateur connecté (jeton factice),
// institut courant et réponses par endpoint. Toute requête /api non simulée reçoit une
// collection vide, pour que le layout du dashboard s'affiche sans backend.

export const INSTITUTE_ID = 'e2e-institute-0001';
export const USER_ID = 'e2e-user-0001';

const INSTITUTE_ROLE = {
  institute_admin: 'ADMIN',
  institute_staff: 'STAFF',
  institute_teacher: 'TEACHER',
};

function base64Url(value) {
  return Buffer.from(JSON.stringify(value)).toString('base64url');
}

// Le front ne vérifie pas la signature : il décode seulement l'expiration
function fakeJwt() {
  const exp = Math.floor(Date.now() / 1000) + 24 * 3600;
  return `${base64Url({ alg: 'none', typ: 'JWT' })}.${base64Url({ exp, username: 'e2e@gettested.test' })}.e2e`;
}

export function json(body, status = 200) {
  return { status, contentType: 'application/ld+json', body: JSON.stringify(body) };
}

export function collection(items) {
  return json({ member: items, totalItems: items.length });
}

function meResponse(role) {
  return {
    '@id': `/api/users/${USER_ID}`,
    id: USER_ID,
    email: 'e2e@gettested.test',
    civility: 'MME',
    firstname: 'Camille',
    lastname: 'Testeur',
    platformRole: 'USER',
    memberships: [
      {
        role: INSTITUTE_ROLE[role],
        status: 'ACTIVE',
        institute: {
          '@id': `/api/institutes/${INSTITUTE_ID}`,
          id: INSTITUTE_ID,
          label: 'Institut E2E',
        },
      },
    ],
  };
}

/**
 * Connecte un utilisateur factice avec le rôle d'institut donné et simule l'API.
 * `routes` : liste de [motif d'URL (RegExp), handler(route, request) | réponse fixe].
 * Les routes sont évaluées dans l'ordre, avant la réponse par défaut.
 */
export async function mockApi(page, { role = 'institute_admin', routes = [] } = {}) {
  const token = fakeJwt();

  await page.addInitScript(
    ({ accessToken, instituteId }) => {
      sessionStorage.setItem('jwt_access_token', accessToken);
      localStorage.setItem('gettested-current-institute', instituteId);
      localStorage.setItem('i18nextLng', 'fr');
    },
    { accessToken: token, instituteId: INSTITUTE_ID }
  );

  const unmocked = new Set();

  await page.route(/\/api\//, async (route, request) => {
    const url = new URL(request.url());

    // Ressources Next.js (chunks, HMR) servies sous /_next : jamais simulées
    if (url.pathname.startsWith('/_next')) return route.fallback();

    if (/^\/api\/users\/me\/?$/.test(url.pathname)) {
      return route.fulfill(json(meResponse(role)));
    }

    const match = routes.find(([pattern]) => pattern.test(url.pathname));
    if (match) {
      const handler = match[1];
      if (typeof handler === 'function') return handler(route, request);
      return route.fulfill(handler);
    }

    unmocked.add(`${request.method()} ${url.pathname}`);
    return route.fulfill(request.method() === 'GET' ? collection([]) : json({}));
  });

  return { unmocked };
}
