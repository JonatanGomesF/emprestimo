import React, { useEffect, useState } from 'react';
import { Save } from 'lucide-react';
import type { Loan, LoanModality } from '../types/database';
import { MODALITY_LABELS, parseCurrencyInput } from '../utils/finance';
import { ModalDrawer } from './ui/ModalDrawer';

interface EditLoanModalProps {
  open: boolean;
  onClose: () => void;
  loan: Loan | null;
  clientName?: string;
  onSave: (payload: {
    loan: Loan;
    title: string;
    modality: LoanModality;
    principal_amount: number;
    interest_rate: number;
    daily_late_fee: number;
  }) => Promise<void>;
}

const MODALITIES: LoanModality[] = [
  'fixed_installments',
  'open_credit',
  'installment_sales',
];

export const EditLoanModal: React.FC<EditLoanModalProps> = ({
  open,
  onClose,
  loan,
  clientName,
  onSave,
}) => {
  const [title, setTitle] = useState('');
  const [modality, setModality] = useState<LoanModality>('fixed_installments');
  const [principalInput, setPrincipalInput] = useState('0');
  const [interestInput, setInterestInput] = useState('0');
  const [dailyInput, setDailyInput] = useState('0');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !loan) return;
    setTitle(loan.title || '');
    setModality(loan.modality);
    setPrincipalInput(String(loan.principal_amount));
    setInterestInput(String(loan.interest_rate));
    setDailyInput(String(loan.daily_late_fee || 0));
    setError(null);
  }, [open, loan]);

  if (!loan) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const prin = parseCurrencyInput(principalInput);
    const rate = parseCurrencyInput(interestInput);
    const daily = parseCurrencyInput(dailyInput);

    if (prin <= 0) {
      setError('Informe o valor de capital maior que zero.');
      return;
    }

    setSubmitting(true);
    try {
      await onSave({
        loan,
        title: title.trim() || MODALITY_LABELS[modality],
        modality,
        principal_amount: prin,
        interest_rate: rate,
        daily_late_fee: daily,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao atualizar contrato.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalDrawer
      open={open}
      onClose={onClose}
      title="Editar Condições do Empréstimo"
      subtitle={clientName ? `Cliente: ${clientName}` : loan.title}
    >
      <form onSubmit={handleSubmit} className="space-y-3.5">
        <div>
          <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
            Descrição / Título
          </label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
            className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] focus:border-sky-500 focus:outline-none"
          />
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)]">
            Modalidade
          </label>
          <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-3">
            {MODALITIES.map((mod) => {
              const active = modality === mod;
              return (
                <button
                  key={mod}
                  type="button"
                  onClick={() => setModality(mod)}
                  className={`rounded-2xl border px-3 py-2 text-left text-xs font-bold transition ${
                    active
                      ? 'border-sky-500 bg-sky-500/15 text-sky-400'
                      : 'border-[var(--border-subtle)] app-elevated text-[var(--text-secondary)]'
                  }`}
                >
                  {MODALITY_LABELS[mod]}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2">
          <div>
            <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)] truncate">
              Capital (R$)
            </label>
            <input
              type="text"
              inputMode="decimal"
              value={principalInput}
              onChange={(e) => setPrincipalInput(e.target.value)}
              required
              className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2.5 text-sm font-bold tabular-nums text-[var(--text-primary)] focus:border-sky-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)] truncate">
              Juros (%)
            </label>
            <input
              type="text"
              inputMode="decimal"
              value={interestInput}
              onChange={(e) => setInterestInput(e.target.value)}
              className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2.5 text-sm font-bold tabular-nums text-[var(--text-primary)] focus:border-sky-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-amber-400 truncate">
              DIÁRIA (R$/dia)
            </label>
            <input
              type="text"
              inputMode="decimal"
              value={dailyInput}
              onChange={(e) => setDailyInput(e.target.value)}
              placeholder="0.00"
              className="w-full rounded-2xl border border-amber-500/35 bg-[var(--bg-elevated)] px-3 py-2.5 text-sm font-bold tabular-nums text-[var(--text-primary)] focus:border-amber-400 focus:outline-none"
            />
          </div>
        </div>

        <p className="text-[11px] text-[var(--text-muted)] leading-relaxed">
          A diária é cobrada automaticamente após o vencimento de cada parcela em atraso
          (dias em atraso × valor da diária), sem duplicar valores.
        </p>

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
            {submitting ? 'Salvando...' : 'Salvar Contrato'}
          </button>
        </div>
      </form>
    </ModalDrawer>
  );
};
