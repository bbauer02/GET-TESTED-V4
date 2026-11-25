'use client';

import { paths } from 'src/routes/paths';
import { usePathname } from 'src/routes/hooks';

import { useAuthContext } from 'src/auth/hooks';
import { RoleBasedGuard } from 'src/auth/guard';

// ----------------------------------------------------------------------

const stripTrailingSlash = (path) => (path || '').replace(/\/+$/, '');

export default function Layout({ children }) {
  const { user } = useAuthContext();
  const pathname = usePathname();

  // La liste des factures est réservée à l'admin plateforme ; le détail d'une facture
  // (/dashboard/invoice/[id]) reste ouvert aux rôles d'institut (droits vérifiés par l'API)
  const isList = stripTrailingSlash(pathname) === stripTrailingSlash(paths.dashboard.invoice.root);

  if (!isList) {
    return children;
  }

  return (
    <RoleBasedGuard hasContent currentRole={user?.role} allowedRoles={['admin']}>
      {children}
    </RoleBasedGuard>
  );
}
