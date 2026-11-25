'use client';

import { useEffect } from 'react';

import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Typography from '@mui/material/Typography';

import { RouterLink } from 'src/routes/components';

import { useTranslate } from 'src/locales';
import { ServerErrorIllustration } from 'src/assets/illustrations';

import { Iconify } from 'src/components/iconify';

// ----------------------------------------------------------------------

/**
 * Contenu des pages d'erreur Next (`error.jsx`) : message en français, « Réessayer »
 * (nouvelle tentative du segment) et retour à l'accueil. Le détail technique reste en console.
 */
export function RouteErrorContent({ error, retry, reset, homeHref = '/', sx, ...other }) {
  const { t } = useTranslate('common');

  useEffect(() => {
    console.error(error);
  }, [error]);

  const handleRetry = () => (retry ?? reset)?.();

  return (
    <Box
      sx={[
        {
          py: 5,
          gap: 2,
          mx: 'auto',
          maxWidth: 480,
          display: 'flex',
          textAlign: 'center',
          alignItems: 'center',
          flexDirection: 'column',
        },
        ...(Array.isArray(sx) ? sx : [sx]),
      ]}
      {...other}
    >
      <Typography variant="h3">{t('error_page_title')}</Typography>

      <Typography sx={{ color: 'text.secondary' }}>{t('error_page_description')}</Typography>

      <ServerErrorIllustration sx={{ my: { xs: 3, sm: 6 }, height: 200 }} />

      <Box sx={{ gap: 1.5, display: 'flex', flexWrap: 'wrap', justifyContent: 'center' }}>
        <Button
          size="large"
          variant="contained"
          onClick={handleRetry}
          startIcon={<Iconify icon="solar:restart-bold" />}
        >
          {t('error_page_retry')}
        </Button>

        <Button component={RouterLink} href={homeHref} size="large" variant="outlined">
          {t('error_page_home')}
        </Button>
      </Box>
    </Box>
  );
}
