import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Clock,
  MessageCircle,
} from 'lucide-react';
import type { Client, Installment, Loan, Payment } from '../types/database';
import {
  MODALITY_SHORT_LABELS,
  computeInstallmentCharges,
  diffDaysISO,
  formatCurrency,
  formatDateBR,
  getTodayISO,
} from '../utils/finance';
import type { ChargeTarget } from './WhatsAppChargeModal';

interface CobrancasViewProps {
  clients: Client[];
  loans: Loan[];
  installments: Installment[];
  payments: Payment[];
  onCharge: (target: ChargeTarget) => void;
  onOpenLoan: (loanId: string) => void;
}

type DueFilter = 'late' | 'today' | '3d' | '7d' | 'all';

export const CobrancasView: React.FC<CobrancasViewProps> = ({
  clients,
  loans,
  installments,
  payments,
  onCharge,
  onOpenLoan,
}) => {
  const [filter, setFilter] = useState<DueFilter>('late');
  const todayISO = getTodayISO();

  const { summary, items, counts } = useMemo(() => {
    const clientMap = new Map(clients.map((c) => [c.id, c]));
    const loanMap = new Map(loans.map((l) => [l.id, l]));

    const totalReceived = payments.reduce((acc, p) => acc + Number(p.final_amount || 0), 0);
    let totalPending = 0;
    let totalLate = 0;

    const allOpen: Array<{
      client: Client;
      loan: Loan;
      installment: Installment;
      daysDiff: number;
      charges: ReturnType<typeof computeInstallmentCharges>;
    }> = [];

    const bucketCounts: Record<DueFilter, number> = {
      late: 0,
      today: 0,
      '3d': 0,
      '7d': 0,
      all: 0,
    };

    for (const inst of installments) {
      const loan = loanMap.get(inst.loan_id);
      if (!loan || loan.status === 'cancelled') continue;
      const client = clientMap.get(loan.client_id);
      if (!client) continue;

      const charges = computeInstallmentCharges(
        inst,
        loan,
        todayISO,
        client.daily_late_fee || 0
      );
      if (charges.isPaid) continue;

      const daysDiff = diffDaysISO(inst.due_date, todayISO);
      totalPending += charges.totalDue;
      if (charges.isLate) {
        totalLate += charges.totalDue;
      }

      bucketCounts.all += 1;
      if (daysDiff < 0) bucketCounts.late += 1;
      else if (daysDiff === 0) bucketCounts.today += 1;
      if (daysDiff >= 0 && daysDiff <= 3) bucketCounts['3d'] += 1;
      if (daysDiff >= 0 && daysDiff <= 7) bucketCounts['7d'] += 1;

      allOpen.push({ client, loan, installment: inst, daysDiff, charges });
    }

    const filtered = allOpen
      .filter((entry) => {
        if (filter === 'late') return entry.daysDiff < 0;
        if (filter === 'today') return entry.daysDiff === 0;
        if (filter === '3d') return entry.daysDiff >= 0 && entry.daysDiff <= 3;
        if (filter === '7d') return entry.daysDiff >= 0 && entry.daysDiff <= 7;
        return true;
      })
      .sort((a, b) => a.daysDiff - b.daysDiff);

    return {
      summary: { totalReceived, totalPending, totalLate },
      items: filtered,
      counts: bucketCounts,
    };
  }, [clients, loans, installments, payments, filter, todayISO]);

  const tabs: Array<{ id: DueFilter; label: string }> = [
    { id: 'late', label: `Atrasados (${counts.late})` },
    { id: 'today', label: `Vencem Hoje (${counts.today})` },
    { id: '3d', label: `3 dias (${counts['3d']})` },
    { id: '7d', label: `7 dias (${counts['7d']})` },
    { id: 'all', label: `Todas (${counts.all})` },
  ];

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-extrabold tracking-tight text-[var(--text-primary)]">
          Central de Cobranças
        </h1>
        <p className="text-xs text-[var(--text-secondary)]">
          Envie cobranças com juros e Pix direto no WhatsApp
        </p>
      </div>

      {/* Visão Consolidada */}
      <section className="grid grid-cols-3 gap-2">
        <div className="rounded-2xl app-surface p-3 min-w-0">
          <div className="flex items-center gap-1 text-[10px] font-semibold text-emerald-400">
            <CheckCircle2 className="h-3 w-3 shrink-0" />
            <span className="truncate">Recebido</span>
          </div>
          <p className="mt-1 text-xs sm:text-sm font-extrabold tabular-nums text-[var(--text-primary)] truncate">
            {formatCurrency(summary.totalReceived)}
          </p>
        </div>

        <div className="rounded-2xl app-surface p-3 min-w-0">
          <div className="flex items-center gap-1 text-[10px] font-semibold text-sky-400">
            <Clock className="h-3 w-3 shrink-0" />
            <span className="truncate">Pendente</span>
          </div>
          <p className="mt-1 text-xs sm:text-sm font-extrabold tabular-nums text-[var(--text-primary)] truncate">
            {formatCurrency(summary.totalPending)}
          </p>
        </div>

        <div className="rounded-2xl app-surface border-rose-500/30 p-3 min-w-0">
          <div className="flex items-center gap-1 text-[10px] font-semibold text-rose-400">
            <AlertTriangle className="h-3 w-3 shrink-0" />
            <span className="truncate">Em Atraso</span>
          </div>
          <p className="mt-1 text-xs sm:text-sm font-extrabold tabular-nums text-rose-400 truncate">
            {formatCurrency(summary.totalLate)}
          </p>
        </div>
      </section>

      {/* Abas/Filtros de Vencimento */}
      <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5 max-w-full">
        {tabs.map((t) => {
          const active = filter === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setFilter(t.id)}
              className={`shrink-0 rounded-2xl px-3 py-1.5 text-xs font-bold transition ${
                active
                  ? t.id === 'late'
                    ? 'bg-rose-500 text-white shadow-sm shadow-rose-500/25'
                    : 'bg-sky-500 text-white shadow-sm shadow-sky-500/25'
                  : 'app-surface text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Lista de Pendências */}
      {items.length === 0 ? (
        <div className="rounded-3xl app-surface p-8 text-center space-y-2">
          <CalendarClock className="mx-auto h-8 w-8 text-emerald-400" />
          <p className="text-sm font-semibold text-[var(--text-primary)]">
            Nenhuma cobrança neste filtro
          </p>
          <p className="text-xs text-[var(--text-secondary)]">
            Selecione outra aba de vencimento ou veja todas as pendências.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {items.map(({ client, loan, installment, daysDiff, charges }) => {
            const isLate = daysDiff < 0;
            const isToday = daysDiff === 0;
            const badgeText = isLate
              ? `${Math.abs(daysDiff)}d em atraso`
              : isToday
              ? 'Vence hoje'
              : `Em ${daysDiff} dia(s)`;

            const badgeClass = isLate
              ? 'bg-rose-500/15 text-rose-400 border-rose-500/30'
              : isToday
              ? 'bg-amber-500/15 text-amber-400 border-amber-500/30'
              : 'bg-sky-500/15 text-sky-400 border-sky-500/30';

            return (
              <div
                key={installment.id}
                className="rounded-3xl app-surface p-4 space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => onOpenLoan(loan.id)}
                      className="text-left text-sm font-extrabold text-[var(--text-primary)] hover:text-sky-400 truncate block max-w-full"
                    >
                      {client.name}
                    </button>
                    <p className="text-xs text-[var(--text-secondary)] truncate">
                      {loan.title || MODALITY_SHORT_LABELS[loan.modality]} • Parcela{' '}
                      {installment.installment_number}/{loan.installments_count}
                    </p>
                  </div>

                  <span
                    className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${badgeClass}`}
                  >
                    {badgeText}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2 rounded-2xl app-elevated px-3 py-2.5">
                  <div className="min-w-0 text-xs">
                    <p className="text-[10px] text-[var(--text-muted)]">
                      Vencimento: {formatDateBR(installment.due_date)}
                    </p>
                    <p className="font-extrabold tabular-nums text-[var(--text-primary)] text-sm">
                      {formatCurrency(charges.totalDue)}
                    </p>
                    {charges.isLate && (
                      <p className="text-[10px] text-rose-400 truncate">
                        Original {formatCurrency(charges.baseRemaining)} +{' '}
                        {formatCurrency(charges.totalLateCharges)} encargos
                      </p>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => onCharge({ client, loan, installment })}
                    className="flex shrink-0 items-center gap-1.5 rounded-2xl bg-emerald-500 px-3.5 py-2 text-xs font-bold text-white shadow-md shadow-emerald-500/20 hover:bg-emerald-600 transition active:scale-95"
                  >
                    <MessageCircle className="h-4 w-4" />
                    Cobrar
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
