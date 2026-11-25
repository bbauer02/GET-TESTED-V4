// Jeux de données de test, au format des réponses de l'API (groupe de sérialisation session:read).

import { USER_ID } from './api-mock';

let counter = 0;

export const ASSESSMENTS = {
  tcf: { '@id': '/api/assessments/tcf', id: 'tcf', label: 'TCF Canada' },
  delf: { '@id': '/api/assessments/delf', id: 'delf', label: 'DELF Tout public' },
  toeic: { '@id': '/api/assessments/toeic', id: 'toeic', label: 'TOEIC' },
};

export const LEVELS = {
  a2: { '@id': '/api/levels/a2', id: 'a2', label: 'A2' },
  b1: { '@id': '/api/levels/b1', id: 'b1', label: 'B1' },
  b2: { '@id': '/api/levels/b2', id: 'b2', label: 'B2' },
};

/**
 * Une session. `examinators` : ids des examinateurs de son épreuve (par défaut aucun).
 */
export function makeSession({
  assessment = ASSESSMENTS.delf,
  level = LEVELS.b1,
  status = 'OPEN',
  start = '2026-11-14T09:00:00+01:00',
  end = '2026-11-14T17:30:00+01:00',
  placesAvailable = 20,
  enrollmentsCount = 3,
  examinators = [],
} = {}) {
  counter += 1;
  const id = `e2e-session-${String(counter).padStart(4, '0')}`;
  return {
    '@id': `/api/sessions/${id}`,
    id,
    start,
    end,
    limitDateSubscribe: null,
    placesAvailable,
    status,
    assessment,
    level,
    enrollmentsCount,
    scheduledExams: [
      {
        '@id': `/api/scheduled_exams/${id}-exam`,
        id: `${id}-exam`,
        examinators: examinators.map((userId) => `/api/users/${userId}`),
      },
    ],
    documentPublications: [],
  };
}

/** 12 sessions variées : 2 pages avec 5 lignes par page, tous les statuts, 3 tests. */
export function makeSessionCatalog() {
  return [
    makeSession({
      assessment: ASSESSMENTS.tcf,
      level: LEVELS.b2,
      status: 'OPEN',
      examinators: [USER_ID],
    }),
    makeSession({ assessment: ASSESSMENTS.tcf, level: LEVELS.b1, status: 'OPEN' }),
    makeSession({ assessment: ASSESSMENTS.tcf, level: LEVELS.b2, status: 'DRAFT' }),
    makeSession({
      assessment: ASSESSMENTS.delf,
      level: LEVELS.a2,
      status: 'DRAFT',
      examinators: [USER_ID],
    }),
    makeSession({ assessment: ASSESSMENTS.delf, level: LEVELS.b1, status: 'LOCKED' }),
    makeSession({ assessment: ASSESSMENTS.delf, level: LEVELS.b2, status: 'VALIDATED' }),
    makeSession({ assessment: ASSESSMENTS.delf, level: LEVELS.b1, status: 'CANCELLED' }),
    makeSession({ assessment: ASSESSMENTS.toeic, level: null, status: 'OPEN' }),
    makeSession({ assessment: ASSESSMENTS.toeic, level: null, status: 'OPEN' }),
    makeSession({ assessment: ASSESSMENTS.toeic, level: null, status: 'LOCKED' }),
    makeSession({ assessment: ASSESSMENTS.toeic, level: null, status: 'VALIDATED' }),
    makeSession({ assessment: ASSESSMENTS.tcf, level: LEVELS.a2, status: 'DRAFT' }),
  ];
}
