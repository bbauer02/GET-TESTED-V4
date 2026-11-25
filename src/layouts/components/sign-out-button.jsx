import { useCallback } from 'react';

import Button from '@mui/material/Button';

import { paths } from 'src/routes/paths';

import { useTranslate } from 'src/locales';

import { signOut } from 'src/auth/context/jwt/action';

// ----------------------------------------------------------------------

export function SignOutButton({ onClose, sx, ...other }) {
  const { t } = useTranslate('common');

  const handleLogout = useCallback(async () => {
    try {
      await signOut();
    } catch (error) {
      console.error(error);
    }
    onClose?.();

    // Déconnexion volontaire : rechargement complet vers la connexion, sans « returnTo ».
    // La mémoire de l'application (cache SWR, états) repart de zéro et la personne suivante
    // n'atterrit pas sur la page (ni ne voit les données) de la précédente.
    window.location.replace(paths.auth.jwt.signIn);
  }, [onClose]);

  return (
    <Button
      fullWidth
      variant="soft"
      size="large"
      color="error"
      onClick={handleLogout}
      sx={sx}
      {...other}
    >
      {t('logout')}
    </Button>
  );
}
