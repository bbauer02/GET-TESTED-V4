import useSWR from 'swr';
import { useMemo } from 'react';

import { fetcher, endpoints, normalizeExam } from 'src/lib/axios';

import { fetchAllMembers } from './skill';

// ----------------------------------------------------------------------

const swrOptions = {
  revalidateIfStale: false,
  revalidateOnFocus: false,
  revalidateOnReconnect: false,
};

// Listes complètes (toutes les pages de l'API) : clé SWR [url, 'all']
const allPagesFetcher = ([url]) => fetchAllMembers(url);

export const ALL_EXAMS_KEY = [endpoints.exam.list, 'all'];
export const ALL_LEVELS_KEY = [endpoints.level.list, 'all'];

export function assessmentExamsKey(assessmentId) {
  return assessmentId ? [`/api/assessments/${assessmentId}/exams`, 'all'] : null;
}

// ----------------------------------------------------------------------

export function useGetExams() {
  const { data, isLoading, error, isValidating, mutate } = useSWR(
    ALL_EXAMS_KEY,
    allPagesFetcher,
    swrOptions
  );

  const memoizedValue = useMemo(() => {
    const exams = (data || []).map(normalizeExam);
    return {
      exams,
      examsLoading: isLoading,
      examsError: error,
      examsValidating: isValidating,
      examsEmpty: !isLoading && !isValidating && !exams.length,
      examsMutate: mutate,
    };
  }, [data, error, isLoading, isValidating, mutate]);

  return memoizedValue;
}

// ----------------------------------------------------------------------

export function useGetLevels() {
  const { data, isLoading, error, isValidating } = useSWR(
    ALL_LEVELS_KEY,
    allPagesFetcher,
    swrOptions
  );

  const memoizedValue = useMemo(
    () => ({
      levels: data || [],
      levelsLoading: isLoading,
      levelsError: error,
      levelsValidating: isValidating,
    }),
    [data, error, isLoading, isValidating]
  );

  return memoizedValue;
}

// ----------------------------------------------------------------------

export function useGetAssessmentExams(assessmentId) {
  const { data, isLoading, error, isValidating, mutate } = useSWR(
    assessmentExamsKey(assessmentId),
    allPagesFetcher,
    swrOptions
  );

  const memoizedValue = useMemo(() => {
    const exams = (data || []).map(normalizeExam);
    return {
      exams,
      examsLoading: isLoading,
      examsError: error,
      examsValidating: isValidating,
      examsEmpty: !isLoading && !isValidating && !exams.length,
      examsMutate: mutate,
    };
  }, [data, error, isLoading, isValidating, mutate]);

  return memoizedValue;
}

// ----------------------------------------------------------------------

export function useGetExam(examId) {
  const url = examId ? `${endpoints.exam.details}/${examId}` : '';

  const { data, isLoading, error, isValidating, mutate } = useSWR(url, fetcher, swrOptions);

  const memoizedValue = useMemo(
    () => ({
      exam: normalizeExam(data),
      examLoading: isLoading,
      examError: error,
      examValidating: isValidating,
      examMutate: mutate,
    }),
    [data, error, isLoading, isValidating, mutate]
  );

  return memoizedValue;
}
