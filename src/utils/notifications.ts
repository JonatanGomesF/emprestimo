import type { Client, Installment, Loan } from '../types/database';
import {
  computeInstallmentCharges,
  diffDaysISO,
  formatCurrency,
  getTodayISO,
} from './finance';

export interface ActiveAlert {
  id: string;
  kind: 'late' | 'due_today' | 'due_3d';
  client: Client;
  loan: Loan;
  installment: Installment;
  daysDiff: number; // negative if late, 0 today, positive future
  totalDue: number;
  title: string;
  body: string;
}

export async function registerServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return null;
  try {
    const reg = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
    return reg;
  } catch {
    return null;
  }
}

export function getNotificationPermissionState(): NotificationPermission | 'unsupported' {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

export async function requestMobileNotificationPermission(): Promise<
  NotificationPermission | 'unsupported'
> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  if (Notification.permission === 'granted') return 'granted';
  return await Notification.requestPermission();
}

export async function dispatchSystemNotification(
  title: string,
  body: string,
  tag = 'credflow-alert'
): Promise<boolean> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return false;
  }
  if (Notification.permission !== 'granted') {
    return false;
  }

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.ready;
      if (reg && reg.showNotification) {
        await reg.showNotification(title, {
          body,
          icon: '/app-icon.svg',
          badge: '/app-icon.svg',
          tag,
          renotify: true,
          data: { url: '/' },
        } as NotificationOptions);
        return true;
      }
    }
    new Notification(title, {
      body,
      icon: '/app-icon.svg',
      tag,
    });
    return true;
  } catch {
    return false;
  }
}

export function buildActiveAlerts(
  clients: Client[],
  loans: Loan[],
  installments: Installment[],
  todayISO: string = getTodayISO()
): ActiveAlert[] {
  const clientMap = new Map(clients.map((c) => [c.id, c]));
  const loanMap = new Map(loans.map((l) => [l.id, l]));
  const alerts: ActiveAlert[] = [];

  for (const inst of installments) {
    const loan = loanMap.get(inst.loan_id);
    if (!loan || loan.status === 'cancelled') continue;
    const client = clientMap.get(loan.client_id);
    if (!client) continue;

    const charges = computeInstallmentCharges(
      inst,
      loan,
      todayISO,
      client.daily_late_fee || 0
    );
    if (charges.isPaid) continue;

    const diff = diffDaysISO(inst.due_date, todayISO);

    if (diff < 0) {
      const daysLate = Math.abs(diff);
      alerts.push({
        id: `late-${inst.id}`,
        kind: 'late',
        client,
        loan,
        installment: inst,
        daysDiff: diff,
        totalDue: charges.totalDue,
        title: `Atraso de ${daysLate}d • ${client.name}`,
        body: `Parcela ${inst.installment_number}/${loan.installments_count} em aberto: ${formatCurrency(
          charges.totalDue
        )}`,
      });
    } else if (diff === 0) {
      alerts.push({
        id: `today-${inst.id}`,
        kind: 'due_today',
        client,
        loan,
        installment: inst,
        daysDiff: 0,
        totalDue: charges.totalDue,
        title: `Vence hoje • ${client.name}`,
        body: `Parcela ${inst.installment_number}/${loan.installments_count}: ${formatCurrency(
          charges.totalDue
        )}`,
      });
    } else if (diff <= 3) {
      alerts.push({
        id: `soon-${inst.id}`,
        kind: 'due_3d',
        client,
        loan,
        installment: inst,
        daysDiff: diff,
        totalDue: charges.totalDue,
        title: `Vence em ${diff} ${diff === 1 ? 'dia' : 'dias'} • ${client.name}`,
        body: `Parcela ${inst.installment_number}/${loan.installments_count}: ${formatCurrency(
          charges.totalDue
        )}`,
      });
    }
  }

  return alerts.sort((a, b) => a.daysDiff - b.daysDiff);
}
