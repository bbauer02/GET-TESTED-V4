// L'API n'a qu'un type « mcq » pour les questions à choix : le QCU est un choix unique
// avec exactement une bonne réponse (poids 1).

export const QUESTION_TYPE_LABELS = {
  scu: 'QCU',
  mcq: 'QCM',
  fill_blank: 'Texte à trous',
  highlight: 'Surlignage',
  ordering: 'Ordonnancement',
  matching: 'Appariement',
};

export function isSingleChoiceQuestion(question) {
  if (question?.isMultipleAnswer !== false) return false;

  // Dans un sujet, l'API ne renvoie pas les poids (bonnes réponses masquées) : le choix unique suffit
  const weights = (question.choices || [])
    .map((choice) => choice?.weight)
    .filter((weight) => weight !== undefined);

  return !weights.length || weights.filter((weight) => Number(weight) >= 1).length === 1;
}

export function getQuestionTypeLabel(question) {
  const type = question?.type || question?.questionType || 'mcq';
  if (type === 'mcq' && isSingleChoiceQuestion(question)) return QUESTION_TYPE_LABELS.scu;

  return QUESTION_TYPE_LABELS[type] || type;
}
