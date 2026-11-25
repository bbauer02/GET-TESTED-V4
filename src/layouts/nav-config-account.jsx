import { paths } from 'src/routes/paths';

import { Iconify } from 'src/components/iconify';

// ----------------------------------------------------------------------

/**
 * Page d'accueil de l'espace institut selon le rôle dans l'institut : la fiche est réservée
 * à l'ADMIN et au personnel, l'examinateur (TEACHER) arrive sur ses sessions.
 */
export function getInstituteHomePath(membershipRole) {
  return membershipRole === 'TEACHER'
    ? paths.dashboard.espaceInstitut.sessions
    : paths.dashboard.espaceInstitut.fiche;
}

/**
 * Menu du compte (avatar). `labelKey` est traduit via le namespace `layout`.
 * `home` bascule entre l'accueil public et le tableau de bord selon la page courante.
 * Mêmes règles de rôles que la navigation latérale (`nav-config-dashboard.jsx`).
 */
export const _account = [
  { labelKey: 'home', href: '/', icon: <Iconify icon="solar:home-angle-bold-duotone" /> },
  {
    labelKey: 'my_profile',
    href: paths.dashboard.profile,
    icon: <Iconify icon="custom:profile-duotone" />,
  },
  {
    labelKey: 'my_enrollments',
    href: paths.dashboard.mesInscriptions.root,
    icon: <Iconify icon="solar:notes-bold-duotone" />,
    excludedRoles: ['admin', 'institute_admin', 'institute_staff'],
  },
  {
    labelKey: 'institute_space',
    href: getInstituteHomePath('ADMIN'),
    icon: <Iconify icon="solar:buildings-2-bold-duotone" />,
    allowedRoles: ['institute_admin', 'institute_staff'],
  },
  {
    labelKey: 'institute_space',
    href: getInstituteHomePath('TEACHER'),
    icon: <Iconify icon="solar:buildings-2-bold-duotone" />,
    allowedRoles: ['institute_teacher'],
    excludedRoles: ['institute_admin', 'institute_staff'],
  },
];
