'use client';

import { mutate } from 'swr';

import Button from '@mui/material/Button';

import { paths } from 'src/routes/paths';
import { useParams } from 'src/routes/hooks';
import { RouterLink } from 'src/routes/components';

import { endpoints } from 'src/lib/axios';
import { DashboardContent } from 'src/layouts/dashboard';
import { useGetDocumentTemplate } from 'src/actions/document-template';

import { EmptyContent } from 'src/components/empty-content';
import { LoadErrorContent } from 'src/components/load-error';
import { LoadingScreen } from 'src/components/loading-screen';
import { CustomBreadcrumbs } from 'src/components/custom-breadcrumbs';

import { MasterTemplateCreateEditForm } from '../master-template-create-edit-form';

// ----------------------------------------------------------------------

export function MasterTemplateEditView() {
  const { id } = useParams();
  const { template, templateLoading, templateError } = useGetDocumentTemplate(id);

  if (templateLoading) {
    return <LoadingScreen />;
  }

  // Un modèle d'institut ouvert ici est traité comme introuvable (modèles maîtres uniquement)
  const notFound =
    (!template && (!templateError || [403, 404].includes(templateError.status))) ||
    (template && template.institute);

  const renderContent = () => {
    if (notFound) {
      return (
        <EmptyContent
          filled
          title="Modèle maître introuvable"
          description="Ce modèle n'existe pas ou a été supprimé."
          action={
            <Button
              component={RouterLink}
              href={paths.dashboard.masterTemplate.root}
              variant="outlined"
              color="inherit"
              sx={{ mt: 2 }}
            >
              Retour à la liste
            </Button>
          }
          sx={{ py: 10 }}
        />
      );
    }

    if (templateError) {
      return (
        <LoadErrorContent
          error={templateError}
          onRetry={() => mutate(`${endpoints.documentTemplate.details}/${id}`)}
        />
      );
    }

    return <MasterTemplateCreateEditForm currentTemplate={template} />;
  };

  return (
    <DashboardContent>
      <CustomBreadcrumbs
        heading="Modifier le modèle maître"
        links={[
          { name: 'Tableau de bord', href: paths.dashboard.root },
          { name: 'Modèles maîtres', href: paths.dashboard.masterTemplate.root },
          { name: (!notFound && template?.label) || 'Modifier' },
        ]}
        sx={{ mb: { xs: 3, md: 5 } }}
      />

      {renderContent()}
    </DashboardContent>
  );
}
