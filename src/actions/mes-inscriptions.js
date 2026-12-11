import useSWR from 'swr';
import { useMemo } from 'react';

import { fetcher, endpoints, extractMembers } from 'src/lib/axios';

// ----------------------------------------------------------------------

const swrOptions = {
  revalidateIfStale: false,
  revalidateOnFocus: false,
  revalidateOnReconnect: false,
};

// Listes : rechargées à chaque affichage. Une liste non affichée n'est pas rafraîchie par `mutate(clé)`,
// elle garderait donc les anciennes valeurs après une création ou une modification sur un autre écran.
const listSwrOptions = { ...swrOptions, revalidateIfStale: true };

// ----------------------------------------------------------------------

export function useGetMyEnrollments() {
  const url = endpoints.enrollment.myEnrollments;

  const { data, isLoading, error, isValidating, mutate } = useSWR(url, fetcher, listSwrOptions);

  const enrollments = extractMembers(data);

  const memoizedValue = useMemo(
    () => ({
      enrollments,
      enrollmentsLoading: isLoading,
      enrollmentsError: error,
      enrollmentsValidating: isValidating,
      enrollmentsEmpty: !isLoading && !isValidating && !enrollments.length,
      enrollmentsMutate: mutate,
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [data, error, isLoading, isValidating, mutate]
  );

  return memoizedValue;
}

// ----------------------------------------------------------------------

export function useGetMyEnrollment(enrollmentId) {
  const url = enrollmentId ? endpoints.enrollment.details(enrollmentId) : '';

  const { data, isLoading, error, isValidating, mutate } = useSWR(url, fetcher, swrOptions);

  const memoizedValue = useMemo(
    () => ({
      enrollment: data || null,
      enrollmentLoading: isLoading,
      enrollmentError: error,
      enrollmentValidating: isValidating,
      enrollmentMutate: mutate,
    }),
    [data, error, isLoading, isValidating, mutate]
  );

  return memoizedValue;
}
