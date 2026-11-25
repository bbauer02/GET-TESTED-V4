// Parcours public : simulation de l'API (visiteur non connecté ou connecté) et jeux de données
// au format des réponses de l'API (sessions publiques, épreuves, tests, niveaux, statistiques).

import { iso, inDays } from './dates';
import { json, collection } from './api-mock';

export { json, collection };

// ----------------------------------------------------------------------
// Jetons et utilisateur

function base64Url(value) {
  return Buffer.from(JSON.stringify(value)).toString('base64url');
}

/** JWT factice : le front ne vérifie pas la signature, il lit seulement l'expiration. */
export function fakeJwt() {
  const exp = Math.floor(Date.now() / 1000) + 24 * 3600;
  return `${base64Url({ alg: 'none', typ: 'JWT' })}.${base64Url({ exp, username: 'candidat@gettested.test' })}.e2e`;
}

export const CANDIDATE = {
  '@id': '/api/users/e2e-candidate',
  id: 'e2e-candidate',
  email: 'candidat@gettested.test',
  civility: 'MME',
  firstname: 'Léa',
  lastname: 'Martin',
  phone: '0611223344',
  platformRole: 'USER',
  address: {
    address1: '3 place Bellecour',
    address2: '',
    zipcode: '69002',
    city: 'Lyon',
    countryCode: 'FR',
  },
  memberships: [],
};

export const loginResponse = () =>
  json({ token: fakeJwt(), access_token: fakeJwt(), refresh_token: 'e2e-refresh' });

/**
 * Simule l'API pour les pages publiques.
 * - `loggedIn` : visiteur déjà connecté (jeton en sessionStorage avant le chargement).
 * - `routes` : [RegExp sur le chemin, réponse fixe | handler(route, request, url)], évaluées dans l'ordre ;
 *   un handler peut appeler `route.fallback()` pour laisser la main aux réponses par défaut.
 * Par défaut : /api/users/me → CANDIDATE, /api/auth/login/ → jetons, GET → collection vide, sinon {}.
 * Retourne `calls` : toutes les requêtes /api reçues ({ method, path, query, body }).
 */
export async function mockPublicApi(
  page,
  { loggedIn = false, user = CANDIDATE, routes = [] } = {}
) {
  await page.addInitScript(
    ({ token }) => {
      localStorage.setItem('i18nextLng', 'fr');
      if (token && !sessionStorage.getItem('e2e_initialized')) {
        sessionStorage.setItem('jwt_access_token', token);
      }
      sessionStorage.setItem('e2e_initialized', '1');
    },
    { token: loggedIn ? fakeJwt() : null }
  );

  const calls = [];

  await page.route(/\/api\//, async (route, request) => {
    const url = new URL(request.url());
    if (url.pathname.startsWith('/_next')) return route.fallback();

    calls.push({
      method: request.method(),
      path: url.pathname,
      query: Object.fromEntries(url.searchParams),
      body: request.postDataJSON?.() ?? null,
    });

    const match = routes.find(([pattern]) => pattern.test(url.pathname));
    if (match) {
      const handler = match[1];
      if (typeof handler === 'function') {
        let fellBack = false;
        const proxy = {
          fulfill: (response) => route.fulfill(response),
          fallback: () => {
            fellBack = true;
          },
        };
        await handler(proxy, request, url);
        if (!fellBack) return undefined;
      } else {
        return route.fulfill(handler);
      }
    }

    if (/^\/api\/users\/me\/?$/.test(url.pathname)) return route.fulfill(json(user));
    if (/^\/api\/auth\/login\/?$/.test(url.pathname)) return route.fulfill(loginResponse());
    if (/^\/api\/auth\/logout/.test(url.pathname)) return route.fulfill(json({}));

    return route.fulfill(request.method() === 'GET' ? collection([]) : json({}));
  });

  return { calls };
}

// ----------------------------------------------------------------------
// Référentiels

export const LEVELS = {
  a2: { '@id': '/api/levels/lv-a2', id: 'lv-a2', label: 'A2', ref: 'A2' },
  b1: { '@id': '/api/levels/lv-b1', id: 'lv-b1', label: 'B1', ref: 'B1' },
  b2: { '@id': '/api/levels/lv-b2', id: 'lv-b2', label: 'B2', ref: 'B2' },
};

export const ASSESSMENTS = {
  tcf: { '@id': '/api/assessments/as-tcf', id: 'as-tcf', label: 'TCF Canada', levels: [] },
  delf: {
    '@id': '/api/assessments/as-delf',
    id: 'as-delf',
    label: 'DELF Tout public',
    levels: [LEVELS.b1, LEVELS.b2],
  },
  toeic: { '@id': '/api/assessments/as-toeic', id: 'as-toeic', label: 'TOEIC', levels: [] },
};

// Listes : sans les niveaux embarqués côté session (groupe session:read)
const sessionAssessment = ({ levels, ...assessment }) => assessment;

export const INSTITUTE = {
  '@id': '/api/institutes/inst-lyon',
  id: 'inst-lyon',
  label: 'Alliance Française de Lyon',
  logo: null,
  address: { city: 'Lyon' },
};

/** Épreuves (GET /api/exams : `option` / `written` y sont sérialisés, pas dans la session). */
export const EXAMS = {
  ce: {
    '@id': '/api/exams/ex-ce',
    id: 'ex-ce',
    label: 'Compréhension écrite',
    duration: 60,
    option: false,
    written: true,
    price: { amount: 100, currency: 'EUR', tva: 20 },
  },
  eo: {
    '@id': '/api/exams/ex-eo',
    id: 'ex-eo',
    label: 'Expression orale',
    duration: 15,
    option: false,
    written: false,
    price: { amount: 50, currency: 'EUR', tva: 20 },
  },
  cert: {
    '@id': '/api/exams/ex-cert',
    id: 'ex-cert',
    label: 'Attestation papier',
    duration: null,
    option: true,
    written: true,
    price: { amount: 25, currency: 'EUR', tva: 20 },
  },
};

export const examsCollection = () => collection(Object.values(EXAMS));

// ----------------------------------------------------------------------
// Sessions

let counter = 0;

/** Session publique (GET /api/sessions et /api/sessions/{id}). */
export function makePublicSession({
  id,
  assessment = ASSESSMENTS.delf,
  level = LEVELS.b1,
  status = 'OPEN',
  // Dates relatives au jour d'exécution : la session reste à venir et ouverte aux inscriptions
  start = iso(inDays(20, 9)),
  end = iso(inDays(20, 17)),
  limitDateSubscribe = iso(inDays(7, 23, 59)),
  placesAvailable = 20,
  enrollmentsCount = 4,
  exams = [EXAMS.ce, EXAMS.eo, EXAMS.cert],
  institute = INSTITUTE,
  isEnrolledByMe = false,
} = {}) {
  counter += 1;
  const sessionId = id || `pub-session-${String(counter).padStart(4, '0')}`;
  return {
    '@id': `/api/sessions/${sessionId}`,
    id: sessionId,
    start,
    end,
    limitDateSubscribe,
    placesAvailable,
    status,
    assessment: sessionAssessment(assessment),
    level,
    institute,
    enrollmentsCount,
    isEnrolledByMe,
    documentPublications: [],
    scheduledExams: exams.map(({ option, written, ...exam }, index) => ({
      '@id': `/api/scheduled_exams/${sessionId}-se${index}`,
      id: `${sessionId}-se${index}`,
      startDate: start,
      room: null,
      address: { city: institute.address?.city || null },
      exam,
      examinators: [],
    })),
  };
}

/** `count` sessions ouvertes, réparties sur les 3 tests. */
export function makeOpenSessions(count) {
  const tests = [
    [ASSESSMENTS.delf, LEVELS.b1],
    [ASSESSMENTS.delf, LEVELS.b2],
    [ASSESSMENTS.tcf, null],
    [ASSESSMENTS.toeic, null],
  ];
  return Array.from({ length: count }, (_, index) => {
    const [assessment, level] = tests[index % tests.length];
    const day = String((index % 27) + 1).padStart(2, '0');
    return makePublicSession({
      assessment,
      level,
      start: `2027-01-${day}T09:00:00+01:00`,
      end: `2027-01-${day}T17:00:00+01:00`,
      limitDateSubscribe: null,
    });
  });
}

/**
 * Handler de GET /api/sessions : filtre (status, assessment, level) et pagine comme l'API.
 */
export function publicSessionsHandler(sessions) {
  return (route, request, url) => {
    const params = url.searchParams;
    const page = Number(params.get('page') || 1);
    const itemsPerPage = Number(params.get('itemsPerPage') || 30);
    const filtered = sessions.filter(
      (s) =>
        (!params.get('status') || s.status === params.get('status')) &&
        (!params.get('assessment') || s.assessment['@id'] === params.get('assessment')) &&
        (!params.get('level') || s.level?.['@id'] === params.get('level'))
    );
    const pageItems = filtered.slice((page - 1) * itemsPerPage, page * itemsPerPage);
    return route.fulfill(json({ member: pageItems, totalItems: filtered.length }));
  };
}

/** Routes communes des pages de session : liste des épreuves, tests et niveaux. */
export const referenceRoutes = [
  [/^\/api\/exams\/?$/, examsCollection()],
  [/^\/api\/assessments\/?$/, collection(Object.values(ASSESSMENTS))],
  [/^\/api\/levels\/?$/, collection(Object.values(LEVELS))],
];

// ----------------------------------------------------------------------
// Montants

/** Montant au format fCurrency (fr-FR, EUR), espaces insécables tolérés. */
export function money(amount) {
  const text = new Intl.NumberFormat('fr-FR', {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: 2,
  }).format(amount);
  return new RegExp(text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s/g, '\\s'));
}
