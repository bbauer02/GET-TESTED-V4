import useSWR from 'swr';
import { useMemo } from 'react';

import { fetcher, endpoints } from 'src/lib/axios';

import { fetchAllMembers } from './skill';

// ----------------------------------------------------------------------

const swrOptions = {
  revalidateIfStale: false,
  revalidateOnFocus: false,
  revalidateOnReconnect: false,
};

// ----------------------------------------------------------------------

// Clé SWR des listes complètes (toutes les pages) : [url, 'all']
export const ALL_ASSESSMENTS_KEY = [endpoints.assessment.list, 'all'];

const allPagesFetcher = ([url]) => fetchAllMembers(url);

export function useGetAssessments({ enabled = true } = {}) {
  const { data, isLoading, error, isValidating, mutate } = useSWR(
    enabled ? ALL_ASSESSMENTS_KEY : null,
    allPagesFetcher,
    swrOptions
  );

  const memoizedValue = useMemo(() => {
    const assessments = data || [];
    return {
      assessments,
      assessmentsLoading: isLoading,
      assessmentsError: error,
      assessmentsValidating: isValidating,
      assessmentsEmpty: !isLoading && !isValidating && !assessments.length,
      assessmentsMutate: mutate,
    };
  }, [data, error, isLoading, isValidating, mutate]);

  return memoizedValue;
}

// ----------------------------------------------------------------------

export function useGetAssessment(assessmentId) {
  const url = assessmentId ? `${endpoints.assessment.details}/${assessmentId}` : '';

  const { data, isLoading, error, isValidating, mutate } = useSWR(url, fetcher, swrOptions);

  const memoizedValue = useMemo(
    () => ({
      assessment: data,
      assessmentLoading: isLoading,
      assessmentError: error,
      assessmentValidating: isValidating,
      assessmentMutate: mutate,
    }),
    [data, error, isLoading, isValidating, mutate]
  );

  return memoizedValue;
}
