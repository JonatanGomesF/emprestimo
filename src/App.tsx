import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { Clock, Loader2, RefreshCw, Sparkles } from 'lucide-react';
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
  logNotificationInDb,
  recordLoanPaymentInDb,
  saveThemePreference,
  seedDatabaseWithPortugueseDemo,
  updateSettingsInDb,
  upsertClientInDb,
} from './services/dataService';
import {
  type AccessEvaluation,
  fetchUserAccessStatus,
} from './services/subscriptionService';
import type {
  AppSettings,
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
  const currentTheme: ThemeMode = snapshot?.settings.theme || 'dark';
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', currentTheme);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute('content', currentTheme === 'dark' ? '#080d1a' : '#f3f6fb');
    }
  }, [currentTheme]);

  const activeAlerts = useMemo(() => {
    if (!snapshot) return [];
    const all = buildActiveAlerts(
      snapshot.clients,
      snapshot.loans,
      snapshot.installments
    );
    return all.filter((al) => {
      if (al.kind === 'late' && !snapshot.settings.notify_late) return false;
      if (al.kind === 'due_today' && !snapshot.settings.notify_due_today) return false;
      if (al.kind === 'due_3d' && !snapshot.settings.notify_due_3d) return false;
      return true;
    });
  }, [snapshot]);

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
    setSnapshot(null);
    setAccessEval(null);
    setOpenPaywallVoluntarily(false);
    setSelectedClientId(null);
    setSelectedLoanId(null);
    setActiveTab('painel');
  };

  const handleToggleTheme = async () => {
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
    notes: string;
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
    installments_count: number;
    first_due_date: string;
    installment_due_dates: string[];
  }) => {
    await createLoanInDb(payload, useLocalMode);
    await loadData(true);
    showToast('Contrato criado com sucesso!');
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

  if (isSupabaseConfigured && !localPreviewActive && !session) {
    return <AuthEmailScreen onAuthenticated={() => verifyAccess()} />;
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
        dataSource={snapshot?.source || (useLocalMode ? 'local_preview' : 'supabase')}
        syncing={syncing}
        userEmail={userEmail}
        onSignOut={session ? handleSignOut : undefined}
      />

      <main className="mx-auto w-full max-w-2xl flex-1 px-3 pt-4 pb-24 sm:px-4 space-y-4">
        {/* Trial Countdown Banner (only for non-admin users during 3-day trial) */}
        {accessEval && !accessEval.isAdmin && accessEval.status === 'trial' && (
          <div className="rounded-2xl bg-amber-500/10 border border-amber-500/30 px-3.5 py-2.5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Clock className="h-4 w-4 shrink-0 text-amber-400" />
              <p className="text-xs font-semibold text-[var(--text-primary)] truncate">
                Teste grátis: restam{' '}
                <span className="font-extrabold text-amber-400">
                  {accessEval.trialRemainingLabel}
                </span>
              </p>
            </div>
            <button
              type="button"
              onClick={() => setOpenPaywallVoluntarily(true)}
              className="flex shrink-0 items-center gap-1 rounded-xl bg-amber-500 px-2.5 py-1 text-[11px] font-bold text-slate-950 hover:bg-amber-400 transition"
            >
              <Sparkles className="h-3 w-3" />
              Ativar (R$ 40)
            </button>
          </div>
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

        {loading ? (
          <div className="flex flex-col items-center justify-center py-20 gap-3 text-[var(--text-secondary)]">
            <Loader2 className="h-8 w-8 animate-spin text-sky-400" />
            <p className="text-xs font-semibold">Sincronizando dados da sua sessão...</p>
          </div>
        ) : snapshot ? (
          <>
            {isSupabaseConfigured &&
              !localPreviewActive &&
              snapshot.clients.length === 0 && (
                <SetupBanner
                  mode="empty_db"
                  onSeedDemo={handleSeedDemo}
                  seeding={seeding}
                />
              )}

            {activeTab === 'painel' && (
              <PainelView
                operatorName={snapshot.settings.display_name}
                selectedMonth={selectedMonth}
                onChangeMonth={setSelectedMonth}
                clients={snapshot.clients}
                loans={snapshot.loans}
                installments={snapshot.installments}
                payments={snapshot.payments}
                onNavigateTab={(tab, mod) => {
                  if (mod) setModalityFilter(mod);
                  setActiveTab(tab);
                }}
              />
            )}

            {activeTab === 'clientes' && (
              <ClientesView
                clients={snapshot.clients}
                loans={snapshot.loans}
                installments={snapshot.installments}
                payments={snapshot.payments}
                selectedClientId={selectedClientId}
                onSelectClientId={setSelectedClientId}
                onSaveClient={handleSaveClient}
                onDeleteClient={handleDeleteClient}
                onOpenLoan={(loanId) => {
                  setSelectedLoanId(loanId);
                  setActiveTab('contratos');
                }}
                onCreateLoanForClient={(clientId) => {
                  setNewLoanClientId(clientId);
                  setNewLoanOpen(true);
                }}
              />
            )}

            {activeTab === 'contratos' && (
              <ContratosView
                clients={snapshot.clients}
                loans={snapshot.loans}
                installments={snapshot.installments}
                payments={snapshot.payments}
                modalityFilter={modalityFilter}
                onChangeModalityFilter={setModalityFilter}
                selectedLoanId={selectedLoanId}
                onSelectLoanId={setSelectedLoanId}
                onOpenNewLoan={() => {
                  setNewLoanClientId(null);
                  setNewLoanOpen(true);
                }}
                onOpenClientDetail={(clientId) => {
                  setSelectedClientId(clientId);
                  setActiveTab('clientes');
                }}
                onConfirmPayment={handleConfirmPayment}
              />
            )}

            {activeTab === 'cobrancas' && (
              <CobrancasView
                clients={snapshot.clients}
                loans={snapshot.loans}
                installments={snapshot.installments}
                payments={snapshot.payments}
                onCharge={(target) => setChargeTarget(target)}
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
                settings={snapshot.settings}
                clients={snapshot.clients}
                loans={snapshot.loans}
                installments={snapshot.installments}
                payments={snapshot.payments}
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
              />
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
      />

      {snapshot && (
        <>
          <QuickSearchModal
            open={searchOpen}
            onClose={() => setSearchOpen(false)}
            clients={snapshot.clients}
            loans={snapshot.loans}
            installments={snapshot.installments}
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
            logs={snapshot.notifications}
            onLogNotification={handleLogNotification}
            onOpenLoan={(loanId) => {
              setSelectedLoanId(loanId);
              setActiveTab('contratos');
            }}
            onChargeAlert={(al) => {
              setChargeTarget({
                client: al.client,
                loan: al.loan,
                installment: al.installment,
              });
            }}
          />

          <NewLoanModal
            open={newLoanOpen}
            onClose={() => setNewLoanOpen(false)}
            clients={snapshot.clients}
            preselectedClientId={newLoanClientId}
            onCreateLoan={handleCreateLoan}
          />

          <WhatsAppChargeModal
            open={Boolean(chargeTarget)}
            onClose={() => setChargeTarget(null)}
            target={chargeTarget}
            defaultPixKey={snapshot.settings.pix_key}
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
