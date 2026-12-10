import React, { useMemo, useState } from 'react';
import {
  ChevronRight,
  CreditCard,
  Pencil,
  Phone,
  Plus,
  Search,
  Trash2,
  UserPlus,
} from 'lucide-react';
import type {
  Client,
  Installment,
  Loan,
  LoanModality,
  Payment,
} from '../types/database';
import {
  MODALITY_SHORT_LABELS,
  computeInstallmentCharges,
  computeLoanTotals,
  formatCurrency,
  formatDateBR,
  formatWhatsAppMask,
  getTodayISO,
  parseCurrencyInput,
} from '../utils/finance';
import { EditInstallmentModal } from './EditInstallmentModal';
import { EditLoanModal } from './EditLoanModal';
import { ModalDrawer } from './ui/ModalDrawer';
import { RiskBadge } from './ui/RiskBadge';

interface ClientesViewProps {
  clients: Client[];
  loans: Loan[];
  installments: Installment[];
  payments: Payment[];
  selectedClientId: string | null;
  onSelectClientId: (id: string | null) => void;
  onSaveClient: (payload: {
    id?: string;
    name: string;
    whatsapp: string;
    credit_limit: number;
    daily_late_fee: number;
    notes: string;
    applyDailyToActiveLoans?: boolean;
  }) => Promise<void>;
  onDeleteClient: (clientId: string) => Promise<void>;
  onOpenLoan: (loanId: string) => void;
  onCreateLoanForClient: (clientId: string) => void;
  onUpdateLoan: (payload: {
    loan: Loan;
    title: string;
    modality: LoanModality;
    principal_amount: number;
    interest_rate: number;
    daily_late_fee: number;
  }) => Promise<void>;
  onUpdateInstallment: (payload: {
    installment: Installment;
    loan: Loan;
    principal_amount: number;
    interest_amount: number;
    late_fee_amount: number;
    due_date: string;
  }) => Promise<void>;
  onRequireAuth?: (actionHint: string) => boolean;
}

export const ClientesView: React.FC<ClientesViewProps> = ({
  clients,
  loans,
  installments,
  payments,
  selectedClientId,
  onSelectClientId,
  onSaveClient,
  onDeleteClient,
  onOpenLoan,
  onCreateLoanForClient,
  onUpdateLoan,
  onUpdateInstallment,
  onRequireAuth,
}) => {
  const todayISO = getTodayISO();
  const [search, setSearch] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [editingClient, setEditingClient] = useState<Client | null>(null);
  const [deleteConfirmClient, setDeleteConfirmClient] = useState<Client | null>(null);

  const [editingLoanTarget, setEditingLoanTarget] = useState<Loan | null>(null);
  const [editingInstTarget, setEditingInstTarget] = useState<{
    installment: Installment;
    loan: Loan;
  } | null>(null);

  const [name, setName] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [creditLimit, setCreditLimit] = useState('');
  const [dailyLateFee, setDailyLateFee] = useState('0');
  const [applyDailyToLoans, setApplyDailyToLoans] = useState(true);
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const clientStats = useMemo(() => {
    const map = new Map<
      string,
      { utilized: number; activeLoans: number; totalLoans: number }
    >();
    const clientDailyMap = new Map(
      clients.map((c) => [c.id, Number(c.daily_late_fee || 0)])
    );
    for (const c of clients) {
      map.set(c.id, { utilized: 0, activeLoans: 0, totalLoans: 0 });
    }
    for (const loan of loans) {
      const entry = map.get(loan.client_id);
      if (!entry) continue;
      entry.totalLoans += 1;
      const loanInst = installments.filter((i) => i.loan_id === loan.id);
      const loanPay = payments.filter((p) => p.loan_id === loan.id);
      const totals = computeLoanTotals(
        loan,
        loanInst,
        loanPay,
        todayISO,
        clientDailyMap.get(loan.client_id) || 0
      );
      if (totals.effectiveStatus !== 'paid') {
        entry.activeLoans += 1;
        entry.utilized += totals.totalPrincipalRemaining;
      }
    }
    return map;
  }, [clients, loans, installments, payments, todayISO]);

  const filteredClients = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return clients;
    return clients.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.whatsapp.toLowerCase().includes(q) ||
        c.notes.toLowerCase().includes(q)
    );
  }, [clients, search]);

  const activeDetailClient = useMemo(
    () => clients.find((c) => c.id === selectedClientId) || null,
    [clients, selectedClientId]
  );

  const activeClientLoans = useMemo(() => {
    if (!activeDetailClient) return [];
    return loans.filter((l) => l.client_id === activeDetailClient.id);
  }, [loans, activeDetailClient]);

  const editingClientLoans = useMemo(() => {
    if (!editingClient) return [];
    return loans.filter((l) => l.client_id === editingClient.id);
  }, [loans, editingClient]);

  const openNewModal = () => {
    if (
      onRequireAuth &&
      !onRequireAuth('Cadastre-se ou entre na sua conta para adicionar um cliente.')
    ) {
      return;
    }
    setEditingClient(null);
    setName('');
    setWhatsapp('');
    setCreditLimit('');
    setDailyLateFee('0');
    setApplyDailyToLoans(true);
    setNotes('');
    setFormError(null);
    setFormOpen(true);
  };

  const openEditModal = (client: Client, e: React.MouseEvent) => {
    e.stopPropagation();
    if (
      onRequireAuth &&
      !onRequireAuth('Cadastre-se ou entre na sua conta para editar clientes.')
    ) {
      return;
    }
    setEditingClient(client);
    setName(client.name);
    setWhatsapp(client.whatsapp);
    setCreditLimit(String(client.credit_limit));
    setDailyLateFee(String(client.daily_late_fee || 0));
    setApplyDailyToLoans(true);
    setNotes(client.notes || '');
    setFormError(null);
    setFormOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const trimmedName = name.trim();
    const digits = whatsapp.replace(/\D/g, '');
    const limitVal = parseCurrencyInput(creditLimit);
    const dailyVal = parseCurrencyInput(dailyLateFee);

    if (!trimmedName) {
      setFormError('Informe o nome completo do cliente.');
      return;
    }
    if (digits.length < 10) {
      setFormError('Informe um número de WhatsApp válido com DDD.');
      return;
    }
    if (limitVal <= 0) {
      setFormError('Informe um limite de crédito maior que zero.');
      return;
    }

    setSubmitting(true);
    try {
      await onSaveClient({
        id: editingClient?.id,
        name: trimmedName,
        whatsapp: formatWhatsAppMask(whatsapp),
        credit_limit: limitVal,
        daily_late_fee: dailyVal,
        notes: notes.trim(),
        applyDailyToActiveLoans: Boolean(editingClient && applyDailyToLoans),
      });
      setFormOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Erro ao salvar cliente.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteConfirmClient) return;
    setSubmitting(true);
    try {
      await onDeleteClient(deleteConfirmClient.id);
      if (selectedClientId === deleteConfirmClient.id) {
        onSelectClientId(null);
      }
      setDeleteConfirmClient(null);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Header + Botão + Novo Cliente */}
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h1 className="text-xl font-extrabold tracking-tight text-[var(--text-primary)] truncate">
            Carteira de Clientes
          </h1>
          <p className="text-xs text-[var(--text-secondary)]">
            {clients.length} cliente(s) cadastrado(s)
          </p>
        </div>

        <button
          type="button"
          onClick={openNewModal}
          className="flex shrink-0 items-center gap-1.5 rounded-2xl bg-sky-500 px-3.5 py-2.5 text-xs font-bold text-white shadow-md shadow-sky-500/20 hover:bg-sky-600 transition active:scale-95"
        >
          <Plus className="h-4 w-4" />
          <span>Novo Cliente</span>
        </button>
      </div>

      {/* Busca */}
      <div className="relative">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Buscar por nome, WhatsApp ou observação..."
          className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] py-2.5 pl-10 pr-4 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-sky-500 focus:outline-none"
        />
      </div>

      {/* Lista de Clientes */}
      {filteredClients.length === 0 ? (
        <div className="rounded-3xl app-surface p-8 text-center space-y-2">
          <UserPlus className="mx-auto h-8 w-8 text-[var(--text-muted)]" />
          <p className="text-sm font-semibold text-[var(--text-primary)]">
            Nenhum cliente encontrado
          </p>
          <p className="text-xs text-[var(--text-secondary)]">
            Cadastre um novo cliente ou limpe o filtro de busca.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {filteredClients.map((client) => {
            const stats = clientStats.get(client.id) || {
              utilized: 0,
              activeLoans: 0,
              totalLoans: 0,
            };
            const available = Math.max(0, client.credit_limit - stats.utilized);

            return (
              <div
                key={client.id}
                role="button"
                tabIndex={0}
                onClick={() => onSelectClientId(client.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectClientId(client.id);
                  }
                }}
                className="w-full rounded-3xl app-surface p-4 transition hover:border-sky-500/40 cursor-pointer active:scale-[0.99]"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="truncate text-sm font-bold text-[var(--text-primary)]">
                        {client.name}
                      </h3>
                      <RiskBadge level={client.risk_level} />
                    </div>

                    <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--text-secondary)]">
                      <span className="flex items-center gap-1.5 min-w-0">
                        <Phone className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                        <span className="truncate">{client.whatsapp}</span>
                      </span>
                      {client.daily_late_fee > 0 && (
                        <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-400">
                          Diária {formatCurrency(client.daily_late_fee)}/dia
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Ações: Editar & Excluir */}
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={(e) => openEditModal(client, e)}
                      aria-label={`Editar ${client.name}`}
                      className="flex h-8 w-8 items-center justify-center rounded-xl app-pill text-[var(--text-secondary)] hover:text-sky-400 transition"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        if (
                          onRequireAuth &&
                          !onRequireAuth(
                            'Cadastre-se ou entre na sua conta para excluir clientes.'
                          )
                        ) {
                          return;
                        }
                        setDeleteConfirmClient(client);
                      }}
                      aria-label={`Excluir ${client.name}`}
                      className="flex h-8 w-8 items-center justify-center rounded-xl app-pill text-[var(--text-secondary)] hover:text-rose-400 transition"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div className="mt-3 flex items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-2.5 text-xs">
                  <div className="min-w-0">
                    <span className="text-[var(--text-muted)]">Disponível: </span>
                    <span className="font-bold tabular-nums text-[var(--text-primary)]">
                      {formatCurrency(available)}
                    </span>
                  </div>
                  <div className="flex shrink-0 items-center gap-1 text-[var(--text-secondary)]">
                    <span>
                      {stats.activeLoans} ativo(s) • {stats.totalLoans} total
                    </span>
                    <ChevronRight className="h-3.5 w-3.5" />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal: Novo / Editar Cliente + Edição Financeira Completa */}
      <ModalDrawer
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={
          editingClient
            ? 'Editar Dados e Financeiro do Cliente'
            : 'Novo Cliente'
        }
        subtitle={
          editingClient
            ? 'Altera somente este cliente e seus contratos'
            : 'Salvo diretamente na tabela clients do Supabase'
        }
        maxWidthClass="sm:max-w-xl"
      >
        <div className="space-y-4">
          <form onSubmit={handleSubmit} className="space-y-3.5">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                Nome completo *
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ex.: Carlos Eduardo Mendes"
                className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] focus:border-sky-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                WhatsApp *
              </label>
              <input
                type="tel"
                required
                value={whatsapp}
                onChange={(e) => setWhatsapp(formatWhatsAppMask(e.target.value))}
                placeholder="+55 (11) 99999-9999"
                className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] focus:border-sky-500 focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                  Limite de Crédito (R$) *
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  required
                  value={creditLimit}
                  onChange={(e) => setCreditLimit(e.target.value)}
                  placeholder="5000.00"
                  className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-2.5 text-sm font-bold tabular-nums text-[var(--text-primary)] focus:border-sky-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-amber-400">
                  Diária Individual (R$/dia)
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={dailyLateFee}
                  onChange={(e) => setDailyLateFee(e.target.value)}
                  placeholder="0.00"
                  className="w-full rounded-2xl border border-amber-500/35 bg-[var(--bg-elevated)] px-3.5 py-2.5 text-sm font-bold tabular-nums text-[var(--text-primary)] focus:border-amber-400 focus:outline-none"
                />
              </div>
            </div>

            {editingClient && editingClientLoans.length > 0 && (
              <label className="flex items-center justify-between gap-2 rounded-2xl app-elevated px-3 py-2.5 text-xs cursor-pointer">
                <span className="text-[var(--text-secondary)]">
                  Aplicar nova diária aos contratos ativos deste cliente
                </span>
                <input
                  type="checkbox"
                  checked={applyDailyToLoans}
                  onChange={(e) => setApplyDailyToLoans(e.target.checked)}
                  className="h-4 w-4 accent-amber-500"
                />
              </label>
            )}

            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                Observações gerais (opcional)
              </label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Profissão, endereço comercial, preferências de cobrança..."
                className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-2 text-sm text-[var(--text-primary)] focus:border-sky-500 focus:outline-none"
              />
            </div>

            {formError && (
              <p className="rounded-xl bg-rose-500/15 px-3 py-2 text-xs font-medium text-rose-400">
                {formError}
              </p>
            )}

            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="flex-1 rounded-2xl app-pill py-2.5 text-xs font-bold text-[var(--text-secondary)]"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="flex-1 rounded-2xl bg-sky-500 py-2.5 text-xs font-bold text-white shadow-md shadow-sky-500/20 hover:bg-sky-600 transition disabled:opacity-60"
              >
                {submitting
                  ? 'Salvando...'
                  : editingClient
                  ? 'Salvar Dados do Cliente'
                  : 'Cadastrar Cliente'}
              </button>
            </div>
          </form>

          {/* Edição financeira dos empréstimos e parcelas deste cliente */}
          {editingClient && (
            <div className="border-t border-[var(--border-subtle)] pt-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                  Empréstimos e Parcelas deste Cliente ({editingClientLoans.length})
                </h3>
              </div>

              {editingClientLoans.length === 0 ? (
                <p className="rounded-2xl app-elevated p-3 text-center text-xs text-[var(--text-muted)]">
                  Este cliente ainda não possui empréstimos cadastrados.
                </p>
              ) : (
                <div className="space-y-3">
                  {editingClientLoans.map((loan) => {
                    const loanInst = installments
                      .filter((i) => i.loan_id === loan.id)
                      .sort((a, b) => a.installment_number - b.installment_number);
                    const loanPay = payments.filter((p) => p.loan_id === loan.id);
                    const totals = computeLoanTotals(
                      loan,
                      loanInst,
                      loanPay,
                      todayISO,
                      editingClient.daily_late_fee
                    );

                    return (
                      <div
                        key={loan.id}
                        className="rounded-2xl app-elevated p-3 space-y-2.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="truncate text-xs font-bold text-[var(--text-primary)]">
                              {loan.title || MODALITY_SHORT_LABELS[loan.modality]}
                            </p>
                            <p className="text-[11px] text-[var(--text-secondary)]">
                              Capital {formatCurrency(loan.principal_amount)} • Juros{' '}
                              {loan.interest_rate}% • Diária{' '}
                              {formatCurrency(totals.effectiveDailyLateFee)}/dia
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => setEditingLoanTarget(loan)}
                            className="flex shrink-0 items-center gap-1 rounded-xl bg-sky-500/15 px-2.5 py-1 text-[10px] font-bold text-sky-400 hover:bg-sky-500/25"
                          >
                            <Pencil className="h-3 w-3" />
                            Editar Contrato
                          </button>
                        </div>

                        <div className="space-y-1.5">
                          {loanInst.map((inst) => {
                            const ch = computeInstallmentCharges(
                              inst,
                              loan,
                              todayISO,
                              editingClient.daily_late_fee
                            );
                            return (
                              <div
                                key={inst.id}
                                className="flex items-center justify-between gap-2 rounded-xl bg-[var(--bg-surface)] px-2.5 py-2 text-[11px]"
                              >
                                <div className="min-w-0">
                                  <p className="font-bold text-[var(--text-primary)]">
                                    Parcela {inst.installment_number}/{loan.installments_count} •{' '}
                                    {formatDateBR(inst.due_date)}
                                  </p>
                                  <p className="text-[10px] text-[var(--text-secondary)] truncate">
                                    Principal {formatCurrency(inst.principal_amount)} + Juros{' '}
                                    {formatCurrency(inst.interest_amount)}
                                    {ch.totalLateCharges > 0
                                      ? ` • Multa ${formatCurrency(ch.totalLateCharges)}`
                                      : ''}
                                  </p>
                                </div>

                                <button
                                  type="button"
                                  onClick={() =>
                                    setEditingInstTarget({ installment: inst, loan })
                                  }
                                  className="flex shrink-0 items-center gap-1 rounded-lg app-pill px-2 py-1 text-[10px] font-bold text-sky-400 hover:opacity-80"
                                >
                                  <Pencil className="h-3 w-3" />
                                  Editar
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </ModalDrawer>

      {/* Modal: Confirmação de Exclusão */}
      <ModalDrawer
        open={Boolean(deleteConfirmClient)}
        onClose={() => setDeleteConfirmClient(null)}
        title="Excluir Cliente"
        subtitle="Esta ação remove também os contratos vinculados"
      >
        {deleteConfirmClient && (
          <div className="space-y-4">
            <p className="text-sm text-[var(--text-secondary)]">
              Tem certeza que deseja excluir{' '}
              <strong className="text-[var(--text-primary)]">
                {deleteConfirmClient.name}
              </strong>
              ? Todos os contratos, parcelas e histórico de pagamentos deste cliente serão
              removidos do Supabase.
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setDeleteConfirmClient(null)}
                className="flex-1 rounded-2xl app-pill py-2.5 text-xs font-bold text-[var(--text-secondary)]"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={handleConfirmDelete}
                className="flex-1 rounded-2xl bg-rose-500 py-2.5 text-xs font-bold text-white hover:bg-rose-600 transition disabled:opacity-60"
              >
                {submitting ? 'Excluindo...' : 'Confirmar Exclusão'}
              </button>
            </div>
          </div>
        )}
      </ModalDrawer>

      {/* Modal: Ficha Completa do Cliente */}
      <ModalDrawer
        open={Boolean(activeDetailClient)}
        onClose={() => onSelectClientId(null)}
        title={activeDetailClient?.name || 'Ficha do Cliente'}
        subtitle={activeDetailClient?.whatsapp}
      >
        {activeDetailClient && (() => {
          const stats = clientStats.get(activeDetailClient.id) || {
            utilized: 0,
            activeLoans: 0,
            totalLoans: 0,
          };
          const available = Math.max(0, activeDetailClient.credit_limit - stats.utilized);
          const pct =
            activeDetailClient.credit_limit > 0
              ? Math.min(100, Math.round((stats.utilized / activeDetailClient.credit_limit) * 100))
              : 0;

          return (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <RiskBadge level={activeDetailClient.risk_level} />
                  {activeDetailClient.daily_late_fee > 0 && (
                    <span className="rounded-full bg-amber-500/15 border border-amber-500/30 px-2.5 py-0.5 text-[11px] font-bold text-amber-400">
                      Diária {formatCurrency(activeDetailClient.daily_late_fee)}/dia
                    </span>
                  )}
                </div>
                <span className="text-[11px] text-[var(--text-muted)]">
                  Cadastro em {formatDateBR(activeDetailClient.created_at)}
                </span>
              </div>

              {/* Limite de Crédito */}
              <div className="rounded-2xl app-elevated p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-secondary)]">
                    <CreditCard className="h-4 w-4 text-sky-400" />
                    Limite de Crédito
                  </span>
                  <span className="text-sm font-extrabold tabular-nums text-[var(--text-primary)]">
                    {formatCurrency(activeDetailClient.credit_limit)}
                  </span>
                </div>

                <div className="h-2 w-full overflow-hidden rounded-full bg-slate-700/40">
                  <div
                    className={`h-full rounded-full transition-all ${
                      pct > 85 ? 'bg-rose-500' : pct > 60 ? 'bg-amber-400' : 'bg-emerald-400'
                    }`}
                    style={{ width: `${pct}%` }}
                  />
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <p className="text-[10px] text-[var(--text-muted)]">Capital Utilizado</p>
                    <p className="font-bold tabular-nums text-[var(--text-primary)]">
                      {formatCurrency(stats.utilized)}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-[10px] text-[var(--text-muted)]">Disponível</p>
                    <p className="font-bold tabular-nums text-emerald-400">
                      {formatCurrency(available)}
                    </p>
                  </div>
                </div>
              </div>

              {/* Observações */}
              {activeDetailClient.notes && (
                <div className="rounded-2xl app-elevated p-3.5">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                    Observações
                  </p>
                  <p className="mt-1 text-xs text-[var(--text-secondary)] leading-relaxed break-words">
                    {activeDetailClient.notes}
                  </p>
                </div>
              )}

              {/* Lista de Empréstimos do Cliente */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                    Empréstimos do Cliente ({activeClientLoans.length})
                  </h3>
                  <button
                    type="button"
                    onClick={() => {
                      const id = activeDetailClient.id;
                      onSelectClientId(null);
                      onCreateLoanForClient(id);
                    }}
                    className="flex items-center gap-1 rounded-xl bg-sky-500/15 px-2.5 py-1 text-[11px] font-bold text-sky-400 hover:bg-sky-500/25 transition"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Novo Empréstimo
                  </button>
                </div>

                {activeClientLoans.length === 0 ? (
                  <p className="rounded-2xl app-elevated p-4 text-center text-xs text-[var(--text-muted)]">
                    Nenhum contrato registrado para este cliente ainda.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {activeClientLoans.map((loan) => {
                      const loanInst = installments.filter((i) => i.loan_id === loan.id);
                      const loanPay = payments.filter((p) => p.loan_id === loan.id);
                      const totals = computeLoanTotals(
                        loan,
                        loanInst,
                        loanPay,
                        todayISO,
                        activeDetailClient.daily_late_fee
                      );
                      const statusPill =
                        totals.effectiveStatus === 'paid'
                          ? 'bg-emerald-500/15 text-emerald-400'
                          : totals.effectiveStatus === 'late'
                          ? 'bg-rose-500/15 text-rose-400'
                          : 'bg-sky-500/15 text-sky-400';
                      const statusText =
                        totals.effectiveStatus === 'paid'
                          ? 'Quitado'
                          : totals.effectiveStatus === 'late'
                          ? 'Em atraso'
                          : 'Em dia';

                      return (
                        <button
                          key={loan.id}
                          type="button"
                          onClick={() => {
                            onSelectClientId(null);
                            onOpenLoan(loan.id);
                          }}
                          className="w-full rounded-2xl app-elevated p-3 text-left transition hover:border-sky-500/40"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="truncate text-sm font-bold text-[var(--text-primary)]">
                                {loan.title || MODALITY_SHORT_LABELS[loan.modality]}
                              </p>
                              <p className="text-[11px] text-[var(--text-secondary)]">
                                {MODALITY_SHORT_LABELS[loan.modality]} • {loan.installments_count}x •{' '}
                                Capital {formatCurrency(loan.principal_amount)}
                              </p>
                            </div>
                            <span
                              className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${statusPill}`}
                            >
                              {statusText}
                            </span>
                          </div>
                          <div className="mt-2 flex items-center justify-between text-xs">
                            <span className="text-[var(--text-muted)]">
                              Próx. vencimento: {formatDateBR(totals.nextDueDate)}
                            </span>
                            <span className="font-bold tabular-nums text-[var(--text-primary)]">
                              Saldo: {formatCurrency(totals.totalDue)}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          );
        })()}
      </ModalDrawer>

      {/* Modais de Edição Financeira dentro da Carteira de Clientes */}
      <EditLoanModal
        open={Boolean(editingLoanTarget)}
        onClose={() => setEditingLoanTarget(null)}
        loan={editingLoanTarget}
        clientName={editingClient?.name}
        onSave={onUpdateLoan}
      />

      <EditInstallmentModal
        open={Boolean(editingInstTarget)}
        onClose={() => setEditingInstTarget(null)}
        installment={editingInstTarget?.installment || null}
        loan={editingInstTarget?.loan || null}
        clientDailyLateFee={editingClient?.daily_late_fee || 0}
        onSave={onUpdateInstallment}
      />
    </div>
  );
};
