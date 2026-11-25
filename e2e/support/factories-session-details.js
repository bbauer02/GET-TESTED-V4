// Détail d'une session (espace institut) : jeux de données au format de l'API (groupes
// session:read / session:read:enrollments / enrollment:read) et « mini-backend » simulé,
// avec état modifiable, pour les écrans /dashboard/espace-institut/sessions/[id](/results).

import { iso, inDays } from './dates';
import { USER_ID, INSTITUTE_ID, json, mockApi, collection } from './api-mock';

// Calendrier de la session par défaut, relatif au jour d'exécution (heure de Paris) :
// date limite d'inscription dans 7 jours, session dans 20 à 21 jours, épreuves le premier jour.
export const SESSION_DATES = {
  limitDateSubscribe: inDays(7, 23, 59),
  start: inDays(20, 9, 0),
  end: inDays(21, 17, 30),
  examStart: inDays(20, 10, 0),
};

export const SESSION_ID = 'e2e-detail-session';
export const DETAIL_URL = `/dashboard/espace-institut/sessions/${SESSION_ID}`;
export const RESULTS_URL = `${DETAIL_URL}/results`;

export const ASSESSMENT = { '@id': '/api/assessments/tcf', id: 'tcf', label: 'TCF Canada' };
export const OTHER_ASSESSMENT = {
  '@id': '/api/assessments/delf',
  id: 'delf',
  label: 'DELF Tout public',
};
export const LEVEL = { '@id': '/api/levels/b2', id: 'b2', label: 'B2' };

export const INSTITUTE_ADDRESS = {
  address1: '12 rue des Écoles',
  address2: 'Bâtiment A',
  zipcode: '75005',
  city: 'Paris',
};

export const INSTITUTE = {
  '@id': `/api/institutes/${INSTITUTE_ID}`,
  id: INSTITUTE_ID,
  label: 'Institut E2E',
  email: 'contact@institut-e2e.test',
  address: INSTITUTE_ADDRESS,
  status: 'ACTIVE',
};

// Épreuves du test (GET /api/exams et /api/assessments/{id}/exams : `option` / `written`)
export const EXAMS = {
  co: {
    '@id': '/api/exams/exam-co',
    id: 'exam-co',
    label: 'Compréhension orale',
    duration: 35,
    nbrQuestions: 39,
    coeff: 1,
    option: false,
    written: true,
  },
  ce: {
    '@id': '/api/exams/exam-ce',
    id: 'exam-ce',
    label: 'Compréhension écrite',
    duration: 60,
    nbrQuestions: 39,
    coeff: 1,
    option: false,
    written: true,
  },
  eo: {
    '@id': '/api/exams/exam-eo',
    id: 'exam-eo',
    label: 'Expression orale',
    duration: 12,
    nbrQuestions: 20,
    coeff: 2,
    option: true,
    written: false,
  },
};

// Dans la session, l'épreuve n'expose pas `option` / `written` (groupe session:read)
const sessionExam = ({ option, written, ...exam }) => exam;

export const USERS = {
  me: { id: USER_ID, firstname: 'Camille', lastname: 'Testeur', email: 'e2e@gettested.test' },
  teacher: {
    id: 'e2e-user-teacher',
    firstname: 'Paul',
    lastname: 'Prof',
    email: 'paul.prof@institut-e2e.test',
  },
  staff: {
    id: 'e2e-user-staff',
    firstname: 'Sophie',
    lastname: 'Staff',
    email: 'sophie.staff@institut-e2e.test',
  },
};

export const MEMBERSHIPS = [
  {
    '@id': '/api/institute-memberships/m-me',
    id: 'm-me',
    role: 'ADMIN',
    status: 'ACTIVE',
    user: USERS.me,
  },
  {
    '@id': '/api/institute-memberships/m-teacher',
    id: 'm-teacher',
    role: 'TEACHER',
    status: 'ACTIVE',
    user: USERS.teacher,
  },
  {
    '@id': '/api/institute-memberships/m-staff',
    id: 'm-staff',
    role: 'STAFF',
    status: 'ACTIVE',
    user: USERS.staff,
  },
];

export const EXAM_CENTERS = [
  {
    '@id': '/api/exam-centers/center-1',
    id: 'center-1',
    label: 'Centre Sorbonne',
    address: {
      address1: '1 place de la Sorbonne',
      address2: null,
      zipcode: '75005',
      city: 'Paris',
    },
  },
];

export const DOCUMENT_TYPES = [
  {
    '@id': '/api/document-types/dt-confirm',
    id: 'dt-confirm',
    code: 'CONFIRMATION',
    label: "Confirmation d'inscription",
  },
  {
    '@id': '/api/document-types/dt-convoc',
    id: 'dt-convoc',
    code: 'CONVOCATION',
    label: 'Convocation',
  },
  {
    '@id': '/api/document-types/dt-presence',
    id: 'dt-presence',
    code: 'ATTENDANCE',
    label: 'Attestation de présence',
  },
];

// ----------------------------------------------------------------------

export function makeScheduledExam(key, overrides = {}) {
  const exam = EXAMS[key];
  const id = `se-${key}`;
  return {
    '@id': `/api/scheduled-exams/${id}`,
    id,
    startDate: iso(SESSION_DATES.examStart),
    room: 'A101',
    address: INSTITUTE_ADDRESS,
    examCenter: null,
    exam: sessionExam(exam),
    examinators: [],
    ...overrides,
  };
}

let enrollmentCounter = 0;

/**
 * Inscription (EnrollmentSession). `exams` : clés des épreuves planifiées auxquelles le candidat
 * est inscrit, éventuellement { key, finalScore, status }.
 */
export function makeEnrollment({
  firstname = 'Alice',
  lastname = 'Martin',
  email,
  phone = '0612345678',
  phoneCountryCode = '+33',
  phoneVerifiedAt = '2026-09-01T10:00:00+02:00',
  candidateNumber,
  information = null,
  status = 'ACTIVE',
  registrationDate = '2026-10-02T14:30:00+02:00',
  invoiceStatus = 'PAID',
  exams = ['co', 'ce'],
} = {}) {
  enrollmentCounter += 1;
  const n = String(enrollmentCounter).padStart(3, '0');
  const id = `enr-${n}`;
  return {
    '@id': `/api/enrollment-sessions/${id}`,
    id,
    referenceNumber: `DOS-2026-${n}`,
    registrationDate,
    status,
    cancelledAt: status === 'CANCELLED' ? '2026-10-05T10:00:00+02:00' : null,
    information,
    user: {
      id: `cand-${n}`,
      email: email || `${firstname}.${lastname}@candidat.test`.toLowerCase(),
      firstname,
      lastname,
      civility: 'MME',
      phone,
      phoneCountryCode,
      phoneVerifiedAt,
      candidateNumber: candidateNumber || `CAND-${n}`,
      avatar: null,
    },
    enrollmentExams: exams.map((entry) => {
      const {
        key,
        finalScore = null,
        status: examStatus = 'REGISTERED',
      } = typeof entry === 'string' ? { key: entry } : entry;
      const se = makeScheduledExam(key);
      return {
        '@id': `/api/enrollment-exams/ee-${n}-${key}`,
        id: `ee-${n}-${key}`,
        finalScore,
        status: examStatus,
        scheduledExam: { '@id': se['@id'], id: se.id, startDate: se.startDate, exam: se.exam },
      };
    }),
    invoices: invoiceStatus
      ? [
          {
            '@id': `/api/invoices/inv-${n}`,
            id: `inv-${n}`,
            invoiceNumber: invoiceStatus === 'DRAFT' ? null : `FAC-2026-${n}`,
            invoiceDate: '2026-10-02T14:31:00+02:00',
            invoiceType: 'INVOICE',
            businessType: 'ENROLLMENT',
            totalTTC: 120,
            status: invoiceStatus,
          },
        ]
      : [],
  };
}

/** Session détaillée (GET /api/sessions/{id}). Par défaut : ouverte, épreuves obligatoires planifiées, 2 inscrits. */
export function makeDetailSession({
  status = 'OPEN',
  start = iso(SESSION_DATES.start),
  end = iso(SESSION_DATES.end),
  limitDateSubscribe = iso(SESSION_DATES.limitDateSubscribe),
  placesAvailable = 20,
  autoLocked = false,
  scheduledExams = [makeScheduledExam('co'), makeScheduledExam('ce')],
  enrollments,
  assessment = ASSESSMENT,
  level = LEVEL,
} = {}) {
  return {
    '@id': `/api/sessions/${SESSION_ID}`,
    id: SESSION_ID,
    start,
    end,
    limitDateSubscribe,
    placesAvailable,
    status,
    autoLocked,
    lockedAutomaticallyAt: autoLocked ? iso(inDays(-1, 0, 0)) : null,
    assessment,
    level,
    institute: INSTITUTE,
    scheduledExams,
    documentPublications: [],
    enrollments: enrollments ?? [
      makeEnrollment({
        firstname: 'Alice',
        lastname: 'Martin',
        information: 'Tiers-temps accordé',
      }),
      makeEnrollment({
        firstname: 'Bruno',
        lastname: 'Durand',
        phone: null,
        invoiceStatus: 'ISSUED',
        exams: ['co'],
      }),
    ],
  };
}

/** Autre session de l'institut (liste /institutes/{id}/sessions, groupe session:read). */
export function makeListedSession({
  id,
  status = 'OPEN',
  assessment = ASSESSMENT,
  placesAvailable = 10,
  enrollmentsCount = 5,
}) {
  return {
    '@id': `/api/sessions/${id}`,
    id,
    status,
    start: iso(inDays(40, 9, 0)),
    end: iso(inDays(40, 17, 0)),
    limitDateSubscribe: iso(inDays(30, 23, 59)),
    placesAvailable,
    enrollmentsCount,
    assessment,
    level: LEVEL,
    scheduledExams: [],
  };
}

// ----------------------------------------------------------------------

const TRANSITION_TARGETS = {
  open: 'OPEN',
  lock: 'LOCKED',
  validate: 'VALIDATED',
  reopen_from_locked: 'OPEN',
  reopen: 'DRAFT',
  cancel_from_draft: 'CANCELLED',
  cancel_from_open: 'CANCELLED',
  cancel_from_locked: 'CANCELLED',
};

const noContent = { status: 204, body: '' };

function idFromIri(value) {
  if (!value) return null;
  return String(typeof value === 'object' ? value.id || value['@id'] : value)
    .split('/')
    .pop();
}

function readBody(request) {
  try {
    return request.postDataJSON();
  } catch {
    return null;
  }
}

/**
 * Simule l'API autour d'une session détaillée, avec un état modifiable (transitions, inscriptions,
 * épreuves planifiées, publications…).
 *
 * `overrides` : [RegExp sur le chemin, handler(route, request, ctx)] évalués avant les réponses par défaut
 * (ex. simuler un refus de l'API). Retourne { state, requests, find } :
 * `requests` liste les écritures reçues ({ method, path, body }).
 */
export async function mockSessionBackend(
  page,
  {
    role = 'institute_admin',
    session = makeDetailSession(),
    otherSessions = [],
    assessmentExams = [EXAMS.co, EXAMS.ce, EXAMS.eo],
    memberships = MEMBERSHIPS,
    examCenters = EXAM_CENTERS,
    documentTypes = DOCUMENT_TYPES,
    publications = [],
    overrides = [],
    sessionHandler,
  } = {}
) {
  const state = {
    session: session ? structuredClone(session) : null,
    otherSessions,
    examCenters: structuredClone(examCenters),
    publications: structuredClone(publications),
  };
  const requests = [];
  const ctx = { state, requests };

  const findEnrollment = (id) => state.session?.enrollments.find((e) => e.id === id);
  const removeEnrollment = (id) => {
    state.session.enrollments = state.session.enrollments.filter((e) => e.id !== id);
  };

  const track = (handler) => async (route, request) => {
    const method = request.method();
    if (method !== 'GET') {
      requests.push({ method, path: new URL(request.url()).pathname, body: readBody(request) });
    }
    return handler(route, request, method);
  };

  const sessionPath = `/api/sessions/${SESSION_ID}`;
  const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

  const routes = [
    ...overrides.map(([pattern, handler, method]) => [
      pattern,
      track((route, request) => handler(route, request, ctx)),
      method,
    ]),

    // ---- Session
    [
      new RegExp(`^${esc(sessionPath)}$`),
      track((route, request, method) => {
        if (method === 'DELETE') {
          state.session = null;
          return route.fulfill(noContent);
        }
        if (sessionHandler) return sessionHandler(route, request, ctx);
        if (!state.session)
          return route.fulfill(json({ title: 'Not Found', detail: 'Session introuvable.' }, 404));
        return route.fulfill(json(state.session));
      }),
    ],
    [
      new RegExp(`^${esc(sessionPath)}/transition$`),
      track((route, request) => {
        const { transition, ...extra } = readBody(request) || {};
        state.session.status = TRANSITION_TARGETS[transition] || state.session.status;
        Object.assign(state.session, extra);
        return route.fulfill(json(state.session));
      }),
    ],
    [
      new RegExp(`^${esc(sessionPath)}/cancel-preview$`),
      track((route) =>
        route.fulfill(
          json({
            sessionId: SESSION_ID,
            status: state.session.status,
            enrollmentCount: 2,
            paidEnrollmentCount: 1,
            refundTotal: 120,
            currency: 'EUR',
            invoicesToCancel: 1,
          })
        )
      ),
    ],
    [
      new RegExp(`^${esc(sessionPath)}/scheduled-exams$`),
      track((route, request) => {
        const body = readBody(request);
        const examId = idFromIri(body.exam);
        const exam = Object.values(EXAMS).find((e) => e.id === examId);
        const id = `se-new-${state.session.scheduledExams.length + 1}`;
        const created = {
          '@id': `/api/scheduled-exams/${id}`,
          id,
          ...body,
          exam: sessionExam(exam),
          examCenter: body.examCenter
            ? state.examCenters.find((c) => c.id === idFromIri(body.examCenter))
            : null,
          examinators: (body.examinators || []).map((iri) =>
            Object.values(USERS).find((u) => u.id === idFromIri(iri))
          ),
        };
        state.session.scheduledExams.push(created);
        return route.fulfill(json(created, 201));
      }),
    ],
    [
      new RegExp(`^${esc(sessionPath)}/document-publications$`),
      track((route, request, method) => {
        if (method === 'POST') {
          const body = readBody(request);
          const created = {
            '@id': `/api/session-document-publications/pub-${state.publications.length + 1}`,
            id: `pub-${state.publications.length + 1}`,
            documentType: body.documentType,
            isAutoPublished: false,
            availability: {
              available: false,
              reason: 'SESSION_NOT_VALIDATED',
              availableFrom: null,
            },
          };
          state.publications.push(created);
          return route.fulfill(json(created, 201));
        }
        return route.fulfill(collection(state.publications));
      }),
    ],
    [
      new RegExp(`^${esc(sessionPath)}/documents/batch$`),
      track((route, request) => {
        const url = new URL(request.url());
        const ids = (url.searchParams.get('enrollmentIds') || '').split(',');
        return route.fulfill(
          json({
            template: { content: '<h1>Convocation</h1><p>{{candidate.lastname}}</p>' },
            items: ids.map((id) => ({
              enrollment: findEnrollment(id),
              availability: { available: true },
            })),
          })
        );
      }),
    ],
    [
      /^\/api\/session-document-publications\/[^/]+$/,
      track((route, request) => {
        const id = idFromIri(new URL(request.url()).pathname);
        state.publications = state.publications.filter((p) => p.id !== id);
        return route.fulfill(noContent);
      }),
    ],

    // ---- Épreuves
    [/^\/api\/exams$/, collection(Object.values(EXAMS))],
    [new RegExp(`^/api/assessments/[^/]+/exams$`), collection(assessmentExams)],
    [
      /^\/api\/scheduled-exams\/[^/]+$/,
      track((route, request, method) => {
        const id = idFromIri(new URL(request.url()).pathname);
        const list = state.session.scheduledExams;
        if (method === 'DELETE') {
          state.session.scheduledExams = list.filter((se) => se.id !== id);
          return route.fulfill(noContent);
        }
        const se = list.find((item) => item.id === id);
        const body = readBody(request) || {};
        Object.assign(se, body, {
          exam: se.exam,
          examinators: (body.examinators || []).map((iri) =>
            Object.values(USERS).find((u) => u.id === idFromIri(iri))
          ),
        });
        return route.fulfill(json(se));
      }),
    ],
    [
      /^\/api\/enrollment-exams\/[^/]+\/score$/,
      track((route, request) => {
        const id = new URL(request.url()).pathname.split('/')[3];
        const body = readBody(request) || {};
        state.session.enrollments.forEach((e) =>
          e.enrollmentExams.forEach((ee) => {
            if (ee.id === id) {
              if ('finalScore' in body) ee.finalScore = body.finalScore;
              if (body.status) ee.status = body.status;
            }
          })
        );
        return route.fulfill(json({ id, ...body }));
      }),
    ],

    // ---- Inscriptions
    [
      /^\/api\/enrollment-sessions\/[^/]+\/refund-preview$/,
      track((route) => route.fulfill(json({ paidAmount: 120, paymentCount: 1, currency: 'EUR' }))),
    ],
    [
      /^\/api\/enrollment-sessions\/[^/]+\/transfer$/,
      track((route, request) => {
        const id = new URL(request.url()).pathname.split('/')[3];
        removeEnrollment(id);
        return route.fulfill(json({ id }));
      }),
    ],
    [
      /^\/api\/enrollment-sessions\/[^/]+\/send-sms$/,
      track((route) => route.fulfill(json({ sent: true, provider: 'fake', to: '+33612345678' }))),
    ],
    [/^\/api\/enrollment-sessions\/[^/]+\/documents$/, json({ items: [] })],
    [
      /^\/api\/enrollment-sessions\/[^/]+$/,
      track((route, request, method) => {
        const id = idFromIri(new URL(request.url()).pathname);
        if (method === 'DELETE') {
          removeEnrollment(id);
          return route.fulfill(noContent);
        }
        const enrollment = findEnrollment(id);
        if (!enrollment) return route.fulfill(json({ detail: 'Inscription introuvable' }, 404));
        if (method === 'PATCH') {
          Object.assign(enrollment, readBody(request));
        }
        const { enrollments, ...sessionSummary } = state.session;
        return route.fulfill(json({ ...enrollment, session: sessionSummary }));
      }),
    ],

    // ---- Institut
    [new RegExp(`^/api/institutes/${INSTITUTE_ID}$`), json(INSTITUTE)],
    [new RegExp(`^/api/institutes/${INSTITUTE_ID}/memberships$`), collection(memberships)],
    [
      new RegExp(`^/api/institutes/${INSTITUTE_ID}/sessions$`),
      track((route) =>
        route.fulfill(collection([state.session, ...state.otherSessions].filter(Boolean)))
      ),
    ],
    [
      new RegExp(`^/api/institutes/${INSTITUTE_ID}/exam-centers$`),
      track((route, request, method) => {
        if (method === 'POST') {
          const body = readBody(request);
          const id = `center-new-${state.examCenters.length + 1}`;
          const created = { '@id': `/api/exam-centers/${id}`, id, ...body };
          state.examCenters.push(created);
          return route.fulfill(json(created, 201));
        }
        return route.fulfill(collection(state.examCenters));
      }),
    ],
    [/^\/api\/document-types$/, collection(documentTypes)],
  ];

  // Un seul point d'entrée pour mockApi : chaque route peut être restreinte à une méthode
  // (3e élément), ce que le routage de mockApi (par chemin seulement) ne permet pas.
  const unmatched = new Set();
  const dispatch = async (route, request) => {
    const { pathname } = new URL(request.url());
    const method = request.method();
    const match = routes.find(
      ([pattern, , only]) => pattern.test(pathname) && (!only || only === method)
    );
    if (!match) {
      unmatched.add(`${method} ${pathname}`);
      return route.fulfill(method === 'GET' ? collection([]) : json({}));
    }
    const [, handler] = match;
    return typeof handler === 'function' ? handler(route, request) : route.fulfill(handler);
  };

  const mock = await mockApi(page, { role, routes: [[/^\/api\//, dispatch]] });
  mock.unmocked = unmatched;

  return {
    ...mock,
    state,
    requests,
    /** Dernière écriture reçue pour une méthode et un motif de chemin. */
    find: (method, pattern) =>
      [...requests].reverse().find((r) => r.method === method && pattern.test(r.path)),
  };
}

/** Réponse d'erreur de l'API (format API Platform). */
export function apiError(status, detail) {
  return json(
    { '@type': 'hydra:Error', title: 'Erreur', detail, 'hydra:description': detail },
    status
  );
}
