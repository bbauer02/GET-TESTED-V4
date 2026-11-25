'use client';

import { useState, useEffect } from 'react';

import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';

import { paths } from 'src/routes/paths';
import { useParams } from 'src/routes/hooks';
import { RouterLink } from 'src/routes/components';

import axios from 'src/lib/axios';
import { useGetExam } from 'src/actions/exam';
import { DashboardContent } from 'src/layouts/dashboard';
import { useGetAssessment } from 'src/actions/assessment';

import { LoadErrorContent } from 'src/components/load-error';
import { LoadingScreen } from 'src/components/loading-screen';
import { CustomBreadcrumbs } from 'src/components/custom-breadcrumbs';

import { ExamCreateEditForm } from 'src/sections/exam/exam-create-edit-form';

import { useCurrentInstitute } from 'src/auth/hooks';

import { isAssessmentOwner } from '../utils/assessment-ownership';


// ----------------------------------------------------------------------

function NotFoundContent({ title, error, backHref, backLabel }) {
  return (
    <LoadErrorContent
      error={error}
      title={title}
      action={
        <Button
          component={RouterLink}
          href={backHref}
          variant="outlined"
          color="inherit"
          sx={{ mt: 2 }}
        >
          {backLabel}
        </Button>
      }
    />
  );
}

// ----------------------------------------------------------------------

export function InstituteExamEditView() {
  const params = useParams();
  const assessmentId = params.id;
  const examId = params.examId;
  const currentInstitute = useCurrentInstitute();

  const { assessment, assessmentLoading, assessmentError } = useGetAssessment(assessmentId);
  const { exam, examLoading, examError } = useGetExam(examId);

  const [resolvedExam, setResolvedExam] = useState(null);
  const [resolving, setResolving] = useState(false);

  useEffect(() => {
    if (!exam) return undefined;

    const skills = exam.skills;

    if (!Array.isArray(skills) || skills.length === 0 || typeof skills[0] !== 'string') {
      setResolvedExam(exam);
      return undefined;
    }

    let cancelled = false;
    setResolving(true);

    Promise.all(skills.map((iri) => axios.get(iri).then((res) => res.data)))
      .then((resolved) => {
        if (!cancelled) setResolvedExam({ ...exam, skills: resolved });
      })
      .catch(() => {
        if (!cancelled) setResolvedExam(exam);
      })
      .finally(() => {
        if (!cancelled) setResolving(false);
      });

    return () => { cancelled = true; };
  }, [exam]);

  if (assessmentError || examError || (!examLoading && !exam && examId)) {
    return (
      <DashboardContent>
        <NotFoundContent
          title={assessmentError ? 'Test introuvable' : 'Épreuve introuvable'}
          error={assessmentError || examError}
          backHref={
            assessmentError
              ? paths.dashboard.espaceInstitut.assessments
              : paths.dashboard.espaceInstitut.exams(assessmentId)
          }
          backLabel={assessmentError ? 'Retour aux tests' : 'Retour aux épreuves'}
        />
      </DashboardContent>
    );
  }

  if (assessmentLoading || examLoading || resolving || !resolvedExam) {
    return <LoadingScreen />;
  }

  const canEdit = isAssessmentOwner(assessment, currentInstitute?.id);

  const assessmentIri = `/api/assessments/${assessmentId}`;

  return (
    <DashboardContent>
      <CustomBreadcrumbs
        heading="Modifier l'épreuve"
        links={[
          { name: 'Tableau de bord', href: paths.dashboard.root },
          { name: currentInstitute?.label || 'Institut' },
          { name: 'Tests', href: paths.dashboard.espaceInstitut.assessments },
          { name: assessment?.label || '', href: paths.dashboard.espaceInstitut.assessmentView(assessmentId) },
          { name: resolvedExam?.label || '' },
        ]}
        sx={{ mb: { xs: 3, md: 5 } }}
      />

      {canEdit ? (
        <ExamCreateEditForm
          currentExam={resolvedExam}
          fixedAssessmentIri={assessmentIri}
          fixedAssessment={assessment}
          redirectPath={paths.dashboard.espaceInstitut.exams(assessmentId)}
        />
      ) : (
        <Alert severity="info">
          Ce test n&apos;appartient pas à votre institut (test interne ou sous licence) : ses
          épreuves sont en lecture seule.
        </Alert>
      )}
    </DashboardContent>
  );
}
