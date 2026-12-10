import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { Loader2, RefreshCw } from 'lucide-react';
import { AdminView } from './components/AdminView';
import { AuthEmailScreen } from './components/AuthEmailScreen';
import { ClientesView } from './components/ClientesView';
import { CobrancasView } from './components/CobrancasView';
import { ContratosView } from './components/ContratosView';
import { BottomNavBar, TopNavbar, type AppTab } from './components/NavbarAndNav';
import { NewLoanModal } from './components/NewLoanModal';
import { NotificationsModal } from './components/NotificationsModal';
import { PainelView } from './components/PainelView';
import { PaywallPixScreen } from './components/PaywallPixScreen';
import { QuickSearchModal } from './components/QuickSearchModal';
import { RelatoriosView } from './components/RelatoriosView';
import { SetupBanner } from './components/SetupBanner';
import { SubscriptionCountdownBanner } from './components/SubscriptionCountdownBanner';
import { TrialCountdownBanner } from './components/TrialCountdownBanner';
import {
  WhatsAppChargeModal,
  type ChargeTarget,
} from './components/WhatsAppChargeModal';
import { isSupabaseConfigured, supabase } from './lib/supabase';
import {
  type WorkspaceSnapshot,
  createLoanInDb,
  deleteClientInDb,
  fetchWorkspaceSnapshot,
  getGuestPreviewSnapshot,
  logNotificationInDb,
  recordLoanPaymentInDb,
  saveThemePreference,
  seedDatabaseWithPortugueseDemo,
  updateInstallmentInDb,
  updateLoanInDb,
  updateSettingsInDb,
  upsertClientInDb,
} from './services/dataService';
import {
  type AccessEvaluation,
  fetchUserAccessStatus,
} from './services/subscriptionService';
import type {
  AppSettings,
  Installment,
  Loan,
  LoanModality,
  PaymentMethod,
  PaymentType,
  ReceiptData,
  ThemeMode,
} from './types/database';
import { getCurrentMonthISO } from './utils/finance';
import {
  buildActiveAlerts,
  registerServiceWorker,
} from './utils/notifications';

export function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [authChecking, setAuthChecking] = useState(isSupabaseConfigured);
  const [passwordRecoveryMode, setPasswordRecoveryMode] = useState(() =>
    typeof window !== 'undefined' && window.location.hash.includes('type=recovery')
  );

  const [accessEval, setAccessEval] = useState<AccessEvaluation | null>(null);
  const [accessChecking, setAccessChecking] = useState(false);
  const [accessError, setAccessError] = useState<string | null>(null);
  const [openPaywallVoluntarily, setOpenPaywallVoluntarily] = useState(false);
  const [authGateOpen, setAuthGateOpen] = useState(false);
  const [authActionHint, setAuthActionHint] = useState<string | null>(null);

  const [guestSnapshot, setGuestSnapshot] = useState<WorkspaceSnapshot>(() =>
    getGuestPreviewSnapshot()
  );
  const [snapshot, setSnapshot] = useState<WorkspaceSnapshot | null>(null);
  const [loading, setLoading] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [dbError, setDbError] = useState<string | null>(null);
  const [localPreviewActive, setLocalPreviewActive] = useState(!isSupabaseConfigured);

  const [activeTab, setActiveTab] = useState<AppTab>('painel');
  const [selectedMonth, setSelectedMonth] = useState<string>(getCurrentMonthISO());
  const [modalityFilter, setModalityFilter] = useState<LoanModality | 'all'>('all');

  const [selectedClientId, setSelectedClientId] = useState<string | null>(null);
  const [selectedLoanId, setSelectedLoanId] = useState<string | null>(null);
  const [newLoanOpen, setNewLoanOpen] = useState(false);
  const [newLoanClientId, setNewLoanClientId] = useState<string | null>(null);

  const [searchOpen, setSearchOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [chargeTarget, setChargeTarget] = useState<ChargeTarget | null>(null);
  const [toast, setToast] = useState<{ text: string; isError?: boolean } | null>(null);

  const showToast = useCallback((text: string, isError = false) => {
    setToast({ text, isError });
    window.setTimeout(() => {
      setToast((curr) => (curr?.text === text ? null : curr));
    }, 3500);
  }, []);

  useEffect(() => {
    registerServiceWorker();
  }, []);

  // Listen to Supabase auth session & password recovery events
  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      setAuthChecking(false);
      return;
    }

    let mounted = true;
    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!mounted) return;
        setSession(data.session ?? null);
        setAuthChecking(false);
      })
      .catch(() => {
        if (!mounted) return;
        setAuthChecking(false);
      });

    const { data: sub } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (event === 'PASSWORD_RECOVERY') {
        setPasswordRecoveryMode(true);
      }
      setSession(nextSession);
      if (!nextSession) {
        setSnapshot(null);
        setAccessEval(null);
        setOpenPaywallVoluntarily(false);
      }
    });

    return () => {
      mounted = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  const verifyAccess = useCallback(async () => {
    if (!isSupabaseConfigured || localPreviewActive || !session) {
      return;
    }
    setAccessChecking(true);
    setAccessError(null);
    try {
      const evaluation = await fetchUserAccessStatus(
        session.user.id,
        session.user.email
      );
      setAccessEval(evaluation);
    } catch (err) {
      setAccessError(
        err instanceof Error ? err.message : 'Erro ao verificar assinatura.'
      );
    } finally {
      setAccessChecking(false);
    }
  }, [localPreviewActive, session]);

  useEffect(() => {
    verifyAccess();
  }, [verifyAccess]);

  const useLocalMode = !isSupabaseConfigured || localPreviewActive;
  const isGuest = isSupabaseConfigured && !localPreviewActive && !session;
  const viewSnapshot = isGuest ? guestSnapshot : snapshot;

  const requireAuth = useCallback(
    (actionHint?: string): boolean => {
      if (!isGuest) return true;
      setAuthActionHint(actionHint || null);
      setAuthGateOpen(true);
      return false;
    },
    [isGuest]
  );

  const loadData = useCallback(
    async (silent = false) => {
      if (isSupabaseConfigured && !localPreviewActive) {
        if (!session || !accessEval?.hasAccess) {
          return;
        }
      }

      if (!silent) setLoading(true);
      else setSyncing(true);
      setDbError(null);

      try {
        const data = await fetchWorkspaceSnapshot(localPreviewActive);
        setSnapshot(data);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Erro ao carregar dados.';
        setDbError(msg);
      } finally {
        setLoading(false);
        setSyncing(false);
      }
    },
    [localPreviewActive, session, accessEval?.hasAccess]
  );

  useEffect(() => {
    loadData(false);
  }, [loadData]);

  // Apply theme to document & meta theme-color
  const currentTheme: ThemeMode = viewSnapshot?.settings.theme || 'dark';
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', currentTheme);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute('content', currentTheme === 'dark' ? '#080d1a' : '#f3f6fb');
    }
  }, [currentTheme]);

  const activeAlerts = useMemo(() => {
    if (!viewSnapshot) return [];
    const all = buildActiveAlerts(
      viewSnapshot.clients,
      viewSnapshot.loans,
      viewSnapshot.installments
    );
    return all.filter((al) => {
      if (al.kind === 'late' && !viewSnapshot.settings.notify_late) return false;
      if (al.kind === 'due_today' && !viewSnapshot.settings.notify_due_today) return false;
      if (al.kind === 'due_3d' && !viewSnapshot.settings.notify_due_3d) return false;
      return true;
    });
  }, [viewSnapshot]);

  const lateAlertsCount = useMemo(
    () => activeAlerts.filter((a) => a.kind === 'late').length,
    [activeAlerts]
  );

  const userEmail = session?.user?.email || null;

  const handleSignOut = async () => {
    if (supabase) {
      await supabase.auth.signOut();
    }
    setPasswordRecoveryMode(false);
    setAuthGateOpen(false);
    setAuthActionHint(null);
    setSnapshot(null);
    setAccessEval(null);
    setOpenPaywallVoluntarily(false);
    setSelectedClientId(null);
    setSelectedLoanId(null);
    setActiveTab('painel');
  };

  const handleToggleTheme = async () => {
    if (isGuest) {
      const nextTheme: ThemeMode = currentTheme === 'dark' ? 'light' : 'dark';
      setGuestSnapshot((prev) => ({
        ...prev,
        settings: { ...prev.settings, theme: nextTheme },
      }));
      return;
    }
    if (!snapshot) return;
    const nextTheme: ThemeMode = currentTheme === 'dark' ? 'light' : 'dark';
    setSnapshot((prev) =>
      prev
        ? { ...prev, settings: { ...prev.settings, theme: nextTheme } }
        : prev
    );
    try {
      await saveThemePreference(nextTheme, useLocalMode);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Erro ao salvar tema.',
        true
      );
    }
  };

  const handleSeedDemo = async () => {
    setSeeding(true);
    try {
      await seedDatabaseWithPortugueseDemo(useLocalMode);
      await loadData(true);
      showToast('Dados de demonstração carregados na sua conta!');
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Erro ao popular dados iniciais.',
        true
      );
    } finally {
      setSeeding(false);
    }
  };

  const handleSaveClient = async (payload: {
    id?: string;
    name: string;
    whatsapp: string;
    credit_limit: number;
    daily_late_fee: number;
    notes: string;
    applyDailyToActiveLoans?: boolean;
  }) => {
    await upsertClientInDb(payload, useLocalMode);
    await loadData(true);
    showToast(payload.id ? 'Cliente atualizado!' : 'Cliente cadastrado!');
  };

  const handleDeleteClient = async (clientId: string) => {
    await deleteClientInDb(clientId, useLocalMode);
    await loadData(true);
    showToast('Cliente excluído.');
  };

  const handleCreateLoan = async (payload: {
    client_id: string;
    modality: LoanModality;
    title: string;
    principal_amount: number;
    interest_rate: number;
    daily_late_fee: number;
    installments_count: number;
    first_due_date: string;
    installment_due_dates: string[];
  }) => {
    await createLoanInDb(payload, useLocalMode);
    await loadData(true);
    showToast('Contrato criado com sucesso!');
  };

  const handleUpdateLoan = async (payload: {
    loan: Loan;
    title: string;
    modality: LoanModality;
    principal_amount: number;
    interest_rate: number;
    daily_late_fee: number;
  }) => {
    if (!snapshot) throw new Error('Dados não carregados.');
    const client = snapshot.clients.find((c) => c.id === payload.loan.client_id);
    const loanInstallments = snapshot.installments.filter(
      (i) => i.loan_id === payload.loan.id
    );
    const clientAllLoans = snapshot.loans.filter(
      (l) => l.client_id === payload.loan.client_id
    );
    const clientLoanIds = new Set(clientAllLoans.map((l) => l.id));
    const clientAllInstallments = snapshot.installments.filter((i) =>
      clientLoanIds.has(i.loan_id)
    );

    await updateLoanInDb({
      ...payload,
      loanInstallments,
      clientAllLoans,
      clientAllInstallments,
      clientDailyLateFee: Number(client?.daily_late_fee || 0),
      useLocalMode,
    });
    await loadData(true);
    showToast('Contrato atualizado com sucesso!');
  };

  const handleUpdateInstallment = async (payload: {
    installment: Installment;
    loan: Loan;
    principal_amount: number;
    interest_amount: number;
    late_fee_amount: number;
    due_date: string;
  }) => {
    if (!snapshot) throw new Error('Dados não carregados.');
    const client = snapshot.clients.find((c) => c.id === payload.loan.client_id);
    const loanInstallments = snapshot.installments.filter(
      (i) => i.loan_id === payload.loan.id
    );
    const clientAllLoans = snapshot.loans.filter(
      (l) => l.client_id === payload.loan.client_id
    );
    const clientLoanIds = new Set(clientAllLoans.map((l) => l.id));
    const clientAllInstallments = snapshot.installments.filter((i) =>
      clientLoanIds.has(i.loan_id)
    );

    await updateInstallmentInDb({
      ...payload,
      loanInstallments,
      clientAllLoans,
      clientAllInstallments,
      clientDailyLateFee: Number(client?.daily_late_fee || 0),
      useLocalMode,
    });
    await loadData(true);
    showToast('Parcela atualizada com sucesso!');
  };

  const handleConfirmPayment = async (params: {
    loanId: string;
    targetInstallmentId: string | null;
    paymentType: PaymentType;
    paymentMethod: PaymentMethod;
    paidDate: string;
    partialAmount: number | null;
    waiveFees: boolean;
    notes: string;
  }): Promise<ReceiptData> => {
    if (!snapshot) throw new Error('Dados não carregados.');
    const loan = snapshot.loans.find((l) => l.id === params.loanId);
    if (!loan) throw new Error('Contrato não encontrado.');
    const client = snapshot.clients.find((c) => c.id === loan.client_id);
    if (!client) throw new Error('Cliente não encontrado.');

    const loanInstallments = snapshot.installments.filter((i) => i.loan_id === loan.id);
    const clientAllLoans = snapshot.loans.filter((l) => l.client_id === client.id);
    const clientLoanIds = new Set(clientAllLoans.map((l) => l.id));
    const clientAllInstallments = snapshot.installments.filter((i) =>
      clientLoanIds.has(i.loan_id)
    );

    const receipt = await recordLoanPaymentInDb({
      loan,
      client,
      loanInstallments,
      clientAllLoans,
      clientAllInstallments,
      targetInstallmentId: params.targetInstallmentId,
      paymentType: params.paymentType,
      paymentMethod: params.paymentMethod,
      paidDate: params.paidDate,
      partialAmount: params.partialAmount,
      waiveFees: params.waiveFees,
      notes: params.notes,
      useLocalMode,
    });

    await loadData(true);
    showToast('Pagamento confirmado e registrado!');
    return receipt;
  };

  const handleSaveSettings = async (patch: Partial<AppSettings>) => {
    await updateSettingsInDb(patch, useLocalMode);
    await loadData(true);
    showToast('Configurações salvas!');
  };

  const handleLogNotification = async (entry: {
    client_id: string | null;
    loan_id: string | null;
    installment_id: string | null;
    channel: 'push' | 'whatsapp' | 'system';
    title: string;
    message: string;
    status: string;
  }) => {
    try {
      await logNotificationInDb(entry, useLocalMode);
      await loadData(true);
    } catch {
      // non-blocking log error
    }
  };

  if (authChecking) {
    return (
      <div className="min-h-[100dvh] flex flex-col items-center justify-center gap-3 text-[var(--text-secondary)]">
        <Loader2 className="h-8 w-8 animate-spin text-sky-400" />
        <p className="text-xs font-semibold">Verificando sessão...</p>
      </div>
    );
  }

  if (isSupabaseConfigured && !localPreviewActive && passwordRecoveryMode) {
    return (
      <AuthEmailScreen
        initialMode="update_password"
        onAuthenticated={() => {
          setPasswordRecoveryMode(false);
          verifyAccess();
        }}
        onPasswordUpdated={() => {
          setPasswordRecoveryMode(false);
          if (window.location.hash) {
            window.history.replaceState(null, '', window.location.pathname);
          }
          showToast('Senha atualizada com sucesso!');
          verifyAccess();
        }}
      />
    );
  }

  if (isSupabaseConfigured && !localPreviewActive && !session && authGateOpen) {
    return (
      <AuthEmailScreen
        initialMode="choice"
        actionHint={authActionHint}
        onAuthenticated={() => {
          setAuthGateOpen(false);
          setAuthActionHint(null);
          verifyAccess();
        }}
        onBackToBrowse={() => {
          setAuthGateOpen(false);
          setAuthActionHint(null);
        }}
      />
    );
  }

  if (isSupabaseConfigured && !localPreviewActive && session && accessChecking && !accessEval) {
    return (
      <div className="min-h-[100dvh] flex flex-col items-center justify-center gap-3 text-[var(--text-secondary)]">
        <Loader2 className="h-8 w-8 animate-spin text-sky-400" />
        <p className="text-xs font-semibold">Verificando licença e período de teste...</p>
      </div>
    );
  }

  if (isSupabaseConfigured && !localPreviewActive && session && accessError && !accessEval) {
    return (
      <div className="min-h-[100dvh] flex items-center justify-center px-4">
        <div className="w-full max-w-sm rounded-3xl app-surface p-5 text-center space-y-3">
          <p className="text-sm font-bold text-[var(--text-primary)]">
            Erro ao verificar assinatura
          </p>
          <p className="text-xs text-[var(--text-secondary)]">{accessError}</p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={handleSignOut}
              className="flex-1 rounded-2xl app-pill py-2.5 text-xs font-bold text-[var(--text-secondary)]"
            >
              Sair
            </button>
            <button
              type="button"
              onClick={verifyAccess}
              className="flex-1 rounded-2xl bg-sky-500 py-2.5 text-xs font-bold text-white"
            >
              Tentar Novamente
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Paywall Gate: Block access if trial expired or existing unpaid user (Admin bypasses)
  if (
    isSupabaseConfigured &&
    !localPreviewActive &&
    session &&
    accessEval &&
    (!accessEval.hasAccess || openPaywallVoluntarily)
  ) {
    return (
      <PaywallPixScreen
        accessToken={session.access_token}
        userEmail={session.user.email || ''}
        subscription={accessEval.subscription}
        canReturnToTrial={accessEval.hasAccess && openPaywallVoluntarily}
        onReturnToTrial={() => setOpenPaywallVoluntarily(false)}
        onPaymentConfirmed={async () => {
          setOpenPaywallVoluntarily(false);
          await verifyAccess();
          showToast('Pagamento Pix confirmado! Acesso completo liberado.');
        }}
        onSignOut={handleSignOut}
      />
    );
  }

  return (
    <div className="min-h-[100dvh] w-full max-w-full overflow-x-hidden flex flex-col">
      <TopNavbar
        theme={currentTheme}
        onToggleTheme={handleToggleTheme}
        onOpenSearch={() => setSearchOpen(true)}
        onOpenNotifications={() => setNotificationsOpen(true)}
        alertCount={activeAlerts.length}
        dataSource={viewSnapshot?.source || (useLocalMode ? 'local_preview' : 'supabase')}
        syncing={syncing}
        userEmail={userEmail}
        onSignOut={session ? handleSignOut : undefined}
        onOpenAuth={
          isGuest
            ? () => {
                setAuthActionHint(null);
                setAuthGateOpen(true);
              }
            : undefined
        }
      />

      <main className="mx-auto w-full max-w-2xl flex-1 px-3 pt-4 pb-24 sm:px-4 space-y-4">
        {isGuest && (
          <div className="rounded-2xl bg-sky-500/10 border border-sky-500/25 px-3.5 py-2.5 flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-[var(--text-secondary)] truncate">
              Modo navegação livre — explore as telas
            </p>
            <button
              type="button"
              onClick={() => {
                setAuthActionHint(null);
                setAuthGateOpen(true);
              }}
              className="shrink-0 rounded-xl bg-sky-500 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-sky-600 transition"
            >
              Cadastrar / Entrar
            </button>
          </div>
        )}
        {/* Live Trial Countdown Banner (only for non-admin users in trial granted by Admin) */}
        {accessEval &&
          !accessEval.isAdmin &&
          accessEval.status === 'trial' &&
          accessEval.subscription?.trial_ends_at && (
            <TrialCountdownBanner
              trialEndsAt={accessEval.subscription.trial_ends_at}
              onPayWithPix={() => setOpenPaywallVoluntarily(true)}
              onExpired={verifyAccess}
            />
          )}

        {/* Live 30-day Subscription Countdown Banner (for paid non-admin users) */}
        {accessEval &&
          !accessEval.isAdmin &&
          accessEval.status === 'active' &&
          accessEval.subscription?.subscription_expires_at && (
            <SubscriptionCountdownBanner
              expiresAt={accessEval.subscription.subscription_expires_at}
              onExpired={verifyAccess}
            />
          )}

        {!isSupabaseConfigured && (
          <SetupBanner
            mode="missing_env"
            onSeedDemo={handleSeedDemo}
            onEnableLocalPreview={
              !localPreviewActive ? () => setLocalPreviewActive(true) : undefined
            }
            seeding={seeding}
          />
        )}

        {isSupabaseConfigured && dbError && (
          <SetupBanner
            mode="db_error"
            errorMessage={dbError}
            onSeedDemo={handleSeedDemo}
            onEnableLocalPreview={() => setLocalPreviewActive(true)}
            seeding={seeding}
          />
        )}

        {!isGuest && loading ? (
          <div className="flex flex-col items-center justify-center py-20 gap-3 text-[var(--text-secondary)]">
            <Loader2 className="h-8 w-8 animate-spin text-sky-400" />
            <p className="text-xs font-semibold">Sincronizando dados da sua sessão...</p>
          </div>
        ) : viewSnapshot ? (
          <>
            {activeTab === 'painel' && (
              <PainelView
                operatorName={viewSnapshot.settings.display_name}
                selectedMonth={selectedMonth}
                onChangeMonth={setSelectedMonth}
                clients={viewSnapshot.clients}
                loans={viewSnapshot.loans}
                installments={viewSnapshot.installments}
                payments={viewSnapshot.payments}
                onNavigateTab={(tab, mod) => {
                  if (mod) setModalityFilter(mod);
                  setActiveTab(tab);
                }}
              />
            )}

            {activeTab === 'clientes' && (
              <ClientesView
                clients={viewSnapshot.clients}
                loans={viewSnapshot.loans}
                installments={viewSnapshot.installments}
                payments={viewSnapshot.payments}
                selectedClientId={selectedClientId}
                onSelectClientId={setSelectedClientId}
                onSaveClient={handleSaveClient}
                onDeleteClient={handleDeleteClient}
                onOpenLoan={(loanId) => {
                  setSelectedLoanId(loanId);
                  setActiveTab('contratos');
                }}
                onCreateLoanForClient={(clientId) => {
                  if (!requireAuth('Cadastre-se ou entre na sua conta para criar um empréstimo.')) {
                    return;
                  }
                  setNewLoanClientId(clientId);
                  setNewLoanOpen(true);
                }}
                onUpdateLoan={handleUpdateLoan}
                onUpdateInstallment={handleUpdateInstallment}
                onRequireAuth={requireAuth}
              />
            )}

            {activeTab === 'contratos' && (
              <ContratosView
                clients={viewSnapshot.clients}
                loans={viewSnapshot.loans}
                installments={viewSnapshot.installments}
                payments={viewSnapshot.payments}
                modalityFilter={modalityFilter}
                onChangeModalityFilter={setModalityFilter}
                selectedLoanId={selectedLoanId}
                onSelectLoanId={setSelectedLoanId}
                onOpenNewLoan={() => {
                  if (!requireAuth('Cadastre-se ou entre na sua conta para criar um contrato.')) {
                    return;
                  }
                  setNewLoanClientId(null);
                  setNewLoanOpen(true);
                }}
                onOpenClientDetail={(clientId) => {
                  setSelectedClientId(clientId);
                  setActiveTab('clientes');
                }}
                onConfirmPayment={handleConfirmPayment}
                onUpdateLoan={handleUpdateLoan}
                onUpdateInstallment={handleUpdateInstallment}
                onRequireAuth={requireAuth}
              />
            )}

            {activeTab === 'cobrancas' && (
              <CobrancasView
                clients={viewSnapshot.clients}
                loans={viewSnapshot.loans}
                installments={viewSnapshot.installments}
                payments={viewSnapshot.payments}
                onCharge={(target) => {
                  if (
                    !requireAuth(
                      'Cadastre-se ou entre na sua conta para enviar cobranças via WhatsApp.'
                    )
                  ) {
                    return;
                  }
                  setChargeTarget(target);
                }}
                onOpenLoan={(loanId) => {
                  setSelectedLoanId(loanId);
                  setActiveTab('contratos');
                }}
              />
            )}

            {activeTab === 'relatorios' && (
              <RelatoriosView
                selectedMonth={selectedMonth}
                onChangeMonth={setSelectedMonth}
                settings={viewSnapshot.settings}
                clients={viewSnapshot.clients}
                loans={viewSnapshot.loans}
                installments={viewSnapshot.installments}
                payments={viewSnapshot.payments}
                onSaveSettings={handleSaveSettings}
                onLogTestNotification={() =>
                  handleLogNotification({
                    client_id: null,
                    loan_id: null,
                    installment_id: null,
                    channel: 'push',
                    title: 'Teste de Notificação Push',
                    message: 'Notificação disparada pela aba Relatórios & Configurações.',
                    status: 'sent',
                  })
                }
                userEmail={userEmail}
                onSignOut={session ? handleSignOut : undefined}
                onRequireAuth={requireAuth}
              />
            )}

            {activeTab === 'admin' && accessEval?.isAdmin && session && (
              <AdminView accessToken={session.access_token} />
            )}
          </>
        ) : (
          <div className="rounded-3xl app-surface p-6 text-center space-y-3">
            <p className="text-sm font-semibold text-[var(--text-primary)]">
              Não foi possível carregar os dados.
            </p>
            <button
              type="button"
              onClick={() => loadData(false)}
              className="inline-flex items-center gap-1.5 rounded-2xl bg-sky-500 px-4 py-2 text-xs font-bold text-white"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Tentar Novamente
            </button>
          </div>
        )}
      </main>

      <BottomNavBar
        activeTab={activeTab}
        onChangeTab={setActiveTab}
        lateCollectionsCount={lateAlertsCount}
        isAdmin={Boolean(accessEval?.isAdmin)}
      />

      {viewSnapshot && (
        <>
          <QuickSearchModal
            open={searchOpen}
            onClose={() => setSearchOpen(false)}
            clients={viewSnapshot.clients}
            loans={viewSnapshot.loans}
            installments={viewSnapshot.installments}
            onSelectClient={(clientId) => {
              setSelectedClientId(clientId);
              setActiveTab('clientes');
            }}
            onSelectLoan={(loanId) => {
              setSelectedLoanId(loanId);
              setActiveTab('contratos');
            }}
          />

          <NotificationsModal
            open={notificationsOpen}
            onClose={() => setNotificationsOpen(false)}
            alerts={activeAlerts}
            logs={viewSnapshot.notifications}
            onLogNotification={handleLogNotification}
            onOpenLoan={(loanId) => {
              setSelectedLoanId(loanId);
              setActiveTab('contratos');
            }}
            onChargeAlert={(al) => {
              if (
                !requireAuth(
                  'Cadastre-se ou entre na sua conta para enviar cobranças via WhatsApp.'
                )
              ) {
                return;
              }
              setChargeTarget({
                client: al.client,
                loan: al.loan,
                installment: al.installment,
              });
            }}
            onRequireAuth={requireAuth}
          />

          <NewLoanModal
            open={newLoanOpen}
            onClose={() => setNewLoanOpen(false)}
            clients={viewSnapshot.clients}
            preselectedClientId={newLoanClientId}
            onCreateLoan={handleCreateLoan}
          />

          <WhatsAppChargeModal
            open={Boolean(chargeTarget)}
            onClose={() => setChargeTarget(null)}
            target={chargeTarget}
            defaultPixKey={viewSnapshot.settings.pix_key}
            onLogWhatsApp={async (entry) => {
              await handleLogNotification({
                ...entry,
                channel: 'whatsapp',
                status: 'sent',
              });
            }}
          />
        </>
      )}

      {toast && (
        <div className="fixed bottom-20 left-1/2 z-50 w-[calc(100%-2rem)] max-w-sm -translate-x-1/2 pointer-events-none">
          <div
            className={`rounded-2xl px-4 py-2.5 text-center text-xs font-bold text-white shadow-xl ${
              toast.isError ? 'bg-rose-500' : 'bg-emerald-500'
            }`}
          >
            {toast.text}
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
