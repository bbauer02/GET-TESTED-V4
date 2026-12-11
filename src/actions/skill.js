import useSWR from 'swr';
import { useMemo } from 'react';

import axios, { fetcher, endpoints, extractMembers, extractTotalItems } from 'src/lib/axios';

// ----------------------------------------------------------------------

const swrOptions = {
  revalidateIfStale: false,
  revalidateOnFocus: false,
  revalidateOnReconnect: false,
};

// Listes : rechargées à chaque affichage. Une liste non affichée n'est pas rafraîchie par `mutate(clé)`,
// elle garderait donc les anciennes valeurs après une création ou une modification sur un autre écran.
const listSwrOptions = { ...swrOptions, revalidateIfStale: true };

// Taille de page maximale autorisée par l'API (pagination_maximum_items_per_page)
const PAGE_SIZE = 100;

/**
 * Charge toutes les pages d'une collection API Platform (l'API pagine par 30 par défaut) :
 * les listes et sélecteurs de compétences ne doivent pas être tronqués.
 */
export async function fetchAllMembers(url) {
  const members = [];
  let page = 1;
  let total = Infinity;

  while (members.length < total) {
    const res = await axios.get(url, { params: { page, itemsPerPage: PAGE_SIZE } });
    const pageMembers = extractMembers(res.data);
    // Réponse JSON simple (tableau) : pas de total, on s'arrête sur une page incomplète
    total = Array.isArray(res.data) ? Infinity : extractTotalItems(res.data);
    members.push(...pageMembers);
    if (pageMembers.length < PAGE_SIZE) break;
    page += 1;
  }

  return members;
}

// ----------------------------------------------------------------------

export function useGetSkills() {
  const url = endpoints.skill.list;

  const { data, isLoading, error, isValidating, mutate } = useSWR(url, fetchAllMembers, listSwrOptions);

  const memoizedValue = useMemo(() => {
    const skills = data || [];
    return {
      skills,
      skillsLoading: isLoading,
      skillsError: error,
      skillsValidating: isValidating,
      skillsEmpty: !isLoading && !isValidating && !skills.length,
      skillsMutate: mutate,
    };
  }, [data, error, isLoading, isValidating, mutate]);

  return memoizedValue;
}

// ----------------------------------------------------------------------

/** Compétences d'un test (toutes les pages). */
export function useGetAssessmentSkills(assessmentId) {
  const url = assessmentId ? `/api/assessments/${assessmentId}/skills` : null;

  const { data, isLoading, error } = useSWR(url, fetchAllMembers, listSwrOptions);

  return useMemo(
    () => ({
      assessmentSkills: data || [],
      assessmentSkillsLoading: isLoading,
      assessmentSkillsError: error,
    }),
    [data, error, isLoading]
  );
}

/** Compétences d'une épreuve (toutes les pages). */
export function useGetExamSkills(examId) {
  const url = examId ? `/api/exams/${examId}/skills` : null;

  const { data, isLoading, error } = useSWR(url, fetchAllMembers, listSwrOptions);

  return useMemo(
    () => ({
      examSkills: data || [],
      examSkillsLoading: isLoading,
      examSkillsError: error,
    }),
    [data, error, isLoading]
  );
}

// ----------------------------------------------------------------------

export function useGetSkill(skillId) {
  const url = skillId ? `${endpoints.skill.details}/${skillId}` : '';

  const { data, isLoading, error, isValidating, mutate } = useSWR(url, fetcher, swrOptions);

  const memoizedValue = useMemo(
    () => ({
      skill: data || null,
      skillLoading: isLoading,
      skillError: error,
      skillValidating: isValidating,
      skillMutate: mutate,
    }),
    [data, error, isLoading, isValidating, mutate]
  );

  return memoizedValue;
}
