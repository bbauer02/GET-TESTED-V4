'use client';

import { paths } from 'src/routes/paths';

import { DashboardContent } from 'src/layouts/dashboard';

import { RouteErrorContent } from 'src/components/load-error';

// ----------------------------------------------------------------------

// Erreur dans une page du tableau de bord : la navigation reste affichée
export default function Error({ error, retry, reset }) {
  return (
    <DashboardContent maxWidth="xl">
      <RouteErrorContent
        error={error}
        retry={retry}
        reset={reset}
        homeHref={paths.dashboard.root}
      />
    </DashboardContent>
  );
}
