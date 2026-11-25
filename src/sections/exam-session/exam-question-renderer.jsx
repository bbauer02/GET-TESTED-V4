'use client';

import Typography from '@mui/material/Typography';

import { useTranslate } from 'src/locales';

import { ExamQuestionMcq } from './exam-question-mcq';
import { ExamQuestionOrdering } from './exam-question-ordering';
import { ExamQuestionMatching } from './exam-question-matching';
import { ExamQuestionFillBlank } from './exam-question-fillblank';
import { ExamQuestionHighlight } from './exam-question-highlight';

// ----------------------------------------------------------------------

const QUESTION_COMPONENTS = {
  mcq: ExamQuestionMcq,
  fill_blank: ExamQuestionFillBlank,
  highlight: ExamQuestionHighlight,
  ordering: ExamQuestionOrdering,
  matching: ExamQuestionMatching,
};

// ----------------------------------------------------------------------

export function ExamQuestionRenderer({ question, answer, onAnswer }) {
  const { t } = useTranslate('exam_session');

  if (!question) return null;

  const type = (question.type || '').toLowerCase();
  const Component = QUESTION_COMPONENTS[type];

  if (!Component) {
    return (
      <Typography variant="body2" color="error.main">
        {t('unsupported_type', { type: question.type })}
      </Typography>
    );
  }

  // key : chaque question repart d'un état neuf (sinon la remise en ordre reprend l'état de la question précédente)
  return (
    <Component
      key={question.subjectQuestionId || question.questionId || question.id}
      question={question}
      answer={answer}
      onAnswer={onAnswer}
    />
  );
}
