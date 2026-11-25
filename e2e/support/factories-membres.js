// Données de test « Équipe » et « Formulaire de session », au format des réponses de l'API
// (groupes membership:read, assessment:read, session:read).

import { json, collection, INSTITUTE_ID } from './api-mock';

// ----------------------------------------------------------------------
// Membres

let memberCounter = 0;

export function makeMembership({
  firstname = 'Alice',
  lastname = 'Martin',
  email,
  phone = '+33612345678',
  role = 'STAFF',
  status = 'ACTIVE',
  since = '2025-03-12T10:00:00+01:00',
} = {}) {
  memberCounter += 1;
  const id = `e2e-membership-${String(memberCounter).padStart(4, '0')}`;
  const userId = `e2e-member-user-${String(memberCounter).padStart(4, '0')}`;
  return {
    '@id': `/api/institute-memberships/${id}`,
    id,
    role,
    status,
    since,
    user: {
      '@id': `/api/users/${userId}`,
      id: userId,
      firstname,
      lastname,
      email: email || `${firstname}.${lastname}@institut-e2e.test`.toLowerCase(),
      phone,
      avatar: null,
    },
    institute: `/api/institutes/${INSTITUTE_ID}`,
  };
}

/** 6 membres de l'équipe (tous rôles et statuts) + 1 client, exclu de l'affichage. */
export function makeTeam() {
  return [
    makeMembership({ firstname: 'Alice', lastname: 'Martin', role: 'ADMIN', status: 'ACTIVE' }),
    makeMembership({ firstname: 'Bruno', lastname: 'Dupont', role: 'TEACHER', status: 'ACTIVE' }),
    makeMembership({ firstname: 'Chloé', lastname: 'Bernard', role: 'TEACHER', status: 'PENDING' }),
    makeMembership({ firstname: 'David', lastname: 'Petit', role: 'STAFF', status: 'ACTIVE' }),
    makeMembership({ firstname: 'Emma', lastname: 'Leroy', role: 'STAFF', status: 'ARCHIVED' }),
    makeMembership({ firstname: 'Farid', lastname: 'Haddad', role: 'TEACHER', status: 'ARCHIVED' }),
    makeMembership({
      firstname: 'Gaspard',
      lastname: 'Client',
      role: 'CUSTOMER',
      status: 'ACTIVE',
    }),
  ];
}

/**
 * Routes simulant l'équipe avec un état : GET liste, POST invitation, PATCH / DELETE d'une adhésion.
 * `requests` enregistre chaque mutation reçue ; `failures` force une réponse d'erreur par méthode.
 */
export function teamRoutes(initialMembers = makeTeam(), { failures = {}, delayList } = {}) {
  const state = { members: [...initialMembers], requests: [] };

  const routes = [
    [
      new RegExp(`^/api/institutes/${INSTITUTE_ID}/memberships/invite$`),
      async (route, request) => {
        const body = request.postDataJSON();
        state.requests.push({
          method: request.method(),
          path: new URL(request.url()).pathname,
          body,
        });
        if (failures.POST) return route.fulfill(failures.POST);
        const created = makeMembership({ ...body, status: 'PENDING' });
        created.user.email = body.email;
        state.members.push(created);
        return route.fulfill(json(created, 201));
      },
    ],
    [
      new RegExp(`^/api/institutes/${INSTITUTE_ID}/memberships$`),
      async (route) => {
        if (delayList) await delayList;
        return route.fulfill(collection(state.members));
      },
    ],
    [
      /^\/api\/institute-memberships\/[\w-]+$/,
      async (route, request) => {
        const path = new URL(request.url()).pathname;
        const id = path.split('/').pop();
        const method = request.method();
        const body = method === 'PATCH' ? request.postDataJSON() : null;
        state.requests.push({
          method,
          path,
          body,
          contentType: request.headers()['content-type'],
        });
        if (failures[method]) return route.fulfill(failures[method]);

        const index = state.members.findIndex((m) => m.id === id);
        if (method === 'DELETE') {
          state.members.splice(index, 1);
          return route.fulfill({ status: 204, body: '' });
        }
        state.members[index] = { ...state.members[index], ...body };
        return route.fulfill(json(state.members[index]));
      },
    ],
  ];

  return { state, routes };
}

// ----------------------------------------------------------------------
// Tests (assessments) de l'institut et session à modifier

export const FORM_ASSESSMENTS = [
  {
    '@id': '/api/assessments/e2e-delf',
    id: 'e2e-delf',
    label: 'DELF Tout public',
    levels: [
      { '@id': '/api/levels/e2e-a2', id: 'e2e-a2', label: 'A2' },
      { '@id': '/api/levels/e2e-b1', id: 'e2e-b1', label: 'B1' },
    ],
  },
  { '@id': '/api/assessments/e2e-toeic', id: 'e2e-toeic', label: 'TOEIC', levels: [] },
];

export function makeEditableSession({
  status = 'DRAFT',
  placesAvailable = 20,
  start = '2030-11-14T09:00:00+01:00',
  end = '2030-11-14T17:00:00+01:00',
  limitDateSubscribe = '2030-11-01T12:00:00+01:00',
} = {}) {
  const id = 'e2e-session-edit';
  return {
    '@id': `/api/sessions/${id}`,
    id,
    status,
    start,
    end,
    limitDateSubscribe,
    placesAvailable,
    assessment: {
      '@id': FORM_ASSESSMENTS[0]['@id'],
      id: FORM_ASSESSMENTS[0].id,
      label: 'DELF Tout public',
    },
    level: { '@id': '/api/levels/e2e-b1', id: 'e2e-b1', label: 'B1' },
    institute: {
      '@id': `/api/institutes/${INSTITUTE_ID}`,
      id: INSTITUTE_ID,
      label: 'Institut E2E',
    },
    scheduledExams: [],
    documentPublications: [],
    enrollmentsCount: 0,
  };
}
