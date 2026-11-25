import axios from 'axios';

import { CONFIG } from 'src/global-config';

// ----------------------------------------------------------------------

const axiosInstance = axios.create({
  baseURL: CONFIG.serverUrl,
  headers: {
    'Content-Type': 'application/json',
    Accept: 'application/ld+json',
  },
});

axiosInstance.interceptors.request.use((config) => {
  if (config.data instanceof FormData) {
    delete config.headers['Content-Type'];
  }
  return config;
});

// ----------------------------------------------------------------------
// Renouvellement du token d'accès (JWT d'une heure) avec le refresh token

export const ACCESS_TOKEN_STORAGE_KEY = 'jwt_access_token';
export const REFRESH_TOKEN_STORAGE_KEY = 'jwt_refresh_token';
const REFRESH_URL = '/api/auth/token/refresh';
const AUTH_URLS = ['/api/auth/login', '/api/auth/register', REFRESH_URL];

// Client sans intercepteur, pour ne pas boucler pendant le renouvellement
const rawAxios = axios.create({
  baseURL: CONFIG.serverUrl,
  headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
});

let refreshPromise = null;

/**
 * Échange le refresh token contre un nouveau couple de tokens.
 * Les appels simultanés partagent la même requête (le refresh token est à usage unique).
 * Retourne le nouveau token d'accès, ou null si la session ne peut pas être prolongée.
 */
export function refreshAccessToken() {
  if (refreshPromise) return refreshPromise;

  refreshPromise = (async () => {
    const refreshToken = sessionStorage.getItem(REFRESH_TOKEN_STORAGE_KEY);
    if (!refreshToken) return null;

    try {
      const { data } = await rawAxios.post(REFRESH_URL, { refresh_token: refreshToken });
      sessionStorage.setItem(ACCESS_TOKEN_STORAGE_KEY, data.access_token);
      if (data.refresh_token) {
        sessionStorage.setItem(REFRESH_TOKEN_STORAGE_KEY, data.refresh_token);
      }
      axiosInstance.defaults.headers.common.Authorization = `Bearer ${data.access_token}`;
      return data.access_token;
    } catch {
      return null;
    } finally {
      refreshPromise = null;
    }
  })();

  return refreshPromise;
}

/**
 * Déconnexion : supprime le refresh token côté serveur (client brut : ni jeton d'accès, ni renouvellement).
 */
export async function revokeRefreshToken() {
  let refreshToken = null;
  try {
    refreshToken = sessionStorage.getItem(REFRESH_TOKEN_STORAGE_KEY);
  } catch {
    return;
  }
  if (!refreshToken) return;

  try {
    await rawAxios.post('/api/auth/logout', { refresh_token: refreshToken });
  } catch {
    // la déconnexion locale a lieu dans tous les cas
  }
}

// ----------------------------------------------------------------------
// Messages d'erreur affichables

// Messages génériques ou techniques (Symfony, API Platform, JWT) : jamais montrés tels quels
const TECHNICAL_API_MESSAGES = [
  /^access denied/i,
  /^not found\.?$/i,
  /^the user doesn't have/i,
  /^an error occurred\.?$/i,
  /^internal server error\.?$/i,
  /^bad request\.?$/i,
  /^unauthorized\.?$/i,
  /^forbidden\.?$/i,
  /^invalid credentials\.?$/i,
  /^(expired|invalid) jwt token\.?$/i,
  /^jwt token not found\.?$/i,
  /^full authentication is required/i,
  /^method not allowed/i,
  /^no route found/i,
  /^the content-type .* is not supported/i,
  /^the input data is misformatted/i,
  /^syntax error/i,
  /^invalid iri/i,
  /^item not found for/i,
  /^unable to generate an iri/i,
  /^nested documents for attribute/i,
  /^cannot create an instance of/i,
  /^the type of the .* attribute must be/i,
  /^proxy error$/i,
];

// Message par code HTTP quand l'API ne fournit rien d'utile
const HTTP_STATUS_MESSAGES = {
  401: 'Votre session a expiré. Veuillez vous reconnecter.',
  403: "Vous n'avez pas les droits nécessaires pour effectuer cette action.",
  413: 'Le fichier envoyé est trop volumineux.',
  429: 'Trop de tentatives. Veuillez réessayer dans quelques instants.',
};

/** Texte brut renvoyé par l'API (pour les logs ou un traitement spécifique par l'appelant). */
function getRawApiMessage(data) {
  if (!data || typeof data !== 'object') return '';
  const raw = data['hydra:description'] || data.detail || data.description || data.message || '';
  return typeof raw === 'string' ? raw.trim() : '';
}

/**
 * Message affichable à l'utilisateur, ou chaîne vide :
 * - erreurs de validation : messages des violations, sans le nom du champ ;
 * - sinon le message de l'API s'il est explicite (pas d'erreur 500 ni de message technique) ;
 * - sinon un message français selon le code HTTP (403, 429…), ou rien.
 */
function getUserMessage(status, data, isAuthRequest) {
  const violations = Array.isArray(data?.violations) ? data.violations : [];
  const violationMessages = [
    ...new Set(violations.map((violation) => violation?.message).filter(Boolean)),
  ];
  if (violationMessages.length) {
    return violationMessages.join(' ');
  }

  const raw = status === 500 ? '' : getRawApiMessage(data);
  if (raw && !TECHNICAL_API_MESSAGES.some((pattern) => pattern.test(raw))) {
    return raw;
  }

  // Connexion / inscription : l'écran gère lui-même les 401 (identifiants invalides)
  if (status === 401 && isAuthRequest) return '';

  return HTTP_STATUS_MESSAGES[status] || '';
}

axiosInstance.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error?.config;

    // Token expiré : on le renouvelle une fois puis on rejoue la requête
    if (
      error?.response?.status === 401 &&
      originalRequest &&
      !originalRequest._retry &&
      !AUTH_URLS.some((url) => originalRequest.url?.startsWith(url))
    ) {
      originalRequest._retry = true;
      const newToken = await refreshAccessToken();
      if (newToken) {
        originalRequest.headers = {
          ...originalRequest.headers,
          Authorization: `Bearer ${newToken}`,
        };
        return axiosInstance(originalRequest);
      }
    }

    const status = error?.response?.status;
    const data = error?.response?.data;
    const isAuthRequest = AUTH_URLS.some((url) => originalRequest?.url?.startsWith(url));
    const detail = getRawApiMessage(data);
    const message = getUserMessage(status, data, isAuthRequest);

    // Statuts attendus par l'appelant (ex. 404 = ressource pas encore créée) : pas de log
    if (!originalRequest?.expectedStatuses?.includes(status)) {
      console.error('Axios error:', status ?? '', detail || error?.message);
    }

    // Erreur enrichie : `message` ne contient qu'un message affichable (vide sinon, l'appelant
    // affiche alors son propre message), plus le code HTTP, le texte brut de l'API et les
    // erreurs de validation par champ (API Platform)
    const enrichedError = new Error(message);
    enrichedError.status = status;
    enrichedError.detail = detail;
    enrichedError.violations = Array.isArray(data?.violations) ? data.violations : [];
    return Promise.reject(enrichedError);
  }
);

export default axiosInstance;

// ----------------------------------------------------------------------

export const fetcher = async (args) => {
  try {
    const [url, config] = Array.isArray(args) ? args : [args, {}];

    const res = await axiosInstance.get(url, config);

    return res.data;
  } catch (error) {
    console.error('Fetcher failed:', error);
    throw error;
  }
};

// ----------------------------------------------------------------------

/**
 * Extract collection items from API response (handles JSON-LD, Hydra, and plain array).
 */
export function extractMembers(data) {
  if (Array.isArray(data)) return data;
  return data?.['hydra:member'] ?? data?.member ?? [];
}

/**
 * Extract total count from API response.
 */
export function extractTotalItems(data) {
  if (Array.isArray(data)) return data.length;
  return data?.['hydra:totalItems'] ?? data?.totalItems ?? 0;
}

// ----------------------------------------------------------------------

/**
 * Normalize API response: Symfony serializes `isOption` as `option` and `isWritten` as `written`.
 * This helper adds the `is*` aliases so the front can use them consistently.
 */
export function normalizeExam(exam) {
  if (!exam) return exam;
  return {
    ...exam,
    isOption: exam.isOption ?? exam.option ?? false,
    isWritten: exam.isWritten ?? exam.written ?? false,
  };
}

// ----------------------------------------------------------------------

export const endpoints = {
  user: {
    update: '/api/users/me/',
    list: '/api/users/',
    details: '/api/users',
    create: '/api/auth/register/',
    invite: '/api/admin/users/invite',
    changePassword: '/api/me/change-password',
    uploadAvatar: '/api/users/me/avatar/',
    phoneSendCode: '/api/users/me/phone/send-code',
    phoneVerifyCode: '/api/users/me/phone/verify-code',
  },
  chat: '/api/chat/',
  kanban: '/api/kanban/',
  calendar: '/api/calendar/',
  auth: {
    me: '/api/users/me/',
    signIn: '/api/auth/login/',
    signUp: '/api/auth/register/',
    refresh: '/api/auth/token/refresh',
    invitation: (token) => `/api/auth/invitation/${token}`,
    acceptInvitation: (token) => `/api/auth/accept-invitation/${token}`,
    forgotPassword: '/api/auth/forgot-password',
    resetPassword: (token) => `/api/auth/reset-password/${token}`,
  },
  mail: {
    list: '/api/mail/list/',
    details: '/api/mail/details/',
    labels: '/api/mail/labels/',
  },
  post: {
    list: '/api/post/list/',
    details: '/api/post/details/',
    latest: '/api/post/latest/',
    search: '/api/post/search/',
  },
  product: {
    list: '/api/product/list/',
    details: '/api/product/details/',
    search: '/api/product/search/',
  },
  institute: {
    list: '/api/institutes',
    details: '/api/institutes',
    status: (id) => `/api/institutes/${id}/status`,
    memberships: (id) => `/api/institutes/${id}/memberships`,
    membership: (membershipId) => `/api/institute-memberships/${membershipId}`,
    inviteMember: (id) => `/api/institutes/${id}/memberships/invite`,
    examCenters: (id) => `/api/institutes/${id}/exam-centers`,
    sessions: (id) => `/api/institutes/${id}/sessions`,
    stripeConnect: (id) => `/api/institutes/${id}/stripe/connect`,
    stripeSession: (id) => `/api/institutes/${id}/stripe/session`,
    stripeStatus: (id) => `/api/institutes/${id}/stripe/status`,
  },
  assessment: {
    list: '/api/assessments',
    details: '/api/assessments',
  },
  level: {
    list: '/api/levels',
    create: '/api/levels',
  },
  exam: {
    list: '/api/exams',
    details: '/api/exams',
  },
  skill: {
    list: '/api/skills',
    details: '/api/skills',
  },
  publicStats: '/api/public/stats',
  admin: {
    stats: '/api/admin/stats',
  },
  session: {
    list: '/api/sessions',
    details: (id) => `/api/sessions/${id}`,
    enroll: (id) => `/api/sessions/${id}/enroll`,
    scheduledExams: (id) => `/api/sessions/${id}/scheduled-exams`,
    documentPublications: (id) => `/api/sessions/${id}/document-publications`,
    cancelPreview: (id) => `/api/sessions/${id}/cancel-preview`,
    documentsBatch: (id) => `/api/sessions/${id}/documents/batch`,
  },
  enrollment: {
    myEnrollments: '/api/users/me/enrollments',
    details: (id) => `/api/enrollment-sessions/${id}`,
    instituteEnrollments: (instituteId) => `/api/institutes/${instituteId}/enrollments`,
    transfer: (id) => `/api/enrollment-sessions/${id}/transfer`,
    refundPreview: (id) => `/api/enrollment-sessions/${id}/refund-preview`,
    sendSms: (id) => `/api/enrollment-sessions/${id}/send-sms`,
    documents: (id) => `/api/enrollment-sessions/${id}/documents`,
  },
  examCenter: {
    details: (id) => `/api/exam-centers/${id}`,
  },
  examSession: {
    start: (id) => `/api/enrollment-exams/${id}/start`,
    answer: (id) => `/api/enrollment-exams/${id}/answer`,
    finish: (id) => `/api/enrollment-exams/${id}/finish`,
  },
  invoice: {
    list: '/api/invoices',
    details: (id) => `/api/invoices/${id}`,
    checkout: (id) => `/api/invoices/${id}/checkout`,
    verifyPayment: (id) => `/api/invoices/${id}/verify-payment`,
    issue: (id) => `/api/invoices/${id}/issue`,
    payments: (id) => `/api/invoices/${id}/payments`,
    instituteInvoices: (instituteId) => `/api/institutes/${instituteId}/invoices`,
  },
  payment: {
    complete: (id) => `/api/payments/${id}/complete`,
    fail: (id) => `/api/payments/${id}/fail`,
    refund: (id) => `/api/payments/${id}/refund`,
  },
  documentTemplate: {
    list: (instituteId) => `/api/institutes/${instituteId}/document-templates`,
    details: '/api/document-templates',
    create: (instituteId) => `/api/institutes/${instituteId}/document-templates`,
    masterList: '/api/admin/document-templates',
    masterCreate: '/api/admin/document-templates',
  },
  documentType: {
    list: '/api/document-types',
    details: '/api/document-types',
  },
  question: {
    list: '/api/questions',
    details: (id) => `/api/questions/${id}`,
    createMcq: '/api/mcq-questions',
    createFillBlank: '/api/fill-blank-questions',
    createHighlight: '/api/highlight-questions',
    createOrdering: '/api/ordering-questions',
    createMatching: '/api/matching-questions',
  },
  subject: {
    details: (id) => `/api/subjects/${id}`,
    forScheduledExam: (scheduledExamId) => `/api/scheduled-exams/${scheduledExamId}/subject`,
    lock: (id) => `/api/subjects/${id}/lock`,
    archive: (id) => `/api/subjects/${id}/archive`,
    questions: (subjectId) => `/api/subjects/${subjectId}/questions`,
  },
  subjectCompositionRule: {
    list: '/api/subject_composition_rules',
    details: (id) => `/api/subject_composition_rules/${id}`,
  },
};
