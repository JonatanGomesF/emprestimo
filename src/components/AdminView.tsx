import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Ban,
  CheckCircle2,
  Clock,
  Gift,
  Loader2,
  RefreshCw,
  Search,
  Shield,
  Users,
} from 'lucide-react';
import { formatDateBR } from '../utils/finance';

export interface AdminUserRecord {
  user_id: string;
  email: string;
  display_name: string;
  created_at: string;
  is_admin: boolean;
  status: 'active' | 'trial' | 'expired';
  trial_ends_at: string | null;
  paid_at: string | null;
  subscription_expires_at?: string | null;
  amount_paid: number | null;
}

interface AdminViewProps {
  accessToken: string;
}

export const AdminView: React.FC<AdminViewProps> = ({ accessToken }) => {
  const [users, setUsers] = useState<AdminUserRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [emailInput, setEmailInput] = useState('');
  const [trialDays, setTrialDays] = useState('3');
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/admin-subscriptions', {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      });
      const data = (await res.json().catch(() => ({}))) as {
        users?: AdminUserRecord[];
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || `Erro ao carregar usuários (${res.status}).`);
      }
      setUsers(data.users || []);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Erro ao consultar painel admin.'
      );
    } finally {
      setLoading(false);
    }
  }, [accessToken]);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const runAction = async (
    action: 'grant_trial' | 'activate' | 'revoke',
    email: string,
    days = 3
  ) => {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail) {
      setError('Informe o e-mail cadastrado do usuário.');
      return;
    }
    setBusyKey(`${action}:${cleanEmail}`);
    setError(null);
    setFeedback(null);

    try {
      const res = await fetch('/api/admin-subscriptions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({ action, email: cleanEmail, days }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        throw new Error(data.error || 'Falha ao atualizar acesso.');
      }

      if (action === 'grant_trial') {
        setFeedback(`Teste gratuito de ${days} dia(s) liberado para ${cleanEmail}!`);
        setEmailInput('');
      } else if (action === 'activate') {
        setFeedback(`Acesso definitivo liberado para ${cleanEmail}!`);
      } else {
        setFeedback(`Acesso bloqueado para ${cleanEmail}.`);
      }
      await loadUsers();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao executar ação.');
    } finally {
      setBusyKey(null);
    }
  };

  const stats = useMemo(() => {
    const nonAdmin = users.filter((u) => !u.is_admin);
    const active = nonAdmin.filter(
      (u) =>
        u.status === 'active' &&
        (!u.subscription_expires_at ||
          Date.parse(u.subscription_expires_at) > Date.now())
    ).length;
    const trial = nonAdmin.filter(
      (u) =>
        u.status === 'trial' &&
        u.trial_ends_at &&
        Date.parse(u.trial_ends_at) > Date.now()
    ).length;
    const expired = Math.max(0, nonAdmin.length - active - trial);
    return { total: nonAdmin.length, active, trial, expired };
  }, [users]);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return users;
    return users.filter(
      (u) =>
        u.email.toLowerCase().includes(q) ||
        u.display_name.toLowerCase().includes(q)
    );
  }, [users, search]);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <Shield className="h-4.5 w-4.5 text-amber-400 shrink-0" />
            <h1 className="text-xl font-extrabold tracking-tight text-[var(--text-primary)] truncate">
              Painel Admin
            </h1>
          </div>
          <p className="text-xs text-[var(--text-secondary)]">
            Libere testes gratuitos por e-mail cadastrado e gerencie assinaturas
          </p>
        </div>

        <button
          type="button"
          onClick={loadUsers}
          disabled={loading}
          aria-label="Atualizar lista"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl app-surface text-[var(--text-secondary)] hover:text-sky-400 transition"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {/* Resumo */}
      <section className="grid grid-cols-4 gap-2">
        <div className="rounded-2xl app-surface p-2.5 text-center">
          <p className="text-[10px] text-[var(--text-muted)]">Usuários</p>
          <p className="text-base font-black tabular-nums text-[var(--text-primary)]">
            {stats.total}
          </p>
        </div>
        <div className="rounded-2xl app-surface p-2.5 text-center">
          <p className="text-[10px] text-emerald-400">Pagos</p>
          <p className="text-base font-black tabular-nums text-emerald-400">
            {stats.active}
          </p>
        </div>
        <div className="rounded-2xl app-surface p-2.5 text-center">
          <p className="text-[10px] text-amber-400">Em Teste</p>
          <p className="text-base font-black tabular-nums text-amber-400">
            {stats.trial}
          </p>
        </div>
        <div className="rounded-2xl app-surface p-2.5 text-center">
          <p className="text-[10px] text-rose-400">Bloqueados</p>
          <p className="text-base font-black tabular-nums text-rose-400">
            {stats.expired}
          </p>
        </div>
      </section>

      {/* Liberar Teste Gratuito para E-mail Específico */}
      <section className="rounded-3xl app-surface p-4 space-y-3 border-amber-500/25">
        <div className="flex items-center gap-2">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-amber-500/15 text-amber-400">
            <Gift className="h-4.5 w-4.5" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-bold text-[var(--text-primary)]">
              Conceder Teste Gratuito
            </h2>
            <p className="text-[11px] text-[var(--text-secondary)]">
              Libera apenas para o e-mail cadastrado informado
            </p>
          </div>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            runAction('grant_trial', emailInput, Number(trialDays) || 3);
          }}
          className="space-y-2.5"
        >
          <input
            type="email"
            required
            value={emailInput}
            onChange={(e) => setEmailInput(e.target.value)}
            placeholder="E-mail cadastrado do cliente (ex.: cliente@gmail.com)"
            className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-amber-500 focus:outline-none"
          />

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1.5">
              {[3, 7, 15].map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setTrialDays(String(d))}
                  className={`rounded-xl px-2.5 py-1.5 text-xs font-bold transition ${
                    trialDays === String(d)
                      ? 'bg-amber-500 text-slate-950'
                      : 'app-pill text-[var(--text-secondary)]'
                  }`}
                >
                  {d} dias
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1.5 ml-auto">
              <span className="text-[11px] text-[var(--text-muted)]">Dias:</span>
              <input
                type="number"
                min={1}
                max={365}
                value={trialDays}
                onChange={(e) => setTrialDays(e.target.value)}
                className="w-16 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1.5 text-center text-xs font-bold text-[var(--text-primary)] focus:border-amber-500 focus:outline-none"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={Boolean(busyKey)}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-amber-500 py-2.5 text-xs font-bold text-slate-950 hover:bg-amber-400 transition disabled:opacity-60"
          >
            {busyKey?.startsWith('grant_trial:') ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Gift className="h-4 w-4" />
            )}
            <span>Liberar Teste de {trialDays || 3} dia(s)</span>
          </button>
        </form>

        {feedback && (
          <p className="rounded-2xl bg-emerald-500/15 border border-emerald-500/25 px-3 py-2 text-xs text-emerald-400">
            {feedback}
          </p>
        )}

        {error && (
          <p className="rounded-2xl bg-rose-500/15 border border-rose-500/25 px-3 py-2 text-xs text-rose-400 break-words">
            {error}
          </p>
        )}
      </section>

      {/* Busca e Lista de Usuários Cadastrados */}
      <div className="relative">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Filtrar usuários por e-mail ou nome..."
          className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] py-2.5 pl-10 pr-4 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-sky-500 focus:outline-none"
        />
      </div>

      {loading && users.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-12 gap-2 text-[var(--text-secondary)]">
          <Loader2 className="h-6 w-6 animate-spin text-sky-400" />
          <p className="text-xs">Carregando usuários cadastrados...</p>
        </div>
      ) : filteredUsers.length === 0 ? (
        <div className="rounded-3xl app-surface p-8 text-center space-y-2">
          <Users className="mx-auto h-8 w-8 text-[var(--text-muted)]" />
          <p className="text-xs text-[var(--text-secondary)]">
            Nenhum usuário encontrado.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {filteredUsers.map((u) => {
            const trialValid =
              u.status === 'trial' &&
              u.trial_ends_at &&
              Date.parse(u.trial_ends_at) > Date.now();
            const activeValid =
              u.status === 'active' &&
              (!u.subscription_expires_at ||
                Date.parse(u.subscription_expires_at) > Date.now());
            const effectiveStatus = u.is_admin
              ? 'admin'
              : activeValid
              ? 'active'
              : trialValid
              ? 'trial'
              : 'expired';

            const badge =
              effectiveStatus === 'admin'
                ? 'bg-amber-500/15 text-amber-400 border-amber-500/30'
                : effectiveStatus === 'active'
                ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                : effectiveStatus === 'trial'
                ? 'bg-sky-500/15 text-sky-400 border-sky-500/30'
                : 'bg-rose-500/15 text-rose-400 border-rose-500/30';

            const badgeLabel =
              effectiveStatus === 'admin'
                ? 'Admin'
                : effectiveStatus === 'active'
                ? 'Pago / Ativo'
                : effectiveStatus === 'trial'
                ? 'Em Teste'
                : 'Bloqueado';

            return (
              <div
                key={u.user_id}
                className="rounded-3xl app-surface p-4 space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold text-[var(--text-primary)]">
                      {u.email}
                    </p>
                    <p className="text-[11px] text-[var(--text-secondary)] truncate">
                      {u.display_name || 'Operador'} • Cadastro{' '}
                      {formatDateBR(u.created_at)}
                    </p>
                    {effectiveStatus === 'trial' && u.trial_ends_at && (
                      <p className="mt-0.5 flex items-center gap-1 text-[11px] text-sky-400">
                        <Clock className="h-3 w-3 shrink-0" />
                        Teste até {formatDateBR(u.trial_ends_at)}
                      </p>
                    )}
                    {effectiveStatus === 'active' && u.paid_at && !u.is_admin && (
                      <p className="mt-0.5 flex items-center gap-1 text-[11px] text-emerald-400">
                        <CheckCircle2 className="h-3 w-3 shrink-0" />
                        Pago em {formatDateBR(u.paid_at)}
                        {u.subscription_expires_at
                          ? ` • Expira em ${formatDateBR(u.subscription_expires_at)}`
                          : ''}
                      </p>
                    )}
                  </div>

                  <span
                    className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${badge}`}
                  >
                    {badgeLabel}
                  </span>
                </div>

                {!u.is_admin && (
                  <div className="grid grid-cols-3 gap-1.5 pt-1">
                    <button
                      type="button"
                      disabled={Boolean(busyKey)}
                      onClick={() =>
                        runAction('grant_trial', u.email, Number(trialDays) || 3)
                      }
                      className="flex items-center justify-center gap-1 rounded-xl bg-amber-500/15 border border-amber-500/30 py-2 text-[11px] font-bold text-amber-400 hover:bg-amber-500/25 transition disabled:opacity-50"
                    >
                      <Gift className="h-3 w-3" />
                      Teste {trialDays || 3}d
                    </button>

                    <button
                      type="button"
                      disabled={Boolean(busyKey)}
                      onClick={() => runAction('activate', u.email)}
                      className="flex items-center justify-center gap-1 rounded-xl bg-emerald-500/15 border border-emerald-500/30 py-2 text-[11px] font-bold text-emerald-400 hover:bg-emerald-500/25 transition disabled:opacity-50"
                    >
                      <CheckCircle2 className="h-3 w-3" />
                      Liberar
                    </button>

                    <button
                      type="button"
                      disabled={Boolean(busyKey)}
                      onClick={() => runAction('revoke', u.email)}
                      className="flex items-center justify-center gap-1 rounded-xl bg-rose-500/15 border border-rose-500/30 py-2 text-[11px] font-bold text-rose-400 hover:bg-rose-500/25 transition disabled:opacity-50"
                    >
                      <Ban className="h-3 w-3" />
                      Bloquear
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
