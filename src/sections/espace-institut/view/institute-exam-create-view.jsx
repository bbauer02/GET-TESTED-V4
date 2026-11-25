'use client';

import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';

import { paths } from 'src/routes/paths';
import { useParams } from 'src/routes/hooks';
import { RouterLink } from 'src/routes/components';

import { DashboardContent } from 'src/layouts/dashboard';
import { useGetAssessment } from 'src/actions/assessment';

import { LoadErrorContent } from 'src/components/load-error';
import { LoadingScreen } from 'src/components/loading-screen';
import { CustomBreadcrumbs } from 'src/components/custom-breadcrumbs';

import { ExamCreateEditForm } from 'src/sections/exam/exam-create-edit-form';

import { useCurrentInstitute } from 'src/auth/hooks';

import { isAssessmentOwner } from '../utils/assessment-ownership';

// ----------------------------------------------------------------------

export function InstituteExamCreateView() {
  const { id: assessmentId } = useParams();
  const currentInstitute = useCurrentInstitute();
  const { assessment, assessmentLoading, assessmentError } = useGetAssessment(assessmentId);

  if (assessmentLoading) {
    return <LoadingScreen />;
  }

  if (assessmentError || !assessment) {
    return (
      <DashboardContent>
        <LoadErrorContent
          error={assessmentError}
          title="Test introuvable"
          action={
            <Button
              component={RouterLink}
              href={paths.dashboard.espaceInstitut.assessments}
              variant="outlined"
              color="inherit"
              sx={{ mt: 2 }}
            >
              Retour aux tests
            </Button>
          }
        />
      </DashboardContent>
    );
  }

  const canEdit = isAssessmentOwner(assessment, currentInstitute?.id);

  const assessmentIri = `/api/assessments/${assessmentId}`;

  return (
    <DashboardContent>
      <CustomBreadcrumbs
        heading="Créer une épreuve"
        links={[
          { name: 'Tableau de bord', href: paths.dashboard.root },
          { name: currentInstitute?.label || 'Institut' },
          { name: 'Tests', href: paths.dashboard.espaceInstitut.assessments },
          { name: assessment?.label || '', href: paths.dashboard.espaceInstitut.assessmentView(assessmentId) },
          { name: 'Nouvelle épreuve' },
        ]}
        sx={{ mb: { xs: 3, md: 5 } }}
      />

      {canEdit ? (
        <ExamCreateEditForm
          fixedAssessmentIri={assessmentIri}
          fixedAssessment={assessment}
          redirectPath={paths.dashboard.espaceInstitut.exams(assessmentId)}
        />
      ) : (
        <Alert severity="info">
          Ce test n&apos;appartient pas à votre institut (test interne ou sous licence) : vous ne
          pouvez pas y ajouter d&apos;épreuve.
        </Alert>
      )}
    </DashboardContent>
  );
}
