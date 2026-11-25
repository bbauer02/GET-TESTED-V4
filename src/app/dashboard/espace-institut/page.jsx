'use client';

import { useEffect } from 'react';

import { paths } from 'src/routes/paths';
import { useRouter } from 'src/routes/hooks';

import { LoadingScreen } from 'src/components/loading-screen';

import { useAuthContext } from 'src/auth/hooks';

// ----------------------------------------------------------------------

// Accueil de l'espace institut selon le rôle : la fiche pour l'admin et le personnel,
// les sessions pour l'examinateur (qui n'a pas accès à la fiche)
export default function EspaceInstitutPage() {
  const router = useRouter();
  const { user, loading } = useAuthContext();

  useEffect(() => {
    if (loading) return;

    const roles = Array.isArray(user?.roles) ? user.roles : [user?.role];
    const canSeeFiche = roles.includes('institute_admin') || roles.includes('institute_staff');
    const isTeacher = roles.includes('institute_teacher');

    router.replace(
      !canSeeFiche && isTeacher ? paths.dashboard.espaceInstitut.sessions : paths.dashboard.espaceInstitut.fiche
    );
  }, [loading, router, user]);

  return <LoadingScreen />;
}
