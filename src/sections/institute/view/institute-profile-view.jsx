'use client';

import Card from '@mui/material/Card';
import Button from '@mui/material/Button';

import { paths } from 'src/routes/paths';
import { useParams } from 'src/routes/hooks';
import { RouterLink } from 'src/routes/components';

import { useTranslate } from 'src/locales';
import { DashboardContent } from 'src/layouts/dashboard';
import {
  useGetInstitute,
  useGetInstituteSessions,
  useGetInstituteMemberships,
} from 'src/actions/institute';

import { EmptyContent } from 'src/components/empty-content';
import { LoadErrorContent } from 'src/components/load-error';
import { LoadingScreen } from 'src/components/loading-screen';
import { CustomBreadcrumbs } from 'src/components/custom-breadcrumbs';

import { InstituteProfileHome } from '../institute-profile-home';
import { InstituteProfileCover } from '../institute-profile-cover';

// ----------------------------------------------------------------------

export function InstituteProfileView() {
  const { t } = useTranslate('institute');
  const { id } = useParams();

  const { institute, instituteLoading, instituteError, instituteMutate } = useGetInstitute(id);
  const { memberships, membershipsLoading } = useGetInstituteMemberships(id);
  const { sessions, sessionsLoading } = useGetInstituteSessions(id);

  if (instituteLoading || membershipsLoading || sessionsLoading) {
    return <LoadingScreen />;
  }

  if (!institute) {
    const notFound = !instituteError || instituteError.status === 404;

    return (
      <DashboardContent>
        <CustomBreadcrumbs
          heading={t('heading')}
          links={[
            { name: t('dashboard'), href: paths.dashboard.root },
            { name: t('heading'), href: paths.dashboard.institute.root },
          ]}
          sx={{ mb: { xs: 3, md: 5 } }}
        />

        {notFound ? (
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
        ) : (
          <LoadErrorContent error={instituteError} onRetry={instituteMutate} />
        )}
      </DashboardContent>
    );
  }

  const city = institute.address?.city || '';

  return (
    <DashboardContent>
      <CustomBreadcrumbs
        heading={institute.label}
        links={[
          { name: 'Tableau de bord', href: paths.dashboard.root },
          { name: 'Instituts', href: paths.dashboard.institute.root },
          { name: institute.label },
        ]}
        sx={{ mb: { xs: 3, md: 5 } }}
      />

      <Card sx={{ height: 290 }}>
        <InstituteProfileCover
          name={institute.label}
          city={city}
          logoUrl={institute.logo}
          coverUrl={institute.coverImage}
          coverPositionY={institute.coverPositionY ?? 50}
        />
      </Card>

      <InstituteProfileHome
        institute={institute}
        memberships={memberships}
        sessions={sessions}
        sx={{ mt: 3 }}
      />
    </DashboardContent>
  );
}
