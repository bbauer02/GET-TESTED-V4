import dayjs from 'dayjs';
import { useMemo } from 'react';

import { escapeHtml } from 'src/utils/escape-html';

import { useGetInstituteInvoices } from 'src/actions/invoice';
import { useGetInstituteSessions } from 'src/actions/espace-institut';

import { useAuthContext } from 'src/auth/hooks';

// ----------------------------------------------------------------------

/**
 * Generates smart notifications from existing data (sessions, invoices).
 * Can be replaced with a real API endpoint later.
 */
export function useNotifications() {
  const { user } = useAuthContext();
  const instituteId = user?.currentInstitute?.id;
  // Factures de l'institut : réservées à son administrateur (refusées par l'API aux autres rôles)
  const canSeeInvoices = !!user?.roles?.includes('institute_admin');

  const { sessions } = useGetInstituteSessions(instituteId);
  const { invoices } = useGetInstituteInvoices(canSeeInvoices ? instituteId : null);

  const notifications = useMemo(() => {
    const items = [];
    const now = dayjs();

    // Sessions starting within 7 days
    (sessions || []).forEach((session) => {
      if (!session.start) return;
      const start = dayjs(session.start);
      const daysUntil = start.diff(now, 'day');

      if (daysUntil >= 0 && daysUntil <= 7) {
        items.push({
          id: `session-soon-${session.id}`,
          type: 'session',
          category: 'Session',
          isUnRead: daysUntil <= 2,
          createdAt: now.subtract(1, 'hour').toISOString(),
          title: `<p>La session <strong>${escapeHtml(session.assessment?.label || 'Test')}</strong> commence ${daysUntil === 0 ? "aujourd'hui" : `dans ${daysUntil} jour${daysUntil > 1 ? 's' : ''}`}</p>`,
          avatarUrl: null,
        });
      }
    });

    // Sessions with low availability (>70% full)
    (sessions || []).forEach((session) => {
      if (session.status !== 'OPEN') return;
      const enrolled = session.enrollmentsCount ?? session.enrollments?.length ?? 0;
      const capacity = session.placesAvailable ?? 0;
      if (capacity > 0 && enrolled / capacity >= 0.7) {
        items.push({
          id: `session-full-${session.id}`,
          type: 'session',
          category: 'Session',
          isUnRead: enrolled / capacity >= 0.9,
          createdAt: now.subtract(2, 'hour').toISOString(),
          title: `<p>Session <strong>${escapeHtml(session.assessment?.label || 'Test')}</strong> : ${enrolled}/${capacity} places occupées</p>`,
          avatarUrl: null,
        });
      }
    });

    // Factures émises non réglées (les brouillons et les avoirs ne sont pas à payer) ;
    // « en retard » une fois la date d'échéance dépassée
    (invoices || []).forEach((inv) => {
      if (inv.status !== 'ISSUED' || inv.invoiceType === 'CREDIT_NOTE') return;

      const number = escapeHtml(inv.invoiceNumber || '');
      const isOverdue = !!inv.paymentDueDate && dayjs(inv.paymentDueDate).isBefore(now, 'day');

      items.push({
        id: `invoice-${isOverdue ? 'overdue' : 'pending'}-${inv.id}`,
        type: 'invoice',
        category: 'Facture',
        isUnRead: true,
        createdAt: inv.invoiceDate || inv.createdAt || now.toISOString(),
        title: isOverdue
          ? `<p>Facture <strong>${number}</strong> en retard de paiement (échéance le ${dayjs(inv.paymentDueDate).format('DD/MM/YYYY')})</p>`
          : `<p>Facture <strong>${number}</strong> en attente de paiement</p>`,
        avatarUrl: null,
      });
    });

    // Sort by date desc
    items.sort((a, b) => dayjs(b.createdAt).valueOf() - dayjs(a.createdAt).valueOf());

    return items;
  }, [sessions, invoices]);

  return { notifications };
}
