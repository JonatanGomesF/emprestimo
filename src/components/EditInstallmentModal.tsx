import React, { useEffect, useState } from 'react';
import { Calendar, Save } from 'lucide-react';
import type { Installment, Loan } from '../types/database';
import {
  diffDaysISO,
  formatCurrency,
  getInstallmentSplit,
  getTodayISO,
  parseCurrencyInput,
  roundMoney,
} from '../utils/finance';
import { ModalDrawer } from './ui/ModalDrawer';

interface EditInstallmentModalProps {
  open: boolean;
  onClose: () => void;
  installment: Installment | null;
  loan: Loan | null;
  clientDailyLateFee?: number;
  onSave: (payload: {
    installment: Installment;
    loan: Loan;
    principal_amount: number;
    interest_amount: number;
    late_fee_amount: number;
    due_date: string;
  }) => Promise<void>;
}

export const EditInstallmentModal: React.FC<EditInstallmentModalProps> = ({
  open,
  onClose,
  installment,
  loan,
  clientDailyLateFee = 0,
  onSave,
}) => {
  const [principalInput, setPrincipalInput] = useState('0');
  const [interestInput, setInterestInput] = useState('0');
  const [lateFeeInput, setLateFeeInput] = useState('0');
  const [dueDate, setDueDate] = useState(getTodayISO());
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !installment) return;
    setPrincipalInput(String(installment.principal_amount));
    setInterestInput(String(installment.interest_amount));
    setLateFeeInput(String(installment.late_fee_amount || 0));
    setDueDate(installment.due_date);
    setError(null);
  }, [open, installment]);

  if (!installment || !loan) return null;

  const principalVal = parseCurrencyInput(principalInput);
  const interestVal = parseCurrencyInput(interestInput);
  const lateFeeVal = parseCurrencyInput(lateFeeInput);
  const totalParcela = roundMoney(principalVal + interestVal);

  const split = getInstallmentSplit(installment);
  const todayISO = getTodayISO();
  const daysLate = Math.max(0, diffDaysISO(todayISO, dueDate));
  const dailyRate =
    Number(loan.daily_late_fee || 0) > 0
      ? Number(loan.daily_late_fee)
      : Number(clientDailyLateFee || 0);
  const previewDailyFine = daysLate > 0 ? roundMoney(daysLate * dailyRate) : 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (totalParcela <= 0) {
      setError('O valor total da parcela (Principal + Juros) deve ser maior que zero.');
      return;
    }
    if (!dueDate) {
      setError('Informe a data de vencimento.');
      return;
    }

    setSubmitting(true);
    try {
      await onSave({
        installment,
        loan,
        principal_amount: principalVal,
        interest_amount: interestVal,
        late_fee_amount: lateFeeVal,
        due_date: dueDate,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao atualizar parcela.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalDrawer
      open={open}
      onClose={onClose}
      title={`Editar Parcela ${installment.installment_number}/${loan.installments_count}`}
      subtitle={`${loan.title || 'Contrato'} • Preserva histórico de pagamentos`}
    >
      <form onSubmit={handleSubmit} className="space-y-3.5">
        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
              Valor Principal (R$)
            </label>
            <input
              type="text"
              inputMode="decimal"
              value={principalInput}
              onChange={(e) => setPrincipalInput(e.target.value)}
              required
              className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-2.5 text-sm font-bold tabular-nums text-[var(--text-primary)] focus:border-sky-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
              Valor dos Juros (R$)
            </label>
            <input
              type="text"
              inputMode="decimal"
              value={interestInput}
              onChange={(e) => setInterestInput(e.target.value)}
              required
              className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-2.5 text-sm font-bold tabular-nums text-[var(--text-primary)] focus:border-sky-500 focus:outline-none"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
              Multa Fixa Manual (R$)
            </label>
            <input
              type="text"
              inputMode="decimal"
              value={lateFeeInput}
              onChange={(e) => setLateFeeInput(e.target.value)}
              className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-2.5 text-sm font-bold tabular-nums text-[var(--text-primary)] focus:border-sky-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
              Vencimento
            </label>
            <div className="relative">
              <Calendar className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                required
                className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] py-2.5 pl-8 pr-2.5 text-xs font-semibold text-[var(--text-primary)] focus:border-sky-500 focus:outline-none"
              />
            </div>
          </div>
        </div>

        {/* Resumo atualizado da parcela */}
        <div className="rounded-2xl bg-sky-500/10 border border-sky-500/25 p-3.5 space-y-1.5 text-xs">
          <div className="flex items-center justify-between">
            <span className="text-[var(--text-secondary)]">Novo valor da parcela</span>
            <span className="text-sm font-black tabular-nums text-[var(--text-primary)]">
              {formatCurrency(totalParcela)}
            </span>
          </div>
          {(split.principalPaid > 0 || split.interestPaid > 0) && (
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-[var(--text-muted)]">Já pago nesta parcela</span>
              <span className="font-semibold tabular-nums text-emerald-400">
                Principal {formatCurrency(split.principalPaid)} • Juros{' '}
                {formatCurrency(split.interestPaid)}
              </span>
            </div>
          )}
          <div className="flex items-center justify-between text-[11px]">
            <span className="text-[var(--text-muted)]">
              Diária ({formatCurrency(dailyRate)}/dia • {daysLate}d atraso)
            </span>
            <span className="font-semibold tabular-nums text-amber-400">
              {formatCurrency(previewDailyFine)}
            </span>
          </div>
        </div>

        {error && (
          <p className="rounded-xl bg-rose-500/15 px-3 py-2 text-xs font-medium text-rose-400">
            {error}
          </p>
        )}

        <div className="flex gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 rounded-2xl app-pill py-2.5 text-xs font-bold text-[var(--text-secondary)]"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="flex-1 flex items-center justify-center gap-1.5 rounded-2xl bg-sky-500 py-2.5 text-xs font-bold text-white shadow-md shadow-sky-500/20 hover:bg-sky-600 transition disabled:opacity-60"
          >
            <Save className="h-3.5 w-3.5" />
            {submitting ? 'Salvando...' : 'Salvar Parcela'}
          </button>
        </div>
      </form>
    </ModalDrawer>
  );
};
