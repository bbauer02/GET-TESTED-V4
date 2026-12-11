'use client';

import { toast } from 'sonner';
import { varAlpha } from 'minimal-shared/utils';
import { useBoolean } from 'minimal-shared/hooks';
import { useMemo, useState, useCallback } from 'react';

import Tab from '@mui/material/Tab';
import Tabs from '@mui/material/Tabs';
import Card from '@mui/material/Card';
import Stack from '@mui/material/Stack';
import Table from '@mui/material/Table';
import Button from '@mui/material/Button';
import Select from '@mui/material/Select';
import TableRow from '@mui/material/TableRow';
import MenuItem from '@mui/material/MenuItem';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TextField from '@mui/material/TextField';
import InputLabel from '@mui/material/InputLabel';
import Typography from '@mui/material/Typography';
import FormControl from '@mui/material/FormControl';
import TableContainer from '@mui/material/TableContainer';

import { paths } from 'src/routes/paths';
import { useRouter } from 'src/routes/hooks';
import { RouterLink } from 'src/routes/components';

import axiosInstance from 'src/lib/axios';
import { DashboardContent } from 'src/layouts/dashboard';
import { useGetInstituteAssessments } from 'src/actions/espace-institut';
import {
  retireQuestion,
  pretestQuestion,
  useGetInstituteQuestions,
} from 'src/actions/questions';

import { Label } from 'src/components/label';
import { Iconify } from 'src/components/iconify';
import { Scrollbar } from 'src/components/scrollbar';
import { EmptyContent } from 'src/components/empty-content';
import { ConfirmDialog } from 'src/components/custom-dialog';
import { LoadErrorContent } from 'src/components/load-error';
import { LoadingScreen } from 'src/components/loading-screen';
import { CustomBreadcrumbs } from 'src/components/custom-breadcrumbs';
import { useTable, TableHeadCustom, TablePaginationCustom } from 'src/components/table';

import { useCurrentInstitute } from 'src/auth/hooks';
import { getErrorMessage } from 'src/auth/utils/error-message';

import { QuestionTableRow } from '../question-table-row';
import { isAssessmentOwner } from '../utils/assessment-ownership';

// ----------------------------------------------------------------------

const TABLE_HEAD = [
  { id: 'label', label: 'Libellé' },
  { id: 'type', label: 'Type', width: 140 },
  { id: 'assessment', label: 'Test', width: 160 },
  { id: 'level', label: 'Niveau', width: 120 },
  { id: 'status', label: 'Statut', width: 120 },
  { id: 'points', label: 'Points', width: 80 },
  { id: 'timesAdministered', label: 'Passages', width: 100 },
  { id: 'successRate', label: 'Taux réussite', width: 120 },
  { id: '', width: 56 },
];

const STATUS_OPTIONS = [
  { value: 'all', label: 'Toutes' },
  { value: 'DRAFT', label: 'Brouillon' },
  { value: 'PRETESTING', label: 'Pré-test' },
  { value: 'CALIBRATED', label: 'Calibrée' },
  { value: 'RETIRED', label: 'Retirée' },
];

const TYPE_OPTIONS = [
  { value: 'all', label: 'Tous' },
  { value: 'mcq', label: 'QCU / QCM' },
  { value: 'fill_blank', label: 'Texte à trous' },
  { value: 'highlight', label: 'Surlignage' },
  { value: 'ordering', label: 'Ordonnancement' },
  { value: 'matching', label: 'Appariement' },
];

const STATUS_COLORS = {
  DRAFT: 'default',
  PRETESTING: 'warning',
  CALIBRATED: 'success',
  RETIRED: 'error',
};

// ----------------------------------------------------------------------

export function InstituteQuestionsView() {
  const table = useTable();
  const router = useRouter();
  const currentInstitute = useCurrentInstitute();

  const { questions, questionsLoading, questionsError, questionsMutate } =
    useGetInstituteQuestions(currentInstitute?.id);
  const { assessments } = useGetInstituteAssessments(currentInstitute?.id);

  // Droits API (QuestionVoter) : ADMIN ou TEACHER pour créer / modifier, ADMIN pour supprimer,
  // et seulement sur les tests dont l'institut est propriétaire (pas les tests sous licence)
  const role = currentInstitute?.membershipRole;
  const canManage = role === 'ADMIN' || role === 'TEACHER';
  const isAdmin = role === 'ADMIN';
  const canEditQuestion = useCallback(
    (question) =>
      canManage &&
      typeof question.assessment === 'object' &&
      isAssessmentOwner(question.assessment, currentInstitute?.id),
    [canManage, currentInstitute?.id]
  );

  const [retireReason, setRetireReason] = useState('');
  const [actionLoading, setActionLoading] = useState(false);
  const confirmPretest = useBoolean();

  // Filters state
  const [statusTab, setStatusTab] = useState('all');
  const [assessmentFilter, setAssessmentFilter] = useState('all');
  const [levelFilter, setLevelFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');

  // Confirm dialog state
  const confirmRetire = useBoolean();
  const confirmDelete = useBoolean();
  const [selectedQuestion, setSelectedQuestion] = useState(null);

  // Assessment options from fetched data
  const assessmentOptions = useMemo(
    () =>
      assessments.map((a) => ({
        value: a.id || a['@id'],
        label: a.label,
      })),
    [assessments]
  );

  // Level options — cascading from selected assessment
  const levelOptions = useMemo(() => {
    if (assessmentFilter === 'all') {
      // Gather all unique levels from all assessments
      const levels = [];
      assessments.forEach((a) => {
        (a.levels || []).forEach((l) => {
          const levelObj = typeof l === 'object' ? l : null;
          if (levelObj && !levels.find((x) => x.value === (levelObj.id || levelObj['@id']))) {
            levels.push({ value: levelObj.id || levelObj['@id'], label: levelObj.label });
          }
        });
      });
      return levels;
    }

    const selected = assessments.find(
      (a) => a.id === assessmentFilter || a['@id'] === assessmentFilter
    );
    if (!selected) return [];

    return (selected.levels || [])
      .map((l) => {
        const levelObj = typeof l === 'object' ? l : null;
        return levelObj ? { value: levelObj.id || levelObj['@id'], label: levelObj.label } : null;
      })
      .filter(Boolean);
  }, [assessments, assessmentFilter]);

  // Status counts
  const statusCounts = useMemo(() => {
    const counts = { all: questions.length, DRAFT: 0, PRETESTING: 0, CALIBRATED: 0, RETIRED: 0 };
    questions.forEach((q) => {
      const st = q.status || 'DRAFT';
      if (counts[st] !== undefined) counts[st] += 1;
    });
    return counts;
  }, [questions]);

  // Filter questions
  const filteredQuestions = useMemo(() => {
    let result = questions;

    if (statusTab !== 'all') {
      result = result.filter((q) => (q.status || 'DRAFT') === statusTab);
    }

    if (assessmentFilter !== 'all') {
      result = result.filter((q) => {
        const qAssessmentId = q.assessment?.id || q.assessment?.['@id'];
        return qAssessmentId === assessmentFilter;
      });
    }

    if (levelFilter !== 'all') {
      result = result.filter((q) => {
        const qLevelId =
          typeof q.level === 'string' ? q.level.split('/').pop() : q.level?.id || q.level?.['@id'];
        return qLevelId === levelFilter;
      });
    }

    if (typeFilter !== 'all') {
      result = result.filter(
        (q) => (q.type || q.questionType) === typeFilter
      );
    }

    return result;
  }, [questions, statusTab, assessmentFilter, levelFilter, typeFilter]);

  const dataSliced = filteredQuestions.slice(
    table.page * table.rowsPerPage,
    table.page * table.rowsPerPage + table.rowsPerPage
  );

  // Filter handlers
  const handleStatusChange = useCallback(
    (_, value) => {
      setStatusTab(value);
      table.onChangePage(null, 0);
    },
    [table]
  );

  const handleAssessmentChange = useCallback(
    (e) => {
      setAssessmentFilter(e.target.value);
      setLevelFilter('all');
      table.onChangePage(null, 0);
    },
    [table]
  );

  const handleLevelChange = useCallback(
    (e) => {
      setLevelFilter(e.target.value);
      table.onChangePage(null, 0);
    },
    [table]
  );

  const handleTypeChange = useCallback(
    (e) => {
      setTypeFilter(e.target.value);
      table.onChangePage(null, 0);
    },
    [table]
  );

  // Actions (opérations API dédiées pour le statut)
  const handleRetire = useCallback(async () => {
    if (!selectedQuestion) return;
    setActionLoading(true);
    try {
      const id = selectedQuestion.id || selectedQuestion['@id']?.split('/').pop();
      await retireQuestion(id, retireReason.trim());
      toast.success('Question retirée');
      questionsMutate();
    } catch (error) {
      toast.error(getErrorMessage(error, 'Le retrait de la question a échoué.'));
    } finally {
      setActionLoading(false);
      confirmRetire.onFalse();
      setSelectedQuestion(null);
      setRetireReason('');
    }
  }, [selectedQuestion, retireReason, questionsMutate, confirmRetire]);

  const handlePretest = useCallback(async () => {
    if (!selectedQuestion) return;
    setActionLoading(true);
    try {
      const id = selectedQuestion.id || selectedQuestion['@id']?.split('/').pop();
      await pretestQuestion(id);
      toast.success('Question passée en pré-test : elle peut désormais être ajoutée aux sujets');
      questionsMutate();
    } catch (error) {
      toast.error(getErrorMessage(error, 'Le passage en pré-test a échoué.'));
    } finally {
      setActionLoading(false);
      confirmPretest.onFalse();
      setSelectedQuestion(null);
    }
  }, [selectedQuestion, questionsMutate, confirmPretest]);

  const handleDelete = useCallback(async () => {
    if (!selectedQuestion) return;
    setActionLoading(true);
    try {
      const id = selectedQuestion.id || selectedQuestion['@id']?.split('/').pop();
      await axiosInstance.delete(`/api/questions/${id}`);
      toast.success('Question supprimée');
      questionsMutate();
    } catch (error) {
      toast.error(getErrorMessage(error, 'La suppression de la question a échoué.'));
    } finally {
      setActionLoading(false);
      confirmDelete.onFalse();
      setSelectedQuestion(null);
    }
  }, [selectedQuestion, questionsMutate, confirmDelete]);

  // Loading
  if (questionsLoading) {
    return (
      <DashboardContent>
        <LoadingScreen />
      </DashboardContent>
    );
  }

  if (questionsError) {
    return (
      <DashboardContent>
        <LoadErrorContent error={questionsError} onRetry={questionsMutate} />
      </DashboardContent>
    );
  }

  return (
    <DashboardContent>
      <CustomBreadcrumbs
        heading="Banque de questions"
        links={[
          { name: 'Tableau de bord', href: paths.dashboard.root },
          { name: currentInstitute?.label || 'Institut' },
          { name: 'Banque de questions' },
        ]}
        action={
          canManage ? (
            <Stack direction="row" spacing={1}>
              <Button
                component={RouterLink}
                href={paths.dashboard.espaceInstitut.questionImport}
                variant="outlined"
                startIcon={<Iconify icon="mingcute:upload-2-line" />}
              >
                Import CSV
              </Button>
              <Button
                component={RouterLink}
                href={paths.dashboard.espaceInstitut.questionNew()}
                variant="contained"
                startIcon={<Iconify icon="mingcute:add-line" />}
              >
                Nouvelle question
              </Button>
            </Stack>
          ) : null
        }
        sx={{ mb: { xs: 3, md: 5 } }}
      />

      <Card>
        {/* ---- Tabs par statut ---- */}
        <Tabs
          value={statusTab}
          onChange={handleStatusChange}
          sx={{
            px: 2.5,
            boxShadow: (theme) =>
              `inset 0 -2px 0 0 ${varAlpha(theme.vars.palette.grey['500Channel'], 0.08)}`,
          }}
        >
          {STATUS_OPTIONS.map((tab) => (
            <Tab
              key={tab.value}
              value={tab.value}
              label={tab.label}
              iconPosition="end"
              icon={
                <Label
                  variant={statusTab === tab.value ? 'filled' : 'soft'}
                  color={STATUS_COLORS[tab.value] || 'default'}
                >
                  {statusCounts[tab.value] || 0}
                </Label>
              }
            />
          ))}
        </Tabs>

        {/* ---- Toolbar : filtres ---- */}
        <Stack
          direction="row"
          alignItems="center"
          spacing={2}
          sx={{ px: 2.5, py: 2 }}
          flexWrap="wrap"
        >
          <FormControl size="small" sx={{ minWidth: 180 }}>
            <InputLabel>Test</InputLabel>
            <Select
              value={assessmentFilter}
              label="Test"
              onChange={handleAssessmentChange}
            >
              <MenuItem value="all">Tous</MenuItem>
              {assessmentOptions.map((opt) => (
                <MenuItem key={opt.value} value={opt.value}>
                  {opt.label}
                </MenuItem>
              ))}
            </Select>
          </FormControl>

          {levelOptions.length > 0 && (
            <FormControl size="small" sx={{ minWidth: 160 }}>
              <InputLabel>Niveau</InputLabel>
              <Select
                value={levelFilter}
                label="Niveau"
                onChange={handleLevelChange}
              >
                <MenuItem value="all">Tous</MenuItem>
                {levelOptions.map((opt) => (
                  <MenuItem key={opt.value} value={opt.value}>
                    {opt.label}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          )}

          <FormControl size="small" sx={{ minWidth: 160 }}>
            <InputLabel>Type</InputLabel>
            <Select
              value={typeFilter}
              label="Type"
              onChange={handleTypeChange}
            >
              {TYPE_OPTIONS.map((opt) => (
                <MenuItem key={opt.value} value={opt.value}>
                  {opt.label}
                </MenuItem>
              ))}
            </Select>
          </FormControl>
        </Stack>

        {/* ---- Table ---- */}
        <TableContainer>
          <Scrollbar>
            <Table sx={{ minWidth: 960 }}>
              <TableHeadCustom headCells={TABLE_HEAD} />

              <TableBody>
                {filteredQuestions.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={TABLE_HEAD.length}>
                      <EmptyContent
                        title="Aucune question"
                        description="Ajoutez des questions pour constituer votre banque de questions"
                        action={
                          canManage ? (
                            <Button
                              component={RouterLink}
                              href={paths.dashboard.espaceInstitut.questionNew()}
                              variant="contained"
                              startIcon={<Iconify icon="mingcute:add-line" />}
                              sx={{ mt: 2 }}
                            >
                              Créer une question
                            </Button>
                          ) : null
                        }
                      />
                    </TableCell>
                  </TableRow>
                ) : (
                  dataSliced.map((question) => (
                    <QuestionTableRow
                      key={question.id || question['@id']}
                      question={question}
                      canEdit={canEditQuestion(question)}
                      canDelete={isAdmin && canEditQuestion(question)}
                      onView={() =>
                        router.push(paths.dashboard.espaceInstitut.questionView(question.id))
                      }
                      onEdit={() =>
                        router.push(paths.dashboard.espaceInstitut.questionEdit(question.id))
                      }
                      onPretest={() => {
                        setSelectedQuestion(question);
                        confirmPretest.onTrue();
                      }}
                      onRetire={() => {
                        setSelectedQuestion(question);
                        confirmRetire.onTrue();
                      }}
                      onDelete={() => {
                        setSelectedQuestion(question);
                        confirmDelete.onTrue();
                      }}
                    />
                  ))
                )}
              </TableBody>
            </Table>
          </Scrollbar>
        </TableContainer>

        <TablePaginationCustom
          page={table.page}
          count={filteredQuestions.length}
          rowsPerPage={table.rowsPerPage}
          onPageChange={table.onChangePage}
          onRowsPerPageChange={table.onChangeRowsPerPage}
        />
      </Card>

      {/* ---- Confirm Pretest ---- */}
      <ConfirmDialog
        open={confirmPretest.value}
        onClose={confirmPretest.onFalse}
        title="Passer en pré-test"
        content={`La question « ${selectedQuestion?.label || ''} » pourra être ajoutée aux sujets pour être calibrée. Elle reste modifiable tant qu'elle n'est pas calibrée.`}
        action={
          <Button
            variant="contained"
            color="info"
            onClick={handlePretest}
            disabled={actionLoading}
          >
            Passer en pré-test
          </Button>
        }
      />

      {/* ---- Confirm Retire ---- */}
      <ConfirmDialog
        open={confirmRetire.value}
        onClose={() => {
          confirmRetire.onFalse();
          setRetireReason('');
        }}
        title="Retirer la question"
        content={
          <Stack spacing={2}>
            <Typography variant="body2">
              Voulez-vous vraiment retirer la question « {selectedQuestion?.label || ''} » ? Elle
              ne sera plus proposée dans les futurs sujets ni en entraînement.
            </Typography>
            <TextField
              label="Motif du retrait (facultatif)"
              value={retireReason}
              onChange={(e) => setRetireReason(e.target.value)}
              size="small"
              fullWidth
              slotProps={{ htmlInput: { maxLength: 255 } }}
            />
          </Stack>
        }
        action={
          <Button
            variant="contained"
            color="warning"
            onClick={handleRetire}
            disabled={actionLoading}
          >
            Retirer
          </Button>
        }
      />

      {/* ---- Confirm Delete ---- */}
      <ConfirmDialog
        open={confirmDelete.value}
        onClose={confirmDelete.onFalse}
        title="Supprimer la question"
        content={`Voulez-vous vraiment supprimer la question « ${selectedQuestion?.label || ''} » ? Cette action est irréversible.`}
        action={
          <Button
            variant="contained"
            color="error"
            onClick={handleDelete}
            disabled={actionLoading}
          >
            Supprimer
          </Button>
        }
      />
    </DashboardContent>
  );
}
