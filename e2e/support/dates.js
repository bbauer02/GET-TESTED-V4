// Dates relatives au jour d'exécution des tests (heure de Paris, comme le navigateur de test),
// pour que les jeux de données ne deviennent pas « passés » avec le temps.

const TIME_ZONE = 'Europe/Paris';

// Mois abrégés de dayjs (locale fr), utilisés par fDate / fDateTime
const MONTHS_SHORT = [
  'janv.',
  'févr.',
  'mars',
  'avr.',
  'mai',
  'juin',
  'juil.',
  'août',
  'sept.',
  'oct.',
  'nov.',
  'déc.',
];

const pad = (n) => String(n).padStart(2, '0');

/** Composantes (année, mois, jour, heure, minute) d'un instant, en heure de Paris. */
function parisParts(date) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);
  const get = (type) => Number(parts.find((p) => p.type === type).value);
  return { year: get('year'), month: get('month'), day: get('day'), hour: get('hour'), minute: get('minute') };
}

/** Instant correspondant à une heure murale de Paris. */
function fromParis(year, month, day, hour, minute) {
  const guess = Date.UTC(year, month - 1, day, hour, minute);
  const p = parisParts(new Date(guess));
  const offset = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - guess;
  return new Date(guess - offset);
}

/**
 * Jour J + `days` (heure de Paris) à `hour`:`minute`.
 * Ex. : `inDays(20, 9)` = dans 20 jours à 09:00 ; `inDays(-30)` = il y a 30 jours.
 */
export function inDays(days, hour = 9, minute = 0) {
  const today = parisParts(new Date());
  // Midi UTC du jour cible : évite les effets de bord des changements d'heure
  const target = new Date(Date.UTC(today.year, today.month - 1, today.day + days, 12));
  return fromParis(target.getUTCFullYear(), target.getUTCMonth() + 1, target.getUTCDate(), hour, minute);
}

/** ISO 8601 (format des réponses de l'API). */
export const iso = (date) => date.toISOString();

/** Saisie clavier d'un sélecteur date + heure : JJMMAAAAHHmm. */
export function typedDateTime(date) {
  const p = parisParts(date);
  return `${pad(p.day)}${pad(p.month)}${p.year}${pad(p.hour)}${pad(p.minute)}`;
}

/** Date au format JJ/MM/AAAA. */
export function slashDate(date) {
  const p = parisParts(date);
  return `${pad(p.day)}/${pad(p.month)}/${p.year}`;
}

/** Date au format de fDate (« 14 nov. 2026 »). */
export function shortDate(date) {
  const p = parisParts(date);
  return `${pad(p.day)} ${MONTHS_SHORT[p.month - 1]} ${p.year}`;
}

/** Date et heure au format de fDateTime (« 14 nov. 2026 09:00 »). */
export function shortDateTime(date) {
  const p = parisParts(date);
  return `${shortDate(date)} ${pad(p.hour)}:${pad(p.minute)}`;
}

/** Échappe un texte pour l'insérer dans une expression régulière. */
export const escapeRegExp = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Jour du mois (heure de Paris). */
export const dayOfMonth = (date) => parisParts(date).day;

/** Même mois (heure de Paris) ? */
export function sameMonth(a, b) {
  const pa = parisParts(a);
  const pb = parisParts(b);
  return pa.year === pb.year && pa.month === pb.month;
}
