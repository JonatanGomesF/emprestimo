export type ThemeMode = 'dark' | 'light';

export type LoanModality = 'fixed_installments' | 'open_credit' | 'installment_sales';

export type RiskLevel = 'low' | 'medium' | 'high';

export type LoanStatus = 'active' | 'late' | 'paid' | 'cancelled';

export type InstallmentStatus = 'paid' | 'late' | 'pending';

export type PaymentType =
  | 'interest_only'
  | 'principal_only'
  | 'interest_and_principal'
  | 'full_payoff'
  | 'partial';

export type PaymentMethod = 'pix' | 'cash' | 'card' | 'transfer';

export type NotificationChannel = 'push' | 'whatsapp' | 'system';

export type SubscriptionStatus = 'trial' | 'active' | 'expired';

export interface UserSubscription {
  id: string;
  user_id: string;
  email: string;
  status: SubscriptionStatus;
  trial_ends_at: string;
  paid_at: string | null;
  subscription_expires_at?: string | null;
  amount_paid: number | null;
  mp_payment_id: string | null;
  mp_qr_code: string | null;
  mp_qr_code_base64: string | null;
  mp_ticket_url: string | null;
  created_at: string;
  updated_at: string;
}

export interface AppSettings {
  id: string;
  user_id?: string;
  profile_key: string;
  display_name: string;
  theme: ThemeMode;
  pix_key: string;
  notifications_enabled: boolean;
  notify_due_today: boolean;
  notify_due_3d: boolean;
  notify_late: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface Client {
  id: string;
  name: string;
  whatsapp: string;
  credit_limit: number;
  daily_late_fee: number;
  notes: string;
  risk_level: RiskLevel;
  created_at: string;
}

export interface Loan {
  id: string;
  client_id: string;
  modality: LoanModality;
  title: string;
  principal_amount: number;
  interest_rate: number;
  late_fee_percent: number;
  daily_interest_percent: number;
  daily_late_fee: number;
  installments_count: number;
  status: LoanStatus;
  due_date: string;
  reference_month: string;
  created_at: string;
}

export interface Installment {
  id: string;
  loan_id: string;
  installment_number: number;
  amount: number;
  principal_amount: number;
  interest_amount: number;
  late_fee_amount: number;
  principal_paid: number;
  interest_paid: number;
  late_fee_paid: number;
  due_date: string;
  paid_date: string | null;
  status: InstallmentStatus;
  paid_amount: number;
  created_at?: string;
}

export interface Payment {
  id: string;
  loan_id: string;
  installment_id: string | null;
  payment_type: PaymentType;
  payment_method: PaymentMethod;
  original_amount: number;
  waived_fees_amount: number;
  final_amount: number;
  principal_paid_amount: number;
  interest_paid_amount: number;
  late_fee_paid_amount: number;
  remaining_balance_after: number | null;
  paid_at: string;
  notes: string;
}

export interface NotificationLog {
  id: string;
  client_id: string | null;
  loan_id: string | null;
  installment_id: string | null;
  channel: NotificationChannel;
  title: string;
  message: string;
  status: string;
  created_at: string;
}

export interface ReceiptData {
  payment: Payment;
  client: Client;
  loan: Loan;
  installment?: Installment | null;
  remainingBalance: number;
}
