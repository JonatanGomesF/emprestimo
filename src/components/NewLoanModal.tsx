import React, { useEffect, useState } from 'react';
import { CalendarDays, FilePlus2 } from 'lucide-react';
import type { Client, LoanModality } from '../types/database';
import {
  MODALITY_LABELS,
  addDaysISO,
  addMonthsISO,
  formatCurrency,
  getTodayISO,
  parseCurrencyInput,
} from '../utils/finance';
import { ModalDrawer } from './ui/ModalDrawer';

interface NewLoanModalProps {
  open: boolean;
  onClose: () => void;
  clients: Client[];
  preselectedClientId?: string | null;
  onCreateLoan: (payload: {
    client_id: string;
    modality: LoanModality;
    title: string;
    principal_amount: number;
    interest_rate: number;
    daily_late_fee: number;
    installments_count: number;
    first_due_date: string;
    installment_due_dates: string[];
  }) => Promise<void>;
}

const MODALITIES: LoanModality[] = ['fixed_installments', 'open_credit', 'installment_sales'];

function buildMonthlyDates(baseDate: string, count: number): string[] {
  return Array.from({ length: count }, (_, idx) => addMonthsISO(baseDate, idx));
}

export const NewLoanModal: React.FC<NewLoanModalProps> = ({
  open,
  onClose,
  clients,
  preselectedClientId,
  onCreateLoan,
}) => {
  const [clientId, setClientId] = useState('');
  const [modality, setModality] = useState<LoanModality>('fixed_installments');
  const [title, setTitle] = useState('');
  const [principal, setPrincipal] = useState('1000');
  const [interestRate, setInterestRate] = useState('15');
  const [dailyLateFee, setDailyLateFee] = useState('0');
  const [installmentsCount, setInstallmentsCount] = useState('3');
  const [dueDates, setDueDates] = useState<string[]>(() =>
    buildMonthlyDates(getTodayISO(), 3)
  );
  const [editedIndices, setEditedIndices] = useState<Set<number>>(() => new Set());
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const today = getTodayISO();
    const initialClientId = preselectedClientId || clients[0]?.id || '';
    const initialClient = clients.find((c) => c.id === initialClientId);
    setClientId(initialClientId);
    setModality('fixed_installments');
    setTitle('');
    setPrincipal('1000');
    setInterestRate('15');
    setDailyLateFee(String(initialClient?.daily_late_fee || 0));
    setInstallmentsCount('3');
    setDueDates(buildMonthlyDates(today, 3));
    setEditedIndices(new Set());
    setError(null);
  }, [open, preselectedClientId, clients]);

  const handleSelectClient = (nextId: string) => {
    setClientId(nextId);
    const chosen = clients.find((c) => c.id === nextId);
    if (chosen) {
      setDailyLateFee(String(chosen.daily_late_fee || 0));
    }
  };

  const principalNum = parseCurrencyInput(principal);
  const interestNum = parseCurrencyInput(interestRate);
  const dailyFeeNum = parseCurrencyInput(dailyLateFee);
  const countNum =
    modality === 'open_credit'
      ? 1
      : Math.min(60, Math.max(1, Number(installmentsCount) || 1));
  const totalInterest = (principalNum * interestNum) / 100;
  const totalContract = principalNum + totalInterest;
  const perInstallment = totalContract / countNum;

  const visibleDueDates = Array.from({ length: countNum }, (_, idx) => {
    if (dueDates[idx]) return dueDates[idx];
    const base = dueDates[0] || getTodayISO();
    return addMonthsISO(base, idx);
  });

  const handleCountChange = (raw: string) => {
    setInstallmentsCount(raw);
    const nextCount = Math.min(60, Math.max(1, Number(raw) || 1));
    const base = dueDates[0] || getTodayISO();
    setDueDates((prev) =>
      Array.from({ length: nextCount }, (_, idx) => prev[idx] || addMonthsISO(base, idx))
    );
  };

  const handleDateChange = (idx: number, value: string) => {
    if (!value) return;
    setEditedIndices((prev) => {
      const next = new Set(prev);
      next.add(idx);
      return next;
    });

    setDueDates((prev) => {
      const next = Array.from({ length: countNum }, (_, i) => prev[i] || addMonthsISO(value, i));
      next[idx] = value;
      if (idx === 0) {
        for (let i = 1; i < countNum; i++) {
          if (!editedIndices.has(i)) {
            next[i] = addMonthsISO(value, i);
          }
        }
      }
      return next;
    });
  };

  const applyIntervalPreset = (daysStep: number | 'month') => {
    const base = visibleDueDates[0] || getTodayISO();
    const generated = Array.from({ length: countNum }, (_, idx) =>
      daysStep === 'month' ? addMonthsISO(base, idx) : addDaysISO(base, idx * daysStep)
    );
    setDueDates(generated);
    setEditedIndices(new Set());
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!clientId) {
      setError('Selecione ou cadastre um cliente primeiro.');
      return;
    }
    if (principalNum <= 0) {
      setError('Informe o valor do capital emprestado.');
      return;
    }
    if (visibleDueDates.some((d) => !d)) {
      setError('Preencha todas as datas de vencimento das parcelas.');
      return;
    }

    setSubmitting(true);
    try {
      await onCreateLoan({
        client_id: clientId,
        modality,
        title: title.trim() || MODALITY_LABELS[modality],
        principal_amount: principalNum,
        interest_rate: interestNum,
        daily_late_fee: dailyFeeNum,
        installments_count: countNum,
        first_due_date: visibleDueDates[0],
        installment_due_dates: visibleDueDates,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao criar contrato.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalDrawer
      open={open}
      onClose={onClose}
      title="Novo Contrato de Empréstimo"
      subtitle="Gera automaticamente contrato e parcelas no Supabase"
    >
      <form onSubmit={handleSubmit} className="space-y-3.5">
        <div>
          <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
            Cliente *
          </label>
          <select
            value={clientId}
            onChange={(e) => handleSelectClient(e.target.value)}
            required
            className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] focus:border-sky-500 focus:outline-none"
          >
            {clients.length === 0 ? (
              <option value="">Cadastre um cliente primeiro</option>
            ) : (
              clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                  {c.daily_late_fee > 0 ? ` (Diária ${formatCurrency(c.daily_late_fee)})` : ''}
                </option>
              ))
            )}
          </select>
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

        <div>
          <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
            Descrição / Título do Contrato
          </label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Ex.: Capital de giro, Venda de equipamento..."
            className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] focus:border-sky-500 focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)] truncate">
              Capital (R$) *
            </label>
            <input
              type="text"
              inputMode="decimal"
              value={principal}
              onChange={(e) => setPrincipal(e.target.value)}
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
              value={interestRate}
              onChange={(e) => setInterestRate(e.target.value)}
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
              value={dailyLateFee}
              onChange={(e) => setDailyLateFee(e.target.value)}
              placeholder="Ex.: 50.00"
              className="w-full rounded-2xl border border-amber-500/35 bg-[var(--bg-elevated)] px-3 py-2.5 text-sm font-bold tabular-nums text-[var(--text-primary)] focus:border-amber-400 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)] truncate">
              Qtd. Parcelas
            </label>
            <input
              type="number"
              min={1}
              max={60}
              disabled={modality === 'open_credit'}
              value={modality === 'open_credit' ? 1 : installmentsCount}
              onChange={(e) => handleCountChange(e.target.value)}
              className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2.5 text-sm font-bold text-[var(--text-primary)] disabled:opacity-50 focus:border-sky-500 focus:outline-none"
            />
          </div>
        </div>

        {/* Vencimentos individuais por parcela */}
        <div className="rounded-2xl app-elevated p-3 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <span className="flex items-center gap-1.5 text-xs font-bold text-[var(--text-primary)]">
              <CalendarDays className="h-3.5 w-3.5 text-sky-400" />
              Datas de Vencimento
            </span>

            {countNum > 1 && (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => applyIntervalPreset(10)}
                  className="rounded-lg app-pill px-2 py-0.5 text-[10px] font-semibold text-sky-400 hover:opacity-80"
                >
                  +10 dias
                </button>
                <button
                  type="button"
                  onClick={() => applyIntervalPreset('month')}
                  className="rounded-lg app-pill px-2 py-0.5 text-[10px] font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                >
                  Mensal
                </button>
              </div>
            )}
          </div>

          <div
            className={`grid gap-2 ${
              countNum === 1
                ? 'grid-cols-1'
                : countNum === 2
                ? 'grid-cols-2'
                : 'grid-cols-1 sm:grid-cols-3'
            }`}
          >
            {visibleDueDates.map((dateValue, idx) => (
              <div key={idx} className="min-w-0">
                <label className="mb-1 block text-[11px] font-semibold text-[var(--text-secondary)]">
                  {idx + 1}º Vencimento
                </label>
                <input
                  type="date"
                  value={dateValue}
                  onChange={(e) => handleDateChange(idx, e.target.value)}
                  required
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-2 text-xs font-semibold text-[var(--text-primary)] focus:border-sky-500 focus:outline-none"
                />
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-2xl bg-sky-500/10 border border-sky-500/20 p-3 flex items-center justify-between text-xs">
          <div>
            <p className="text-[var(--text-secondary)]">Total com juros</p>
            <p className="text-sm font-extrabold tabular-nums text-[var(--text-primary)]">
              {formatCurrency(totalContract)}
            </p>
          </div>
          <div className="text-right">
            <p className="text-[var(--text-secondary)]">Valor por parcela</p>
            <p className="text-sm font-extrabold tabular-nums text-sky-400">
              {countNum}x {formatCurrency(perInstallment)}
            </p>
          </div>
        </div>

        {error && (
          <p className="rounded-xl bg-rose-500/15 px-3 py-2 text-xs font-medium text-rose-400">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={submitting || clients.length === 0}
          className="flex w-full items-center justify-center gap-2 rounded-2xl bg-sky-500 py-3 text-xs font-bold text-white shadow-md shadow-sky-500/20 hover:bg-sky-600 transition disabled:opacity-60"
        >
          <FilePlus2 className="h-4 w-4" />
          {submitting ? 'Criando Contrato...' : 'Criar Contrato'}
        </button>
      </form>
    </ModalDrawer>
  );
};
