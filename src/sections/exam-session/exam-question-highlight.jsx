'use client';

import { useMemo, useCallback } from 'react';

import Box from '@mui/material/Box';
import { styled } from '@mui/material/styles';
import Typography from '@mui/material/Typography';

import { useTranslate } from 'src/locales';

import { ExamQuestionIntro } from './exam-question-intro';

// ----------------------------------------------------------------------

const HighlightZone = styled('span', {
  shouldForwardProp: (prop) => !['isSelected'].includes(prop),
})(({ theme, isSelected }) => ({
  cursor: 'pointer',
  padding: '2px 4px',
  borderRadius: 4,
  transition: theme.transitions.create(['background-color', 'color']),
  backgroundColor: isSelected ? theme.vars.palette.primary.main : theme.vars.palette.action.hover,
  color: isSelected ? theme.vars.palette.primary.contrastText : theme.vars.palette.text.primary,
  '&:hover': {
    backgroundColor: isSelected
      ? theme.vars.palette.primary.dark
      : theme.vars.palette.action.selected,
  },
}));

// ----------------------------------------------------------------------

export function ExamQuestionHighlight({ question, answer, onAnswer }) {
  const { t } = useTranslate('exam_session');

  const text = question.text || '';
  const selectedIds = useMemo(() => answer?.zoneIds || [], [answer]);

  // Zones de l'API : { id, startIndex, endIndex } (indices dans l'énoncé, fin exclue).
  // Les zones vides, hors du texte ou qui en chevauchent une autre sont proposées à part.
  const { inlineZones, otherZones } = useMemo(() => {
    const zones = (question.zones || []).map((zone, index) => ({
      ...zone,
      number: index + 1,
      start: Math.max(0, Number(zone.startIndex ?? zone.start ?? 0)),
      end: Math.min(text.length, Number(zone.endIndex ?? zone.end ?? 0)),
    }));

    const sorted = [...zones].sort((a, b) => a.start - b.start || a.end - b.end);
    const inline = [];
    const others = [];
    let lastEnd = 0;

    sorted.forEach((zone) => {
      if (zone.end > zone.start && zone.start >= lastEnd) {
        inline.push(zone);
        lastEnd = zone.end;
      } else {
        others.push(zone);
      }
    });

    return { inlineZones: inline, otherZones: others.sort((a, b) => a.number - b.number) };
  }, [question.zones, text.length]);

  const handleToggleZone = useCallback(
    (zoneId) => {
      const id = String(zoneId);
      const newIds = selectedIds.includes(id) ? selectedIds.filter((z) => z !== id) : [...selectedIds, id];
      onAnswer({ zoneIds: newIds });
    },
    [selectedIds, onAnswer]
  );

  const renderZone = (zone, content, style) => (
    <HighlightZone
      key={`zone-${zone.id}`}
      isSelected={selectedIds.includes(String(zone.id))}
      onClick={() => handleToggleZone(zone.id)}
      role="button"
      tabIndex={0}
      aria-pressed={selectedIds.includes(String(zone.id))}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          handleToggleZone(zone.id);
        }
      }}
      style={style}
    >
      {content}
    </HighlightZone>
  );

  const renderText = () => {
    const elements = [];
    let cursor = 0;

    inlineZones.forEach((zone) => {
      if (zone.start > cursor) {
        elements.push(<span key={`text-${cursor}`}>{text.slice(cursor, zone.start)}</span>);
      }
      elements.push(renderZone(zone, text.slice(zone.start, zone.end)));
      cursor = zone.end;
    });

    if (cursor < text.length) {
      elements.push(<span key={`text-${cursor}`}>{text.slice(cursor)}</span>);
    }

    return (
      <Typography variant="body1" component="div" sx={{ lineHeight: 2.2, whiteSpace: 'pre-wrap', mb: 2 }}>
        {elements}
      </Typography>
    );
  };

  return (
    <Box sx={{ flex: 1 }}>
      {/* L'énoncé est le texte à surligner : il n'est affiché qu'une fois, avec ses passages cliquables */}
      <ExamQuestionIntro question={question} hint={t('highlight_hint')} showText={false} />

      {renderText()}

      {otherZones.length > 0 && (
        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
          {otherZones.map((zone) =>
            renderZone(zone, t('highlight_zone_label', { index: zone.number }), {
              padding: '8px 16px',
            })
          )}
        </Box>
      )}
    </Box>
  );
}
