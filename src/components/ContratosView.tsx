import React, { useMemo, useState } from 'react';
import {
  ArrowUpDown,
  Calendar,
  CheckCircle2,
  Clock,
  DollarSign,
  FileText,
  History,
  Plus,
} from 'lucide-react';
import type {
  Client,
  Installment,
  Loan,
  LoanModality,
  Payment,
  PaymentMethod,
  PaymentType,
  ReceiptData,
} from '../types/database';
import {
  MODALITY_LABELS,
  MODALITY_SHORT_LABELS,
  PAYMENT_METHOD_LABELS,
  PAYMENT_TYPE_LABELS,
  computeInstallmentCharges,
  computeLoanTotals,
  formatCurrency,
  formatDateBR,
  getTodayISO,
} from '../utils/finance';
import { PaymentModal } from './PaymentModal';
import { ModalDrawer } from './ui/ModalDrawer';
import { RiskBadge } from './ui/RiskBadge';

interface ContratosViewProps {
  clients: Client[];
  loans: Loan[];
  installments: Installment[];
  payments: Payment[];
  modalityFilter: LoanModality | 'all';
  onChangeModalityFilter: (mod: LoanModality | 'all') => void;
  selectedLoanId: string | null;
  onSelectLoanId: (id: string | null) => void;
  onOpenNewLoan: () => void;
  onOpenClientDetail: (clientId: string) => void;
  onConfirmPayment: (params: {
    loanId: string;
    targetInstallmentId: string | null;
    paymentType: PaymentType;
    paymentMethod: PaymentMethod;
    paidDate: string;
    partialAmount: number | null;
    waiveFees: boolean;
    notes: string;
  }) => Promise<ReceiptData>;
  onRequireAuth?: (actionHint: string) => boolean;
}

type StatusFilter = 'all' | 'on_time' | 'late' | 'paid';

export const ContratosView: React.FC<ContratosViewProps> = ({
  clients,
  loans,
  installments,
  payments,
  modalityFilter,
  onChangeModalityFilter,
  selectedLoanId,
  onSelectLoanId,
  onOpenNewLoan,
  onOpenClientDetail,
  onConfirmPayment,
  onRequireAuth,
}) => {
  const todayISO = getTodayISO();
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [sortAsc, setSortAsc] = useState(true);
  const [paymentModalOpen, setPaymentModalOpen] = useState(false);
  const [paymentInstallmentId, setPaymentInstallmentId] = useState<string | null>(null);

  const clientMap = useMemo(() => new Map(clients.map((c) => [c.id, c])), [clients]);

  const enrichedLoans = useMemo(() => {
    return loans
      .map((loan) => {
        const client = clientMap.get(loan.client_id) || null;
        const loanInst = installments
          .filter((i) => i.loan_id === loan.id)
          .sort((a, b) => a.installment_number - b.installment_number);
        const loanPay = payments
          .filter((p) => p.loan_id === loan.id)
          .sort((a, b) => b.paid_at.localeCompare(a.paid_at));
        const totals = computeLoanTotals(loan, loanInst, loanPay, todayISO);
        return { loan, client, loanInst, loanPay, totals };
      })
      .filter((item) => {
        if (modalityFilter !== 'all' && item.loan.modality !== modalityFilter) {
          return false;
        }
        if (statusFilter === 'on_time' && item.totals.effectiveStatus !== 'active') {
          return false;
        }
        if (statusFilter === 'late' && item.totals.effectiveStatus !== 'late') {
          return false;
        }
        if (statusFilter === 'paid' && item.totals.effectiveStatus !== 'paid') {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        const cmp = a.totals.nextDueDate.localeCompare(b.totals.nextDueDate);
        return sortAsc ? cmp : -cmp;
      });
  }, [loans, clientMap, installments, payments, modalityFilter, statusFilter, sortAsc, todayISO]);

  const activeDetail = useMemo(
    () =>
      selectedLoanId
        ? (() => {
            const loan = loans.find((l) => l.id === selectedLoanId);
            if (!loan) return null;
            const client = clientMap.get(loan.client_id) || null;
            const loanInst = installments
              .filter((i) => i.loan_id === loan.id)
              .sort((a, b) => a.installment_number - b.installment_number);
            const loanPay = payments
              .filter((p) => p.loan_id === loan.id)
              .sort((a, b) => b.paid_at.localeCompare(a.paid_at));
            const totals = computeLoanTotals(loan, loanInst, loanPay, todayISO);
            return { loan, client, loanInst, loanPay, totals };
          })()
        : null,
    [selectedLoanId, loans, clientMap, installments, payments, todayISO]
  );

  const modalityChips: Array<{ id: LoanModality | 'all'; label: string }> = [
    { id: 'all', label: 'Todos' },
    { id: 'fixed_installments', label: 'Parcelas Fixas' },
    { id: 'open_credit', label: 'Em Aberto' },
    { id: 'installment_sales', label: 'Parcelado' },
  ];

  const statusChips: Array<{ id: StatusFilter; label: string }> = [
    { id: 'all', label: 'Todos' },
    { id: 'on_time', label: 'Em dia' },
    { id: 'late', label: 'Em atraso' },
    { id: 'paid', label: 'Quitados' },
  ];

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h1 className="text-xl font-extrabold tracking-tight text-[var(--text-primary)] truncate">
            Contratos
          </h1>
          <p className="text-xs text-[var(--text-secondary)]">
            {enrichedLoans.length} contrato(s) exibido(s)
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenNewLoan}
          className="flex shrink-0 items-center gap-1.5 rounded-2xl bg-sky-500 px-3.5 py-2.5 text-xs font-bold text-white shadow-md shadow-sky-500/20 hover:bg-sky-600 transition active:scale-95"
        >
          <Plus className="h-4 w-4" />
          <span>Novo Contrato</span>
        </button>
      </div>

      {/* Filtros de Modalidade */}
      <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5 max-w-full">
        {modalityChips.map((chip) => {
          const active = modalityFilter === chip.id;
          return (
            <button
              key={chip.id}
              type="button"
              onClick={() => onChangeModalityFilter(chip.id)}
              className={`shrink-0 rounded-2xl px-3 py-1.5 text-xs font-bold transition ${
                active
                  ? 'bg-sky-500 text-white shadow-sm shadow-sky-500/25'
                  : 'app-surface text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {chip.label}
            </button>
          );
        })}
      </div>

      {/* Filtros de Status + Ordenação */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex gap-1.5 overflow-x-auto no-scrollbar min-w-0">
          {statusChips.map((chip) => {
            const active = statusFilter === chip.id;
            return (
              <button
                key={chip.id}
                type="button"
                onClick={() => setStatusFilter(chip.id)}
                className={`shrink-0 rounded-xl px-2.5 py-1 text-[11px] font-bold transition ${
                  active
                    ? 'bg-indigo-500/20 text-sky-400 border border-sky-500/30'
                    : 'app-pill text-[var(--text-secondary)]'
                }`}
              >
                {chip.label}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => setSortAsc((v) => !v)}
          className="flex shrink-0 items-center gap-1 rounded-xl app-pill px-2.5 py-1 text-[11px] font-semibold text-[var(--text-secondary)]"
          title="Ordenar por próximo vencimento"
        >
          <ArrowUpDown className="h-3 w-3" />
          <span>{sortAsc ? 'Próx. venc.' : 'Mais distante'}</span>
        </button>
      </div>

      {/* Lista de Contratos */}
      {enrichedLoans.length === 0 ? (
        <div className="rounded-3xl app-surface p-8 text-center space-y-2">
          <FileText className="mx-auto h-8 w-8 text-[var(--text-muted)]" />
          <p className="text-sm font-semibold text-[var(--text-primary)]">
            Nenhum contrato com estes filtros
          </p>
          <p className="text-xs text-[var(--text-secondary)]">
            Altere os filtros acima ou crie um novo contrato.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {enrichedLoans.map(({ loan, client, loanInst, totals }) => {
            const paidCount = loanInst.filter((i) => i.status === 'paid').length;
            const statusStyle =
              totals.effectiveStatus === 'paid'
                ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                : totals.effectiveStatus === 'late'
                ? 'bg-rose-500/15 text-rose-400 border-rose-500/30'
                : 'bg-sky-500/15 text-sky-400 border-sky-500/30';
            const statusLabel =
              totals.effectiveStatus === 'paid'
                ? 'Quitado'
                : totals.effectiveStatus === 'late'
                ? `${totals.maxDaysLate}d atraso`
                : 'Em dia';

            return (
              <div
                key={loan.id}
                role="button"
                tabIndex={0}
                onClick={() => onSelectLoanId(loan.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectLoanId(loan.id);
                  }
                }}
                className="rounded-3xl app-surface p-4 space-y-3 cursor-pointer transition hover:border-sky-500/40 active:scale-[0.99]"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        if (client) onOpenClientDetail(client.id);
                      }}
                      className="text-left text-sm font-extrabold text-[var(--text-primary)] hover:text-sky-400 transition truncate block max-w-full"
                    >
                      {client?.name || 'Cliente'}
                    </button>
                    <p className="text-xs text-[var(--text-secondary)] truncate">
                      {loan.title || MODALITY_LABELS[loan.modality]} •{' '}
                      {MODALITY_SHORT_LABELS[loan.modality]}
                    </p>
                  </div>

                  <span
                    className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${statusStyle}`}
                  >
                    {statusLabel}
                  </span>
                </div>

                {/* Mini indicadores */}
                <div className="grid grid-cols-3 gap-2 text-xs">
                  <div className="rounded-2xl app-elevated px-2.5 py-2 min-w-0">
                    <p className="text-[10px] text-[var(--text-muted)] truncate">Capital</p>
                    <p className="font-bold tabular-nums text-[var(--text-primary)] truncate">
                      {formatCurrency(loan.principal_amount)}
                    </p>
                  </div>
                  <div className="rounded-2xl app-elevated px-2.5 py-2 min-w-0">
                    <p className="text-[10px] text-[var(--text-muted)] truncate">Saldo Devedor</p>
                    <p
                      className={`font-bold tabular-nums truncate ${
                        totals.effectiveStatus === 'late'
                          ? 'text-rose-400'
                          : 'text-[var(--text-primary)]'
                      }`}
                    >
                      {formatCurrency(totals.totalDue)}
                    </p>
                  </div>
                  <div className="rounded-2xl app-elevated px-2.5 py-2 min-w-0">
                    <p className="text-[10px] text-[var(--text-muted)] truncate">Próx. Venc.</p>
                    <p className="font-bold tabular-nums text-[var(--text-primary)] truncate">
                      {formatDateBR(totals.nextDueDate)}
                    </p>
                  </div>
                </div>

                {/* Grade compacta de parcelas */}
                <div className="flex items-center justify-between gap-2 pt-0.5">
                  <div className="flex flex-wrap gap-1 min-w-0">
                    {loanInst.map((inst) => {
                      const ch = computeInstallmentCharges(inst, loan, todayISO);
                      const dotColor = ch.isPaid
                        ? 'bg-emerald-500 text-white'
                        : ch.isLate
                        ? 'bg-rose-500 text-white'
                        : 'bg-sky-500/20 text-sky-400 border border-sky-500/30';
                      return (
                        <span
                          key={inst.id}
                          className={`inline-flex h-5 min-w-5 items-center justify-center rounded-md px-1 text-[10px] font-bold ${dotColor}`}
                        >
                          {inst.installment_number}
                        </span>
                      );
                    })}
                  </div>
                  <span className="shrink-0 text-[11px] font-medium text-[var(--text-muted)]">
                    {paidCount}/{loanInst.length} pagas
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Drawer: Visualização Completa do Contrato */}
      <ModalDrawer
        open={Boolean(activeDetail)}
        onClose={() => onSelectLoanId(null)}
        title={activeDetail?.loan.title || 'Detalhes do Contrato'}
        subtitle={
          activeDetail
            ? `${activeDetail.client?.name || 'Cliente'} • ${
                MODALITY_LABELS[activeDetail.loan.modality]
              }`
            : ''
        }
        maxWidthClass="sm:max-w-xl"
      >
        {activeDetail && (
          <div className="space-y-4">
            {/* Cabeçalho do cliente no contrato */}
            {activeDetail.client && (
              <div className="flex items-center justify-between gap-2 rounded-2xl app-elevated px-3.5 py-2.5">
                <button
                  type="button"
                  onClick={() => {
                    const cid = activeDetail.client!.id;
                    onSelectLoanId(null);
                    onOpenClientDetail(cid);
                  }}
                  className="text-left min-w-0"
                >
                  <p className="truncate text-xs font-bold text-sky-400 hover:underline">
                    {activeDetail.client.name}
                  </p>
                  <p className="truncate text-[11px] text-[var(--text-secondary)]">
                    {activeDetail.client.whatsapp}
                  </p>
                </button>
                <RiskBadge level={activeDetail.client.risk_level} />
              </div>
            )}

            {/* Resumo financeiro do contrato */}
            <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-3">
              <div className="rounded-2xl app-elevated p-3">
                <p className="text-[10px] text-[var(--text-muted)]">Capital Inicial</p>
                <p className="mt-0.5 text-sm font-extrabold tabular-nums text-[var(--text-primary)]">
                  {formatCurrency(activeDetail.loan.principal_amount)}
                </p>
              </div>

              <div className="rounded-2xl app-elevated p-3">
                <p className="text-[10px] text-[var(--text-muted)]">Taxa de Juros</p>
                <p className="mt-0.5 text-sm font-extrabold tabular-nums text-sky-400">
                  {activeDetail.loan.interest_rate}% / período
                </p>
              </div>

              <div className="rounded-2xl app-elevated p-3">
                <p className="text-[10px] text-[var(--text-muted)]">Multa / Mora Atraso</p>
                <p className="mt-0.5 text-sm font-extrabold tabular-nums text-rose-400">
                  {formatCurrency(activeDetail.totals.totalLateCharges)}
                </p>
              </div>

              <div className="rounded-2xl app-elevated p-3">
                <p className="text-[10px] text-[var(--text-muted)]">Total Já Pago</p>
                <p className="mt-0.5 text-sm font-extrabold tabular-nums text-emerald-400">
                  {formatCurrency(activeDetail.totals.totalPaid)}
                </p>
              </div>

              <div className="col-span-2 rounded-2xl bg-sky-500/10 border border-sky-500/25 p-3 flex items-center justify-between">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-sky-400">
                    Saldo Devedor Atual
                  </p>
                  <p className="text-lg font-black tabular-nums text-[var(--text-primary)]">
                    {formatCurrency(activeDetail.totals.totalDue)}
                  </p>
                </div>
                {activeDetail.totals.effectiveStatus !== 'paid' && (
                  <button
                    type="button"
                    onClick={() => {
                      if (
                        onRequireAuth &&
                        !onRequireAuth('Cadastre-se ou entre na sua conta para registrar pagamentos.')
                      ) {
                        return;
                      }
                      setPaymentInstallmentId(
                        activeDetail.totals.openInstallments[0]?.id || null
                      );
                      setPaymentModalOpen(true);
                    }}
                    className="flex shrink-0 items-center gap-1.5 rounded-2xl bg-emerald-500 px-3.5 py-2.5 text-xs font-bold text-white shadow-md shadow-emerald-500/25 hover:bg-emerald-600 transition"
                  >
                    <DollarSign className="h-4 w-4" />
                    Registrar Pagamento
                  </button>
                )}
              </div>
            </div>

            {/* Grade Visual de Parcelas */}
            <div className="space-y-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                Parcelas ({activeDetail.loanInst.length})
              </h3>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {activeDetail.loanInst.map((inst) => {
                  const ch = computeInstallmentCharges(inst, activeDetail.loan, todayISO);
                  const cardClasses = ch.isPaid
                    ? 'border-emerald-500/35 bg-emerald-500/10'
                    : ch.isLate
                    ? 'border-rose-500/40 bg-rose-500/10'
                    : 'border-sky-500/25 app-elevated';

                  return (
                    <div
                      key={inst.id}
                      className={`rounded-2xl border p-3 flex items-center justify-between gap-2 ${cardClasses}`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          {ch.isPaid ? (
                            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                          ) : ch.isLate ? (
                            <Clock className="h-4 w-4 shrink-0 text-rose-400" />
                          ) : (
                            <Calendar className="h-4 w-4 shrink-0 text-sky-400" />
                          )}
                          <p className="text-xs font-bold text-[var(--text-primary)]">
                            Parcela {inst.installment_number}/{activeDetail.loan.installments_count}
                          </p>
                        </div>
                        <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                          {ch.isPaid
                            ? `Paga em ${formatDateBR(inst.paid_date)}`
                            : ch.isLate
                            ? `Venc. ${formatDateBR(inst.due_date)} • ${ch.daysLate}d atraso`
                            : `Venc. ${formatDateBR(inst.due_date)}`}
                        </p>
                      </div>

                      <div className="shrink-0 text-right">
                        <p
                          className={`text-xs font-extrabold tabular-nums ${
                            ch.isPaid
                              ? 'text-emerald-400'
                              : ch.isLate
                              ? 'text-rose-400'
                              : 'text-[var(--text-primary)]'
                          }`}
                        >
                          {formatCurrency(ch.isPaid ? inst.paid_amount : ch.totalDue)}
                        </p>
                        {!ch.isPaid && (
                          <button
                            type="button"
                            onClick={() => {
                              if (
                                onRequireAuth &&
                                !onRequireAuth(
                                  'Cadastre-se ou entre na sua conta para registrar pagamentos.'
                                )
                              ) {
                                return;
                              }
                              setPaymentInstallmentId(inst.id);
                              setPaymentModalOpen(true);
                            }}
                            className="mt-1 rounded-lg bg-sky-500/15 px-2 py-0.5 text-[10px] font-bold text-sky-400 hover:bg-sky-500/25"
                          >
                            Pagar
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Histórico de Pagamentos (Timeline) */}
            <div className="space-y-2">
              <div className="flex items-center gap-1.5">
                <History className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                  Histórico de Pagamentos ({activeDetail.loanPay.length})
                </h3>
              </div>

              {activeDetail.loanPay.length === 0 ? (
                <p className="rounded-2xl app-elevated p-4 text-center text-xs text-[var(--text-muted)]">
                  Nenhum pagamento registrado neste contrato ainda.
                </p>
              ) : (
                <div className="space-y-2 border-l-2 border-emerald-500/30 pl-3 ml-1.5">
                  {activeDetail.loanPay.map((pay) => (
                    <div key={pay.id} className="rounded-2xl app-elevated p-3 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[var(--text-primary)]">
                          {PAYMENT_TYPE_LABELS[pay.payment_type]} •{' '}
                          {PAYMENT_METHOD_LABELS[pay.payment_method]}
                        </span>
                        <span className="text-xs font-extrabold tabular-nums text-emerald-400">
                          {formatCurrency(pay.final_amount)}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--text-secondary)]">
                        <span>Data: {formatDateBR(pay.paid_at)}</span>
                        <span>
                          Original: {formatCurrency(pay.original_amount)}
                          {pay.waived_fees_amount > 0
                            ? ` • Perdoado: ${formatCurrency(pay.waived_fees_amount)}`
                            : ''}
                        </span>
                      </div>
                      {pay.notes && (
                        <p className="text-[11px] text-[var(--text-muted)] italic">
                          "{pay.notes}"
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </ModalDrawer>

      {/* Modal: Registrar Pagamento + Comprovante PDF/WhatsApp */}
      <PaymentModal
        open={paymentModalOpen}
        onClose={() => setPaymentModalOpen(false)}
        loan={activeDetail?.loan || null}
        client={activeDetail?.client || null}
        loanInstallments={activeDetail?.loanInst || []}
        initialInstallmentId={paymentInstallmentId}
        onConfirmPayment={onConfirmPayment}
      />
    </div>
  );
};
