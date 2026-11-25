'use client';

import { useMemo, useState, useCallback } from 'react';

import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import Paper from '@mui/material/Paper';
import Typography from '@mui/material/Typography';
import IconButton from '@mui/material/IconButton';

import { useTranslate } from 'src/locales';

import { Iconify } from 'src/components/iconify';

import { ExamQuestionIntro } from './exam-question-intro';

// ----------------------------------------------------------------------

// Le composant est remonté à chaque question (key dans ExamQuestionRenderer) : l'état initial suffit
export function ExamQuestionOrdering({ question, answer, onAnswer }) {
  const { t } = useTranslate('exam_session');

  const initialItems = useMemo(() => question.items || [], [question.items]);

  const [orderedItems, setOrderedItems] = useState(() => {
    if (!answer?.order?.length) return [...initialItems];

    // Ordre enregistré, puis éléments absents de la réponse (sécurité)
    const fromAnswer = answer.order
      .map((id) => initialItems.find((item) => String(item.id) === String(id)))
      .filter(Boolean);
    const missing = initialItems.filter((item) => !fromAnswer.includes(item));
    return [...fromAnswer, ...missing];
  });

  const moveItem = useCallback(
    (from, to) => {
      if (to < 0 || to >= orderedItems.length) return;
      const next = [...orderedItems];
      [next[from], next[to]] = [next[to], next[from]];
      setOrderedItems(next);
      onAnswer({ order: next.map((item) => String(item.id)) });
    },
    [orderedItems, onAnswer]
  );

  return (
    <Box sx={{ flex: 1 }}>
      <ExamQuestionIntro question={question} hint={t('ordering_hint')} />

      <Stack spacing={1}>
        {orderedItems.map((item, index) => (
          <Paper
            key={item.id}
            variant="outlined"
            sx={{
              p: 1.5,
              display: 'flex',
              alignItems: 'center',
              gap: 1.5,
              '&:hover': { bgcolor: 'action.hover' },
            }}
          >
            <Typography
              variant="subtitle2"
              sx={{
                width: 28,
                height: 28,
                borderRadius: '50%',
                bgcolor: 'primary.main',
                color: 'primary.contrastText',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
                fontSize: '0.75rem',
              }}
            >
              {index + 1}
            </Typography>

            <Typography variant="body1" sx={{ flex: 1 }}>
              {item.text || item.label}
            </Typography>

            <Stack direction="row" spacing={0.5}>
              <IconButton
                size="small"
                aria-label={t('ordering_move_up')}
                onClick={() => moveItem(index, index - 1)}
                disabled={index === 0}
              >
                <Iconify icon="solar:arrow-up-line-duotone" width={18} />
              </IconButton>
              <IconButton
                size="small"
                aria-label={t('ordering_move_down')}
                onClick={() => moveItem(index, index + 1)}
                disabled={index === orderedItems.length - 1}
              >
                <Iconify icon="solar:arrow-down-line-duotone" width={18} />
              </IconButton>
            </Stack>
          </Paper>
        ))}
      </Stack>
    </Box>
  );
}
