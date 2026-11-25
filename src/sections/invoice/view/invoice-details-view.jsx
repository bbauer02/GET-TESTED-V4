'use client';

import Button from '@mui/material/Button';

import { paths } from 'src/routes/paths';
import { RouterLink } from 'src/routes/components';

import { useTranslate } from 'src/locales';
import { useGetInvoice } from 'src/actions/invoice';
import { DashboardContent } from 'src/layouts/dashboard';

import { EmptyContent } from 'src/components/empty-content';
import { LoadErrorContent } from 'src/components/load-error';
import { LoadingScreen } from 'src/components/loading-screen';
import { CustomBreadcrumbs } from 'src/components/custom-breadcrumbs';

import { useAuthContext } from 'src/auth/hooks';

import { InvoiceDetails } from '../invoice-details';
import { InvoiceManagementActions } from '../invoice-management-actions';

// ----------------------------------------------------------------------

export function InvoiceDetailsView({
  id,
  backHref,
  breadcrumbLinks,
  showManagementActions = false,
}) {
  const { t } = useTranslate('invoice');
  const { user } = useAuthContext();
  const { invoice, invoiceLoading, invoiceError, invoiceMutate } = useGetInvoice(id);

  // Actions de gestion réservées au back-office plateforme
  const canManage = showManagementActions && user?.role === 'admin';

  const listHref = backHref || paths.dashboard.invoice.root;

  const defaultLinks = [
    { name: t('dashboard'), href: paths.dashboard.root },
    { name: t('heading'), href: paths.dashboard.invoice.root },
    { name: invoice?.invoiceNumber || '...' },
  ];

  // 404, ou 403 (facture d'un autre institut) : même message, sans bouton « Réessayer »
  const notFound =
    !invoiceLoading && !invoice && (!invoiceError || [403, 404].includes(invoiceError.status));

  const renderContent = () => {
    if (invoiceLoading) {
      return <LoadingScreen />;
    }

    if (notFound) {
      return (
        <EmptyContent
          filled
          title={t('not_found_title')}
          description={t('not_found_description')}
          action={
            <Button
              component={RouterLink}
              href={listHref}
              variant="outlined"
              color="inherit"
              sx={{ mt: 2 }}
            >
              {t('back_to_list')}
            </Button>
          }
          sx={{ py: 10 }}
        />
      );
    }

    if (invoiceError) {
      return <LoadErrorContent error={invoiceError} onRetry={invoiceMutate} />;
    }

    return (
      <>
        {canManage && (
          <InvoiceManagementActions invoice={invoice} onUpdated={invoiceMutate} sx={{ mb: 3 }} />
        )}

        <InvoiceDetails invoice={invoice} />
      </>
    );
  };

  return (
    <DashboardContent>
      <CustomBreadcrumbs
        heading={invoice?.invoiceNumber || t('heading_details')}
        backHref={listHref}
        links={breadcrumbLinks || defaultLinks}
        sx={{ mb: 3 }}
      />

      {renderContent()}
    </DashboardContent>
  );
}
