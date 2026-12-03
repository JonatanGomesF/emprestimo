import type {
  Installment,
  Loan,
  LoanModality,
  Payment,
  PaymentMethod,
  PaymentType,
  RiskLevel,
} from '../types/database';

export const MODALITY_LABELS: Record<LoanModality, string> = {
  fixed_installments: 'Parcelas Fixas / Manual',
  open_credit: 'Em Aberto',
  installment_sales: 'Parcelado / Vendas',
};

export const MODALITY_SHORT_LABELS: Record<LoanModality, string> = {
  fixed_installments: 'Parcelas Fixas',
  open_credit: 'Em Aberto',
  installment_sales: 'Parcelado',
};

export const PAYMENT_TYPE_LABELS: Record<PaymentType, string> = {
  interest_only: 'Só Juros',
  principal_only: 'Só Capital',
  interest_and_principal: 'Juros + Capital',
  full_payoff: 'Quitar Total',
  partial: 'Pagamento Parcial',
};

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  pix: 'Pix',
  cash: 'Dinheiro',
  card: 'Cartão',
  transfer: 'Transferência',
};

export const RISK_LABELS: Record<RiskLevel, string> = {
  low: 'Baixo risco',
  medium: 'Médio risco',
  high: 'Alto risco',
};

export function formatCurrency(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(safe);
}

export function getTodayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getCurrentMonthISO(): string {
  return getTodayISO().slice(0, 7);
}

export function addDaysISO(dateISO: string, days: number): string {
  const [y, m, d] = dateISO.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + days);
  const ny = dt.getFullYear();
  const nm = String(dt.getMonth() + 1).padStart(2, '0');
  const nd = String(dt.getDate()).padStart(2, '0');
  return `${ny}-${nm}-${nd}`;
}

export function addMonthsISO(dateISO: string, months: number): string {
  const [y, m, d] = dateISO.split('-').map(Number);
  const dt = new Date(y, m - 1 + months, d);
  const ny = dt.getFullYear();
  const nm = String(dt.getMonth() + 1).padStart(2, '0');
  const nd = String(dt.getDate()).padStart(2, '0');
  return `${ny}-${nm}-${nd}`;
}

export function diffDaysISO(laterISO: string, earlierISO: string): number {
  const [y1, m1, d1] = laterISO.split('-').map(Number);
  const [y2, m2, d2] = earlierISO.split('-').map(Number);
  const t1 = Date.UTC(y1, m1 - 1, d1);
  const t2 = Date.UTC(y2, m2 - 1, d2);
  return Math.round((t1 - t2) / (1000 * 60 * 60 * 24));
}

export function formatDateBR(isoOrTimestamp: string | null | undefined): string {
  if (!isoOrTimestamp) return '—';
  const datePart = isoOrTimestamp.slice(0, 10);
  const parts = datePart.split('-');
  if (parts.length !== 3) return isoOrTimestamp;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export function formatMonthBR(monthISO: string): string {
  const [y, m] = monthISO.split('-').map(Number);
  if (!y || !m) return monthISO;
  const date = new Date(y, m - 1, 1);
  const formatted = new Intl.DateTimeFormat('pt-BR', {
    month: 'long',
    year: 'numeric',
  }).format(date);
  return formatted.charAt(0).toUpperCase() + formatted.slice(1);
}

export function shiftMonthISO(monthISO: string, delta: number): string {
  const [y, m] = monthISO.split('-').map(Number);
  const dt = new Date(y, m - 1 + delta, 1);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
}

export function formatWhatsAppMask(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  let local = digits;
  if (local.startsWith('55') && local.length > 2) {
    local = local.slice(2);
  }
  local = local.slice(0, 11);

  if (local.length === 0) return '';
  if (local.length <= 2) return `+55 (${local}`;
  if (local.length <= 7) return `+55 (${local.slice(0, 2)}) ${local.slice(2)}`;
  if (local.length <= 10) {
    return `+55 (${local.slice(0, 2)}) ${local.slice(2, 6)}-${local.slice(6)}`;
  }
  return `+55 (${local.slice(0, 2)}) ${local.slice(2, 7)}-${local.slice(7, 11)}`;
}

export function toWhatsAppDigits(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('55') && digits.length >= 12) return digits;
  return `55${digits}`;
}

export function toE164BrazilPhone(raw: string): string {
  const digits = toWhatsAppDigits(raw);
  return digits ? `+${digits}` : '';
}

export function parseCurrencyInput(raw: string): number {
  const cleaned = raw.replace(/[^\d.,]/g, '').replace(',', '.');
  const n = Number.parseFloat(cleaned);
  return Number.isFinite(n) ? Math.max(0, n) : 0;
}

export interface InstallmentChargeSummary {
  daysLate: number;
  isPaid: boolean;
  isLate: boolean;
  baseRemaining: number;
  fineAmount: number;
  dailyInterestAmount: number;
  totalLateCharges: number;
  totalDue: number;
}

export function computeInstallmentCharges(
  installment: Installment,
  loan?: Loan,
  todayISO: string = getTodayISO()
): InstallmentChargeSummary {
  const isPaid = installment.status === 'paid' || installment.paid_amount >= installment.amount;
  const baseRemaining = Math.max(0, Number(installment.amount) - Number(installment.paid_amount));

  if (isPaid || baseRemaining <= 0.009) {
    return {
      daysLate: 0,
      isPaid: true,
      isLate: false,
      baseRemaining: 0,
      fineAmount: 0,
      dailyInterestAmount: 0,
      totalLateCharges: 0,
      totalDue: 0,
    };
  }

  const daysDiff = diffDaysISO(todayISO, installment.due_date);
  const daysLate = Math.max(0, daysDiff);
  const isLate = daysLate > 0;

  if (!isLate) {
    return {
      daysLate: 0,
      isPaid: false,
      isLate: false,
      baseRemaining,
      fineAmount: 0,
      dailyInterestAmount: 0,
      totalLateCharges: 0,
      totalDue: baseRemaining,
    };
  }

  const finePct = loan ? Number(loan.late_fee_percent ?? 2) : 2;
  const dailyPct = loan ? Number(loan.daily_interest_percent ?? 0.333) : 0.333;

  const calculatedFine = Number(((baseRemaining * finePct) / 100).toFixed(2));
  const calculatedDaily = Number(((baseRemaining * (dailyPct / 100) * daysLate)).toFixed(2));
  const storedFee = Number(installment.late_fee_amount || 0);
  const totalLateCharges = storedFee > 0 ? storedFee : Number((calculatedFine + calculatedDaily).toFixed(2));

  const fineAmount = storedFee > 0 ? Number((storedFee * 0.4).toFixed(2)) : calculatedFine;
  const dailyInterestAmount = storedFee > 0 ? Number((storedFee - fineAmount).toFixed(2)) : calculatedDaily;

  return {
    daysLate,
    isPaid: false,
    isLate: true,
    baseRemaining,
    fineAmount,
    dailyInterestAmount,
    totalLateCharges,
    totalDue: Number((baseRemaining + totalLateCharges).toFixed(2)),
  };
}

export function computeLoanTotals(
  loan: Loan,
  loanInstallments: Installment[],
  loanPayments: Payment[],
  todayISO: string = getTodayISO()
) {
  let totalBaseRemaining = 0;
  let totalLateCharges = 0;
  let totalInterestRemaining = 0;
  let maxDaysLate = 0;
  let lateInstallmentsCount = 0;

  for (const inst of loanInstallments) {
    const charges = computeInstallmentCharges(inst, loan, todayISO);
    if (!charges.isPaid) {
      totalBaseRemaining += charges.baseRemaining;
      totalLateCharges += charges.totalLateCharges;
      const unpaidRatio = inst.amount > 0 ? charges.baseRemaining / inst.amount : 0;
      totalInterestRemaining += Number(inst.interest_amount || 0) * unpaidRatio;
      if (charges.isLate) {
        lateInstallmentsCount += 1;
        maxDaysLate = Math.max(maxDaysLate, charges.daysLate);
      }
    }
  }

  const totalPaid = loanPayments.reduce((acc, p) => acc + Number(p.final_amount || 0), 0);
  const totalWaived = loanPayments.reduce((acc, p) => acc + Number(p.waived_fees_amount || 0), 0);

  const openInstallments = loanInstallments
    .filter((i) => i.status !== 'paid' && i.paid_amount < i.amount)
    .sort((a, b) => a.due_date.localeCompare(b.due_date));

  const nextDueDate = openInstallments[0]?.due_date || loan.due_date;
  const effectiveStatus =
    openInstallments.length === 0 && loanInstallments.length > 0
      ? 'paid'
      : lateInstallmentsCount > 0
      ? 'late'
      : loan.status === 'paid'
      ? 'paid'
      : 'active';

  return {
    totalBaseRemaining: Number(totalBaseRemaining.toFixed(2)),
    totalLateCharges: Number(totalLateCharges.toFixed(2)),
    totalInterestRemaining: Number(totalInterestRemaining.toFixed(2)),
    totalDue: Number((totalBaseRemaining + totalLateCharges).toFixed(2)),
    totalPaid: Number(totalPaid.toFixed(2)),
    totalWaived: Number(totalWaived.toFixed(2)),
    lateInstallmentsCount,
    maxDaysLate,
    nextDueDate,
    effectiveStatus,
    openInstallments,
  };
}

export function calculateClientRiskLevel(
  clientLoans: Loan[],
  allInstallments: Installment[],
  todayISO: string = getTodayISO()
): RiskLevel {
  const loanMap = new Map(clientLoans.map((l) => [l.id, l]));
  let lateCount = 0;
  let maxDays = 0;

  for (const inst of allInstallments) {
    const loan = loanMap.get(inst.loan_id);
    if (!loan) continue;
    const charges = computeInstallmentCharges(inst, loan, todayISO);
    if (charges.isLate) {
      lateCount += 1;
      maxDays = Math.max(maxDays, charges.daysLate);
    }
  }

  if (lateCount >= 2 || maxDays > 15) return 'high';
  if (lateCount === 1) return 'medium';
  return 'low';
}
