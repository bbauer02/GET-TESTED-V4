'use client';

import Button from '@mui/material/Button';

import { paths } from 'src/routes/paths';
import { useParams } from 'src/routes/hooks';
import { RouterLink } from 'src/routes/components';

import { useTranslate } from 'src/locales';
import { useGetInstitute } from 'src/actions/institute';
import { DashboardContent } from 'src/layouts/dashboard';

import { EmptyContent } from 'src/components/empty-content';
import { LoadErrorContent } from 'src/components/load-error';
import { LoadingScreen } from 'src/components/loading-screen';
import { CustomBreadcrumbs } from 'src/components/custom-breadcrumbs';

import { InstituteCreateEditForm } from '../institute-create-edit-form';

// ----------------------------------------------------------------------

export function InstituteEditView() {
  const { t } = useTranslate('institute');
  const { id } = useParams();

  const { institute, instituteLoading, instituteError, instituteMutate } = useGetInstitute(id);

  if (instituteLoading) {
    return <LoadingScreen />;
  }

  const notFound = !institute && (!instituteError || instituteError.status === 404);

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
              href={paths.dashboard.institute.list}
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

    if (instituteError) {
      return <LoadErrorContent error={instituteError} onRetry={instituteMutate} />;
    }

    return <InstituteCreateEditForm currentInstitute={institute} />;
  };

  return (
    <DashboardContent>
      <CustomBreadcrumbs
        heading={t('heading_edit')}
        links={[
          { name: t('dashboard'), href: paths.dashboard.root },
          { name: t('heading'), href: paths.dashboard.institute.list },
          { name: institute?.label || '' },
        ]}
        sx={{ mb: { xs: 3, md: 5 } }}
      />

      {renderContent()}
    </DashboardContent>
  );
}
