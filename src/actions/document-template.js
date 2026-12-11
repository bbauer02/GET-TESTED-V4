import useSWR from 'swr';
import { useMemo } from 'react';

import { fetcher, endpoints, extractMembers } from 'src/lib/axios';

import { fetchAllMembers } from './skill';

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

export function useGetDocumentTemplates(instituteId) {
  const url = instituteId ? endpoints.documentTemplate.list(instituteId) : '';

  const { data, isLoading, error, isValidating, mutate } = useSWR(url, fetcher, listSwrOptions);

  const templates = extractMembers(data);

  const memoizedValue = useMemo(
    () => ({
      templates,
      templatesLoading: isLoading,
      templatesError: error,
      templatesValidating: isValidating,
      templatesEmpty: !isLoading && !isValidating && !templates.length,
      templatesMutate: mutate,
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [data, error, isLoading, isValidating]
  );

  return memoizedValue;
}

// ----------------------------------------------------------------------

export function useGetMasterTemplates() {
  const url = endpoints.documentTemplate.masterList;

  const { data, isLoading, error, isValidating, mutate } = useSWR(url, fetcher, listSwrOptions);

  const templates = extractMembers(data);

  const memoizedValue = useMemo(
    () => ({
      templates,
      templatesLoading: isLoading,
      templatesError: error,
      templatesValidating: isValidating,
      templatesEmpty: !isLoading && !isValidating && !templates.length,
      templatesMutate: mutate,
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [data, error, isLoading, isValidating]
  );

  return memoizedValue;
}

// ----------------------------------------------------------------------

// Liste complète des types (toutes les pages de l'API) : clé SWR [url, 'all']
const ALL_DOCUMENT_TYPES_KEY = [endpoints.documentType.list, 'all'];

export function useGetDocumentTypes() {
  const { data, isLoading, error, isValidating, mutate } = useSWR(
    ALL_DOCUMENT_TYPES_KEY,
    ([url]) => fetchAllMembers(url),
    listSwrOptions
  );

  const memoizedValue = useMemo(() => {
    const documentTypes = data || [];
    return {
      documentTypes,
      documentTypesLoading: isLoading,
      documentTypesError: error,
      documentTypesValidating: isValidating,
      documentTypesEmpty: !isLoading && !isValidating && !documentTypes.length,
      documentTypesMutate: mutate,
    };
  }, [data, error, isLoading, isValidating, mutate]);

  return memoizedValue;
}

// ----------------------------------------------------------------------

export function useGetDocumentTemplate(templateId) {
  const url = templateId ? `${endpoints.documentTemplate.details}/${templateId}` : '';

  const { data, isLoading, error, isValidating, mutate } = useSWR(url, fetcher, swrOptions);

  const memoizedValue = useMemo(
    () => ({
      template: data ?? null,
      templateLoading: isLoading,
      templateError: error,
      templateValidating: isValidating,
      templateMutate: mutate,
    }),
    [data, error, isLoading, isValidating, mutate]
  );

  return memoizedValue;
}
