import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Forward,
  Receipt,
  ShieldCheck,
} from 'lucide-react';
import type {
  Client,
  Installment,
  Loan,
  PaymentMethod,
  PaymentType,
  ReceiptData,
} from '../types/database';
import {
  PAYMENT_METHOD_LABELS,
  PAYMENT_TYPE_LABELS,
  allocatePayment,
  computeInstallmentCharges,
  formatCurrency,
  formatDateBR,
  getInstallmentSplit,
  getTodayISO,
  parseCurrencyInput,
} from '../utils/finance';
import { buildReceiptWhatsAppUrl, downloadReceiptPDF } from '../utils/receipt';
import { ModalDrawer } from './ui/ModalDrawer';

interface PaymentModalProps {
  open: boolean;
  onClose: () => void;
  loan: Loan | null;
  client: Client | null;
  loanInstallments: Installment[];
  initialInstallmentId?: string | null;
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
}

const PAYMENT_TYPE_OPTIONS: Array<{ id: PaymentType; label: string; hint: string }> = [
  { id: 'interest_only', label: 'Só Juros', hint: 'Juros + mora' },
  { id: 'principal_only', label: 'Só Capital', hint: 'Amortizar capital' },
  { id: 'interest_and_principal', label: 'Juros + Capital', hint: 'Parcela completa' },
  { id: 'full_payoff', label: 'Quitar Total', hint: 'Saldo inteiro' },
];

const PAYMENT_METHODS: PaymentMethod[] = ['pix', 'cash', 'card', 'transfer'];

export const PaymentModal: React.FC<PaymentModalProps> = ({
  open,
  onClose,
  loan,
  client,
  loanInstallments,
  initialInstallmentId,
  onConfirmPayment,
}) => {
  const todayISO = getTodayISO();

  const openInstallments = useMemo(
    () =>
      loanInstallments
        .filter((i) => !getInstallmentSplit(i).isBasePaid)
        .sort((a, b) => a.due_date.localeCompare(b.due_date)),
    [loanInstallments]
  );

  const [selectedInstallmentId, setSelectedInstallmentId] = useState<string>('');
  const [paymentType, setPaymentType] = useState<PaymentType>('interest_and_principal');
  const [partialInput, setPartialInput] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('pix');
  const [paidDate, setPaidDate] = useState(todayISO);
  const [waiveFees, setWaiveFees] = useState(false);
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<ReceiptData | null>(null);

  useEffect(() => {
    if (!open) return;
    setReceipt(null);
    setError(null);
    setPartialInput('');
    setWaiveFees(false);
    setNotes('');
    setPaidDate(todayISO);
    setPaymentType('interest_and_principal');
    setPaymentMethod('pix');
    const target =
      (initialInstallmentId &&
        openInstallments.find((i) => i.id === initialInstallmentId)?.id) ||
      openInstallments[0]?.id ||
      '';
    setSelectedInstallmentId(target);
  }, [open, initialInstallmentId, openInstallments, todayISO]);

  const activeInst = useMemo(
    () => openInstallments.find((i) => i.id === selectedInstallmentId) || openInstallments[0] || null,
    [openInstallments, selectedInstallmentId]
  );

  const calculation = useMemo(() => {
    if (!loan) {
      return {
        originalAmount: 0,
        lateCharges: 0,
        waivedAmount: 0,
        suggestedFinal: 0,
        finalToPay: 0,
        projectedRemaining: 0,
        principalRemainingBefore: 0,
        principalRemainingAfter: 0,
        principalPaidPreview: 0,
        interestPaidPreview: 0,
        lateFeePaidPreview: 0,
        parsedPartial: null as number | null,
      };
    }

    const clientDaily = client?.daily_late_fee || 0;
    const defaultAlloc = allocatePayment({
      loan,
      loanInstallments,
      targetInstallmentId: activeInst?.id || null,
      paymentType,
      paidDate,
      partialAmount: null,
      waiveFees,
      todayISO,
      clientDailyLateFee: clientDaily,
    });

    const parsedPartial = partialInput.trim() ? parseCurrencyInput(partialInput) : null;
    const actualAlloc =
      parsedPartial !== null && parsedPartial > 0
        ? allocatePayment({
            loan,
            loanInstallments,
            targetInstallmentId: activeInst?.id || null,
            paymentType,
            paidDate,
            partialAmount: parsedPartial,
            waiveFees,
            todayISO,
            clientDailyLateFee: clientDaily,
          })
        : defaultAlloc;

    const instCharges = activeInst
      ? computeInstallmentCharges(activeInst, loan, todayISO, clientDaily)
      : null;

    const lateCharges =
      paymentType === 'full_payoff'
        ? loanInstallments.reduce(
            (acc, inst) =>
              acc + computeInstallmentCharges(inst, loan, todayISO, clientDaily).totalLateCharges,
            0
          )
        : instCharges?.totalLateCharges || 0;

    return {
      originalAmount: actualAlloc.originalAmount,
      lateCharges,
      waivedAmount: actualAlloc.waivedFeesAmount,
      suggestedFinal: defaultAlloc.finalAmount,
      finalToPay: actualAlloc.finalAmount,
      projectedRemaining: actualAlloc.remainingBalanceAfter,
      principalRemainingBefore: actualAlloc.principalRemainingBefore,
      principalRemainingAfter: actualAlloc.principalRemainingAfter,
      principalPaidPreview: actualAlloc.principalPaidAmount,
      interestPaidPreview: actualAlloc.interestPaidAmount,
      lateFeePaidPreview: actualAlloc.lateFeePaidAmount,
      parsedPartial,
    };
  }, [
    loan,
    client,
    loanInstallments,
    activeInst,
    paymentType,
    paidDate,
    waiveFees,
    partialInput,
    todayISO,
  ]);

  if (!loan || !client) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (calculation.finalToPay <= 0) {
      setError('O valor do pagamento deve ser maior que zero.');
      return;
    }

    setSubmitting(true);
    try {
      const receiptData = await onConfirmPayment({
        loanId: loan.id,
        targetInstallmentId: activeInst?.id || null,
        paymentType,
        paymentMethod,
        paidDate,
        partialAmount:
          calculation.parsedPartial !== null && calculation.parsedPartial > 0
            ? calculation.parsedPartial
            : null,
        waiveFees,
        notes,
      });
      setReceipt(receiptData);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao confirmar pagamento.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalDrawer
      open={open}
      onClose={onClose}
      title={receipt ? 'Comprovante de Pagamento' : 'Registrar Pagamento'}
      subtitle={`${client.name} • ${loan.title || 'Contrato'}`}
    >
      {receipt ? (
        <div className="space-y-4">
          <div className="rounded-3xl bg-emerald-500/10 border border-emerald-500/30 p-4 text-center space-y-2">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-500/20 text-emerald-400">
              <CheckCircle2 className="h-7 w-7" />
            </div>
            <p className="text-xs font-bold uppercase tracking-wider text-emerald-400">
              Pagamento Registrado no Supabase
            </p>
            <p className="text-2xl font-black tabular-nums text-[var(--text-primary)]">
              {formatCurrency(receipt.payment.final_amount)}
            </p>
            <p className="text-xs text-[var(--text-secondary)]">
              {PAYMENT_TYPE_LABELS[receipt.payment.payment_type]} •{' '}
              {PAYMENT_METHOD_LABELS[receipt.payment.payment_method]} •{' '}
              {formatDateBR(receipt.payment.paid_at)}
            </p>
          </div>

          <div className="rounded-2xl app-elevated p-3.5 space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-[var(--text-secondary)]">Cliente</span>
              <span className="font-semibold text-[var(--text-primary)]">
                {receipt.client.name}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[var(--text-secondary)]">Valor Original</span>
              <span className="font-semibold tabular-nums text-[var(--text-primary)]">
                {formatCurrency(receipt.payment.original_amount)}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[var(--text-secondary)]">Abatimento no Capital (Principal)</span>
              <span className="font-semibold tabular-nums text-[var(--text-primary)]">
                {formatCurrency(receipt.payment.principal_paid_amount)}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[var(--text-secondary)]">Juros / Diárias Pagos</span>
              <span className="font-semibold tabular-nums text-emerald-400">
                {formatCurrency(
                  receipt.payment.interest_paid_amount + receipt.payment.late_fee_paid_amount
                )}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[var(--text-secondary)]">Encargos Perdoados</span>
              <span className="font-semibold tabular-nums text-amber-400">
                {formatCurrency(receipt.payment.waived_fees_amount)}
              </span>
            </div>
            <div className="flex items-center justify-between border-t border-[var(--border-subtle)] pt-2">
              <span className="font-bold text-[var(--text-primary)]">Saldo Devedor Restante</span>
              <span className="font-extrabold tabular-nums text-sky-400">
                {formatCurrency(receipt.remainingBalance)}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => downloadReceiptPDF(receipt)}
              className="flex items-center justify-center gap-2 rounded-2xl bg-sky-500 px-4 py-3 text-xs font-bold text-white shadow-md shadow-sky-500/20 hover:bg-sky-600 transition"
            >
              <Download className="h-4 w-4" />
              Baixar Recibo PDF
            </button>

            <a
              href={buildReceiptWhatsAppUrl(receipt)}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-center gap-2 rounded-2xl bg-emerald-500 px-4 py-3 text-xs font-bold text-white shadow-md shadow-emerald-500/20 hover:bg-emerald-600 transition"
            >
              <Forward className="h-4 w-4" />
              Encaminhar WhatsApp
            </a>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-full rounded-2xl app-pill py-2.5 text-xs font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            Concluir
          </button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Parcela alvo (quando houver múltiplas em aberto) */}
          {openInstallments.length > 1 && paymentType !== 'full_payoff' && (
            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                Parcela de referência
              </label>
              <select
                value={selectedInstallmentId}
                onChange={(e) => setSelectedInstallmentId(e.target.value)}
                className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2.5 text-xs font-semibold text-[var(--text-primary)] focus:border-sky-500 focus:outline-none"
              >
                {openInstallments.map((inst) => {
                  const ch = computeInstallmentCharges(
                    inst,
                    loan,
                    todayISO,
                    client?.daily_late_fee || 0
                  );
                  return (
                    <option key={inst.id} value={inst.id}>
                      Parcela {inst.installment_number}/{loan.installments_count} • Venc.{' '}
                      {formatDateBR(inst.due_date)} • {formatCurrency(ch.totalDue)}
                      {ch.isLate ? ` (${ch.daysLate}d atraso)` : ''}
                    </option>
                  );
                })}
              </select>
            </div>
          )}

          {/* Grid 2x2 Tipo de Pagamento */}
          <div>
            <p className="mb-1.5 text-xs font-semibold text-[var(--text-secondary)]">
              Tipo de pagamento
            </p>
            <div className="grid grid-cols-2 gap-2">
              {PAYMENT_TYPE_OPTIONS.map((opt) => {
                const active = paymentType === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setPaymentType(opt.id);
                      setPartialInput('');
                    }}
                    className={`rounded-2xl border p-2.5 text-left transition ${
                      active
                        ? 'border-sky-500 bg-sky-500/15'
                        : 'border-[var(--border-subtle)] app-elevated hover:border-sky-500/40'
                    }`}
                  >
                    <p
                      className={`text-xs font-bold ${
                        active ? 'text-sky-400' : 'text-[var(--text-primary)]'
                      }`}
                    >
                      {opt.label}
                    </p>
                    <p className="text-[10px] text-[var(--text-muted)]">{opt.hint}</p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Input Pagamento Parcial */}
          <div>
            <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
              Pagamento Parcial (Valor R$ customizado)
            </label>
            <input
              type="text"
              inputMode="decimal"
              value={partialInput}
              onChange={(e) => setPartialInput(e.target.value)}
              placeholder={`Padrão calculado: ${formatCurrency(calculation.suggestedFinal)}`}
              className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-2.5 text-sm font-bold tabular-nums text-[var(--text-primary)] placeholder:font-normal placeholder:text-[var(--text-muted)] focus:border-sky-500 focus:outline-none"
            />
          </div>

          {/* Forma de pagamento + Data */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <p className="mb-1.5 text-xs font-semibold text-[var(--text-secondary)]">
                Forma de pagamento
              </p>
              <div className="grid grid-cols-2 gap-1.5">
                {PAYMENT_METHODS.map((method) => {
                  const active = paymentMethod === method;
                  return (
                    <button
                      key={method}
                      type="button"
                      onClick={() => setPaymentMethod(method)}
                      className={`rounded-xl border px-2 py-2 text-[11px] font-bold transition ${
                        active
                          ? 'border-emerald-500 bg-emerald-500/15 text-emerald-400'
                          : 'border-[var(--border-subtle)] app-elevated text-[var(--text-secondary)]'
                      }`}
                    >
                      {PAYMENT_METHOD_LABELS[method]}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)]">
                Data do pagamento
              </label>
              <input
                type="date"
                value={paidDate}
                onChange={(e) => setPaidDate(e.target.value)}
                required
                className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)] focus:border-sky-500 focus:outline-none"
              />
            </div>
          </div>

          {/* Checkbox Perdoar juros e multa */}
          <label className="flex items-center justify-between gap-3 rounded-2xl app-elevated p-3 cursor-pointer">
            <div className="flex items-center gap-2.5 min-w-0">
              <ShieldCheck className="h-4.5 w-4.5 shrink-0 text-amber-400" />
              <div className="min-w-0">
                <p className="text-xs font-bold text-[var(--text-primary)]">
                  Perdoar juros e multa
                </p>
                <p className="text-[10px] text-[var(--text-muted)]">
                  Zera os encargos de atraso ({formatCurrency(calculation.lateCharges)})
                </p>
              </div>
            </div>
            <input
              type="checkbox"
              checked={waiveFees}
              onChange={(e) => setWaiveFees(e.target.checked)}
              className="h-4.5 w-4.5 shrink-0 accent-amber-500 rounded"
            />
          </label>

          {/* Observação */}
          <div>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Observação opcional (ex.: desconto combinado via WhatsApp)"
              className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-2 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-sky-500 focus:outline-none"
            />
          </div>

          {/* Resumo em tempo real */}
          <div className="rounded-2xl bg-sky-500/10 border border-sky-500/25 p-3.5 space-y-1.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-[var(--text-secondary)]">Valor original da operação</span>
              <span className="font-semibold tabular-nums text-[var(--text-primary)]">
                {formatCurrency(calculation.originalAmount)}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[var(--text-secondary)]">Encargos perdoados</span>
              <span className="font-semibold tabular-nums text-amber-400">
                - {formatCurrency(calculation.waivedAmount)}
              </span>
            </div>
            <div className="flex items-center justify-between border-t border-sky-500/20 pt-1.5">
              <span className="font-bold text-[var(--text-primary)]">Total a receber agora</span>
              <span className="text-base font-black tabular-nums text-emerald-400">
                {formatCurrency(calculation.finalToPay)}
              </span>
            </div>
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-[var(--text-muted)]">Alocação da operação</span>
              <span className="font-semibold tabular-nums text-[var(--text-secondary)]">
                Capital {formatCurrency(calculation.principalPaidPreview)} • Juros{' '}
                {formatCurrency(calculation.interestPaidPreview)}
                {calculation.lateFeePaidPreview > 0
                  ? ` • Multa ${formatCurrency(calculation.lateFeePaidPreview)}`
                  : ''}
              </span>
            </div>
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-[var(--text-muted)]">Capital em aberto após pagamento</span>
              <span className="font-bold tabular-nums text-[var(--text-primary)]">
                {formatCurrency(calculation.principalRemainingAfter)}
                {paymentType === 'interest_only' ? ' (inalterado)' : ''}
              </span>
            </div>
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-[var(--text-muted)]">Saldo devedor total após pagamento</span>
              <span className="font-bold tabular-nums text-sky-400">
                {formatCurrency(calculation.projectedRemaining)}
              </span>
            </div>
          </div>

          {error && (
            <p className="rounded-xl bg-rose-500/15 px-3 py-2 text-xs font-medium text-rose-400">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-500 py-3 text-xs font-bold text-white shadow-md shadow-emerald-500/25 hover:bg-emerald-600 transition disabled:opacity-60"
          >
            <Receipt className="h-4 w-4" />
            {submitting ? 'Processando...' : 'Confirmar Pagamento'}
          </button>
        </form>
      )}
    </ModalDrawer>
  );
};
