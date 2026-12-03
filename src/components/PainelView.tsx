import React, { useMemo } from 'react';
import {
  AlertCircle,
  ArrowDownLeft,
  ArrowUpRight,
  Briefcase,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Clock,
  CreditCard,
  Layers,
  ShoppingBag,
  TrendingUp,
} from 'lucide-react';
import type { Client, Installment, Loan, LoanModality, Payment } from '../types/database';
import {
  MODALITY_LABELS,
  computeInstallmentCharges,
  computeLoanTotals,
  formatCurrency,
  formatMonthBR,
  getCurrentMonthISO,
  getTodayISO,
  shiftMonthISO,
} from '../utils/finance';

interface PainelViewProps {
  operatorName: string;
  selectedMonth: string;
  onChangeMonth: (monthISO: string) => void;
  clients: Client[];
  loans: Loan[];
  installments: Installment[];
  payments: Payment[];
  onNavigateTab: (tab: 'contratos' | 'cobrancas', modality?: LoanModality) => void;
}

interface ModalityStats {
  modality: LoanModality;
  toReceive: number;
  interestToReceive: number;
  received: number;
  interestReceived: number;
  lateAmount: number;
}

function getDynamicGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Bom dia';
  if (hour < 18) return 'Boa tarde';
  return 'Boa noite';
}

export const PainelView: React.FC<PainelViewProps> = ({
  operatorName,
  selectedMonth,
  onChangeMonth,
  clients,
  loans,
  installments,
  payments,
  onNavigateTab,
}) => {
  const todayISO = getTodayISO();
  const currentMonthISO = getCurrentMonthISO();
  const isCurrentMonth = selectedMonth === currentMonthISO;

  const metrics = useMemo(() => {
    const loanMap = new Map(loans.map((l) => [l.id, l]));
    const instMap = new Map(installments.map((i) => [i.id, i]));

    // Installments belonging to the selected period
    const periodInstallments = installments.filter((inst) => {
      const loan = loanMap.get(inst.loan_id);
      if (!loan || loan.status === 'cancelled') return false;
      const inSelectedMonth = inst.due_date.startsWith(selectedMonth);
      if (inSelectedMonth) return true;
      // When viewing the current month, include earlier unpaid overdue installments
      if (isCurrentMonth && inst.due_date < `${selectedMonth}-01`) {
        const charges = computeInstallmentCharges(inst, loan, todayISO);
        return !charges.isPaid;
      }
      return false;
    });

    const periodPayments = payments.filter((p) => p.paid_at.slice(0, 7) === selectedMonth);

    let totalOpen = 0;
    let totalReceived = 0;
    let totalLate = 0;
    const lateClientIds = new Set<string>();

    const modalityAcc: Record<LoanModality, ModalityStats> = {
      fixed_installments: {
        modality: 'fixed_installments',
        toReceive: 0,
        interestToReceive: 0,
        received: 0,
        interestReceived: 0,
        lateAmount: 0,
      },
      open_credit: {
        modality: 'open_credit',
        toReceive: 0,
        interestToReceive: 0,
        received: 0,
        interestReceived: 0,
        lateAmount: 0,
      },
      installment_sales: {
        modality: 'installment_sales',
        toReceive: 0,
        interestToReceive: 0,
        received: 0,
        interestReceived: 0,
        lateAmount: 0,
      },
    };

    for (const inst of periodInstallments) {
      const loan = loanMap.get(inst.loan_id);
      if (!loan) continue;
      const charges = computeInstallmentCharges(inst, loan, todayISO);
      if (charges.isPaid) continue;

      const mod = modalityAcc[loan.modality];
      const unpaidRatio = inst.amount > 0 ? charges.baseRemaining / inst.amount : 0;
      const interestRem = Number(inst.interest_amount || 0) * unpaidRatio;

      totalOpen += charges.totalDue;
      mod.toReceive += charges.totalDue;
      mod.interestToReceive += interestRem + charges.totalLateCharges;

      if (charges.isLate) {
        totalLate += charges.totalDue;
        mod.lateAmount += charges.totalDue;
        lateClientIds.add(loan.client_id);
      }
    }

    for (const pay of periodPayments) {
      const loan = loanMap.get(pay.loan_id);
      if (!loan) continue;
      const mod = modalityAcc[loan.modality];
      const amount = Number(pay.final_amount || 0);
      totalReceived += amount;
      mod.received += amount;

      let interestPart = 0;
      if (pay.payment_type === 'interest_only') {
        interestPart = amount;
      } else {
        const inst = pay.installment_id ? instMap.get(pay.installment_id) : undefined;
        if (inst && inst.amount > 0) {
          interestPart = (Number(inst.interest_amount || 0) / inst.amount) * amount;
        } else {
          const rate = Number(loan.interest_rate || 0);
          interestPart = rate > 0 ? (rate / (100 + rate)) * amount : 0;
        }
      }
      mod.interestReceived += interestPart;
    }

    // Capital na rua & active loans count
    let capitalOnStreet = 0;
    let activeLoansCount = 0;

    for (const loan of loans) {
      if (loan.status === 'cancelled') continue;
      const loanInst = installments.filter((i) => i.loan_id === loan.id);
      const loanPay = payments.filter((p) => p.loan_id === loan.id);
      const totals = computeLoanTotals(loan, loanInst, loanPay, todayISO);
      if (totals.effectiveStatus !== 'paid') {
        activeLoansCount += 1;
        // Principal remaining across open installments
        let principalRem = 0;
        for (const inst of loanInst) {
          const ch = computeInstallmentCharges(inst, loan, todayISO);
          if (!ch.isPaid && inst.amount > 0) {
            principalRem += Number(inst.principal_amount || 0) * (ch.baseRemaining / inst.amount);
          }
        }
        capitalOnStreet += principalRem > 0 ? principalRem : totals.totalBaseRemaining;
      }
    }

    return {
      totalOpen,
      totalReceived,
      totalLate,
      lateClientsCount: lateClientIds.size,
      capitalOnStreet,
      activeLoansCount,
      modalities: [
        modalityAcc.fixed_installments,
        modalityAcc.open_credit,
        modalityAcc.installment_sales,
      ],
    };
  }, [loans, installments, payments, selectedMonth, isCurrentMonth, todayISO]);

  const modalityIcons: Record<
    LoanModality,
    { icon: React.ComponentType<{ className?: string }>; badgeClass: string }
  > = {
    fixed_installments: {
      icon: Layers,
      badgeClass: 'bg-sky-500/15 text-sky-400',
    },
    open_credit: {
      icon: CreditCard,
      badgeClass: 'bg-violet-500/15 text-violet-400',
    },
    installment_sales: {
      icon: ShoppingBag,
      badgeClass: 'bg-emerald-500/15 text-emerald-400',
    },
  };

  return (
    <div className="space-y-4">
      {/* Saudação + Filtro Mês a Mês */}
      <section className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <p className="text-xs font-medium text-[var(--text-secondary)]">
            {getDynamicGreeting()}, {operatorName.split(' ')[0]}
          </p>
          <h1 className="text-xl font-extrabold tracking-tight text-[var(--text-primary)] truncate">
            Resumo Financeiro
          </h1>
        </div>

        <div className="flex items-center justify-between gap-1.5 rounded-2xl app-surface px-2 py-1.5 self-start sm:self-auto w-full sm:w-auto">
          <button
            type="button"
            onClick={() => onChangeMonth(shiftMonthISO(selectedMonth, -1))}
            aria-label="Mês anterior"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl app-pill text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>

          <label className="relative flex flex-1 items-center justify-center gap-1.5 px-2 py-1 cursor-pointer min-w-0">
            <Calendar className="h-3.5 w-3.5 shrink-0 text-sky-400" />
            <span className="truncate text-xs font-bold text-[var(--text-primary)]">
              {formatMonthBR(selectedMonth)}
            </span>
            <input
              type="month"
              value={selectedMonth}
              onChange={(e) => {
                if (e.target.value) onChangeMonth(e.target.value);
              }}
              aria-label="Selecionar mês"
              className="absolute inset-0 opacity-0 cursor-pointer"
            />
          </label>

          <button
            type="button"
            onClick={() => onChangeMonth(shiftMonthISO(selectedMonth, 1))}
            aria-label="Próximo mês"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl app-pill text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </section>

      {/* Visão Geral — 3 Cards de Destaque */}
      <section className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
        {/* Total em Aberto */}
        <div className="rounded-3xl app-surface p-4 flex items-center justify-between gap-3 sm:flex-col sm:items-start">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-sky-500/15 text-sky-400">
              <Clock className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[var(--text-secondary)] truncate">
                Total em Aberto
              </p>
              <p className="text-[11px] text-[var(--text-muted)] truncate">
                A receber no período
              </p>
            </div>
          </div>
          <p className="text-lg font-extrabold tabular-nums text-[var(--text-primary)] shrink-0 sm:mt-1 sm:text-xl">
            {formatCurrency(metrics.totalOpen)}
          </p>
        </div>

        {/* Total Recebido */}
        <div className="rounded-3xl app-surface p-4 flex items-center justify-between gap-3 sm:flex-col sm:items-start">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-400">
              <ArrowDownLeft className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[var(--text-secondary)] truncate">
                Total Recebido
              </p>
              <p className="text-[11px] text-[var(--text-muted)] truncate">
                Entradas no mês
              </p>
            </div>
          </div>
          <p className="text-lg font-extrabold tabular-nums text-emerald-400 shrink-0 sm:mt-1 sm:text-xl">
            {formatCurrency(metrics.totalReceived)}
          </p>
        </div>

        {/* Total em Atraso */}
        <button
          type="button"
          onClick={() => onNavigateTab('cobrancas')}
          className="rounded-3xl app-surface p-4 border-rose-500/30 bg-gradient-to-br from-rose-500/10 via-transparent to-amber-500/5 flex items-center justify-between gap-3 sm:flex-col sm:items-start text-left transition hover:border-rose-500/50"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-rose-500/20 text-rose-400">
              <AlertCircle className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-rose-400 truncate">
                Total em Atraso
              </p>
              <p className="text-[11px] text-[var(--text-secondary)] truncate">
                {metrics.lateClientsCount}{' '}
                {metrics.lateClientsCount === 1 ? 'cliente atrasado' : 'clientes atrasados'}
              </p>
            </div>
          </div>
          <p className="text-lg font-extrabold tabular-nums text-rose-400 shrink-0 sm:mt-1 sm:text-xl">
            {formatCurrency(metrics.totalLate)}
          </p>
        </button>
      </section>

      {/* Estatísticas de Empréstimos — Capital na Rua */}
      <section className="rounded-3xl app-surface p-4 bg-gradient-to-r from-sky-500/10 via-transparent to-indigo-500/10 border-sky-500/20">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-sky-500/20 text-sky-400">
              <Briefcase className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                Capital na rua
              </p>
              <p className="text-xl font-black tabular-nums text-[var(--text-primary)] truncate">
                {formatCurrency(metrics.capitalOnStreet)}
              </p>
            </div>
          </div>

          <div className="shrink-0 rounded-2xl app-elevated px-3.5 py-2 text-right">
            <p className="text-[11px] font-medium text-[var(--text-secondary)]">
              Empréstimos ativos
            </p>
            <div className="flex items-center justify-end gap-1 mt-0.5">
              <TrendingUp className="h-3.5 w-3.5 text-emerald-400" />
              <span className="text-base font-extrabold tabular-nums text-[var(--text-primary)]">
                {metrics.activeLoansCount}
              </span>
            </div>
          </div>
        </div>
        <p className="mt-2.5 text-[11px] text-[var(--text-muted)]">
          Base total: {clients.length} clientes cadastrados • {loans.length} contratos no sistema
        </p>
      </section>

      {/* Divisão por Três Modalidades de Empréstimo */}
      <section className="space-y-3">
        <div className="flex items-center justify-between px-1">
          <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
            Modalidades de Empréstimo
          </h2>
          <span className="text-[11px] text-[var(--text-secondary)]">
            5 indicadores por carteira
          </span>
        </div>

        <div className="space-y-3">
          {metrics.modalities.map((mod) => {
            const meta = modalityIcons[mod.modality];
            const Icon = meta.icon;

            return (
              <div
                key={mod.modality}
                className="rounded-3xl app-surface p-4 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl ${meta.badgeClass}`}
                    >
                      <Icon className="h-4.5 w-4.5" />
                    </div>
                    <h3 className="truncate text-sm font-bold text-[var(--text-primary)]">
                      {MODALITY_LABELS[mod.modality]}
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigateTab('contratos', mod.modality)}
                    className="flex shrink-0 items-center gap-1 rounded-xl app-pill px-2.5 py-1 text-[11px] font-semibold text-sky-400 hover:opacity-80 transition"
                  >
                    Ver
                    <ArrowUpRight className="h-3 w-3" />
                  </button>
                </div>

                {/* 5 indicadores exatamente */}
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  <div className="rounded-2xl app-elevated px-3 py-2 min-w-0">
                    <p className="text-[10px] font-medium text-[var(--text-secondary)] truncate">
                      A receber
                    </p>
                    <p className="mt-0.5 text-sm font-bold tabular-nums text-[var(--text-primary)] truncate">
                      {formatCurrency(mod.toReceive)}
                    </p>
                  </div>

                  <div className="rounded-2xl app-elevated px-3 py-2 min-w-0">
                    <p className="text-[10px] font-medium text-[var(--text-secondary)] truncate">
                      Juros a receber
                    </p>
                    <p className="mt-0.5 text-sm font-bold tabular-nums text-sky-400 truncate">
                      {formatCurrency(mod.interestToReceive)}
                    </p>
                  </div>

                  <div className="rounded-2xl app-elevated px-3 py-2 min-w-0">
                    <p className="text-[10px] font-medium text-[var(--text-secondary)] truncate">
                      Recebido
                    </p>
                    <p className="mt-0.5 text-sm font-bold tabular-nums text-emerald-400 truncate">
                      {formatCurrency(mod.received)}
                    </p>
                  </div>

                  <div className="rounded-2xl app-elevated px-3 py-2 min-w-0">
                    <p className="text-[10px] font-medium text-[var(--text-secondary)] truncate">
                      Juros recebido
                    </p>
                    <p className="mt-0.5 text-sm font-bold tabular-nums text-emerald-400 truncate">
                      {formatCurrency(mod.interestReceived)}
                    </p>
                  </div>

                  <div className="col-span-2 sm:col-span-2 rounded-2xl bg-rose-500/10 border border-rose-500/25 px-3 py-2 min-w-0 flex items-center justify-between gap-2">
                    <p className="text-[11px] font-bold text-rose-400 truncate">
                      Atraso
                    </p>
                    <p className="text-sm font-extrabold tabular-nums text-rose-400 shrink-0">
                      {formatCurrency(mod.lateAmount)}
                    </p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
