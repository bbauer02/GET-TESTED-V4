'use client';

import Button from '@mui/material/Button';

import { paths } from 'src/routes/paths';
import { useParams } from 'src/routes/hooks';
import { RouterLink } from 'src/routes/components';

import { useTranslate } from 'src/locales';
import { useGetSkill } from 'src/actions/skill';
import { DashboardContent } from 'src/layouts/dashboard';

import { EmptyContent } from 'src/components/empty-content';
import { LoadErrorContent } from 'src/components/load-error';
import { LoadingScreen } from 'src/components/loading-screen';
import { CustomBreadcrumbs } from 'src/components/custom-breadcrumbs';

import { SkillCreateEditForm } from '../skill-create-edit-form';

// ----------------------------------------------------------------------

export function SkillEditView() {
  const { t } = useTranslate('skill');
  const { id } = useParams();
  const { skill, skillLoading, skillError, skillMutate } = useGetSkill(id);

  if (skillLoading) {
    return (
      <DashboardContent>
        <LoadingScreen />
      </DashboardContent>
    );
  }

  const notFound = !skill && (!skillError || skillError.status === 404);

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
              href={paths.dashboard.skill.list}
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

    if (skillError) {
      return <LoadErrorContent error={skillError} onRetry={skillMutate} />;
    }

    return <SkillCreateEditForm currentSkill={skill} />;
  };

  return (
    <DashboardContent>
      <CustomBreadcrumbs
        heading={t('heading_edit')}
        links={[
          { name: t('dashboard'), href: paths.dashboard.root },
          { name: t('heading'), href: paths.dashboard.skill.list },
          { name: skill?.label || '' },
        ]}
        sx={{ mb: { xs: 3, md: 5 } }}
      />

      {renderContent()}
    </DashboardContent>
  );
}
