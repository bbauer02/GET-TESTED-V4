'use client';

import { z } from 'zod';
import { mutate } from 'swr';
import { toast } from 'sonner';
import { useForm } from 'react-hook-form';
import { useMemo, useEffect } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';

import Card from '@mui/material/Card';
import Stack from '@mui/material/Stack';
import MenuItem from '@mui/material/MenuItem';
import LoadingButton from '@mui/lab/LoadingButton';

import { paths } from 'src/routes/paths';
import { useRouter } from 'src/routes/hooks';

import axiosInstance, { endpoints } from 'src/lib/axios';
import { useGetDocumentTypes } from 'src/actions/document-template';

import { Form, Field } from 'src/components/hook-form';
import { MergeField } from 'src/components/editor/extension/merge-field';
import { MergeFieldBlock } from 'src/components/editor/components/merge-field-block';

import { MERGE_FIELD_CATEGORIES } from 'src/sections/document-template/utils/merge-fields';

import { getErrorMessage } from 'src/auth/utils/error-message';

// ----------------------------------------------------------------------

const MasterTemplateSchema = z.object({
  label: z.string().trim().min(1, { message: 'Le nom est requis' }),
  documentType: z.string().min(1, { message: 'Le type est requis' }),
  content: z.string().min(1, { message: 'Le contenu est requis' }),
});

// ----------------------------------------------------------------------

export function MasterTemplateCreateEditForm({ currentTemplate }) {
  const router = useRouter();
  const { documentTypes } = useGetDocumentTypes();

  const isEdit = !!currentTemplate;

  const defaultValues = useMemo(
    () => ({
      label: currentTemplate?.label || '',
      documentType:
        currentTemplate?.documentType?.['@id'] || currentTemplate?.documentType?.id
          ? `/api/document-types/${currentTemplate.documentType.id}`
          : '',
      content: currentTemplate?.content || '',
    }),
    [currentTemplate]
  );

  const methods = useForm({
    mode: 'onSubmit',
    resolver: zodResolver(MasterTemplateSchema),
    defaultValues,
  });

  const {
    reset,
    handleSubmit,
    formState: { isSubmitting },
  } = methods;

  useEffect(() => {
    if (currentTemplate) {
      reset({
        label: currentTemplate.label || '',
        documentType:
          currentTemplate.documentType?.['@id'] || currentTemplate.documentType?.id
            ? `/api/document-types/${currentTemplate.documentType.id}`
            : '',
        content: currentTemplate.content || '',
      });
    }
  }, [currentTemplate, reset]);

  const onSubmit = handleSubmit(async (data) => {
    try {
      if (isEdit) {
        await axiosInstance.patch(
          `${endpoints.documentTemplate.details}/${currentTemplate.id}`,
          data,
          { headers: { 'Content-Type': 'application/merge-patch+json' } }
        );
        toast.success('Modèle maître mis à jour !');
      } else {
        await axiosInstance.post(endpoints.documentTemplate.masterCreate, data);
        toast.success('Modèle maître créé !');
      }

      // Liste et détail revalidés : sinon l'édition suivante repartirait des anciennes valeurs
      await mutate(endpoints.documentTemplate.masterList);
      if (isEdit) {
        await mutate(`${endpoints.documentTemplate.details}/${currentTemplate.id}`);
      }
      router.push(paths.dashboard.masterTemplate.root);
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  });

  const renderMergeFieldDropdown = (editor) => (
    <MergeFieldBlock editor={editor} mergeFields={MERGE_FIELD_CATEGORIES} />
  );

  return (
    <Form methods={methods} onSubmit={onSubmit}>
      <Card sx={{ p: 3 }}>
        <Stack spacing={3}>
          <Field.Text name="label" label="Nom du modèle" />

          <Field.Select name="documentType" label="Type de document">
            {documentTypes.map((dt) => (
              <MenuItem key={dt.id} value={`/api/document-types/${dt.id}`}>
                {dt.label}
              </MenuItem>
            ))}
          </Field.Select>

          <Field.Editor
            name="content"
            fullItem
            extraExtensions={[MergeField]}
            extraToolbarContent={renderMergeFieldDropdown}
            placeholder="Rédigez votre modèle de document ici..."
          />

          <Stack direction="row" justifyContent="flex-end">
            <LoadingButton type="submit" variant="contained" loading={isSubmitting}>
              {isEdit ? 'Enregistrer' : 'Créer le modèle'}
            </LoadingButton>
          </Stack>
        </Stack>
      </Card>
    </Form>
  );
}
