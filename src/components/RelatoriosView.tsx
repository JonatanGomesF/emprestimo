import React, { useEffect, useMemo, useState } from 'react';
import {
  Bell,
  Calendar,
  ChevronLeft,
  ChevronRight,
  KeyRound,
  LogOut,
  Percent,
  Save,
  Send,
  TrendingUp,
  UserCheck,
} from 'lucide-react';
import type {
  AppSettings,
  Client,
  Installment,
  Loan,
  LoanModality,
  Payment,
} from '../types/database';
import {
  MODALITY_LABELS,
  computeInstallmentCharges,
  computeLoanTotals,
  formatCurrency,
  formatMonthBR,
  getPaymentInterestShare,
  getPaymentPrincipalShare,
  getTodayISO,
  shiftMonthISO,
} from '../utils/finance';
import {
  dispatchSystemNotification,
  getNotificationPermissionState,
  requestMobileNotificationPermission,
} from '../utils/notifications';

interface RelatoriosViewProps {
  selectedMonth: string;
  onChangeMonth: (monthISO: string) => void;
  settings: AppSettings;
  clients: Client[];
  loans: Loan[];
  installments: Installment[];
  payments: Payment[];
  onSaveSettings: (patch: Partial<AppSettings>) => Promise<void>;
  onLogTestNotification: () => Promise<void>;
  userEmail?: string | null;
  onSignOut?: () => void;
  onRequireAuth?: (actionHint: string) => boolean;
}

export const RelatoriosView: React.FC<RelatoriosViewProps> = ({
  selectedMonth,
  onChangeMonth,
  settings,
  clients,
  loans,
  installments,
  payments,
  onSaveSettings,
  onLogTestNotification,
  userEmail,
  onSignOut,
  onRequireAuth,
}) => {
  const todayISO = getTodayISO();

  const [displayName, setDisplayName] = useState(settings.display_name);
  const [pixKey, setPixKey] = useState(settings.pix_key);
  const [notifyToday, setNotifyToday] = useState(settings.notify_due_today);
  const [notify3d, setNotify3d] = useState(settings.notify_due_3d);
  const [notifyLate, setNotifyLate] = useState(settings.notify_late);
  const [savingSettings, setSavingSettings] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [permState, setPermState] = useState(getNotificationPermissionState());

  useEffect(() => {
    setDisplayName(settings.display_name);
    setPixKey(settings.pix_key);
    setNotifyToday(settings.notify_due_today);
    setNotify3d(settings.notify_due_3d);
    setNotifyLate(settings.notify_late);
  }, [settings]);

  const analytics = useMemo(() => {
    const clientMap = new Map(clients.map((c) => [c.id, c]));
    const loanMap = new Map(loans.map((l) => [l.id, l]));
    const instMap = new Map(installments.map((i) => [i.id, i]));

    // Emprestado no mês selecionado
    const monthLoans = loans.filter(
      (l) =>
        l.status !== 'cancelled' &&
        (l.reference_month === selectedMonth || l.created_at.slice(0, 7) === selectedMonth)
    );
    const totalLentMonth = monthLoans.reduce(
      (acc, l) => acc + Number(l.principal_amount || 0),
      0
    );

    // Recebido no mês selecionado + lucro real (juros + multas)
    const monthPayments = payments.filter((p) => p.paid_at.slice(0, 7) === selectedMonth);
    const totalReceivedMonth = monthPayments.reduce(
      (acc, p) => acc + Number(p.final_amount || 0),
      0
    );

    let realProfitMonth = 0;
    const modalityPerf: Record<
      LoanModality,
      { lent: number; received: number; profit: number; overdue: number }
    > = {
      fixed_installments: { lent: 0, received: 0, profit: 0, overdue: 0 },
      open_credit: { lent: 0, received: 0, profit: 0, overdue: 0 },
      installment_sales: { lent: 0, received: 0, profit: 0, overdue: 0 },
    };

    for (const loan of monthLoans) {
      modalityPerf[loan.modality].lent += Number(loan.principal_amount || 0);
    }

    for (const pay of monthPayments) {
      const loan = loanMap.get(pay.loan_id);
      if (!loan) continue;
      const amount = Number(pay.final_amount || 0);
      modalityPerf[loan.modality].received += amount;

      const inst = pay.installment_id ? instMap.get(pay.installment_id) : undefined;
      const profitPart = getPaymentInterestShare(pay, loan, inst);
      realProfitMonth += profitPart;
      modalityPerf[loan.modality].profit += profitPart;
    }

    // Inadimplência (%) sobre carteira ativa/atrasada
    let portfolioTotalDue = 0;
    let portfolioOverdue = 0;
    for (const inst of installments) {
      const loan = loanMap.get(inst.loan_id);
      if (!loan || loan.status === 'cancelled') continue;
      const clientDaily = clientMap.get(loan.client_id)?.daily_late_fee || 0;
      const ch = computeInstallmentCharges(inst, loan, todayISO, clientDaily);
      if (ch.isPaid) continue;
      portfolioTotalDue += ch.totalDue;
      if (ch.isLate) {
        portfolioOverdue += ch.totalDue;
        modalityPerf[loan.modality].overdue += ch.totalDue;
      }
    }

    const defaultRate =
      portfolioTotalDue > 0 ? (portfolioOverdue / portfolioTotalDue) * 100 : 0;

    // Capital na rua atual
    let capitalOnStreet = 0;
    for (const loan of loans) {
      if (loan.status === 'cancelled') continue;
      const clientDaily = clientMap.get(loan.client_id)?.daily_late_fee || 0;
      const loanInst = installments.filter((i) => i.loan_id === loan.id);
      const loanPay = payments.filter((p) => p.loan_id === loan.id);
      const totals = computeLoanTotals(loan, loanInst, loanPay, todayISO, clientDaily);
      if (totals.effectiveStatus !== 'paid') {
        capitalOnStreet += totals.totalPrincipalRemaining;
      }
    }

    // Série de evolução dos últimos 4 meses até o mês selecionado
    const trendMonths = [-3, -2, -1, 0].map((delta) => shiftMonthISO(selectedMonth, delta));
    const trendData = trendMonths.map((m) => {
      const lent = loans
        .filter(
          (l) =>
            l.status !== 'cancelled' &&
            (l.reference_month === m || l.created_at.slice(0, 7) === m)
        )
        .reduce((acc, l) => acc + Number(l.principal_amount || 0), 0);
      const received = payments
        .filter((p) => p.paid_at.slice(0, 7) === m)
        .reduce((acc, p) => acc + Number(p.final_amount || 0), 0);

      // Cumulative capital deployed up to month m minus ONLY principal repaid up to month m (never subtract interest-only!)
      const cumLent = loans
        .filter(
          (l) =>
            l.status !== 'cancelled' &&
            l.created_at.slice(0, 7) <= m
        )
        .reduce((acc, l) => acc + Number(l.principal_amount || 0), 0);
      const cumRecv = payments
        .filter((p) => p.paid_at.slice(0, 7) <= m)
        .reduce((acc, p) => {
          const loan = loanMap.get(p.loan_id);
          const inst = p.installment_id ? instMap.get(p.installment_id) : undefined;
          return acc + getPaymentPrincipalShare(p, loan, inst);
        }, 0);

      return {
        month: m,
        label: formatMonthBR(m).slice(0, 3),
        lent,
        received,
        streetEstimate: Math.max(0, cumLent - cumRecv),
      };
    });

    return {
      totalLentMonth,
      totalReceivedMonth,
      realProfitMonth,
      defaultRate,
      portfolioOverdue,
      capitalOnStreet,
      modalityPerf,
      trendData,
      activeClients: clients.length,
    };
  }, [clients, loans, installments, payments, selectedMonth, todayISO]);

  const maxBar = Math.max(
    1,
    analytics.totalLentMonth,
    analytics.totalReceivedMonth
  );

  const maxTrend = Math.max(
    1,
    ...analytics.trendData.map((d) => Math.max(d.streetEstimate, d.received, d.lent))
  );

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (
      onRequireAuth &&
      !onRequireAuth('Cadastre-se ou entre na sua conta para salvar configurações e chave Pix.')
    ) {
      return;
    }
    setSavingSettings(true);
    setSaveMessage(null);
    try {
      await onSaveSettings({
        display_name: displayName.trim() || 'Gestor Financeiro',
        pix_key: pixKey.trim(),
        notify_due_today: notifyToday,
        notify_due_3d: notify3d,
        notify_late: notifyLate,
      });
      setSaveMessage('Configurações salvas no Supabase!');
    } catch (err) {
      setSaveMessage(
        err instanceof Error ? err.message : 'Erro ao salvar configurações.'
      );
    } finally {
      setSavingSettings(false);
    }
  };

  const handleTestPush = async () => {
    if (
      onRequireAuth &&
      !onRequireAuth('Cadastre-se ou entre na sua conta para testar notificações.')
    ) {
      return;
    }
    let p = getNotificationPermissionState();
    if (p === 'default') {
      p = await requestMobileNotificationPermission();
      setPermState(p);
    }
    const ok = await dispatchSystemNotification(
      'CredFlow • Relatório & Alertas',
      'Notificação push de teste funcionando na barra do seu dispositivo!',
      'credflow-settings-test'
    );
    await onLogTestNotification();
    setSaveMessage(
      ok
        ? 'Notificação enviada para a barra do sistema!'
        : 'Permissão nativa não concedida; registro salvo no log.'
    );
  };

  return (
    <div className="space-y-4">
      {/* Header + Seletor Mês a Mês sincronizado */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-xl font-extrabold tracking-tight text-[var(--text-primary)] truncate">
            Relatórios Avançados
          </h1>
          <p className="text-xs text-[var(--text-secondary)]">
            Performance financeira e configurações do sistema
          </p>
        </div>

        <div className="flex items-center justify-between gap-1.5 rounded-2xl app-surface px-2 py-1.5 w-full sm:w-auto">
          <button
            type="button"
            onClick={() => onChangeMonth(shiftMonthISO(selectedMonth, -1))}
            aria-label="Mês anterior"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl app-pill text-[var(--text-secondary)]"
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
              className="absolute inset-0 opacity-0 cursor-pointer"
            />
          </label>

          <button
            type="button"
            onClick={() => onChangeMonth(shiftMonthISO(selectedMonth, 1))}
            aria-label="Próximo mês"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl app-pill text-[var(--text-secondary)]"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* KPIs: Lucro Real & Inadimplência */}
      <section className="grid grid-cols-2 gap-2.5">
        <div className="rounded-3xl app-surface p-4 space-y-1 min-w-0">
          <div className="flex items-center gap-1.5 text-emerald-400">
            <TrendingUp className="h-4 w-4 shrink-0" />
            <span className="text-[11px] font-bold truncate">Lucro Real (Mês)</span>
          </div>
          <p className="text-lg font-black tabular-nums text-[var(--text-primary)] truncate">
            {formatCurrency(analytics.realProfitMonth)}
          </p>
          <p className="text-[10px] text-[var(--text-muted)] truncate">
            Juros + multas recebidos
          </p>
        </div>

        <div className="rounded-3xl app-surface p-4 space-y-1 min-w-0">
          <div className="flex items-center gap-1.5 text-rose-400">
            <Percent className="h-4 w-4 shrink-0" />
            <span className="text-[11px] font-bold truncate">Inadimplência</span>
          </div>
          <p className="text-lg font-black tabular-nums text-rose-400 truncate">
            {analytics.defaultRate.toFixed(1)}%
          </p>
          <p className="text-[10px] text-[var(--text-muted)] truncate">
            {formatCurrency(analytics.portfolioOverdue)} em atraso
          </p>
        </div>
      </section>

      {/* Comparativo Emprestado vs. Recebido no mês */}
      <section className="rounded-3xl app-surface p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-[var(--text-primary)]">
            Emprestado vs. Recebido
          </h2>
          <span className="text-[11px] text-[var(--text-muted)]">
            {formatMonthBR(selectedMonth)}
          </span>
        </div>

        <div className="space-y-3">
          <div className="space-y-1">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-[var(--text-secondary)]">
                Total Emprestado no Mês
              </span>
              <span className="font-extrabold tabular-nums text-sky-400">
                {formatCurrency(analytics.totalLentMonth)}
              </span>
            </div>
            <div className="h-3 w-full overflow-hidden rounded-full bg-slate-700/30">
              <div
                className="h-full rounded-full bg-gradient-to-r from-sky-500 to-indigo-500 transition-all duration-300"
                style={{
                  width: `${Math.max(
                    analytics.totalLentMonth > 0 ? 6 : 0,
                    Math.round((analytics.totalLentMonth / maxBar) * 100)
                  )}%`,
                }}
              />
            </div>
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-[var(--text-secondary)]">
                Total Recebido no Mês
              </span>
              <span className="font-extrabold tabular-nums text-emerald-400">
                {formatCurrency(analytics.totalReceivedMonth)}
              </span>
            </div>
            <div className="h-3 w-full overflow-hidden rounded-full bg-slate-700/30">
              <div
                className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-400 transition-all duration-300"
                style={{
                  width: `${Math.max(
                    analytics.totalReceivedMonth > 0 ? 6 : 0,
                    Math.round((analytics.totalReceivedMonth / maxBar) * 100)
                  )}%`,
                }}
              />
            </div>
          </div>
        </div>
      </section>

      {/* Evolução do Capital na Rua (Últimos 4 meses) */}
      <section className="rounded-3xl app-surface p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-[var(--text-primary)]">
              Evolução do Capital na Rua
            </h2>
            <p className="text-[11px] text-[var(--text-muted)]">
              Saldo ativo atual: {formatCurrency(analytics.capitalOnStreet)}
            </p>
          </div>
          <span className="rounded-full app-pill px-2.5 py-0.5 text-[10px] font-bold text-sky-400">
            4 meses
          </span>
        </div>

        <div className="grid grid-cols-4 gap-2 items-end h-32 pt-2">
          {analytics.trendData.map((pt) => {
            const hStreet = Math.max(8, Math.round((pt.streetEstimate / maxTrend) * 100));
            const hRecv = Math.max(4, Math.round((pt.received / maxTrend) * 100));
            return (
              <div key={pt.month} className="flex flex-col items-center gap-1.5 h-full justify-end min-w-0">
                <div className="flex w-full items-end justify-center gap-1 h-20">
                  <div
                    title={`Capital na rua: ${formatCurrency(pt.streetEstimate)}`}
                    className="w-3 rounded-t-md bg-sky-500/80 transition-all"
                    style={{ height: `${hStreet}%` }}
                  />
                  <div
                    title={`Recebido: ${formatCurrency(pt.received)}`}
                    className="w-3 rounded-t-md bg-emerald-400/80 transition-all"
                    style={{ height: `${hRecv}%` }}
                  />
                </div>
                <span className="text-[10px] font-bold uppercase text-[var(--text-secondary)]">
                  {pt.label}
                </span>
              </div>
            );
          })}
        </div>

        <div className="flex items-center justify-center gap-4 text-[11px] text-[var(--text-secondary)]">
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-xs bg-sky-500/80" />
            Capital na rua
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-xs bg-emerald-400/80" />
            Recebido no mês
          </span>
        </div>
      </section>

      {/* Desempenho por Modalidade */}
      <section className="rounded-3xl app-surface p-4 space-y-3">
        <h2 className="text-sm font-bold text-[var(--text-primary)]">
          Desempenho por Modalidade
        </h2>

        <div className="space-y-2.5">
          {(['fixed_installments', 'open_credit', 'installment_sales'] as LoanModality[]).map(
            (mod) => {
              const row = analytics.modalityPerf[mod];
              return (
                <div key={mod} className="rounded-2xl app-elevated p-3 space-y-2">
                  <p className="text-xs font-bold text-[var(--text-primary)]">
                    {MODALITY_LABELS[mod]}
                  </p>
                  <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
                    <div className="min-w-0">
                      <p className="text-[10px] text-[var(--text-muted)]">Emprestado</p>
                      <p className="font-bold tabular-nums text-[var(--text-primary)] truncate">
                        {formatCurrency(row.lent)}
                      </p>
                    </div>
                    <div className="min-w-0">
                      <p className="text-[10px] text-[var(--text-muted)]">Recebido</p>
                      <p className="font-bold tabular-nums text-emerald-400 truncate">
                        {formatCurrency(row.received)}
                      </p>
                    </div>
                    <div className="min-w-0">
                      <p className="text-[10px] text-[var(--text-muted)]">Lucro Real</p>
                      <p className="font-bold tabular-nums text-sky-400 truncate">
                        {formatCurrency(row.profit)}
                      </p>
                    </div>
                    <div className="min-w-0">
                      <p className="text-[10px] text-[var(--text-muted)]">Atraso Atual</p>
                      <p className="font-bold tabular-nums text-rose-400 truncate">
                        {formatCurrency(row.overdue)}
                      </p>
                    </div>
                  </div>
                </div>
              );
            }
          )}
        </div>
      </section>

      {/* Área de Configurações (Chave Pix + Notificações no Supabase) */}
      <section className="rounded-3xl app-surface p-4 space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-sky-500/15 text-sky-400">
              <KeyRound className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-[var(--text-primary)]">
                Configurações da Operação
              </h2>
              <p className="text-[11px] text-[var(--text-muted)]">
                Sincronizado na tabela settings do Supabase
              </p>
            </div>
          </div>
          <span className="flex items-center gap-1 text-[11px] text-[var(--text-secondary)]">
            <UserCheck className="h-3.5 w-3.5 text-emerald-400" />
            {analytics.activeClients} clientes
          </span>
        </div>

        <form onSubmit={handleSaveSettings} className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
              Nome do Operador / Saudação
            </label>
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] focus:border-sky-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
              Chave Pix Padrão para Cobranças
            </label>
            <input
              type="text"
              value={pixKey}
              onChange={(e) => setPixKey(e.target.value)}
              placeholder="CPF, CNPJ, E-mail, Celular ou Chave Aleatória"
              className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] focus:border-sky-500 focus:outline-none"
            />
          </div>

          {/* Toggles de Notificações */}
          <div className="rounded-2xl app-elevated p-3 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-xs font-bold text-[var(--text-primary)]">
                <Bell className="h-3.5 w-3.5 text-sky-400" />
                Alertas Automáticos
              </span>
              <span className="text-[10px] text-[var(--text-muted)]">
                Push: {permState === 'granted' ? 'Ativo' : permState}
              </span>
            </div>

            <label className="flex items-center justify-between text-xs text-[var(--text-secondary)] cursor-pointer">
              <span>Contratos que vencem hoje</span>
              <input
                type="checkbox"
                checked={notifyToday}
                onChange={(e) => setNotifyToday(e.target.checked)}
                className="h-4 w-4 accent-sky-500"
              />
            </label>

            <label className="flex items-center justify-between text-xs text-[var(--text-secondary)] cursor-pointer">
              <span>Contratos que vencem em até 3 dias</span>
              <input
                type="checkbox"
                checked={notify3d}
                onChange={(e) => setNotify3d(e.target.checked)}
                className="h-4 w-4 accent-sky-500"
              />
            </label>

            <label className="flex items-center justify-between text-xs text-[var(--text-secondary)] cursor-pointer">
              <span>Parcelas em atraso</span>
              <input
                type="checkbox"
                checked={notifyLate}
                onChange={(e) => setNotifyLate(e.target.checked)}
                className="h-4 w-4 accent-sky-500"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <button
              type="submit"
              disabled={savingSettings}
              className="flex items-center justify-center gap-1.5 rounded-2xl bg-sky-500 py-2.5 text-xs font-bold text-white hover:bg-sky-600 transition disabled:opacity-60"
            >
              <Save className="h-4 w-4" />
              {savingSettings ? 'Salvando...' : 'Salvar Configurações'}
            </button>

            <button
              type="button"
              onClick={handleTestPush}
              className="flex items-center justify-center gap-1.5 rounded-2xl border border-sky-500/30 bg-sky-500/10 py-2.5 text-xs font-bold text-sky-400 hover:bg-sky-500/20 transition"
            >
              <Send className="h-4 w-4" />
              Testar Notificação
            </button>
          </div>

          {saveMessage && (
            <p className="rounded-xl bg-emerald-500/10 border border-emerald-500/25 px-3 py-2 text-xs text-emerald-400">
              {saveMessage}
            </p>
          )}
        </form>

        {onSignOut && (
          <div className="border-t border-[var(--border-subtle)] pt-3 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                Sessão Ativa
              </p>
              <p className="truncate text-xs font-semibold text-[var(--text-primary)]">
                {userEmail || 'Usuário autenticado'}
              </p>
            </div>
            <button
              type="button"
              onClick={onSignOut}
              className="flex shrink-0 items-center gap-1.5 rounded-2xl bg-rose-500/15 border border-rose-500/30 px-3.5 py-2 text-xs font-bold text-rose-400 hover:bg-rose-500/25 transition"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sair da Conta
            </button>
          </div>
        )}
      </section>
    </div>
  );
};
