'use client';

import Button from '@mui/material/Button';

import { paths } from 'src/routes/paths';
import { useParams } from 'src/routes/hooks';
import { RouterLink } from 'src/routes/components';

import { DashboardContent } from 'src/layouts/dashboard';
import { useGetDocumentTemplate } from 'src/actions/document-template';

import { LoadErrorContent } from 'src/components/load-error';
import { LoadingScreen } from 'src/components/loading-screen';
import { CustomBreadcrumbs } from 'src/components/custom-breadcrumbs';

import { useCurrentInstitute } from 'src/auth/hooks';

import { DocumentTemplateCreateEditForm } from '../document-template-create-edit-form';

// ----------------------------------------------------------------------

export function DocumentTemplateEditView() {
  const { id } = useParams();
  const institute = useCurrentInstitute();
  const { template, templateLoading, templateError } = useGetDocumentTemplate(id);

  if (templateLoading || (!template && !templateError)) {
    return <LoadingScreen />;
  }

  // Modèle introuvable ou interdit : pas de formulaire (il passerait en mode création)
  if (templateError || !template) {
    return (
      <DashboardContent>
        <CustomBreadcrumbs
          heading="Modifier le modèle"
          links={[
            { name: 'Tableau de bord', href: paths.dashboard.root },
            { name: 'Documents', href: paths.dashboard.espaceInstitut.documents },
            { name: 'Modèle introuvable' },
          ]}
          sx={{ mb: 3 }}
        />
        <LoadErrorContent
          error={templateError}
          title="Modèle introuvable"
          action={
            <Button
              component={RouterLink}
              href={paths.dashboard.espaceInstitut.documents}
              variant="outlined"
              color="inherit"
              sx={{ mt: 2 }}
            >
              Retour aux documents
            </Button>
          }
        />
      </DashboardContent>
    );
  }

  return (
    <DashboardContent>
      <CustomBreadcrumbs
        heading="Modifier le modèle"
        links={[
          { name: 'Tableau de bord', href: paths.dashboard.root },
          { name: 'Documents', href: paths.dashboard.espaceInstitut.documents },
          { name: template?.label || 'Modifier' },
        ]}
      />

      <DocumentTemplateCreateEditForm currentTemplate={template} instituteId={institute?.id} />
    </DashboardContent>
  );
}
