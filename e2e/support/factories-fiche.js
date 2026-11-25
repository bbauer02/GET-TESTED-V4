// Données et simulation de l'API pour les écrans « Fiche institut » (ig-root, ig-fiche-*).
// Formats alignés sur la sérialisation de l'API (institute:read, membership:read, invoice, enrollment).

import { json, USER_ID, mockApi, collection, INSTITUTE_ID } from './api-mock';
import { LEVELS, ASSESSMENTS, makeSession } from './factories';

const DAY = 24 * 3600 * 1000;

/** Date ISO décalée de `days` jours par rapport à maintenant (négatif = passé). */
export function daysFromNow(days, hour = 9) {
  const date = new Date(Date.now() + days * DAY);
  date.setHours(hour, 0, 0, 0);
  return date.toISOString();
}

export function makeInstitute(overrides = {}) {
  return {
    '@id': `/api/institutes/${INSTITUTE_ID}`,
    id: INSTITUTE_ID,
    label: 'Institut E2E',
    status: 'ACTIVE',
    email: 'contact@institut-e2e.test',
    siteweb: 'www.institut-e2e.test',
    socialNetworks: {
      facebook: 'https://facebook.com/institut-e2e',
      twitter: null,
      instagram: 'instagram.com/institut-e2e',
      linkedin: null,
    },
    address: {
      address1: '12 rue des Tests',
      address2: null,
      zipcode: '75011',
      city: 'Paris',
      countryCode: 'FR',
    },
    vatNumber: 'FR12345678901',
    siren: '123456789',
    siret: '12345678900012',
    legalForm: 'SAS',
    shareCapital: '10 000 €',
    rcsCity: 'Paris',
    logo: null,
    coverImage: null,
    coverPositionY: 50,
    ...overrides,
  };
}

export function makeMembership({
  role = 'TEACHER',
  status = 'ACTIVE',
  firstname,
  lastname,
  email,
  id,
} = {}) {
  const membershipId = id || `e2e-membership-${firstname || role}`.toLowerCase();
  return {
    '@id': `/api/institute_memberships/${membershipId}`,
    id: membershipId,
    role,
    status,
    since: '2026-01-15T10:00:00+01:00',
    user: {
      '@id': `/api/users/${membershipId}-user`,
      id: `${membershipId}-user`,
      firstname,
      lastname,
      email,
    },
  };
}

export function makeTeam() {
  return [
    makeMembership({
      id: 'm-admin',
      role: 'ADMIN',
      firstname: 'Camille',
      lastname: 'Testeur',
      email: 'e2e@gettested.test',
    }),
    makeMembership({
      id: 'm-teacher',
      role: 'TEACHER',
      firstname: 'Hugo',
      lastname: 'Martin',
      email: 'hugo.martin@test.fr',
    }),
    makeMembership({
      id: 'm-staff',
      role: 'STAFF',
      firstname: 'Léa',
      lastname: 'Bernard',
      email: 'lea.bernard@test.fr',
    }),
    makeMembership({
      id: 'm-pending',
      role: 'TEACHER',
      status: 'PENDING',
      firstname: 'Nora',
      lastname: 'Petit',
      email: 'nora.petit@test.fr',
    }),
  ];
}

/**
 * Sessions du tableau de bord : 7 sessions futures (seules les 5 plus proches s'affichent),
 * 2 passées. Taux de remplissage choisis pour les 3 couleurs de barre.
 */
export function makeDashboardSessions() {
  return [
    // Passées : ignorées par « Prochaines sessions », comptées dans les KPI
    makeSession({
      status: 'VALIDATED',
      start: daysFromNow(-30),
      end: daysFromNow(-30, 17),
      enrollmentsCount: 10,
    }),
    makeSession({
      status: 'OPEN',
      start: daysFromNow(-2),
      end: daysFromNow(-2, 17),
      enrollmentsCount: 1,
    }),
    // Futures, volontairement dans le désordre
    makeSession({
      assessment: ASSESSMENTS.toeic,
      level: null,
      status: 'DRAFT',
      start: daysFromNow(40),
      placesAvailable: null,
      enrollmentsCount: 0,
    }),
    makeSession({
      assessment: ASSESSMENTS.tcf,
      level: LEVELS.b2,
      status: 'OPEN',
      start: daysFromNow(3),
      placesAvailable: 10,
      enrollmentsCount: 9,
    }),
    makeSession({
      assessment: ASSESSMENTS.delf,
      level: LEVELS.b1,
      status: 'OPEN',
      start: daysFromNow(7),
      placesAvailable: 10,
      enrollmentsCount: 6,
    }),
    makeSession({
      assessment: ASSESSMENTS.delf,
      level: LEVELS.a2,
      status: 'LOCKED',
      start: daysFromNow(10),
      placesAvailable: 20,
      enrollmentsCount: 2,
    }),
    makeSession({
      assessment: ASSESSMENTS.tcf,
      level: LEVELS.b1,
      status: 'OPEN',
      start: daysFromNow(14),
      placesAvailable: 0,
      enrollmentsCount: 4,
    }),
    makeSession({
      assessment: ASSESSMENTS.delf,
      level: LEVELS.b2,
      status: 'DRAFT',
      start: daysFromNow(60),
      placesAvailable: 15,
      enrollmentsCount: 0,
    }),
    makeSession({
      assessment: ASSESSMENTS.tcf,
      level: LEVELS.a2,
      status: 'CANCELLED',
      start: daysFromNow(90),
      placesAvailable: 15,
      enrollmentsCount: 0,
    }),
  ];
}

let invoiceCounter = 0;

export function makeInvoice({
  status = 'ISSUED',
  totalTTC = 120,
  businessType = 'ENROLLMENT',
  invoiceType = 'INVOICE',
  daysAgo = 1,
} = {}) {
  invoiceCounter += 1;
  const id = `e2e-invoice-${String(invoiceCounter).padStart(4, '0')}`;
  return {
    '@id': `/api/invoices/${id}`,
    id,
    invoiceNumber: `FAC-2026-${String(invoiceCounter).padStart(4, '0')}`,
    invoiceDate: daysFromNow(-daysAgo),
    invoiceType,
    businessType,
    status,
    totalHT: Math.round((totalTTC / 1.2) * 100) / 100,
    totalTTC,
    currency: 'EUR',
  };
}

/**
 * Factures : 3 payées (390 €), 2 émises en attente (250 €), 1 brouillon (pas encore dû),
 * 1 annulée, 1 commission exclue.
 */
export function makeDashboardInvoices() {
  return [
    makeInvoice({ status: 'PAID', totalTTC: 150, daysAgo: 20 }),
    makeInvoice({ status: 'PAID', totalTTC: 120, daysAgo: 6 }),
    makeInvoice({ status: 'PAID', totalTTC: 120, daysAgo: 2 }),
    makeInvoice({ status: 'ISSUED', totalTTC: 100, daysAgo: 1 }),
    makeInvoice({ status: 'ISSUED', totalTTC: 150, daysAgo: 3 }),
    makeInvoice({ status: 'DRAFT', totalTTC: 50, daysAgo: 4 }),
    makeInvoice({ status: 'CANCELLED', totalTTC: 80, daysAgo: 30 }),
    makeInvoice({ status: 'PAID', totalTTC: 999, businessType: 'PLATFORM_COMMISSION', daysAgo: 0 }),
  ];
}

let enrollmentCounter = 0;

export function makeEnrollment({
  firstname,
  lastname,
  daysAgo = 1,
  status = 'ACTIVE',
  assessment = ASSESSMENTS.delf,
} = {}) {
  enrollmentCounter += 1;
  const id = `e2e-enrollment-${String(enrollmentCounter).padStart(4, '0')}`;
  return {
    '@id': `/api/enrollment-sessions/${id}`,
    id,
    referenceNumber: `DOS-${String(1000 + enrollmentCounter)}`,
    registrationDate: daysFromNow(-daysAgo, 12),
    status,
    user: {
      '@id': `/api/users/${id}-user`,
      id: `${id}-user`,
      firstname,
      lastname,
      email: `${firstname.toLowerCase()}.${lastname.toLowerCase()}@candidat.test`,
    },
    session: { '@id': '/api/sessions/x', id: 'x', assessment },
  };
}

/** 6 inscriptions récentes dont 1 annulée, 1 trop ancienne (> 7 jours). */
export function makeDashboardEnrollments() {
  return [
    makeEnrollment({ firstname: 'Alice', lastname: 'Durand', daysAgo: 1 }),
    makeEnrollment({
      firstname: 'Bruno',
      lastname: 'Leroy',
      daysAgo: 2,
      assessment: ASSESSMENTS.tcf,
    }),
    makeEnrollment({ firstname: 'Chloé', lastname: 'Moreau', daysAgo: 0 }),
    makeEnrollment({ firstname: 'David', lastname: 'Simon', daysAgo: 3, status: 'CANCELLED' }),
    makeEnrollment({ firstname: 'Emma', lastname: 'Laurent', daysAgo: 4 }),
    makeEnrollment({ firstname: 'Félix', lastname: 'Michel', daysAgo: 5 }),
    makeEnrollment({ firstname: 'Gina', lastname: 'Garcia', daysAgo: 6 }),
    makeEnrollment({ firstname: 'Henri', lastname: 'Roux', daysAgo: 12 }),
  ];
}

// ----------------------------------------------------------------------

const instituteApi = (suffix = '') => new RegExp(`^/api/institutes/${INSTITUTE_ID}${suffix}/?$`);

/**
 * Connecte un membre de l'institut et simule les endpoints de la fiche.
 * `institute` est l'état côté serveur : un PATCH le met à jour (refetch cohérent).
 * `onPatch(body, route)` permet de remplacer la réponse du PATCH.
 * `extraRoutes` passent avant les routes de la fiche.
 */
export async function mockFiche(
  page,
  {
    role = 'institute_admin',
    institute = makeInstitute(),
    sessions = makeDashboardSessions(),
    memberships = makeTeam(),
    invoices = makeDashboardInvoices(),
    enrollments = makeDashboardEnrollments(),
    onPatch,
    instituteDelay,
    extraRoutes = [],
  } = {}
) {
  const state = { institute: { ...institute }, patches: [], instituteGets: 0 };

  const routes = [
    ...extraRoutes,
    [
      instituteApi(),
      async (route, request) => {
        if (request.method() === 'PATCH') {
          const body = request.postDataJSON();
          state.patches.push(body);
          if (onPatch) return onPatch(body, route);
          state.institute = { ...state.institute, ...body };
          return route.fulfill(json(state.institute));
        }
        state.instituteGets += 1;
        if (instituteDelay) await instituteDelay;
        return route.fulfill(json(state.institute));
      },
    ],
    [instituteApi('/memberships'), collection(memberships)],
    [instituteApi('/sessions'), collection(sessions)],
    [instituteApi('/invoices'), collection(invoices)],
    [instituteApi('/enrollments'), collection(enrollments)],
  ];

  const { unmocked } = await mockApi(page, { role, routes });
  return { state, unmocked };
}

export { USER_ID, INSTITUTE_ID };
