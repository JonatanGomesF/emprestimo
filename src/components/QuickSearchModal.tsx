import React, { useMemo, useState } from 'react';
import { FileText, Search, User } from 'lucide-react';
import type { Client, Installment, Loan } from '../types/database';
import { MODALITY_SHORT_LABELS, computeLoanTotals, formatCurrency } from '../utils/finance';
import { ModalDrawer } from './ui/ModalDrawer';
import { RiskBadge } from './ui/RiskBadge';

interface QuickSearchModalProps {
  open: boolean;
  onClose: () => void;
  clients: Client[];
  loans: Loan[];
  installments: Installment[];
  onSelectClient: (clientId: string) => void;
  onSelectLoan: (loanId: string) => void;
}

export const QuickSearchModal: React.FC<QuickSearchModalProps> = ({
  open,
  onClose,
  clients,
  loans,
  installments,
  onSelectClient,
  onSelectLoan,
}) => {
  const [query, setQuery] = useState('');

  const clientMap = useMemo(() => new Map(clients.map((c) => [c.id, c])), [clients]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    const matchedClients = q
      ? clients.filter(
          (c) =>
            c.name.toLowerCase().includes(q) ||
            c.whatsapp.toLowerCase().includes(q)
        )
      : clients.slice(0, 4);

    const matchedLoans = q
      ? loans.filter((l) => {
          const client = clientMap.get(l.client_id);
          return (
            l.title.toLowerCase().includes(q) ||
            MODALITY_SHORT_LABELS[l.modality].toLowerCase().includes(q) ||
            (client && client.name.toLowerCase().includes(q))
          );
        })
      : loans.slice(0, 4);

    return { matchedClients: matchedClients.slice(0, 6), matchedLoans: matchedLoans.slice(0, 6) };
  }, [query, clients, loans, clientMap]);

  return (
    <ModalDrawer
      open={open}
      onClose={onClose}
      title="Busca Rápida"
      subtitle="Encontre clientes, contratos ou telefones"
    >
      <div className="space-y-4">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Digite nome, telefone ou título do contrato..."
            className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] py-2.5 pl-10 pr-4 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-sky-500 focus:outline-none"
          />
        </div>

        <div className="space-y-2">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
            Clientes ({results.matchedClients.length})
          </p>
          {results.matchedClients.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)] py-2">
              Nenhum cliente encontrado.
            </p>
          ) : (
            <div className="space-y-2">
              {results.matchedClients.map((client) => (
                <button
                  key={client.id}
                  type="button"
                  onClick={() => {
                    onSelectClient(client.id);
                    onClose();
                  }}
                  className="flex w-full items-center justify-between gap-2 rounded-2xl app-elevated p-3 text-left transition hover:border-sky-500/40"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-500/15 text-sky-400">
                      <User className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-[var(--text-primary)]">
                        {client.name}
                      </p>
                      <p className="truncate text-xs text-[var(--text-secondary)]">
                        {client.whatsapp}
                      </p>
                    </div>
                  </div>
                  <RiskBadge level={client.risk_level} />
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="space-y-2">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
            Contratos ({results.matchedLoans.length})
          </p>
          {results.matchedLoans.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)] py-2">
              Nenhum contrato encontrado.
            </p>
          ) : (
            <div className="space-y-2">
              {results.matchedLoans.map((loan) => {
                const client = clientMap.get(loan.client_id);
                const loanInst = installments.filter((i) => i.loan_id === loan.id);
                const totals = computeLoanTotals(loan, loanInst, []);
                return (
                  <button
                    key={loan.id}
                    type="button"
                    onClick={() => {
                      onSelectLoan(loan.id);
                      onClose();
                    }}
                    className="flex w-full items-center justify-between gap-2 rounded-2xl app-elevated p-3 text-left transition hover:border-sky-500/40"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-400">
                        <FileText className="h-4 w-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-[var(--text-primary)]">
                          {loan.title || MODALITY_SHORT_LABELS[loan.modality]}
                        </p>
                        <p className="truncate text-xs text-[var(--text-secondary)]">
                          {client?.name || 'Cliente'} • {MODALITY_SHORT_LABELS[loan.modality]}
                        </p>
                      </div>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="text-xs font-bold tabular-nums text-[var(--text-primary)]">
                        {formatCurrency(totals.totalDue)}
                      </p>
                      <p className="text-[10px] text-[var(--text-muted)]">em aberto</p>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </ModalDrawer>
  );
};
