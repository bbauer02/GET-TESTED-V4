'use client';

import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';

import { useTranslate } from 'src/locales';

// ----------------------------------------------------------------------

export function SearchNotFound({ query, sx, slotProps, ...other }) {
  const { t } = useTranslate('common');

  if (!query) {
    return (
      <Typography variant="body2" {...slotProps?.description}>
        {t('search_enter_keywords')}
      </Typography>
    );
  }

  return (
    <Box
      sx={[
        {
          gap: 1,
          display: 'flex',
          borderRadius: 1.5,
          textAlign: 'center',
          flexDirection: 'column',
        },
        ...(Array.isArray(sx) ? sx : [sx]),
      ]}
      {...other}
    >
      <Typography
        variant="h6"
        {...slotProps?.title}
        sx={[
          { color: 'text.primary' },
          ...(Array.isArray(slotProps?.title?.sx) ? slotProps.title.sx : [slotProps?.title?.sx]),
        ]}
      >
        {t('search_not_found_title')}
      </Typography>

      <Typography variant="body2" {...slotProps?.description}>
        {t('search_not_found_description')} <strong>{`« ${query} »`}</strong>.
        <br /> {t('search_not_found_hint')}
      </Typography>
    </Box>
  );
}
