'use client';

import useSWR from 'swr';

import Button from '@mui/material/Button';

import { paths } from 'src/routes/paths';
import { useParams } from 'src/routes/hooks';
import { RouterLink } from 'src/routes/components';

import { fetcher } from 'src/lib/axios';
import { useTranslate } from 'src/locales';
import { DashboardContent } from 'src/layouts/dashboard';

import { EmptyContent } from 'src/components/empty-content';
import { LoadErrorContent } from 'src/components/load-error';
import { LoadingScreen } from 'src/components/loading-screen';
import { CustomBreadcrumbs } from 'src/components/custom-breadcrumbs';

import { DocumentTypeCreateEditForm } from '../document-type-create-edit-form';

// ----------------------------------------------------------------------

export function DocumentTypeEditView() {
  const { t } = useTranslate('document_type');
  const { id } = useParams();

  const {
    data: currentDocumentType,
    isLoading,
    error,
    mutate,
  } = useSWR(id ? `/api/document-types/${id}` : null, fetcher);

  if (isLoading) {
    return <LoadingScreen />;
  }

  const notFound = !currentDocumentType && (!error || error.status === 404);

  const renderContent = () => {
    if (notFound) {
      return (
        <EmptyContent
          filled
          title={t('not_found_title')}
          description={t('not_found_description')}
          action={
            <Button
              component={RouterLink}
              href={paths.dashboard.documentType.list}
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

    if (error) {
      return <LoadErrorContent error={error} onRetry={mutate} />;
    }

    return <DocumentTypeCreateEditForm currentDocumentType={currentDocumentType} />;
  };

  return (
    <DashboardContent>
      <CustomBreadcrumbs
        heading={t('heading_edit')}
        links={[
          { name: t('dashboard'), href: paths.dashboard.root },
          { name: t('heading'), href: paths.dashboard.documentType.root },
          { name: currentDocumentType?.label || '' },
        ]}
        sx={{ mb: { xs: 3, md: 5 } }}
      />

      {renderContent()}
    </DashboardContent>
  );
}
