import React, { useState } from 'react';
import {
  AlertTriangle,
  Bell,
  BellRing,
  CalendarClock,
  CheckCircle2,
  MessageCircle,
  Send,
} from 'lucide-react';
import type { NotificationLog } from '../types/database';
import { formatCurrency, formatDateBR } from '../utils/finance';
import {
  type ActiveAlert,
  dispatchSystemNotification,
  getNotificationPermissionState,
  requestMobileNotificationPermission,
} from '../utils/notifications';
import { ModalDrawer } from './ui/ModalDrawer';

interface NotificationsModalProps {
  open: boolean;
  onClose: () => void;
  alerts: ActiveAlert[];
  logs: NotificationLog[];
  onLogNotification: (entry: {
    client_id: string | null;
    loan_id: string | null;
    installment_id: string | null;
    channel: 'push' | 'whatsapp' | 'system';
    title: string;
    message: string;
    status: string;
  }) => Promise<void>;
  onOpenLoan: (loanId: string) => void;
  onChargeAlert: (alert: ActiveAlert) => void;
  onRequireAuth?: (actionHint: string) => boolean;
}

export const NotificationsModal: React.FC<NotificationsModalProps> = ({
  open,
  onClose,
  alerts,
  logs,
  onLogNotification,
  onOpenLoan,
  onChargeAlert,
  onRequireAuth,
}) => {
  const [permission, setPermission] = useState(getNotificationPermissionState());
  const [feedback, setFeedback] = useState<string | null>(null);
  const [testing, setTesting] = useState(false);

  const handleRequestPermission = async () => {
    if (
      onRequireAuth &&
      !onRequireAuth('Cadastre-se ou entre na sua conta para ativar notificações no celular.')
    ) {
      onClose();
      return;
    }
    const result = await requestMobileNotificationPermission();
    setPermission(result);
    if (result === 'granted') {
      setFeedback('Permissão concedida! Alertas aparecerão na barra do celular.');
    } else if (result === 'denied') {
      setFeedback(
        'Permissão bloqueada no navegador. Libere as notificações nas configurações do site.'
      );
    } else if (result === 'unsupported') {
      setFeedback('Este navegador não suporta Web Notifications API.');
    }
  };

  const handleTestNotification = async () => {
    if (
      onRequireAuth &&
      !onRequireAuth('Cadastre-se ou entre na sua conta para testar notificações.')
    ) {
      onClose();
      return;
    }
    setTesting(true);
    setFeedback(null);
    try {
      let currentPerm = getNotificationPermissionState();
      if (currentPerm === 'default') {
        currentPerm = await requestMobileNotificationPermission();
        setPermission(currentPerm);
      }

      const sampleAlert = alerts[0];
      const title = sampleAlert
        ? `CredFlow • ${sampleAlert.title}`
        : 'CredFlow • Teste de Notificação Push';
      const body = sampleAlert
        ? `${sampleAlert.body} — Toque para abrir o painel de cobrança.`
        : 'Notificações móveis configuradas com sucesso no seu dispositivo!';

      const sent = await dispatchSystemNotification(title, body, 'credflow-test');

      await onLogNotification({
        client_id: sampleAlert?.client.id || null,
        loan_id: sampleAlert?.loan.id || null,
        installment_id: sampleAlert?.installment.id || null,
        channel: 'push',
        title,
        message: body,
        status: sent ? 'sent' : 'logged_only',
      });

      if (sent) {
        setFeedback('Notificação enviada para a bandeja do sistema e registrada no log!');
      } else {
        setFeedback(
          'Permissão do navegador não concedida para bandeja nativa; evento salvo no histórico.'
        );
      }
    } finally {
      setTesting(false);
    }
  };

  const handleDispatchDueAlertsNow = async () => {
    if (
      onRequireAuth &&
      !onRequireAuth('Cadastre-se ou entre na sua conta para disparar alertas.')
    ) {
      onClose();
      return;
    }
    setTesting(true);
    setFeedback(null);
    try {
      if (permission !== 'granted') {
        const perm = await requestMobileNotificationPermission();
        setPermission(perm);
        if (perm !== 'granted') {
          setFeedback('Ative a permissão de notificação para disparar alertas na bandeja.');
          return;
        }
      }

      const topAlerts = alerts.slice(0, 3);
      if (topAlerts.length === 0) {
        await dispatchSystemNotification(
          'CredFlow • Tudo em dia',
          'Nenhum vencimento crítico ou atraso pendente hoje.',
          'credflow-summary'
        );
        setFeedback('Resumo enviado: nenhuma pendência crítica.');
        return;
      }

      for (const al of topAlerts) {
        await dispatchSystemNotification(al.title, al.body, al.id);
        await onLogNotification({
          client_id: al.client.id,
          loan_id: al.loan.id,
          installment_id: al.installment.id,
          channel: 'push',
          title: al.title,
          message: al.body,
          status: 'sent',
        });
      }
      setFeedback(`${topAlerts.length} alerta(s) enviado(s) para a barra de notificações!`);
    } finally {
      setTesting(false);
    }
  };

  return (
    <ModalDrawer
      open={open}
      onClose={onClose}
      title="Central de Notificações"
      subtitle="Alertas de vencimento, atrasos e push móvel"
    >
      <div className="space-y-4">
        {/* Mobile Push Card */}
        <div className="rounded-2xl app-elevated p-3.5 space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-500/15 text-sky-400">
                <BellRing className="h-4.5 w-4.5" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-bold text-[var(--text-primary)] truncate">
                  Notificações no Celular (PWA)
                </p>
                <p className="text-xs text-[var(--text-secondary)]">
                  Status:{' '}
                  <span
                    className={
                      permission === 'granted'
                        ? 'font-semibold text-emerald-400'
                        : permission === 'denied'
                        ? 'font-semibold text-rose-400'
                        : 'font-semibold text-amber-400'
                    }
                  >
                    {permission === 'granted'
                      ? 'Ativadas'
                      : permission === 'denied'
                      ? 'Bloqueadas'
                      : permission === 'unsupported'
                      ? 'Indisponível'
                      : 'Aguardando permissão'}
                  </span>
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {permission !== 'granted' && (
              <button
                type="button"
                onClick={handleRequestPermission}
                className="flex items-center justify-center gap-1.5 rounded-xl bg-sky-500 px-3 py-2 text-xs font-bold text-white shadow-sm hover:bg-sky-600 transition"
              >
                <Bell className="h-3.5 w-3.5" />
                Ativar no Celular
              </button>
            )}
            <button
              type="button"
              disabled={testing}
              onClick={handleTestNotification}
              className="flex items-center justify-center gap-1.5 rounded-xl border border-sky-500/30 bg-sky-500/10 px-3 py-2 text-xs font-bold text-sky-400 hover:bg-sky-500/20 transition disabled:opacity-60"
            >
              <Send className="h-3.5 w-3.5" />
              {testing ? 'Enviando...' : 'Testar Notificação'}
            </button>
            {permission === 'granted' && alerts.length > 0 && (
              <button
                type="button"
                disabled={testing}
                onClick={handleDispatchDueAlertsNow}
                className="flex items-center justify-center gap-1.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 px-3 py-2 text-xs font-bold text-emerald-400 hover:bg-emerald-500/25 transition disabled:opacity-60"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                Disparar Alertas ({Math.min(alerts.length, 3)})
              </button>
            )}
          </div>

          {feedback && (
            <p className="rounded-xl bg-sky-500/10 px-3 py-2 text-xs text-sky-300 border border-sky-500/20">
              {feedback}
            </p>
          )}
        </div>

        {/* Active Alerts */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
              Alertas Ativos ({alerts.length})
            </h3>
          </div>

          {alerts.length === 0 ? (
            <div className="rounded-2xl app-elevated p-4 text-center text-xs text-[var(--text-secondary)]">
              Nenhum contrato vencendo nos próximos 3 dias ou em atraso.
            </div>
          ) : (
            <div className="space-y-2">
              {alerts.map((al) => {
                const isLate = al.kind === 'late';
                const isToday = al.kind === 'due_today';
                return (
                  <div
                    key={al.id}
                    className="rounded-2xl app-elevated p-3 space-y-2 border-l-4"
                    style={{
                      borderLeftColor: isLate
                        ? '#f43f5e'
                        : isToday
                        ? '#f59e0b'
                        : '#38bdf8',
                    }}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          {isLate ? (
                            <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-rose-400" />
                          ) : (
                            <CalendarClock className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                          )}
                          <p className="truncate text-xs font-bold text-[var(--text-primary)]">
                            {al.title}
                          </p>
                        </div>
                        <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                          {al.body}
                        </p>
                      </div>
                      <span className="shrink-0 text-xs font-extrabold tabular-nums text-[var(--text-primary)]">
                        {formatCurrency(al.totalDue)}
                      </span>
                    </div>

                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          onChargeAlert(al);
                          onClose();
                        }}
                        className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-500/15 px-2.5 py-1.5 text-[11px] font-bold text-emerald-400 hover:bg-emerald-500/25 transition"
                      >
                        <MessageCircle className="h-3.5 w-3.5" />
                        Cobrar WhatsApp
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onOpenLoan(al.loan.id);
                          onClose();
                        }}
                        className="flex-1 rounded-xl app-pill px-2.5 py-1.5 text-[11px] font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition"
                      >
                        Ver Contrato
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Supabase Notification Log */}
        {logs.length > 0 && (
          <div className="space-y-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
              Histórico Disparado ({logs.length})
            </h3>
            <div className="space-y-1.5">
              {logs.slice(0, 8).map((log) => (
                <div
                  key={log.id}
                  className="rounded-xl app-elevated px-3 py-2 flex items-start justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-[var(--text-primary)]">
                      {log.title}
                    </p>
                    <p className="line-clamp-2 text-[11px] text-[var(--text-secondary)]">
                      {log.message}
                    </p>
                  </div>
                  <span className="shrink-0 text-[10px] text-[var(--text-muted)]">
                    {formatDateBR(log.created_at)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </ModalDrawer>
  );
};
