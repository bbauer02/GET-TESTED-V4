'use client';

import { useCallback } from 'react';

import Card from '@mui/material/Card';
import Typography from '@mui/material/Typography';
import LoadingButton from '@mui/lab/LoadingButton';

import { paths } from 'src/routes/paths';

import { DashboardContent } from 'src/layouts/dashboard';

import { Iconify } from 'src/components/iconify';
import { LoadErrorContent } from 'src/components/load-error';
import { CustomBreadcrumbs } from 'src/components/custom-breadcrumbs';

import { useCurrentInstitute } from 'src/auth/hooks/use-current-institute';

import { StripeConnectHub } from '../stripe-connect-hub';
import { useStripeStatus, useCreateStripeAccount } from '../hooks/use-stripe';

// ----------------------------------------------------------------------

export function InstituteStripeView() {
  const institute = useCurrentInstitute();
  const instituteId = institute?.id;

  const { status, statusLoading, statusError, statusMutate } = useStripeStatus(instituteId);
  const { createAccount, creating } = useCreateStripeAccount(instituteId);

  // Tant que l'institut courant n'est pas connu, le statut n'est pas encore demandé
  const loading = statusLoading || !instituteId;

  const handleConnect = useCallback(async () => {
    try {
      await createAccount();
    } catch {
      // Message déjà affiché par useCreateStripeAccount ; le statut est relu dans tous les cas
    }
    statusMutate();
  }, [createAccount, statusMutate]);

  const renderBreadcrumbs = () => (
    <CustomBreadcrumbs
      heading="Stripe"
      links={[
        { name: 'Tableau de bord', href: paths.dashboard.root },
        { name: institute?.label || 'Institut', href: paths.dashboard.espaceInstitut.root },
        { name: 'Stripe' },
      ]}
      sx={{ mb: 3 }}
    />
  );

  // Statut illisible : ne pas proposer « Connecter Stripe » (le compte existe peut-être déjà)
  if (statusError) {
    return (
      <DashboardContent maxWidth="xl">
        {renderBreadcrumbs()}

        <LoadErrorContent
          title="Statut Stripe indisponible"
          error={statusError}
          onRetry={statusMutate}
        />
      </DashboardContent>
    );
  }

  // Not connected yet
  if (!loading && !status?.connected) {
    return (
      <DashboardContent maxWidth="xl">
        {renderBreadcrumbs()}

        <Card sx={{ p: 5, textAlign: 'center' }}>
          <Iconify icon="logos:stripe" width={80} sx={{ mb: 3 }} />

          <Typography variant="h4" sx={{ mb: 1 }}>
            Connectez votre institut à Stripe
          </Typography>

          <Typography variant="body1" sx={{ color: 'text.secondary', mb: 4, maxWidth: 480, mx: 'auto' }}>
            Activez les paiements en ligne pour votre institut. Vous pourrez recevoir des paiements,
            gérer vos virements et suivre vos soldes directement depuis cette page.
          </Typography>

          <LoadingButton
            variant="contained"
            size="large"
            loading={creating}
            onClick={handleConnect}
            startIcon={<Iconify icon="mdi:link-variant" />}
          >
            Connecter Stripe
          </LoadingButton>
        </Card>
      </DashboardContent>
    );
  }

  return (
    <DashboardContent maxWidth="xl">
      {renderBreadcrumbs()}

      {loading ? (
        <Card sx={{ p: 5, textAlign: 'center' }}>
          <Typography variant="body1" sx={{ color: 'text.secondary' }}>
            Chargement...
          </Typography>
        </Card>
      ) : (
        <StripeConnectHub instituteId={instituteId} status={status} />
      )}
    </DashboardContent>
  );
}
