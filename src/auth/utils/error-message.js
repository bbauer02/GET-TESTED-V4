// ----------------------------------------------------------------------

export const DEFAULT_ERROR_MESSAGE = 'Une erreur est survenue. Veuillez réessayer.';

/**
 * Message affichable d'une erreur.
 * Les erreurs du client axios (`src/lib/axios.js`) ne portent un `message` que s'il est utile
 * à l'utilisateur (message de l'API en français, ou message par code HTTP) : à défaut, on
 * renvoie `fallback` (message générique en français par défaut).
 */
export function getErrorMessage(error, fallback = DEFAULT_ERROR_MESSAGE) {
  if (typeof error === 'string') {
    return error || fallback;
  }

  if (typeof error === 'object' && error !== null && typeof error.message === 'string') {
    return error.message || fallback;
  }

  return fallback;
}
