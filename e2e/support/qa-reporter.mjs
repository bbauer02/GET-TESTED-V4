// Reporter Playwright qui reporte les résultats dans l'outil QA (GETTESTED-QA, http://localhost:3044).
// Activé seulement avec QA_SYNC=1. Un test est relié à une action QA par l'identifiant en tête
// de son titre (ex. « ig-session-list-07 · … »).
//
// Règles, pour ne jamais écraser le travail du testeur :
// - échec → KO (gravité « majeur » si aucune n'est posée) ;
// - succès → OK seulement si l'action était Non testée, KO ou N/A ; « À revoir » est conservé
//   (remarque d'ergonomie humaine) ;
// - la note humaine est conservée : seul le bloc « [E2E] » en fin de note est remplacé.

const QA_URL = process.env.QA_URL || 'http://localhost:3044';
const ID_PATTERN = /^([a-z]{2}-[a-z0-9-]+-\d+)\b/;
const AUTO_BLOCK = /\n*\[E2E [^\]]*\][\s\S]*$/;

const stripAnsi = (text) => text.replace(/\u001b\[[0-9;]*m/g, '');

export default class QaReporter {
  constructor() {
    this.enabled = process.env.QA_SYNC === '1';
    this.results = new Map();
  }

  onTestEnd(test, result) {
    if (!this.enabled) return;
    const id = ID_PATTERN.exec(test.title)?.[1];
    if (!id) return;

    // Avec des reprises, seul le dernier essai compte ; plusieurs tests pour une même action : le pire gagne
    const passed = result.status === 'passed' || result.status === 'skipped';
    const previous = this.results.get(id);
    if (previous && !previous.passed) return;

    const error = result.errors?.[0]?.message;
    this.results.set(id, {
      passed,
      title: test.title,
      error: error ? stripAnsi(error).split('\n').slice(0, 4).join(' ').slice(0, 400) : null,
    });
  }

  async onEnd() {
    if (!this.enabled || this.results.size === 0) return;

    let state;
    try {
      const res = await fetch(`${QA_URL}/api/state`);
      state = await res.json();
    } catch (error) {
      console.warn(`[qa-reporter] outil QA injoignable (${QA_URL}) : ${error.message}`);
      return;
    }

    const stamp = new Date().toLocaleString('fr-FR', { timeZone: 'Europe/Paris' });
    let updated = 0;

    for (const [id, outcome] of this.results) {
      const current = state.results.actions[id] || { status: 'todo' };
      const humanNote = (current.note || '').replace(AUTO_BLOCK, '');
      const autoBlock = outcome.passed
        ? `[E2E ${stamp}] ✅ Test automatique réussi.`
        : `[E2E ${stamp}] ❌ Test automatique en échec : ${outcome.error || 'voir e2e/.report'}`;

      const body = { note: humanNote ? `${humanNote}\n\n${autoBlock}` : autoBlock };

      if (!outcome.passed) {
        body.status = 'ko';
        if (!current.severity) body.severity = 'majeur';
      } else if (['todo', 'ko', 'na'].includes(current.status)) {
        body.status = 'ok';
        if (current.status === 'ko') body.severity = null;
      }

      try {
        const res = await fetch(`${QA_URL}/api/actions/${id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        });
        if (res.ok) updated += 1;
        else console.warn(`[qa-reporter] ${id} : HTTP ${res.status}`);
      } catch (error) {
        console.warn(`[qa-reporter] ${id} : ${error.message}`);
      }
    }

    console.log(`[qa-reporter] ${updated} action(s) mise(s) à jour dans l'outil QA (${QA_URL}).`);
  }
}
