import type {
  Installment,
  Loan,
  LoanModality,
  LoanStatus,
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

export function roundMoney(value: number): number {
  return Math.round((Number(value || 0) + Number.EPSILON) * 100) / 100;
}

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
  const cleaned = raw.replace(/[^\d.,]/g, '');
  const normalized = cleaned.includes(',')
    ? cleaned.replace(/\./g, '').replace(',', '.')
    : cleaned;
  const n = Number.parseFloat(normalized);
  return Number.isFinite(n) ? Math.max(0, n) : 0;
}

export interface InstallmentSplit {
  principalTotal: number;
  interestTotal: number;
  principalPaid: number;
  interestPaid: number;
  principalRemaining: number;
  interestRemaining: number;
  baseRemaining: number;
  isBasePaid: boolean;
}

export function getInstallmentSplit(installment: Installment): InstallmentSplit {
  const rawTotal = Number(installment.amount || 0);
  const rawPrin = Number(installment.principal_amount || 0);
  const rawInt = Number(installment.interest_amount || 0);

  const principalTotal =
    rawPrin === 0 && rawInt === 0 && rawTotal > 0 ? rawTotal : rawPrin;
  const interestTotal = rawInt;

  const hasExplicitSplit =
    Number(installment.principal_paid || 0) > 0 ||
    Number(installment.interest_paid || 0) > 0;

  let principalPaid = Number(installment.principal_paid || 0);
  let interestPaid = Number(installment.interest_paid || 0);

  if (!hasExplicitSplit) {
    const legacyPaid = Number(installment.paid_amount || 0);
    if (installment.status === 'paid' || (rawTotal > 0 && legacyPaid >= rawTotal - 0.01)) {
      principalPaid = principalTotal;
      interestPaid = interestTotal;
    } else if (legacyPaid > 0) {
      // Legacy partial payment: cover interest first, then principal
      interestPaid = Math.min(legacyPaid, interestTotal);
      principalPaid = Math.min(
        principalTotal,
        Math.max(0, roundMoney(legacyPaid - interestPaid))
      );
    }
  }

  const principalRemaining = Math.max(0, roundMoney(principalTotal - principalPaid));
  const interestRemaining = Math.max(0, roundMoney(interestTotal - interestPaid));
  const baseRemaining = roundMoney(principalRemaining + interestRemaining);
  const isBasePaid = installment.status === 'paid' || baseRemaining <= 0.009;

  return {
    principalTotal,
    interestTotal,
    principalPaid: roundMoney(principalPaid),
    interestPaid: roundMoney(interestPaid),
    principalRemaining,
    interestRemaining,
    baseRemaining,
    isBasePaid,
  };
}

export interface InstallmentChargeSummary {
  daysLate: number;
  isPaid: boolean;
  isLate: boolean;
  principalRemaining: number;
  interestRemaining: number;
  baseRemaining: number;
  dailyLateFeeRate: number;
  fineAmount: number;
  dailyInterestAmount: number;
  totalLateCharges: number;
  totalDue: number;
}

export function computeInstallmentCharges(
  installment: Installment,
  loan?: Loan,
  todayISO: string = getTodayISO(),
  clientDailyLateFee = 0
): InstallmentChargeSummary {
  const split = getInstallmentSplit(installment);
  const loanDaily = loan ? Number(loan.daily_late_fee || 0) : 0;
  const effectiveDailyRate = loanDaily > 0 ? loanDaily : Number(clientDailyLateFee || 0);

  if (split.isBasePaid) {
    return {
      daysLate: 0,
      isPaid: true,
      isLate: false,
      principalRemaining: 0,
      interestRemaining: 0,
      baseRemaining: 0,
      dailyLateFeeRate: effectiveDailyRate,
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
    // Before or on due date: never charge daily fine; preserve explicit manual fixed fine if set
    const manualFixed = Math.max(
      0,
      roundMoney(Number(installment.late_fee_amount || 0) - Number(installment.late_fee_paid || 0))
    );
    return {
      daysLate: 0,
      isPaid: false,
      isLate: false,
      principalRemaining: split.principalRemaining,
      interestRemaining: split.interestRemaining,
      baseRemaining: split.baseRemaining,
      dailyLateFeeRate: effectiveDailyRate,
      fineAmount: manualFixed,
      dailyInterestAmount: 0,
      totalLateCharges: manualFixed,
      totalDue: roundMoney(split.baseRemaining + manualFixed),
    };
  }

  // After due date: daily fine = daysLate * effectiveDailyRate (idempotent, never duplicated)
  const accruedDailyFine = roundMoney(daysLate * effectiveDailyRate);
  const manualFixedFine = Number(installment.late_fee_amount || 0);
  const alreadyPaidLateFee = Number(installment.late_fee_paid || 0);

  const paidTowardManual = Math.min(alreadyPaidLateFee, manualFixedFine);
  const paidTowardDaily = Math.max(0, roundMoney(alreadyPaidLateFee - paidTowardManual));

  const fineAmount = Math.max(0, roundMoney(manualFixedFine - paidTowardManual));
  const dailyInterestAmount = Math.max(0, roundMoney(accruedDailyFine - paidTowardDaily));
  const totalLateCharges = roundMoney(fineAmount + dailyInterestAmount);

  return {
    daysLate,
    isPaid: false,
    isLate: true,
    principalRemaining: split.principalRemaining,
    interestRemaining: split.interestRemaining,
    baseRemaining: split.baseRemaining,
    dailyLateFeeRate: effectiveDailyRate,
    fineAmount,
    dailyInterestAmount,
    totalLateCharges,
    totalDue: roundMoney(split.baseRemaining + totalLateCharges),
  };
}

export function getPaymentInterestShare(
  payment: Payment,
  loan?: Loan,
  installment?: Installment
): number {
  const finalAmount = Number(payment.final_amount || 0);
  const explicitInterest = Number(payment.interest_paid_amount || 0);
  const explicitLate = Number(payment.late_fee_paid_amount || 0);
  const explicitPrincipal = Number(payment.principal_paid_amount || 0);

  if (explicitInterest > 0 || explicitLate > 0 || explicitPrincipal > 0) {
    return roundMoney(explicitInterest + explicitLate);
  }

  // Fallback for legacy payments recorded before split columns
  if (payment.payment_type === 'interest_only') return finalAmount;
  if (payment.payment_type === 'principal_only') return 0;

  if (installment && installment.amount > 0) {
    return roundMoney((Number(installment.interest_amount || 0) / installment.amount) * finalAmount);
  }

  const rate = loan ? Number(loan.interest_rate || 0) : 0;
  return rate > 0 ? roundMoney((rate / (100 + rate)) * finalAmount) : 0;
}

export function getPaymentPrincipalShare(
  payment: Payment,
  loan?: Loan,
  installment?: Installment
): number {
  const finalAmount = Number(payment.final_amount || 0);
  const explicitInterest = Number(payment.interest_paid_amount || 0);
  const explicitLate = Number(payment.late_fee_paid_amount || 0);
  const explicitPrincipal = Number(payment.principal_paid_amount || 0);

  if (explicitInterest > 0 || explicitLate > 0 || explicitPrincipal > 0) {
    return roundMoney(explicitPrincipal);
  }

  // Fallback for legacy payments recorded before split columns
  if (payment.payment_type === 'interest_only') return 0;
  if (payment.payment_type === 'principal_only') return finalAmount;

  if (installment && installment.amount > 0) {
    return roundMoney(
      (Number(installment.principal_amount || 0) / installment.amount) * finalAmount
    );
  }

  const rate = loan ? Number(loan.interest_rate || 0) : 0;
  return rate > 0 ? roundMoney((100 / (100 + rate)) * finalAmount) : finalAmount;
}

export function computeLoanTotals(
  loan: Loan,
  loanInstallments: Installment[],
  loanPayments: Payment[],
  todayISO: string = getTodayISO(),
  clientDailyLateFee = 0
) {
  let totalPrincipalRemaining = 0;
  let totalInterestRemaining = 0;
  let totalBaseRemaining = 0;
  let totalLateCharges = 0;
  let maxDaysLate = 0;
  let lateInstallmentsCount = 0;

  for (const inst of loanInstallments) {
    const charges = computeInstallmentCharges(inst, loan, todayISO, clientDailyLateFee);
    if (!charges.isPaid) {
      totalPrincipalRemaining += charges.principalRemaining;
      totalInterestRemaining += charges.interestRemaining;
      totalBaseRemaining += charges.baseRemaining;
      totalLateCharges += charges.totalLateCharges;
      if (charges.isLate) {
        lateInstallmentsCount += 1;
        maxDaysLate = Math.max(maxDaysLate, charges.daysLate);
      }
    }
  }

  const totalPaid = loanPayments.reduce((acc, p) => acc + Number(p.final_amount || 0), 0);
  const totalWaived = loanPayments.reduce((acc, p) => acc + Number(p.waived_fees_amount || 0), 0);
  const instMap = new Map(loanInstallments.map((i) => [i.id, i]));
  const totalInterestPaid = loanPayments.reduce(
    (acc, p) => acc + getPaymentInterestShare(p, loan, p.installment_id ? instMap.get(p.installment_id) : undefined),
    0
  );

  const openInstallments = loanInstallments
    .filter((i) => !getInstallmentSplit(i).isBasePaid)
    .sort((a, b) => a.due_date.localeCompare(b.due_date));

  const nextDueDate = openInstallments[0]?.due_date || loan.due_date;
  const effectiveStatus: LoanStatus =
    openInstallments.length === 0 && loanInstallments.length > 0
      ? 'paid'
      : lateInstallmentsCount > 0
      ? 'late'
      : loan.status === 'paid'
      ? 'paid'
      : 'active';

  const effectiveDailyLateFee =
    Number(loan.daily_late_fee || 0) > 0
      ? Number(loan.daily_late_fee)
      : Number(clientDailyLateFee || 0);

  return {
    totalPrincipalRemaining: roundMoney(totalPrincipalRemaining),
    totalInterestRemaining: roundMoney(totalInterestRemaining),
    totalBaseRemaining: roundMoney(totalBaseRemaining),
    totalLateCharges: roundMoney(totalLateCharges),
    totalDue: roundMoney(totalBaseRemaining + totalLateCharges),
    totalPaid: roundMoney(totalPaid),
    totalInterestPaid: roundMoney(totalInterestPaid),
    totalWaived: roundMoney(totalWaived),
    effectiveDailyLateFee,
    lateInstallmentsCount,
    maxDaysLate,
    nextDueDate,
    effectiveStatus,
    openInstallments,
  };
}

export interface PaymentAllocationInput {
  loan: Loan;
  loanInstallments: Installment[];
  targetInstallmentId: string | null;
  paymentType: PaymentType;
  paidDate: string;
  partialAmount: number | null;
  waiveFees: boolean;
  todayISO?: string;
  clientDailyLateFee?: number;
}

export interface PaymentAllocationResult {
  targetInstallment: Installment | null;
  effectiveType: PaymentType;
  originalAmount: number;
  waivedFeesAmount: number;
  finalAmount: number;
  principalPaidAmount: number;
  interestPaidAmount: number;
  lateFeePaidAmount: number;
  principalRemainingBefore: number;
  principalRemainingAfter: number;
  remainingBalanceAfter: number;
  updatedInstallments: Installment[];
  updatedLoanStatus: Loan['status'];
  nextDueDate: string;
}

export function allocatePayment(input: PaymentAllocationInput): PaymentAllocationResult {
  const {
    loan,
    loanInstallments,
    targetInstallmentId,
    paymentType,
    paidDate,
    partialAmount,
    waiveFees,
    todayISO = getTodayISO(),
    clientDailyLateFee = 0,
  } = input;

  const sortedOpen = [...loanInstallments]
    .filter((i) => !getInstallmentSplit(i).isBasePaid)
    .sort((a, b) => a.due_date.localeCompare(b.due_date));

  const targetInst =
    (targetInstallmentId
      ? sortedOpen.find((i) => i.id === targetInstallmentId)
      : sortedOpen[0]) || sortedOpen[0] || null;

  const targetCharges = targetInst
    ? computeInstallmentCharges(targetInst, loan, todayISO, clientDailyLateFee)
    : null;

  const loanTotals = computeLoanTotals(loan, loanInstallments, [], todayISO, clientDailyLateFee);

  let originalAmount = 0;
  let waivedFeesAmount = 0;

  if (paymentType === 'full_payoff') {
    originalAmount = loanTotals.totalDue;
    waivedFeesAmount = waiveFees ? loanTotals.totalLateCharges : 0;
  } else if (targetInst && targetCharges) {
    if (paymentType === 'interest_only') {
      originalAmount = roundMoney(
        targetCharges.interestRemaining + targetCharges.totalLateCharges
      );
      waivedFeesAmount = waiveFees ? targetCharges.totalLateCharges : 0;
    } else if (paymentType === 'principal_only') {
      originalAmount = roundMoney(
        targetCharges.principalRemaining + targetCharges.totalLateCharges
      );
      waivedFeesAmount = waiveFees ? targetCharges.totalLateCharges : 0;
    } else {
      originalAmount = targetCharges.totalDue;
      waivedFeesAmount = waiveFees ? targetCharges.totalLateCharges : 0;
    }
  }

  const computedDefaultFinal = Math.max(0, roundMoney(originalAmount - waivedFeesAmount));
  const hasCustomPartial = partialAmount !== null && partialAmount > 0;
  const finalAmount = hasCustomPartial ? roundMoney(partialAmount) : computedDefaultFinal;

  const effectiveType: PaymentType =
    hasCustomPartial &&
    paymentType !== 'full_payoff' &&
    paymentType !== 'interest_only' &&
    paymentType !== 'principal_only'
      ? 'partial'
      : paymentType;

  // Clone installments for deterministic update
  const updatedInstMap = new Map<string, Installment>(
    loanInstallments.map((inst) => {
      const sp = getInstallmentSplit(inst);
      return [
        inst.id,
        {
          ...inst,
          principal_paid: sp.principalPaid,
          interest_paid: sp.interestPaid,
          late_fee_paid: Number(inst.late_fee_paid || 0),
        },
      ];
    })
  );

  let principalPaidAmount = 0;
  let interestPaidAmount = 0;
  let lateFeePaidAmount = 0;

  const finalizeInstallmentStatus = (copy: Installment) => {
    const ch = computeInstallmentCharges(copy, loan, todayISO, clientDailyLateFee);
    copy.paid_amount = roundMoney(copy.principal_paid + copy.interest_paid);
    if (ch.principalRemaining <= 0.01 && ch.interestRemaining <= 0.01) {
      copy.status = 'paid';
      copy.paid_date = paidDate;
    } else {
      copy.status = copy.due_date < todayISO ? 'late' : 'pending';
      copy.paid_date = null;
    }
  };

  if (
    paymentType === 'full_payoff' &&
    (!hasCustomPartial || finalAmount >= computedDefaultFinal - 0.01)
  ) {
    for (const inst of sortedOpen) {
      const copy = updatedInstMap.get(inst.id)!;
      const ch = computeInstallmentCharges(copy, loan, todayISO, clientDailyLateFee);
      if (!waiveFees && ch.totalLateCharges > 0) {
        copy.late_fee_paid = roundMoney(copy.late_fee_paid + ch.totalLateCharges);
        lateFeePaidAmount = roundMoney(lateFeePaidAmount + ch.totalLateCharges);
      } else if (waiveFees && ch.totalLateCharges > 0) {
        copy.late_fee_paid = roundMoney(copy.late_fee_paid + ch.totalLateCharges);
      }
      interestPaidAmount = roundMoney(interestPaidAmount + ch.interestRemaining);
      principalPaidAmount = roundMoney(principalPaidAmount + ch.principalRemaining);

      copy.interest_paid = roundMoney(copy.interest_paid + ch.interestRemaining);
      copy.principal_paid = roundMoney(copy.principal_paid + ch.principalRemaining);
      copy.paid_amount = roundMoney(copy.principal_paid + copy.interest_paid);
      copy.status = 'paid';
      copy.paid_date = paidDate;
    }
  } else if (paymentType === 'interest_only' && targetInst) {
    // STRICT RULE: Interest-only payment NEVER reduces principal and NEVER marks principal-open installment as paid!
    const copy = updatedInstMap.get(targetInst.id)!;
    const ch = computeInstallmentCharges(copy, loan, todayISO, clientDailyLateFee);

    if (waiveFees && ch.totalLateCharges > 0) {
      copy.late_fee_paid = roundMoney(copy.late_fee_paid + ch.totalLateCharges);
    }

    let rem = finalAmount;
    if (!waiveFees && ch.totalLateCharges > 0) {
      const feeCovered = Math.min(rem, ch.totalLateCharges);
      copy.late_fee_paid = roundMoney(copy.late_fee_paid + feeCovered);
      lateFeePaidAmount = roundMoney(lateFeePaidAmount + feeCovered);
      rem = roundMoney(rem - feeCovered);
    }

    if (rem > 0) {
      const towardInstInterest = Math.min(rem, ch.interestRemaining);
      copy.interest_paid = roundMoney(copy.interest_paid + towardInstInterest);
      // Even if user paid extra interest (e.g. renewal), all of `rem` counts as interest received, NEVER principal!
      interestPaidAmount = roundMoney(interestPaidAmount + rem);
    }

    if (loan.modality === 'open_credit') {
      // Open credit monthly interest renewal: advance due_date +1 month and reset next cycle interest
      // once current cycle interest is settled, keeping 100% of principal untouched and open.
      copy.due_date = addMonthsISO(copy.due_date < todayISO ? todayISO : copy.due_date, 1);
      if (rem >= ch.interestRemaining - 0.01) {
        copy.interest_paid = 0;
      }
      copy.late_fee_amount = 0;
      copy.late_fee_paid = 0;
      copy.paid_amount = roundMoney(copy.principal_paid + copy.interest_paid);
      copy.status = copy.due_date < todayISO ? 'late' : 'pending';
      copy.paid_date = null;
    } else {
      finalizeInstallmentStatus(copy);
    }
  } else if (paymentType === 'principal_only') {
    // STRICT RULE: Principal-only payment reduces ONLY principal (plus non-waived late fee if not waived)
    const orderedQueue = targetInst
      ? [targetInst, ...sortedOpen.filter((i) => i.id !== targetInst.id)]
      : sortedOpen;

    let rem = finalAmount;
    for (const inst of orderedQueue) {
      if (rem <= 0.009) break;
      const copy = updatedInstMap.get(inst.id)!;
      const ch = computeInstallmentCharges(copy, loan, todayISO, clientDailyLateFee);

      if (waiveFees && ch.totalLateCharges > 0) {
        copy.late_fee_paid = roundMoney(copy.late_fee_paid + ch.totalLateCharges);
      } else if (!waiveFees && ch.totalLateCharges > 0) {
        const feeCovered = Math.min(rem, ch.totalLateCharges);
        copy.late_fee_paid = roundMoney(copy.late_fee_paid + feeCovered);
        lateFeePaidAmount = roundMoney(lateFeePaidAmount + feeCovered);
        rem = roundMoney(rem - feeCovered);
      }

      if (rem <= 0.009) {
        finalizeInstallmentStatus(copy);
        break;
      }

      const prinCovered = Math.min(rem, ch.principalRemaining);
      copy.principal_paid = roundMoney(copy.principal_paid + prinCovered);
      principalPaidAmount = roundMoney(principalPaidAmount + prinCovered);
      rem = roundMoney(rem - prinCovered);

      finalizeInstallmentStatus(copy);
    }
  } else {
    // interest_and_principal or partial: late fees -> interest -> principal
    const orderedQueue = targetInst
      ? [targetInst, ...sortedOpen.filter((i) => i.id !== targetInst.id)]
      : sortedOpen;

    let rem = finalAmount;
    for (const inst of orderedQueue) {
      if (rem <= 0.009) break;
      const copy = updatedInstMap.get(inst.id)!;
      const ch = computeInstallmentCharges(copy, loan, todayISO, clientDailyLateFee);

      if (waiveFees && ch.totalLateCharges > 0) {
        copy.late_fee_paid = roundMoney(copy.late_fee_paid + ch.totalLateCharges);
      } else if (!waiveFees && ch.totalLateCharges > 0) {
        const feeCovered = Math.min(rem, ch.totalLateCharges);
        copy.late_fee_paid = roundMoney(copy.late_fee_paid + feeCovered);
        lateFeePaidAmount = roundMoney(lateFeePaidAmount + feeCovered);
        rem = roundMoney(rem - feeCovered);
      }

      if (rem > 0.009 && ch.interestRemaining > 0) {
        const intCovered = Math.min(rem, ch.interestRemaining);
        copy.interest_paid = roundMoney(copy.interest_paid + intCovered);
        interestPaidAmount = roundMoney(interestPaidAmount + intCovered);
        rem = roundMoney(rem - intCovered);
      }

      if (rem > 0.009 && ch.principalRemaining > 0) {
        const prinCovered = Math.min(rem, ch.principalRemaining);
        copy.principal_paid = roundMoney(copy.principal_paid + prinCovered);
        principalPaidAmount = roundMoney(principalPaidAmount + prinCovered);
        rem = roundMoney(rem - prinCovered);
      }

      finalizeInstallmentStatus(copy);
    }
  }

  const updatedInstallments = Array.from(updatedInstMap.values());
  const nextTotals = computeLoanTotals(loan, updatedInstallments, [], todayISO, clientDailyLateFee);
  const updatedLoanStatus: Loan['status'] =
    nextTotals.effectiveStatus === 'paid'
      ? 'paid'
      : nextTotals.effectiveStatus === 'late'
      ? 'late'
      : 'active';

  return {
    targetInstallment: targetInst ? updatedInstMap.get(targetInst.id) || targetInst : null,
    effectiveType,
    originalAmount,
    waivedFeesAmount,
    finalAmount,
    principalPaidAmount,
    interestPaidAmount,
    lateFeePaidAmount,
    principalRemainingBefore: loanTotals.totalPrincipalRemaining,
    principalRemainingAfter: nextTotals.totalPrincipalRemaining,
    remainingBalanceAfter: nextTotals.totalDue,
    updatedInstallments,
    updatedLoanStatus,
    nextDueDate: nextTotals.nextDueDate,
  };
}

export function calculateClientRiskLevel(
  clientLoans: Loan[],
  allInstallments: Installment[],
  todayISO: string = getTodayISO(),
  clientDailyLateFee = 0
): RiskLevel {
  const loanMap = new Map(clientLoans.map((l) => [l.id, l]));
  let lateCount = 0;
  let maxDays = 0;

  for (const inst of allInstallments) {
    const loan = loanMap.get(inst.loan_id);
    if (!loan) continue;
    const charges = computeInstallmentCharges(inst, loan, todayISO, clientDailyLateFee);
    if (charges.isLate) {
      lateCount += 1;
      maxDays = Math.max(maxDays, charges.daysLate);
    }
  }

  if (lateCount >= 2 || maxDays > 15) return 'high';
  if (lateCount === 1) return 'medium';
  return 'low';
}
