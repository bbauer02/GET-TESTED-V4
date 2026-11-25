import useSWR from 'swr';
import { useMemo } from 'react';

import axiosInstance, { fetcher, endpoints, extractMembers } from 'src/lib/axios';

import { fetchAllMembers } from './skill';

// ----------------------------------------------------------------------

const swrOptions = {
  revalidateIfStale: false,
  revalidateOnFocus: false,
  revalidateOnReconnect: false,
};

// Listes complètes (toutes les pages de l'API, 100 par page) : clé SWR [url, 'all']
const allPagesFetcher = ([url]) => fetchAllMembers(url);

// ----------------------------------------------------------------------
// Workflow de statut (opérations API dédiées, contrôlées par QuestionVoter)

/** Brouillon -> Pré-test */
export async function pretestQuestion(questionId) {
  const res = await axiosInstance.post(`/api/questions/${questionId}/pretest`, {});
  return res.data;
}

/** Retrait d'une question (motif facultatif) */
export async function retireQuestion(questionId, reason) {
  const res = await axiosInstance.post(`/api/questions/${questionId}/retire`, {
    reason: reason || null,
  });
  return res.data;
}

// ----------------------------------------------------------------------

export function useGetQuestions(params = {}) {
  const searchParams = new URLSearchParams();

  if (params.assessment) searchParams.set('assessment', params.assessment);
  if (params.level) searchParams.set('level', params.level);
  if (params.status) searchParams.set('status', params.status);
  if (params.search) searchParams.set('label', params.search);

  const query = searchParams.toString();
  const url = `${endpoints.question.list}${query ? `?${query}` : ''}`;

  const { data, isLoading, error, isValidating, mutate } = useSWR(
    params.enabled === false ? null : [url, 'all'],
    allPagesFetcher,
    swrOptions
  );

  const memoizedValue = useMemo(() => {
    const questions = data || [];
    return {
      questions,
      questionsTotal: questions.length,
      questionsLoading: isLoading,
      questionsError: error,
      questionsValidating: isValidating,
      questionsEmpty: !isLoading && !isValidating && !questions.length,
      questionsMutate: mutate,
    };
  }, [data, error, isLoading, isValidating, mutate]);

  return memoizedValue;
}

// ----------------------------------------------------------------------

export function useGetQuestion(questionId) {
  const url = questionId ? endpoints.question.details(questionId) : '';

  const { data, isLoading, error, isValidating, mutate } = useSWR(url, fetcher, swrOptions);

  const memoizedValue = useMemo(
    () => ({
      question: data || null,
      questionLoading: isLoading,
      questionError: error,
      questionValidating: isValidating,
      questionMutate: mutate,
    }),
    [data, error, isLoading, isValidating, mutate]
  );

  return memoizedValue;
}

// ----------------------------------------------------------------------

/**
 * Fetch all questions for a given institute.
 * Uses /api/questions filtered by the institute's assessments.
 */
export function useGetInstituteQuestions(instituteId) {
  // First fetch the institute's assessments
  const assessmentsUrl = instituteId ? `/api/institutes/${instituteId}/assessments` : '';
  const { data: assessmentsData, error: assessmentsError } = useSWR(
    assessmentsUrl,
    fetcher,
    swrOptions
  );

  const assessments = useMemo(() => extractMembers(assessmentsData), [assessmentsData]);

  // Filtre assessment[] ; toutes les pages sont chargées (l'API plafonne à 100 par page)
  const questionsUrl = useMemo(() => {
    if (!assessments.length) return '';
    const params = new URLSearchParams();
    assessments.forEach((a) => {
      const iri = a['@id'] || `/api/assessments/${a.id}`;
      params.append('assessment[]', iri);
    });
    return `${endpoints.question.list}?${params.toString()}`;
  }, [assessments]);

  const { data, isLoading, error, isValidating, mutate } = useSWR(
    questionsUrl ? [questionsUrl, 'all'] : null,
    allPagesFetcher,
    swrOptions
  );

  const rawQuestions = useMemo(() => data || [], [data]);

  // Enrich questions: resolve assessment/level IRIs to objects using assessments data
  const questions = useMemo(() => {
    if (!rawQuestions.length || !assessments.length) return rawQuestions;

    // Build lookup maps: IRI -> object
    const assessmentByIri = {};
    const levelByIri = {};
    assessments.forEach((a) => {
      const aIri = a['@id'] || `/api/assessments/${a.id}`;
      assessmentByIri[aIri] = a;
      (a.levels || []).forEach((l) => {
        if (typeof l === 'object') {
          const lIri = l['@id'] || `/api/levels/${l.id}`;
          levelByIri[lIri] = l;
        }
      });
    });

    return rawQuestions.map((q) => ({
      ...q,
      assessment:
        typeof q.assessment === 'string'
          ? assessmentByIri[q.assessment] || q.assessment
          : q.assessment,
      level: typeof q.level === 'string' ? levelByIri[q.level] || q.level : q.level,
    }));
  }, [rawQuestions, assessments]);

  const memoizedValue = useMemo(
    () => ({
      questions,
      questionsLoading: isLoading || (!assessmentsData && !assessmentsError && !!instituteId),
      questionsError: error || assessmentsError,
      assessments,
      questionsValidating: isValidating,
      questionsEmpty: !isLoading && !isValidating && !questions.length,
      questionsMutate: mutate,
    }),

    [
      questions,
      assessments,
      assessmentsData,
      assessmentsError,
      instituteId,
      error,
      isLoading,
      isValidating,
      mutate,
    ]
  );

  return memoizedValue;
}

// ----------------------------------------------------------------------

export function useGetSubject(subjectId) {
  const url = subjectId ? endpoints.subject.details(subjectId) : '';

  const { data, isLoading, error, isValidating, mutate } = useSWR(url, fetcher, swrOptions);

  const memoizedValue = useMemo(
    () => ({
      subject: data || null,
      subjectLoading: isLoading,
      subjectError: error,
      subjectValidating: isValidating,
      subjectMutate: mutate,
    }),
    [data, error, isLoading, isValidating, mutate]
  );

  return memoizedValue;
}

// ----------------------------------------------------------------------

// L'API répond 404 tant qu'aucun sujet n'a été créé pour l'épreuve : ce n'est pas une erreur
const subjectFetcher = async (url) => {
  try {
    const res = await axiosInstance.get(url, { expectedStatuses: [404] });
    return res.data;
  } catch (error) {
    if (error.status === 404) return null;
    throw error;
  }
};

export function useGetSubjectForScheduledExam(scheduledExamId) {
  const url = scheduledExamId ? endpoints.subject.forScheduledExam(scheduledExamId) : '';

  const { data, isLoading, error, isValidating, mutate } = useSWR(url, subjectFetcher, swrOptions);

  const memoizedValue = useMemo(
    () => ({
      subject: data || null,
      subjectLoading: isLoading,
      subjectError: error,
      subjectValidating: isValidating,
      subjectMutate: mutate,
    }),
    [data, error, isLoading, isValidating, mutate]
  );

  return memoizedValue;
}
