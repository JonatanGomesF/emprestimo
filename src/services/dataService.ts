import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type {
  AppSettings,
  Client,
  Installment,
  Loan,
  LoanModality,
  NotificationLog,
  Payment,
  PaymentMethod,
  PaymentType,
  ReceiptData,
  ThemeMode,
} from '../types/database';
import {
  addMonthsISO,
  calculateClientRiskLevel,
  computeInstallmentCharges,
  computeLoanTotals,
  getTodayISO,
} from '../utils/finance';
import { buildPortugueseSeedData } from './seedData';

export interface WorkspaceSnapshot {
  settings: AppSettings;
  clients: Client[];
  loans: Loan[];
  installments: Installment[];
  payments: Payment[];
  notifications: NotificationLog[];
  source: 'supabase' | 'local_preview';
}

const DEFAULT_SETTINGS: AppSettings = {
  id: '00000000-0000-4000-8000-000000000001',
  profile_key: 'default',
  display_name: 'Gestor Financeiro',
  theme: 'dark',
  pix_key: 'contato@credflow.app',
  notifications_enabled: true,
  notify_due_today: true,
  notify_due_3d: true,
  notify_late: true,
};

const LOCAL_STORAGE_KEY = 'credflow_local_preview_v1';

export function getGuestPreviewSnapshot(): WorkspaceSnapshot {
  const seed = buildPortugueseSeedData();
  return {
    settings: { ...DEFAULT_SETTINGS, display_name: 'Visitante' },
    clients: seed.clients,
    loans: seed.loans,
    installments: seed.installments,
    payments: seed.payments,
    notifications: seed.notifications,
    source: 'local_preview',
  };
}

async function requireSupabaseUser() {
  if (!supabase) throw new Error('SUPABASE_NOT_CONFIGURED');
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) {
    throw new Error('Sessão expirada. Faça login novamente com seu e-mail.');
  }
  return data.user;
}

async function requireSupabaseUserId(): Promise<string> {
  const user = await requireSupabaseUser();
  return user.id;
}

function readLocalPreview(): WorkspaceSnapshot {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as WorkspaceSnapshot;
      if (parsed && parsed.settings && Array.isArray(parsed.clients)) {
        return { ...parsed, source: 'local_preview' };
      }
    }
  } catch {
    // ignore corrupted local cache
  }
  const seed = buildPortugueseSeedData();
  const initial: WorkspaceSnapshot = {
    settings: DEFAULT_SETTINGS,
    clients: seed.clients,
    loans: seed.loans,
    installments: seed.installments,
    payments: seed.payments,
    notifications: seed.notifications,
    source: 'local_preview',
  };
  saveLocalPreview(initial);
  return initial;
}

function saveLocalPreview(snapshot: WorkspaceSnapshot) {
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(snapshot));
  } catch {
    // ignore storage quota errors
  }
}

function normalizeClient(row: Record<string, unknown>): Client {
  return {
    id: String(row.id),
    name: String(row.name || ''),
    whatsapp: String(row.whatsapp || ''),
    credit_limit: Number(row.credit_limit || 0),
    notes: String(row.notes || ''),
    risk_level: (row.risk_level as Client['risk_level']) || 'low',
    created_at: String(row.created_at || new Date().toISOString()),
  };
}

function normalizeLoan(row: Record<string, unknown>): Loan {
  return {
    id: String(row.id),
    client_id: String(row.client_id),
    modality: (row.modality as LoanModality) || 'fixed_installments',
    title: String(row.title || ''),
    principal_amount: Number(row.principal_amount || 0),
    interest_rate: Number(row.interest_rate || 0),
    late_fee_percent: Number(row.late_fee_percent ?? 2),
    daily_interest_percent: Number(row.daily_interest_percent ?? 0.333),
    installments_count: Number(row.installments_count || 1),
    status: (row.status as Loan['status']) || 'active',
    due_date: String(row.due_date || getTodayISO()),
    reference_month: String(row.reference_month || getTodayISO().slice(0, 7)),
    created_at: String(row.created_at || new Date().toISOString()),
  };
}

function normalizeInstallment(row: Record<string, unknown>): Installment {
  return {
    id: String(row.id),
    loan_id: String(row.loan_id),
    installment_number: Number(row.installment_number || 1),
    amount: Number(row.amount || 0),
    principal_amount: Number(row.principal_amount || 0),
    interest_amount: Number(row.interest_amount || 0),
    late_fee_amount: Number(row.late_fee_amount || 0),
    due_date: String(row.due_date || getTodayISO()),
    paid_date: row.paid_date ? String(row.paid_date) : null,
    status: (row.status as Installment['status']) || 'pending',
    paid_amount: Number(row.paid_amount || 0),
    created_at: row.created_at ? String(row.created_at) : undefined,
  };
}

function normalizePayment(row: Record<string, unknown>): Payment {
  return {
    id: String(row.id),
    loan_id: String(row.loan_id),
    installment_id: row.installment_id ? String(row.installment_id) : null,
    payment_type: (row.payment_type as PaymentType) || 'interest_and_principal',
    payment_method: (row.payment_method as PaymentMethod) || 'pix',
    original_amount: Number(row.original_amount || 0),
    waived_fees_amount: Number(row.waived_fees_amount || 0),
    final_amount: Number(row.final_amount || 0),
    paid_at: String(row.paid_at || new Date().toISOString()),
    notes: String(row.notes || ''),
  };
}

function normalizeNotification(row: Record<string, unknown>): NotificationLog {
  return {
    id: String(row.id),
    client_id: row.client_id ? String(row.client_id) : null,
    loan_id: row.loan_id ? String(row.loan_id) : null,
    installment_id: row.installment_id ? String(row.installment_id) : null,
    channel: (row.channel as NotificationLog['channel']) || 'push',
    title: String(row.title || ''),
    message: String(row.message || ''),
    status: String(row.status || 'sent'),
    created_at: String(row.created_at || new Date().toISOString()),
  };
}

export async function fetchWorkspaceSnapshot(
  useLocalFallbackIfUnconfigured = false
): Promise<WorkspaceSnapshot> {
  if (!isSupabaseConfigured || !supabase) {
    if (useLocalFallbackIfUnconfigured) {
      return readLocalPreview();
    }
    throw new Error('SUPABASE_NOT_CONFIGURED');
  }

  const authUser = await requireSupabaseUser();
  const userId = authUser.id;
  const metaName =
    typeof authUser.user_metadata?.display_name === 'string' &&
    authUser.user_metadata.display_name.trim()
      ? authUser.user_metadata.display_name.trim()
      : DEFAULT_SETTINGS.display_name;

  const [settingsRes, clientsRes, loansRes, installmentsRes, paymentsRes, notifRes] =
    await Promise.all([
      supabase.from('settings').select('*').eq('user_id', userId).maybeSingle(),
      supabase.from('clients').select('*').order('created_at', { ascending: false }),
      supabase.from('loans').select('*').order('created_at', { ascending: false }),
      supabase.from('installments').select('*').order('due_date', { ascending: true }),
      supabase.from('payments').select('*').order('paid_at', { ascending: false }),
      supabase
        .from('notifications_log')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(40),
    ]);

  const errors = [
    settingsRes.error,
    clientsRes.error,
    loansRes.error,
    installmentsRes.error,
    paymentsRes.error,
    notifRes.error,
  ].filter(Boolean);

  if (errors.length > 0) {
    const first = errors[0]!;
    throw new Error(first.message || 'Erro ao consultar tabelas no Supabase.');
  }

  let settings: AppSettings = settingsRes.data
    ? (settingsRes.data as AppSettings)
    : { ...DEFAULT_SETTINGS, display_name: metaName };

  if (!settingsRes.data) {
    const { data: insertedSettings } = await supabase
      .from('settings')
      .upsert(
        {
          user_id: userId,
          profile_key: 'default',
          display_name: metaName,
          theme: DEFAULT_SETTINGS.theme,
          pix_key: DEFAULT_SETTINGS.pix_key,
          notifications_enabled: true,
          notify_due_today: true,
          notify_due_3d: true,
          notify_late: true,
        },
        { onConflict: 'user_id' }
      )
      .select()
      .maybeSingle();

    if (insertedSettings) {
      settings = insertedSettings as AppSettings;
    }
  }

  return {
    settings,
    clients: (clientsRes.data || []).map((r) => normalizeClient(r as Record<string, unknown>)),
    loans: (loansRes.data || []).map((r) => normalizeLoan(r as Record<string, unknown>)),
    installments: (installmentsRes.data || []).map((r) =>
      normalizeInstallment(r as Record<string, unknown>)
    ),
    payments: (paymentsRes.data || []).map((r) => normalizePayment(r as Record<string, unknown>)),
    notifications: (notifRes.data || []).map((r) =>
      normalizeNotification(r as Record<string, unknown>)
    ),
    source: 'supabase',
  };
}

export async function seedDatabaseWithPortugueseDemo(
  useLocalMode: boolean
): Promise<void> {
  const seed = buildPortugueseSeedData();

  if (useLocalMode || !isSupabaseConfigured || !supabase) {
    const current = readLocalPreview();
    saveLocalPreview({
      ...current,
      clients: seed.clients,
      loans: seed.loans,
      installments: seed.installments,
      payments: seed.payments,
      notifications: seed.notifications,
    });
    return;
  }

  const userId = await requireSupabaseUserId();

  // Insert in dependency order scoped to current user_id
  const { error: clientsErr } = await supabase
    .from('clients')
    .insert(seed.clients.map((c) => ({ ...c, user_id: userId })));
  if (clientsErr) throw new Error(`Erro ao popular clientes: ${clientsErr.message}`);

  const { error: loansErr } = await supabase
    .from('loans')
    .insert(seed.loans.map((l) => ({ ...l, user_id: userId })));
  if (loansErr) throw new Error(`Erro ao popular contratos: ${loansErr.message}`);

  const { error: instErr } = await supabase
    .from('installments')
    .insert(seed.installments.map((i) => ({ ...i, user_id: userId })));
  if (instErr) throw new Error(`Erro ao popular parcelas: ${instErr.message}`);

  const { error: payErr } = await supabase
    .from('payments')
    .insert(seed.payments.map((p) => ({ ...p, user_id: userId })));
  if (payErr) throw new Error(`Erro ao popular pagamentos: ${payErr.message}`);

  const { error: notifErr } = await supabase
    .from('notifications_log')
    .insert(seed.notifications.map((n) => ({ ...n, user_id: userId })));
  if (notifErr) throw new Error(`Erro ao popular notificações: ${notifErr.message}`);
}

export async function updateSettingsInDb(
  patch: Partial<AppSettings>,
  useLocalMode: boolean
): Promise<AppSettings> {
  if (useLocalMode || !isSupabaseConfigured || !supabase) {
    const current = readLocalPreview();
    const updated = { ...current.settings, ...patch };
    saveLocalPreview({ ...current, settings: updated });
    return updated;
  }

  const userId = await requireSupabaseUserId();
  const { data, error } = await supabase
    .from('settings')
    .upsert({ user_id: userId, profile_key: 'default', ...patch }, { onConflict: 'user_id' })
    .select()
    .single();

  if (error) throw new Error(`Erro ao salvar configurações: ${error.message}`);
  return data as AppSettings;
}

export async function saveThemePreference(theme: ThemeMode, useLocalMode: boolean) {
  return updateSettingsInDb({ theme }, useLocalMode);
}

export interface ClientPayload {
  id?: string;
  name: string;
  whatsapp: string;
  credit_limit: number;
  notes: string;
}

export async function upsertClientInDb(
  payload: ClientPayload,
  useLocalMode: boolean
): Promise<Client> {
  if (useLocalMode || !isSupabaseConfigured || !supabase) {
    const current = readLocalPreview();
    if (payload.id) {
      const updatedList = current.clients.map((c) =>
        c.id === payload.id
          ? {
              ...c,
              name: payload.name,
              whatsapp: payload.whatsapp,
              credit_limit: payload.credit_limit,
              notes: payload.notes,
            }
          : c
      );
      const found = updatedList.find((c) => c.id === payload.id)!;
      saveLocalPreview({ ...current, clients: updatedList });
      return found;
    }
    const created: Client = {
      id: crypto.randomUUID(),
      name: payload.name,
      whatsapp: payload.whatsapp,
      credit_limit: payload.credit_limit,
      notes: payload.notes,
      risk_level: 'low',
      created_at: new Date().toISOString(),
    };
    saveLocalPreview({ ...current, clients: [created, ...current.clients] });
    return created;
  }

  if (payload.id) {
    const { data, error } = await supabase
      .from('clients')
      .update({
        name: payload.name,
        whatsapp: payload.whatsapp,
        credit_limit: payload.credit_limit,
        notes: payload.notes,
      })
      .eq('id', payload.id)
      .select()
      .single();
    if (error) throw new Error(`Erro ao atualizar cliente: ${error.message}`);
    return normalizeClient(data as Record<string, unknown>);
  }

  const userId = await requireSupabaseUserId();
  const { data, error } = await supabase
    .from('clients')
    .insert({
      user_id: userId,
      name: payload.name,
      whatsapp: payload.whatsapp,
      credit_limit: payload.credit_limit,
      notes: payload.notes,
      risk_level: 'low',
    })
    .select()
    .single();
  if (error) throw new Error(`Erro ao cadastrar cliente: ${error.message}`);
  return normalizeClient(data as Record<string, unknown>);
}

export async function deleteClientInDb(clientId: string, useLocalMode: boolean): Promise<void> {
  if (useLocalMode || !isSupabaseConfigured || !supabase) {
    const current = readLocalPreview();
    const removedLoanIds = new Set(
      current.loans.filter((l) => l.client_id === clientId).map((l) => l.id)
    );
    saveLocalPreview({
      ...current,
      clients: current.clients.filter((c) => c.id !== clientId),
      loans: current.loans.filter((l) => l.client_id !== clientId),
      installments: current.installments.filter((i) => !removedLoanIds.has(i.loan_id)),
      payments: current.payments.filter((p) => !removedLoanIds.has(p.loan_id)),
    });
    return;
  }

  const { error } = await supabase.from('clients').delete().eq('id', clientId);
  if (error) throw new Error(`Erro ao excluir cliente: ${error.message}`);
}

export interface CreateLoanPayload {
  client_id: string;
  modality: LoanModality;
  title: string;
  principal_amount: number;
  interest_rate: number;
  installments_count: number;
  first_due_date: string;
  installment_due_dates?: string[];
  late_fee_percent?: number;
  daily_interest_percent?: number;
}

export async function createLoanInDb(
  payload: CreateLoanPayload,
  useLocalMode: boolean
): Promise<{ loan: Loan; installments: Installment[] }> {
  const count = payload.modality === 'open_credit' ? 1 : Math.max(1, payload.installments_count);
  const principalPerInst = Number((payload.principal_amount / count).toFixed(2));
  const totalInterest = Number(
    ((payload.principal_amount * payload.interest_rate) / 100).toFixed(2)
  );
  const interestPerInst =
    payload.modality === 'open_credit'
      ? totalInterest
      : Number((totalInterest / count).toFixed(2));

  const loanId = crypto.randomUUID();
  const today = getTodayISO();

  const resolvedDates = Array.from({ length: count }, (_, idx) => {
    const custom = payload.installment_due_dates?.[idx];
    return custom || addMonthsISO(payload.first_due_date, idx);
  });
  const earliestDueDate = [...resolvedDates].sort()[0] || payload.first_due_date;
  const referenceMonth = earliestDueDate.slice(0, 7);
  const hasAnyLate = resolvedDates.some((d) => d < today);

  const newLoan: Loan = {
    id: loanId,
    client_id: payload.client_id,
    modality: payload.modality,
    title: payload.title.trim() || 'Contrato de Empréstimo',
    principal_amount: payload.principal_amount,
    interest_rate: payload.interest_rate,
    late_fee_percent: payload.late_fee_percent ?? 2,
    daily_interest_percent: payload.daily_interest_percent ?? 0.333,
    installments_count: count,
    status: hasAnyLate ? 'late' : 'active',
    due_date: earliestDueDate,
    reference_month: referenceMonth,
    created_at: new Date().toISOString(),
  };

  const generatedInstallments: Installment[] = resolvedDates.map((due, idx) => {
    const isLast = idx === count - 1;
    const pSlice = isLast
      ? Number((payload.principal_amount - principalPerInst * (count - 1)).toFixed(2))
      : principalPerInst;
    const iSlice = interestPerInst;
    const amount = Number((pSlice + iSlice).toFixed(2));
    return {
      id: crypto.randomUUID(),
      loan_id: loanId,
      installment_number: idx + 1,
      amount,
      principal_amount: pSlice,
      interest_amount: iSlice,
      late_fee_amount: 0,
      due_date: due,
      paid_date: null,
      status: due < today ? 'late' : 'pending',
      paid_amount: 0,
    };
  });

  if (useLocalMode || !isSupabaseConfigured || !supabase) {
    const current = readLocalPreview();
    const updatedLoans = [newLoan, ...current.loans];
    const updatedInstallments = [...current.installments, ...generatedInstallments];
    const clientLoans = updatedLoans.filter((l) => l.client_id === payload.client_id);
    const risk = calculateClientRiskLevel(clientLoans, updatedInstallments, today);

    saveLocalPreview({
      ...current,
      loans: updatedLoans,
      installments: updatedInstallments,
      clients: current.clients.map((c) =>
        c.id === payload.client_id ? { ...c, risk_level: risk } : c
      ),
    });
    return { loan: newLoan, installments: generatedInstallments };
  }

  const userId = await requireSupabaseUserId();
  const { data: insertedLoan, error: loanErr } = await supabase
    .from('loans')
    .insert({
      id: newLoan.id,
      user_id: userId,
      client_id: newLoan.client_id,
      modality: newLoan.modality,
      title: newLoan.title,
      principal_amount: newLoan.principal_amount,
      interest_rate: newLoan.interest_rate,
      late_fee_percent: newLoan.late_fee_percent,
      daily_interest_percent: newLoan.daily_interest_percent,
      installments_count: newLoan.installments_count,
      status: newLoan.status,
      due_date: newLoan.due_date,
      reference_month: newLoan.reference_month,
    })
    .select()
    .single();
  if (loanErr) throw new Error(`Erro ao criar contrato: ${loanErr.message}`);

  const { data: insertedInsts, error: instErr } = await supabase
    .from('installments')
    .insert(generatedInstallments.map((inst) => ({ ...inst, user_id: userId })))
    .select();
  if (instErr) throw new Error(`Erro ao gerar parcelas: ${instErr.message}`);

  return {
    loan: normalizeLoan(insertedLoan as Record<string, unknown>),
    installments: (insertedInsts || []).map((i) =>
      normalizeInstallment(i as Record<string, unknown>)
    ),
  };
}

export interface RecordPaymentParams {
  loan: Loan;
  client: Client;
  loanInstallments: Installment[];
  clientAllLoans: Loan[];
  clientAllInstallments: Installment[];
  targetInstallmentId: string | null;
  paymentType: PaymentType;
  paymentMethod: PaymentMethod;
  paidDate: string;
  partialAmount: number | null;
  waiveFees: boolean;
  notes: string;
  useLocalMode: boolean;
}

export async function recordLoanPaymentInDb(
  params: RecordPaymentParams
): Promise<ReceiptData> {
  const {
    loan,
    client,
    loanInstallments,
    clientAllLoans,
    clientAllInstallments,
    targetInstallmentId,
    paymentType,
    paymentMethod,
    paidDate,
    partialAmount,
    waiveFees,
    notes,
    useLocalMode,
  } = params;

  const today = getTodayISO();
  const sortedOpen = [...loanInstallments]
    .filter((i) => i.status !== 'paid' && i.paid_amount < i.amount)
    .sort((a, b) => a.due_date.localeCompare(b.due_date));

  const targetInst =
    (targetInstallmentId
      ? sortedOpen.find((i) => i.id === targetInstallmentId)
      : sortedOpen[0]) || sortedOpen[0] || null;

  const targetCharges = targetInst
    ? computeInstallmentCharges(targetInst, loan, today)
    : null;

  const loanTotals = computeLoanTotals(loan, loanInstallments, [], today);

  let originalAmount = 0;
  let waivedFeesAmount = 0;

  if (paymentType === 'full_payoff') {
    originalAmount = loanTotals.totalDue;
    waivedFeesAmount = waiveFees ? loanTotals.totalLateCharges : 0;
  } else if (targetInst && targetCharges) {
    if (paymentType === 'interest_only') {
      const interestDue = Number(targetInst.interest_amount || 0);
      originalAmount = Number((interestDue + targetCharges.totalLateCharges).toFixed(2));
      waivedFeesAmount = waiveFees ? targetCharges.totalLateCharges : 0;
    } else if (paymentType === 'principal_only') {
      const principalDue = Math.min(
        targetCharges.baseRemaining,
        Number(targetInst.principal_amount || targetCharges.baseRemaining)
      );
      originalAmount = Number((principalDue + targetCharges.totalLateCharges).toFixed(2));
      waivedFeesAmount = waiveFees ? targetCharges.totalLateCharges : 0;
    } else {
      originalAmount = targetCharges.totalDue;
      waivedFeesAmount = waiveFees ? targetCharges.totalLateCharges : 0;
    }
  }

  const computedDefaultFinal = Math.max(0, Number((originalAmount - waivedFeesAmount).toFixed(2)));
  const finalAmount =
    partialAmount !== null && partialAmount > 0
      ? Number(partialAmount.toFixed(2))
      : computedDefaultFinal;

  const effectiveType: PaymentType =
    partialAmount !== null && partialAmount > 0 && paymentType !== 'full_payoff'
      ? 'partial'
      : paymentType;

  const paymentRow: Payment = {
    id: crypto.randomUUID(),
    loan_id: loan.id,
    installment_id: targetInst ? targetInst.id : null,
    payment_type: effectiveType,
    payment_method: paymentMethod,
    original_amount: originalAmount,
    waived_fees_amount: waivedFeesAmount,
    final_amount: finalAmount,
    paid_at: `${paidDate}T12:00:00.000Z`,
    notes: notes.trim(),
  };

  // Update installments in memory to persist cleanly
  const updatedInstMap = new Map<string, Installment>(
    loanInstallments.map((inst) => [inst.id, { ...inst }])
  );

  if (paymentType === 'full_payoff' && (partialAmount === null || partialAmount >= computedDefaultFinal)) {
    for (const inst of sortedOpen) {
      const copy = updatedInstMap.get(inst.id)!;
      copy.paid_amount = copy.amount;
      copy.status = 'paid';
      copy.paid_date = paidDate;
      if (waiveFees) copy.late_fee_amount = 0;
    }
  } else if (paymentType === 'interest_only' && targetInst && loan.modality === 'open_credit') {
    // Open credit interest renewal: advance due_date by 1 month and clear late fees
    const copy = updatedInstMap.get(targetInst.id)!;
    copy.due_date = addMonthsISO(
      copy.due_date < today ? today : copy.due_date,
      1
    );
    copy.status = 'pending';
    copy.late_fee_amount = 0;
  } else {
    // Allocate payment sequentially starting from targetInst, then remaining open installments
    const orderedQueue = targetInst
      ? [targetInst, ...sortedOpen.filter((i) => i.id !== targetInst.id)]
      : sortedOpen;

    let remainingCredit = finalAmount;
    for (const inst of orderedQueue) {
      if (remainingCredit <= 0.009) break;
      const copy = updatedInstMap.get(inst.id)!;
      const charges = computeInstallmentCharges(copy, loan, today);
      const lateFeeToCover = waiveFees ? 0 : charges.totalLateCharges;

      if (waiveFees) {
        copy.late_fee_amount = 0;
      }

      // First cover late fees if not waived
      const feePaid = Math.min(remainingCredit, lateFeeToCover);
      remainingCredit = Number((remainingCredit - feePaid).toFixed(2));
      if (copy.late_fee_amount > 0 && feePaid > 0) {
        copy.late_fee_amount = Math.max(0, Number((copy.late_fee_amount - feePaid).toFixed(2)));
      }

      if (remainingCredit <= 0.009) break;

      const baseNeeded = Math.max(0, copy.amount - copy.paid_amount);
      const basePaid = Math.min(remainingCredit, baseNeeded);
      copy.paid_amount = Number((copy.paid_amount + basePaid).toFixed(2));
      remainingCredit = Number((remainingCredit - basePaid).toFixed(2));

      if (copy.paid_amount >= copy.amount - 0.01) {
        copy.paid_amount = copy.amount;
        copy.status = 'paid';
        copy.paid_date = paidDate;
        copy.late_fee_amount = 0;
      }
    }
  }

  const updatedLoanInstallments = Array.from(updatedInstMap.values());
  const nextLoanTotals = computeLoanTotals(loan, updatedLoanInstallments, [paymentRow], today);
  const updatedLoanStatus: Loan['status'] =
    nextLoanTotals.effectiveStatus === 'paid'
      ? 'paid'
      : nextLoanTotals.effectiveStatus === 'late'
      ? 'late'
      : 'active';

  const updatedLoan: Loan = {
    ...loan,
    status: updatedLoanStatus,
    due_date: nextLoanTotals.nextDueDate,
  };

  // Recalculate client risk level across all their loans
  const mergedClientInstallments = [
    ...clientAllInstallments.filter((i) => i.loan_id !== loan.id),
    ...updatedLoanInstallments,
  ];
  const updatedRisk = calculateClientRiskLevel(
    clientAllLoans.map((l) => (l.id === loan.id ? updatedLoan : l)),
    mergedClientInstallments,
    today
  );

  if (useLocalMode || !isSupabaseConfigured || !supabase) {
    const current = readLocalPreview();
    saveLocalPreview({
      ...current,
      payments: [paymentRow, ...current.payments],
      installments: current.installments.map((i) => updatedInstMap.get(i.id) || i),
      loans: current.loans.map((l) => (l.id === loan.id ? updatedLoan : l)),
      clients: current.clients.map((c) =>
        c.id === client.id ? { ...c, risk_level: updatedRisk } : c
      ),
    });

    return {
      payment: paymentRow,
      client: { ...client, risk_level: updatedRisk },
      loan: updatedLoan,
      installment: targetInst ? updatedInstMap.get(targetInst.id) || targetInst : null,
      remainingBalance: nextLoanTotals.totalDue,
    };
  }

  const userId = await requireSupabaseUserId();
  const { error: payErr } = await supabase
    .from('payments')
    .insert({ ...paymentRow, user_id: userId });
  if (payErr) throw new Error(`Erro ao registrar pagamento: ${payErr.message}`);

  for (const inst of updatedLoanInstallments) {
    const { error: instErr } = await supabase
      .from('installments')
      .update({
        paid_amount: inst.paid_amount,
        paid_date: inst.paid_date,
        status: inst.status,
        late_fee_amount: inst.late_fee_amount,
        due_date: inst.due_date,
      })
      .eq('id', inst.id);
    if (instErr) throw new Error(`Erro ao atualizar parcela: ${instErr.message}`);
  }

  const { error: loanErr } = await supabase
    .from('loans')
    .update({ status: updatedLoan.status, due_date: updatedLoan.due_date })
    .eq('id', loan.id);
  if (loanErr) throw new Error(`Erro ao atualizar contrato: ${loanErr.message}`);

  const { error: clientErr } = await supabase
    .from('clients')
    .update({ risk_level: updatedRisk })
    .eq('id', client.id);
  if (clientErr) throw new Error(`Erro ao atualizar risco do cliente: ${clientErr.message}`);

  return {
    payment: paymentRow,
    client: { ...client, risk_level: updatedRisk },
    loan: updatedLoan,
    installment: targetInst ? updatedInstMap.get(targetInst.id) || targetInst : null,
    remainingBalance: nextLoanTotals.totalDue,
  };
}

export async function logNotificationInDb(
  entry: Omit<NotificationLog, 'id' | 'created_at'>,
  useLocalMode: boolean
): Promise<NotificationLog> {
  const full: NotificationLog = {
    ...entry,
    id: crypto.randomUUID(),
    created_at: new Date().toISOString(),
  };

  if (useLocalMode || !isSupabaseConfigured || !supabase) {
    const current = readLocalPreview();
    saveLocalPreview({
      ...current,
      notifications: [full, ...current.notifications].slice(0, 40),
    });
    return full;
  }

  const userId = await requireSupabaseUserId();
  const { data, error } = await supabase
    .from('notifications_log')
    .insert({
      user_id: userId,
      client_id: entry.client_id,
      loan_id: entry.loan_id,
      installment_id: entry.installment_id,
      channel: entry.channel,
      title: entry.title,
      message: entry.message,
      status: entry.status,
    })
    .select()
    .single();
  if (error) throw new Error(`Erro ao registrar notificação: ${error.message}`);
  return normalizeNotification(data as Record<string, unknown>);
}
