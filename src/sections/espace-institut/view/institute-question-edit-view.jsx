'use client';

import Button from '@mui/material/Button';

import { paths } from 'src/routes/paths';
import { RouterLink } from 'src/routes/components';
import { useParams, usePathname } from 'src/routes/hooks';

import { useGetQuestion } from 'src/actions/questions';
import { DashboardContent } from 'src/layouts/dashboard';
import { useGetAssessment } from 'src/actions/assessment';

import { LoadErrorContent } from 'src/components/load-error';
import { LoadingScreen } from 'src/components/loading-screen';
import { CustomBreadcrumbs } from 'src/components/custom-breadcrumbs';

import { useCurrentInstitute } from 'src/auth/hooks';

import { isAssessmentOwner } from '../utils/assessment-ownership';
import { QuestionCreateEditForm } from '../question-create-edit-form';

// ----------------------------------------------------------------------

function getAssessmentId(assessment) {
  if (!assessment) return null;
  if (typeof assessment === 'string') return assessment.split('/').pop();
  return assessment.id || assessment['@id']?.split('/').pop() || null;
}

// ----------------------------------------------------------------------

/**
 * « Voir » (/questions/{id}) : consultation seule.
 * « Modifier » (/questions/{id}/edit) : formulaire, sauf question retirée, test non possédé
 * ou rôle sans droit d'édition (mêmes règles que QuestionVoter).
 */
export function InstituteQuestionEditView() {
  const { id } = useParams();
  const pathname = usePathname();
  const currentInstitute = useCurrentInstitute();

  const { question, questionLoading, questionError } = useGetQuestion(id);
  const { assessment, assessmentLoading } = useGetAssessment(getAssessmentId(question?.assessment));

  const isEditRoute = /\/edit\/?$/.test(pathname || '');

  if (questionLoading || (question && assessmentLoading)) return <LoadingScreen />;

  if (questionError || !question) {
    return (
      <DashboardContent>
        <CustomBreadcrumbs
          heading="Question introuvable"
          links={[
            { name: 'Tableau de bord', href: paths.dashboard.root },
            { name: 'Espace Institut', href: paths.dashboard.espaceInstitut.root },
            { name: 'Banque de questions', href: paths.dashboard.espaceInstitut.questions },
            { name: 'Question introuvable' },
          ]}
          sx={{ mb: { xs: 3, md: 5 } }}
        />
        <LoadErrorContent
          error={questionError}
          title="Question introuvable"
          action={
            <Button
              component={RouterLink}
              href={paths.dashboard.espaceInstitut.questions}
              variant="outlined"
              color="inherit"
              sx={{ mt: 2 }}
            >
              Retour à la banque de questions
            </Button>
          }
        />
      </DashboardContent>
    );
  }

  const role = currentInstitute?.membershipRole;
  const canManage = role === 'ADMIN' || role === 'TEACHER';
  const owned = isAssessmentOwner(assessment, currentInstitute?.id);
  const isRetired = question.status === 'RETIRED';

  let readOnlyReason = null;
  if (isRetired) readOnlyReason = 'Cette question est retirée : elle ne peut plus être modifiée.';
  else if (!owned)
    readOnlyReason =
      "Cette question appartient à un test que votre institut ne possède pas (test sous licence) : elle est en lecture seule.";
  else if (!canManage) readOnlyReason = 'Votre rôle ne permet pas de modifier les questions.';
  else if (!isEditRoute) readOnlyReason = 'Consultation de la question.';

  const readOnly = !!readOnlyReason;

  return (
    <DashboardContent>
      <CustomBreadcrumbs
        heading={readOnly ? 'Détail de la question' : 'Modifier la question'}
        links={[
          { name: 'Tableau de bord', href: paths.dashboard.root },
          { name: 'Espace Institut', href: paths.dashboard.espaceInstitut.root },
          { name: 'Banque de questions', href: paths.dashboard.espaceInstitut.questions },
          { name: question.label || '...' },
        ]}
        action={
          !isEditRoute && !isRetired && owned && canManage ? (
            <Button
              component={RouterLink}
              href={paths.dashboard.espaceInstitut.questionEdit(question.id)}
              variant="contained"
            >
              Modifier
            </Button>
          ) : null
        }
        sx={{ mb: { xs: 3, md: 5 } }}
      />

      <QuestionCreateEditForm
        currentQuestion={question}
        readOnly={readOnly}
        readOnlyReason={readOnlyReason}
      />
    </DashboardContent>
  );
}
