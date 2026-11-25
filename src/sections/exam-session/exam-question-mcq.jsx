'use client';

import { useMemo, useCallback } from 'react';

import Box from '@mui/material/Box';
import Radio from '@mui/material/Radio';
import Checkbox from '@mui/material/Checkbox';
import FormGroup from '@mui/material/FormGroup';
import RadioGroup from '@mui/material/RadioGroup';
import FormControlLabel from '@mui/material/FormControlLabel';

import { useTranslate } from 'src/locales';

import { ExamQuestionIntro } from './exam-question-intro';

// ----------------------------------------------------------------------

export function ExamQuestionMcq({ question, answer, onAnswer }) {
  const { t } = useTranslate('exam_session');

  const choices = useMemo(() => question.choices || [], [question.choices]);
  // L'API envoie « isMultipleAnswer »
  const isMultiple = !!(question.isMultipleAnswer ?? question.isMultiple ?? false);
  const selectedIds = useMemo(() => answer?.choiceIds || [], [answer]);

  const handleSingleChange = useCallback((event) => {
    onAnswer({ choiceIds: [event.target.value] });
  }, [onAnswer]);

  const handleMultipleChange = useCallback((choiceId) => {
    const newIds = selectedIds.includes(choiceId)
      ? selectedIds.filter((id) => id !== choiceId)
      : [...selectedIds, choiceId];
    onAnswer({ choiceIds: newIds });
  }, [selectedIds, onAnswer]);

  const renderChoices = () => {
    if (isMultiple) {
      return (
        <FormGroup>
          {choices.map((choice) => (
            <FormControlLabel
              key={choice.id}
              control={
                <Checkbox
                  checked={selectedIds.includes(String(choice.id))}
                  onChange={() => handleMultipleChange(String(choice.id))}
                />
              }
              label={choice.text || choice.label}
              sx={{
                p: 1.5,
                mx: 0,
                mb: 1,
                borderRadius: 1,
                border: (theme) => `1px solid ${theme.vars.palette.divider}`,
                bgcolor: selectedIds.includes(String(choice.id)) ? 'primary.lighter' : 'transparent',
                '&:hover': { bgcolor: 'action.hover' },
              }}
            />
          ))}
        </FormGroup>
      );
    }

    return (
      <RadioGroup value={selectedIds[0] || ''} onChange={handleSingleChange}>
        {choices.map((choice) => (
          <FormControlLabel
            key={choice.id}
            value={String(choice.id)}
            control={<Radio />}
            label={choice.text || choice.label}
            sx={{
              p: 1.5,
              mx: 0,
              mb: 1,
              borderRadius: 1,
              border: (theme) => `1px solid ${theme.vars.palette.divider}`,
              bgcolor: selectedIds[0] === String(choice.id) ? 'primary.lighter' : 'transparent',
              '&:hover': { bgcolor: 'action.hover' },
            }}
          />
        ))}
      </RadioGroup>
    );
  };

  return (
    <Box sx={{ flex: 1 }}>
      <ExamQuestionIntro
        question={question}
        hint={isMultiple ? t('mcq_multiple_hint') : t('mcq_single_hint')}
      />

      {renderChoices()}
    </Box>
  );
}
