'use client';

import { useCallback } from 'react';

import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import Table from '@mui/material/Table';
import Button from '@mui/material/Button';
import TableBody from '@mui/material/TableBody';

import { paths } from 'src/routes/paths';
import { RouterLink } from 'src/routes/components';

import { usePaginatedCollection } from 'src/hooks/use-paginated-collection';

import { useTranslate } from 'src/locales';
import axiosInstance, { endpoints } from 'src/lib/axios';
import { DashboardContent } from 'src/layouts/dashboard';

import { toast } from 'src/components/snackbar';
import { Iconify } from 'src/components/iconify';
import { Scrollbar } from 'src/components/scrollbar';
import { LoadErrorContent } from 'src/components/load-error';
import { CustomBreadcrumbs } from 'src/components/custom-breadcrumbs';
import {
  useTable,
  emptyRows,
  TableNoData,
  TableEmptyRows,
  TableHeadCustom,
  TablePaginationCustom,
} from 'src/components/table';

import { DocumentTypeTableRow } from '../document-type-table-row';

// ----------------------------------------------------------------------

// TABLE_HEAD moved inside component for i18n

// ----------------------------------------------------------------------

export function DocumentTypeListView() {
  const { t } = useTranslate('document_type');

  // Pas de tri côté API sur les types de documents : colonnes non triables
  const TABLE_HEAD = [
    { id: 'label', label: t('table_name'), sortable: false },
    { id: 'code', label: t('table_code'), sortable: false },
    { id: '', width: 88, sortable: false },
  ];

  const table = useTable();

  // Pagination côté serveur : tous les types sont accessibles (plus de liste tronquée à 30)
  const {
    items: documentTypes,
    totalItems,
    loading: documentTypesLoading,
    error: documentTypesError,
    mutate: documentTypesMutate,
  } = usePaginatedCollection(endpoints.documentType.list, {
    page: table.page,
    rowsPerPage: table.rowsPerPage,
  });

  const notFound = !documentTypesLoading && !documentTypes.length;

  const handleDeleteRow = useCallback(
    async (id) => {
      try {
        await axiosInstance.delete(`/api/document-types/${id}`);
        toast.success(t('delete_success'));
        documentTypesMutate();
        table.onUpdatePageDeleteRow(totalItems);
      } catch (error) {
        console.error(error);
        toast.error(error?.message || t('delete_error'));
      }
    },
    [totalItems, documentTypesMutate, table, t]
  );

  return (
    <DashboardContent>
      <CustomBreadcrumbs
        heading={t('heading')}
        links={[
          { name: t('dashboard'), href: paths.dashboard.root },
          { name: t('heading'), href: paths.dashboard.documentType.root },
          { name: t('breadcrumb_list') },
        ]}
        action={
          <Button
            component={RouterLink}
            href={paths.dashboard.documentType.new}
            variant="contained"
            startIcon={<Iconify icon="mingcute:add-line" />}
          >
            {t('new_button')}
          </Button>
        }
        sx={{ mb: { xs: 3, md: 5 } }}
      />

      <Card>
        {documentTypesError ? (
          <LoadErrorContent error={documentTypesError} onRetry={documentTypesMutate} />
        ) : (
          <>
            <Box sx={{ position: 'relative' }}>
              <Scrollbar>
                <Table size={table.dense ? 'small' : 'medium'} sx={{ minWidth: 600 }}>
                  <TableHeadCustom headCells={TABLE_HEAD} />

                  <TableBody>
                    {documentTypes.map((row) => (
                      <DocumentTypeTableRow
                        key={row.id}
                        row={row}
                        onDeleteRow={() => handleDeleteRow(row.id)}
                      />
                    ))}

                    <TableEmptyRows
                      height={table.dense ? 56 : 56 + 20}
                      emptyRows={emptyRows(0, table.rowsPerPage, documentTypes.length)}
                    />

                    <TableNoData notFound={notFound} />
                  </TableBody>
                </Table>
              </Scrollbar>
            </Box>

            <TablePaginationCustom
              page={table.page}
              dense={table.dense}
              count={totalItems}
              rowsPerPage={table.rowsPerPage}
              onPageChange={table.onChangePage}
              onChangeDense={table.onChangeDense}
              onRowsPerPageChange={table.onChangeRowsPerPage}
            />
          </>
        )}
      </Card>
    </DashboardContent>
  );
}
