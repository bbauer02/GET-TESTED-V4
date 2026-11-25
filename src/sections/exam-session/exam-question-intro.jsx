'use client';

import Typography from '@mui/material/Typography';

import { ExamMedia } from './exam-media';

// ----------------------------------------------------------------------

// En-tête commun : énoncé (sauf s'il est rendu par la question elle-même), consigne, médias, aide
export function ExamQuestionIntro({ question, hint, showText = true }) {
  return (
    <>
      {showText && question.text && (
        <Typography variant="h6" sx={{ mb: 1, whiteSpace: 'pre-wrap' }}>
          {question.text}
        </Typography>
      )}

      {question.instruction && (
        <Typography variant="body2" color="text.secondary" sx={{ mb: 1, fontStyle: 'italic' }}>
          {question.instruction}
        </Typography>
      )}

      <ExamMedia medias={question.medias} />

      {hint && (
        <Typography variant="caption" color="text.secondary" sx={{ mb: 2, display: 'block' }}>
          {hint}
        </Typography>
      )}
    </>
  );
}
