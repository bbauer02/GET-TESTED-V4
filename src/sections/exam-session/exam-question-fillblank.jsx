'use client';

import { useMemo, useCallback } from 'react';

import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';

import { useTranslate } from 'src/locales';

import { ExamQuestionIntro } from './exam-question-intro';

// ----------------------------------------------------------------------

/**
 * L'énoncé contient le symbole de trou (`blankSymbol`, « ___ » par défaut) à chaque trou.
 * Le n-ième symbole correspond au n-ième trou de `slots` trié par position ;
 * la réponse est envoyée sous la forme { slots: { "<position>": "texte" } }.
 */
export function ExamQuestionFillBlank({ question, answer, onAnswer }) {
  const { t } = useTranslate('exam_session');

  const values = useMemo(() => answer?.slots || {}, [answer]);

  const { segments, blanks } = useMemo(() => {
    const text = question.text || '';
    const symbol = question.blankSymbol || '___';

    // Tri stable : à position égale, l'ordre envoyé par l'API est conservé
    const slots = (question.slots || [])
      .map((slot, index) => ({ slot, index }))
      .sort((a, b) => (a.slot.position ?? a.index) - (b.slot.position ?? b.index) || a.index - b.index)
      .map(({ slot }) => slot);

    const parts = text.split(symbol);
    const blankCount = Math.max(parts.length - 1, 0);

    // Un champ par trou de l'énoncé ; s'il y a plus de trous enregistrés que de symboles, les suivants sont ajoutés sous le texte
    const total = Math.max(blankCount, slots.length);
    const usedKeys = new Set();
    const list = Array.from({ length: total }, (_, i) => {
      let key = slots[i] ? String(slots[i].position ?? i) : String(i);
      // Clé déjà utilisée (données incohérentes) : on retombe sur le rang du trou
      if (usedKeys.has(key)) key = String(i);
      usedKeys.add(key);
      return { key, inline: i < blankCount };
    });

    return { segments: parts, blanks: list };
  }, [question.text, question.blankSymbol, question.slots]);

  const handleChange = useCallback(
    (key, value) => {
      onAnswer({ slots: { ...values, [key]: value } });
    },
    [values, onAnswer]
  );

  const renderField = (blank, index, inline) => (
    <TextField
      key={`blank-${blank.key}`}
      size="small"
      variant="outlined"
      placeholder={inline ? '…' : undefined}
      label={inline ? undefined : t('fillblank_blank_label', { index: index + 1 })}
      value={values[blank.key] ?? ''}
      onChange={(event) => handleChange(blank.key, event.target.value)}
      slotProps={{
        htmlInput: { 'aria-label': t('fillblank_blank_label', { index: index + 1 }) },
      }}
      sx={
        inline
          ? { width: 160, mx: 0.5, verticalAlign: 'middle', '& .MuiInputBase-input': { textAlign: 'center', py: 0.5 } }
          : { maxWidth: 360 }
      }
    />
  );

  const inlineBlanks = blanks.filter((blank) => blank.inline);
  const extraBlanks = blanks.filter((blank) => !blank.inline);

  return (
    <Box sx={{ flex: 1 }}>
      <ExamQuestionIntro question={question} hint={t('fillblank_hint')} showText={!inlineBlanks.length} />

      {inlineBlanks.length > 0 && (
        <Typography component="div" variant="body1" sx={{ lineHeight: 2.8, whiteSpace: 'pre-wrap', mb: 2 }}>
          {segments.map((segment, index) => (
            <span key={`segment-${index}`}>
              {segment}
              {index < inlineBlanks.length && renderField(inlineBlanks[index], index, true)}
            </span>
          ))}
        </Typography>
      )}

      {extraBlanks.length > 0 && (
        <Stack spacing={2}>
          {extraBlanks.map((blank, i) => renderField(blank, inlineBlanks.length + i, false))}
        </Stack>
      )}
    </Box>
  );
}
