'use client';

import { z } from 'zod';
import useSWR, { mutate } from 'swr';
import { useForm } from 'react-hook-form';
import { useMemo, useEffect } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';

import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import LoadingButton from '@mui/lab/LoadingButton';

import { paths } from 'src/routes/paths';
import { useRouter } from 'src/routes/hooks';

import { useTranslate } from 'src/locales';
import axios, { endpoints } from 'src/lib/axios';
import { useGetSkills, fetchAllMembers, useGetAssessmentSkills } from 'src/actions/skill';

import { toast } from 'src/components/snackbar';
import { Form, Field } from 'src/components/hook-form';

// ----------------------------------------------------------------------

const getSkillSchema = (isEdit) =>
  z.object({
    label: z.string().trim().min(1, { error: 'Le libellé est requis !' }),
    description: z.string(),
    parent: z.string().nullable(),
    // Une compétence est toujours créée dans un test (sinon elle est inutilisable)
    assessment: isEdit
      ? z.string().nullable()
      : z.string({ error: 'Le test est requis !' }).min(1, { error: 'Le test est requis !' }),
  });

// Clé distincte de la liste paginée des tests : ici, toutes les pages
const ALL_ASSESSMENTS_KEY = [endpoints.assessment.list, 'all'];

const SKILL_SUBCOLLECTION = /^\/api\/(assessments|exams)\/[^/]+\/skills$/;

// ----------------------------------------------------------------------

function getSkillIri(skill) {
  if (!skill) return null;
  if (typeof skill === 'string') return skill;
  return skill['@id'] || `/api/skills/${skill.id}`;
}

// ----------------------------------------------------------------------

export function SkillCreateEditForm({ currentSkill }) {
  const { t } = useTranslate('skill');
  const router = useRouter();

  const isEdit = !!currentSkill;

  const { skills } = useGetSkills();

  // Tous les tests, pour le rattachement à la création
  const { data: allAssessments } = useSWR(
    isEdit ? null : ALL_ASSESSMENTS_KEY,
    ([url]) => fetchAllMembers(url),
    { revalidateOnFocus: false }
  );
  const assessments = useMemo(() => allAssessments || [], [allAssessments]);

  const defaultValues = useMemo(
    () => ({
      label: currentSkill?.label || '',
      description: currentSkill?.description || '',
      parent: getSkillIri(currentSkill?.parent) || null,
      assessment: null,
    }),
    [currentSkill]
  );

  const methods = useForm({
    mode: 'onSubmit',
    resolver: zodResolver(getSkillSchema(isEdit)),
    defaultValues,
  });

  const {
    watch,
    setValue,
    handleSubmit,
    formState: { isSubmitting },
  } = methods;

  const watchAssessment = watch('assessment');

  // En création, la compétence parente est choisie parmi les compétences du test
  const { assessmentSkills } = useGetAssessmentSkills(isEdit ? null : watchAssessment);

  const parentOptions = useMemo(() => {
    let source = skills;
    if (!isEdit) {
      source = watchAssessment ? assessmentSkills : [];
    }
    return source.filter((s) => s.id !== currentSkill?.id);
  }, [isEdit, skills, assessmentSkills, watchAssessment, currentSkill?.id]);

  // Changer de test invalide la compétence parente choisie
  useEffect(() => {
    if (!isEdit) {
      setValue('parent', null);
    }
  }, [isEdit, watchAssessment, setValue]);

  const onSubmit = handleSubmit(async (data) => {
    try {
      const payload = {
        label: data.label,
        description: data.description || '',
        parent: data.parent || null,
      };

      if (isEdit) {
        await axios.patch(`${endpoints.skill.details}/${currentSkill.id}`, payload, {
          headers: { 'Content-Type': 'application/merge-patch+json' },
        });
        toast.success(t('edit_success'));
      } else {
        // Création directement rattachée au test choisi
        await axios.post(`/api/assessments/${data.assessment}/skills`, payload);
        toast.success(t('create_success'));
      }

      // Listes et détail revalidés : pas d'anciennes valeurs affichées ni réenregistrées
      await mutate(endpoints.skill.list);
      await mutate((key) => typeof key === 'string' && SKILL_SUBCOLLECTION.test(key));
      await mutate(
        (key) =>
          key === endpoints.assessment.list ||
          (Array.isArray(key) && key[0] === endpoints.assessment.list)
      );
      if (isEdit) {
        await mutate(`${endpoints.skill.details}/${currentSkill.id}`);
      }

      router.push(paths.dashboard.skill.list);
    } catch (error) {
      console.error(error);
      toast.error(error?.message || (isEdit ? t('edit_error') : t('create_error')));
    }
  });

  return (
    <Form methods={methods} onSubmit={onSubmit}>
      <Card sx={{ p: 3 }}>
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
          {!isEdit && (
            <Field.Autocomplete
              name="assessment"
              label={t('label_assessment')}
              options={assessments.map((a) => a.id)}
              getOptionLabel={(option) => assessments.find((a) => a.id === option)?.label ?? ''}
              isOptionEqualToValue={(option, value) => option === value}
              noOptionsText={t('no_assessment')}
              sx={{ gridColumn: '1 / -1' }}
            />
          )}

          <Field.Text name="label" label={t('label_label')} />

          <Field.Autocomplete
            name="parent"
            label={t('label_parent')}
            options={parentOptions.map((s) => s['@id'] || `/api/skills/${s.id}`)}
            getOptionLabel={(option) => {
              const found =
                parentOptions.find((s) => (s['@id'] || `/api/skills/${s.id}`) === option) ||
                skills.find((s) => (s['@id'] || `/api/skills/${s.id}`) === option);
              return found?.label ?? '';
            }}
            isOptionEqualToValue={(option, value) => option === value}
            disabled={!isEdit && !watchAssessment}
            noOptionsText={t('no_parent')}
          />

          <Field.Text
            name="description"
            label={t('label_description')}
            multiline
            rows={3}
            sx={{ gridColumn: '1 / -1' }}
          />
        </Box>

        <Stack alignItems="flex-end" sx={{ mt: 3 }}>
          <LoadingButton type="submit" variant="contained" loading={isSubmitting}>
            {isEdit ? t('submit_edit') : t('submit_create')}
          </LoadingButton>
        </Stack>
      </Card>
    </Form>
  );
}
