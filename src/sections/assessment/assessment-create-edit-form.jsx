'use client';

import { z } from 'zod';
import { mutate } from 'swr';
import { useMemo, useState, useEffect } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm, useFieldArray } from 'react-hook-form';

import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import Chip from '@mui/material/Chip';
import Stack from '@mui/material/Stack';
import Button from '@mui/material/Button';
import Divider from '@mui/material/Divider';
import Typography from '@mui/material/Typography';
import LoadingButton from '@mui/lab/LoadingButton';

import { paths } from 'src/routes/paths';
import { useRouter } from 'src/routes/hooks';

import { useTranslate } from 'src/locales';
import axios, { endpoints } from 'src/lib/axios';
import { useGetInstituteAssessments } from 'src/actions/espace-institut';
import { useGetAssessments, ALL_ASSESSMENTS_KEY } from 'src/actions/assessment';

import { toast } from 'src/components/snackbar';
import { Iconify } from 'src/components/iconify';
import { Form, Field } from 'src/components/hook-form';

import { getErrorMessage } from 'src/auth/utils/error-message';

// ----------------------------------------------------------------------

function getLevelIri(level) {
  return level['@id'] || (level.id ? `/api/levels/${level.id}` : '');
}

// ----------------------------------------------------------------------

const LevelSchema = z.object({
  iri: z.string().optional(),
  label: z.string().min(1, { message: 'Le libellé est requis !' }),
  ref: z.string().min(1, { message: 'La référence est requise !' }).max(50),
  description: z.string(),
});

const AssessmentSchema = z.object({
  label: z.string().min(1, { message: 'Le libellé est requis !' }),
  ref: z.string().min(1, { message: 'La référence est requise !' }).max(50),
  isInternal: z.boolean(),
  parent: z.string().nullable(),
  levels: z.array(LevelSchema),
});

// ----------------------------------------------------------------------

function mapLevelsToFormValues(levels) {
  if (!Array.isArray(levels) || levels.length === 0) {
    return [];
  }

  return levels.map((level) => ({
    iri: getLevelIri(level),
    label: level.label || '',
    ref: level.ref || '',
    description: level.description || '',
  }));
}

function getParentIri(assessment) {
  if (!assessment?.parent) return null;
  if (typeof assessment.parent === 'string') return assessment.parent;
  return assessment.parent['@id'] || `/api/assessments/${assessment.parent.id}`;
}

// ----------------------------------------------------------------------

export function AssessmentCreateEditForm({ currentAssessment, instituteId }) {
  const { t } = useTranslate('assessment');
  const router = useRouter();

  const isEdit = !!currentAssessment;

  // Test parent : dans l'espace institut, seulement les tests internes, possédés ou sous licence
  // (liste complète, non paginée) ; côté plateforme, tous les tests (toutes les pages).
  const { assessments: platformAssessments } = useGetAssessments({ enabled: !instituteId });
  const { assessments: instituteAssessments } = useGetInstituteAssessments(instituteId);
  const assessments = instituteId ? instituteAssessments : platformAssessments;

  // Filter out self from parent options
  const parentOptions = useMemo(
    () => assessments.filter((a) => a.id !== currentAssessment?.id),
    [assessments, currentAssessment?.id]
  );

  const defaultValues = useMemo(
    () => ({
      label: currentAssessment?.label || '',
      ref: currentAssessment?.ref || '',
      isInternal: currentAssessment?.internal ?? (instituteId ? false : true),
      parent: getParentIri(currentAssessment),
      levels: mapLevelsToFormValues(currentAssessment?.levels),
    }),
    [currentAssessment, instituteId]
  );

  const methods = useForm({
    mode: 'onSubmit',
    resolver: zodResolver(AssessmentSchema),
    defaultValues,
  });

  const {
    control,
    watch,
    handleSubmit,
    formState: { isSubmitting },
  } = methods;

  const { fields, append, remove } = useFieldArray({
    control,
    name: 'levels',
  });

  // ------ Parent levels (read-only) ------

  const watchParent = watch('parent');

  const [parentLevels, setParentLevels] = useState([]);

  useEffect(() => {
    if (!watchParent) {
      setParentLevels([]);
      return undefined;
    }

    let cancelled = false;

    // Fetch parent assessment to get its levels
    axios
      .get(watchParent)
      .then((res) => {
        const levels = res.data?.levels;

        if (!Array.isArray(levels) || levels.length === 0) {
          if (!cancelled) setParentLevels([]);
          return;
        }

        // Levels can be IRIs or objects
        if (typeof levels[0] === 'string') {
          // Resolve IRIs
          Promise.all(levels.map((iri) => axios.get(iri).then((r) => r.data))).then(
            (resolved) => {
              if (!cancelled) setParentLevels(resolved);
            }
          );
        } else {
          if (!cancelled) setParentLevels(levels);
        }
      })
      .catch(() => {
        if (!cancelled) setParentLevels([]);
      });

    return () => {
      cancelled = true;
    };
  }, [watchParent]);

  // ------ Handlers ------

  const handleAddLevel = () => {
    append({ iri: '', label: '', ref: '', description: '' });
  };

  const handleRemoveLevel = (index) => {
    remove(index);
  };

  const onSubmit = handleSubmit(async (data) => {
    try {
      // ------ Step 1: Create or update the assessment ------

      const assessmentPayload = {
        label: data.label,
        ref: data.ref,
        isInternal: data.isInternal,
        parent: data.parent || null,
      };

      let assessmentIri;

      if (isEdit) {
        assessmentIri = `${endpoints.assessment.details}/${currentAssessment.id}`;

        // Les niveaux existants gardent leur identifiant (épreuves, questions et sessions y sont
        // rattachées) : modification sur place, jamais de recréation.
        const keptLevelIris = [];
        const levelsToUpdate = [];
        const levelsToCreate = [];

        for (const level of data.levels || []) {
          if (!level.iri) {
            levelsToCreate.push(level);
          } else {
            keptLevelIris.push(level.iri);
            const original = (currentAssessment?.levels || []).find(
              (l) => getLevelIri(l) === level.iri
            );
            const changed =
              !original ||
              original.label !== level.label ||
              original.ref !== level.ref ||
              (original.description || '') !== (level.description || '');
            if (changed) levelsToUpdate.push(level);
          }
        }

        // 1. Test + niveaux conservés (l'API refuse de retirer un niveau encore utilisé)
        assessmentPayload.levels = keptLevelIris;

        await axios.patch(assessmentIri, assessmentPayload, {
          headers: { 'Content-Type': 'application/merge-patch+json' },
        });

        // 2. Niveaux modifiés : PATCH du niveau existant
        for (const level of levelsToUpdate) {
           
          await axios.patch(
            level.iri,
            { label: level.label, ref: level.ref, description: level.description || '' },
            { headers: { 'Content-Type': 'application/merge-patch+json' } }
          );
        }

        // 3. Nouveaux niveaux
        for (const level of levelsToCreate) {
           
          await axios.post(`${assessmentIri}/levels`, {
            label: level.label,
            ref: level.ref,
            description: level.description || '',
          });
        }

        toast.success(t('edit_success'));
      } else {
        // Create the assessment first (without levels)
        let res;

        if (instituteId) {
          res = await axios.post(
            `/api/institutes/${instituteId}/assessments`,
            assessmentPayload
          );
        } else {
          res = await axios.post(endpoints.assessment.list, assessmentPayload);
        }

        const createdId = res.data?.id;
        assessmentIri = res.data?.['@id'] || `${endpoints.assessment.details}/${createdId}`;

        // ------ Step 2: Create levels via sub-resource endpoint ------

        try {
          for (const level of data.levels || []) {
             
            await axios.post(`${assessmentIri}/levels`, {
              label: level.label,
              ref: level.ref,
              description: level.description || '',
            });
          }
        } catch (levelError) {
          // Le test existe déjà : on bascule sur son édition (pas de doublon à la nouvelle soumission)
          await invalidateAssessmentCaches();
          toast.error(
            `Le test a été créé, mais certains niveaux n'ont pas pu être enregistrés : ${getErrorMessage(levelError)}`
          );
          router.push(
            instituteId
              ? paths.dashboard.espaceInstitut.assessmentEdit(createdId)
              : paths.dashboard.assessment.edit(createdId)
          );
          return;
        }

        toast.success(t('create_success'));
      }

      await invalidateAssessmentCaches();

      const redirectPath = instituteId
        ? paths.dashboard.espaceInstitut.assessments
        : paths.dashboard.assessment.list;

      router.push(redirectPath);
    } catch (error) {
      console.error(error);
      toast.error(getErrorMessage(error, isEdit ? t('edit_error') : t('create_error')));
    }
  });

  // Vide les caches SWR concernés (listes et détail) pour un rechargement au prochain affichage
  async function invalidateAssessmentCaches() {
    await mutate(endpoints.assessment.list, undefined, { revalidate: false });
    await mutate(ALL_ASSESSMENTS_KEY, undefined, { revalidate: false });
    if (instituteId) {
      await mutate(`/api/institutes/${instituteId}/assessments`, undefined, {
        revalidate: false,
      });
    }
    if (isEdit) {
      // Rechargé sans être vidé : l'écran d'édition encore affiché montrerait « Test introuvable »
      await mutate(`${endpoints.assessment.details}/${currentAssessment.id}`);
    }
  }

  // ------ Render ------

  const renderAssessmentInfo = () => (
    <>
      <Typography variant="subtitle1" sx={{ mb: 2 }}>
        {t('section_info')}
      </Typography>

      <Box
        sx={{
          rowGap: 3,
          columnGap: 2,
          display: 'grid',
          gridTemplateColumns: { xs: 'repeat(1, 1fr)', sm: 'repeat(2, 1fr)' },
        }}
      >
        <Field.Text name="label" label={t('label_label')} />
        <Field.Text name="ref" label={t('label_ref')} slotProps={{ htmlInput: { maxLength: 50 } }} />

        <Field.Autocomplete
          name="parent"
          label={t('label_parent')}
          options={parentOptions.map((a) => a['@id'] || `/api/assessments/${a.id}`)}
          getOptionLabel={(option) => {
            const found = parentOptions.find(
              (a) => (a['@id'] || `/api/assessments/${a.id}`) === option
            );
            return found?.label ?? '';
          }}
          isOptionEqualToValue={(option, value) => option === value}
          sx={{ gridColumn: '1 / -1' }}
        />
      </Box>

      <Field.Switch name="isInternal" label={t('switch_internal')} disabled sx={{ mt: 2 }} />
    </>
  );

  const renderParentLevels = () => {
    if (!watchParent || parentLevels.length === 0) return null;

    const parentAssessment = parentOptions.find(
      (a) => (a['@id'] || `/api/assessments/${a.id}`) === watchParent
    );

    return (
      <>
        <Divider sx={{ my: 3, borderStyle: 'dashed' }} />

        <Typography variant="subtitle1" sx={{ mb: 2 }}>
          {t('section_parent_levels')} &laquo; {parentAssessment?.label || 'Parent'} &raquo;
        </Typography>

        <Stack spacing={2}>
          {parentLevels.map((level) => (
            <Box
              key={level.id || level['@id']}
              sx={{
                p: 2,
                borderRadius: 1,
                bgcolor: 'action.hover',
                rowGap: 1,
                columnGap: 2,
                display: 'grid',
                gridTemplateColumns: { xs: 'repeat(1, 1fr)', sm: 'repeat(2, 1fr)' },
              }}
            >
              <Stack direction="row" alignItems="center" spacing={1}>
                <Typography variant="subtitle2">{level.label}</Typography>
                <Chip label={level.ref} size="small" variant="outlined" />
              </Stack>

              {level.description && (
                <Typography variant="body2" sx={{ color: 'text.secondary', gridColumn: '1 / -1' }}>
                  {level.description}
                </Typography>
              )}
            </Box>
          ))}
        </Stack>
      </>
    );
  };

  const renderLevels = () => (
    <>
      <Divider sx={{ my: 3, borderStyle: 'dashed' }} />

      <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ mb: 2 }}>
        <Typography variant="subtitle1">{t('section_own_levels')}</Typography>

        <Button
          size="small"
          color="primary"
          startIcon={<Iconify icon="mingcute:add-line" />}
          onClick={handleAddLevel}
        >
          {t('add_level')}
        </Button>
      </Stack>

      {fields.length === 0 && (
        <Stack
          spacing={1.5}
          alignItems="center"
          sx={{
            py: 4,
            px: 2,
            borderRadius: 1.5,
            border: '2px dashed',
            borderColor: 'divider',
          }}
        >
          <Iconify icon="solar:layers-bold-duotone" width={40} sx={{ color: 'text.disabled' }} />
          <Typography variant="body2" sx={{ color: 'text.secondary', textAlign: 'center' }}>
            {t('no_own_levels')}
            {parentLevels.length > 0 ? ` ${t('uses_parent_levels')}` : ''}
          </Typography>
          <Button
            color="primary"
            variant="outlined"
            startIcon={<Iconify icon="mingcute:add-line" />}
            onClick={handleAddLevel}
          >
            {t('add_level')}
          </Button>
        </Stack>
      )}

      <Stack spacing={3}>
        {fields.map((field, index) => (
          <Stack key={field.id} spacing={1.5}>
            <Stack direction="row" alignItems="center" spacing={1}>
              <Typography variant="subtitle2" sx={{ color: 'text.secondary', flexGrow: 1 }}>
                {t('level_number')} {index + 1}
              </Typography>

              <Button
                size="small"
                color="error"
                startIcon={<Iconify icon="solar:trash-bin-trash-bold" />}
                onClick={() => handleRemoveLevel(index)}
              >
                {t('delete_level')}
              </Button>
            </Stack>

            <Box
              sx={{
                rowGap: 2,
                columnGap: 2,
                display: 'grid',
                gridTemplateColumns: { xs: 'repeat(1, 1fr)', sm: 'repeat(2, 1fr)' },
              }}
            >
              <Field.Text name={`levels[${index}].label`} label={t('label_label')} />
              <Field.Text
                name={`levels[${index}].ref`}
                label={t('label_ref')}
                slotProps={{ htmlInput: { maxLength: 50 } }}
              />
              <Field.Text
                name={`levels[${index}].description`}
                label={t('label_description')}
                multiline
                rows={2}
                sx={{ gridColumn: '1 / -1' }}
              />
            </Box>
          </Stack>
        ))}
      </Stack>
    </>
  );

  return (
    <Form methods={methods} onSubmit={onSubmit}>
      <Card sx={{ p: 3 }}>
        {renderAssessmentInfo()}
        {renderParentLevels()}
        {renderLevels()}

        <Stack alignItems="flex-end" sx={{ mt: 3 }}>
          <LoadingButton type="submit" variant="contained" loading={isSubmitting}>
            {isEdit ? t('submit_edit') : t('submit_create')}
          </LoadingButton>
        </Stack>
      </Card>
    </Form>
  );
}

