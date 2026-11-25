'use client';

import { useMemo } from 'react';

import Card from '@mui/material/Card';
import Table from '@mui/material/Table';
import Button from '@mui/material/Button';
import Tooltip from '@mui/material/Tooltip';
import TableRow from '@mui/material/TableRow';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import IconButton from '@mui/material/IconButton';
import TableContainer from '@mui/material/TableContainer';

import { paths } from 'src/routes/paths';
import { useParams } from 'src/routes/hooks';
import { RouterLink } from 'src/routes/components';

import { DashboardContent } from 'src/layouts/dashboard';
import { useGetAssessment } from 'src/actions/assessment';
import { useGetLevels, useGetAssessmentExams } from 'src/actions/exam';

import { Label } from 'src/components/label';
import { Iconify } from 'src/components/iconify';
import { Scrollbar } from 'src/components/scrollbar';
import { EmptyContent } from 'src/components/empty-content';
import { LoadErrorContent } from 'src/components/load-error';
import { LoadingScreen } from 'src/components/loading-screen';
import { CustomBreadcrumbs } from 'src/components/custom-breadcrumbs';
import {
  useTable,
  TableHeadCustom,
  TablePaginationCustom,
} from 'src/components/table';

import { useCurrentInstitute } from 'src/auth/hooks';

import { isAssessmentOwner } from '../utils/assessment-ownership';

// ----------------------------------------------------------------------

const TABLE_HEAD = [
  { id: 'label', label: 'Libellé' },
  { id: 'level', label: 'Niveau', width: 160 },
  { id: 'isWritten', label: 'Écrit', width: 80 },
  { id: 'isOption', label: 'Option', width: 80 },
  { id: 'coeff', label: 'Coeff', width: 80 },
  { id: 'duration', label: 'Durée', width: 100 },
  { id: 'price', label: 'Prix', width: 120 },
  { id: '', width: 60 },
];

// ----------------------------------------------------------------------

function formatPrice(price) {
  if (!price?.amount) return '-';
  return `${price.amount} ${price.currency || 'EUR'}`;
}

// ----------------------------------------------------------------------

export function InstituteExamListView() {
  const table = useTable();
  const { id: assessmentId } = useParams();
  const currentInstitute = useCurrentInstitute();

  const { assessment, assessmentLoading, assessmentError } = useGetAssessment(assessmentId);
  const { exams, examsLoading, examsEmpty } = useGetAssessmentExams(assessmentId);
  const { levels } = useGetLevels();

  const levelMap = useMemo(() => {
    const map = {};
    levels.forEach((l) => {
      const iri = l['@id'] || `/api/levels/${l.id}`;
      map[iri] = l.label;
    });
    return map;
  }, [levels]);

  const getLevelLabel = (exam) => {
    if (!exam.level) return '-';
    if (typeof exam.level === 'string') return levelMap[exam.level] || exam.level;
    return exam.level?.label || '-';
  };

  if (assessmentLoading || examsLoading) {
    return (
      <DashboardContent>
        <LoadingScreen />
      </DashboardContent>
    );
  }

  if (assessmentError || !assessment) {
    return (
      <DashboardContent>
        <LoadErrorContent
          error={assessmentError}
          title="Test introuvable"
          action={
            <Button
              component={RouterLink}
              href={paths.dashboard.espaceInstitut.assessments}
              variant="outlined"
              color="inherit"
              sx={{ mt: 2 }}
            >
              Retour aux tests
            </Button>
          }
        />
      </DashboardContent>
    );
  }

  // Test sous licence ou interne : lecture seule (l'API refuse création et modification)
  const canEdit = isAssessmentOwner(assessment, currentInstitute?.id);

  const dataSliced = exams.slice(
    table.page * table.rowsPerPage,
    table.page * table.rowsPerPage + table.rowsPerPage
  );

  return (
    <DashboardContent>
      <CustomBreadcrumbs
        heading={`Épreuves — ${assessment?.label || ''}`}
        links={[
          { name: 'Tableau de bord', href: paths.dashboard.root },
          { name: currentInstitute?.label || 'Institut' },
          { name: 'Tests', href: paths.dashboard.espaceInstitut.assessments },
          { name: assessment?.label || '', href: paths.dashboard.espaceInstitut.assessmentView(assessmentId) },
          { name: 'Épreuves' },
        ]}
        action={
          canEdit ? (
            <Button
              component={RouterLink}
              href={paths.dashboard.espaceInstitut.examNew(assessmentId)}
              variant="contained"
              startIcon={<Iconify icon="mingcute:add-line" />}
            >
              Nouvelle épreuve
            </Button>
          ) : null
        }
        sx={{ mb: { xs: 3, md: 5 } }}
      />

      <Card>
        <TableContainer>
          <Scrollbar>
            <Table sx={{ minWidth: 720 }}>
              <TableHeadCustom headCells={TABLE_HEAD} />

              <TableBody>
                {examsEmpty ? (
                  <TableRow>
                    <TableCell colSpan={TABLE_HEAD.length}>
                      <EmptyContent title="Aucune épreuve" />
                    </TableCell>
                  </TableRow>
                ) : (
                  dataSliced.map((exam) => (
                    <TableRow key={exam.id || exam['@id']}>
                      <TableCell sx={{ fontWeight: 'fontWeightSemiBold' }}>
                        {exam.label}
                      </TableCell>
                      <TableCell>{getLevelLabel(exam)}</TableCell>
                      <TableCell>
                        <Label variant="soft" color={exam.isWritten ? 'info' : 'default'}>
                          {exam.isWritten ? 'Oui' : 'Non'}
                        </Label>
                      </TableCell>
                      <TableCell>
                        <Label variant="soft" color={exam.isOption ? 'warning' : 'default'}>
                          {exam.isOption ? 'Oui' : 'Non'}
                        </Label>
                      </TableCell>
                      <TableCell>{exam.coeff ?? '-'}</TableCell>
                      <TableCell>{exam.duration ? `${exam.duration} min` : '-'}</TableCell>
                      <TableCell>{formatPrice(exam.price)}</TableCell>
                      <TableCell>
                        {canEdit && (
                          <Tooltip title="Modifier">
                            <IconButton
                              component={RouterLink}
                              href={paths.dashboard.espaceInstitut.examEdit(assessmentId, exam.id)}
                              size="small"
                            >
                              <Iconify icon="solar:pen-bold" />
                            </IconButton>
                          </Tooltip>
                        )}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </Scrollbar>
        </TableContainer>

        <TablePaginationCustom
          page={table.page}
          count={exams.length}
          rowsPerPage={table.rowsPerPage}
          onPageChange={table.onChangePage}
          onRowsPerPageChange={table.onChangeRowsPerPage}
        />
      </Card>
    </DashboardContent>
  );
}
