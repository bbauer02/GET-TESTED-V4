/**
 * Capital social affichable. Le champ est un texte libre (« 10000 », « 50 000 € ») :
 * la devise n'est ajoutée que si elle n'a pas été saisie.
 */
export function formatShareCapital(value) {
  const text = String(value ?? '').trim();
  if (!text) return '';

  return /€|eur/i.test(text) ? text : `${text} €`;
}
