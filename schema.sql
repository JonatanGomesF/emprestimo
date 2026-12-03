-- ============================================================================
-- CredFlow - Schema SQL Completo com Sessão por Usuário (Phone/SMS Auth + RLS)
-- Execute este script no SQL Editor do seu projeto Supabase.
-- Seguro para rodar tanto em banco novo quanto para migrar tabelas já criadas.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Configurações / Perfil por Usuário
CREATE TABLE IF NOT EXISTS public.settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  profile_key text NOT NULL DEFAULT 'default',
  display_name text NOT NULL DEFAULT 'Operador Financeiro',
  theme text NOT NULL DEFAULT 'dark' CHECK (theme IN ('dark', 'light')),
  pix_key text NOT NULL DEFAULT '',
  notifications_enabled boolean NOT NULL DEFAULT true,
  notify_due_today boolean NOT NULL DEFAULT true,
  notify_due_3d boolean NOT NULL DEFAULT true,
  notify_late boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 2. Clientes
CREATE TABLE IF NOT EXISTS public.clients (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL,
  whatsapp text NOT NULL,
  credit_limit numeric(12,2) NOT NULL DEFAULT 0,
  notes text DEFAULT '',
  risk_level text NOT NULL DEFAULT 'low' CHECK (risk_level IN ('low', 'medium', 'high')),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 3. Contratos / Empréstimos
CREATE TABLE IF NOT EXISTS public.loans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  client_id uuid NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
  modality text NOT NULL CHECK (modality IN ('fixed_installments', 'open_credit', 'installment_sales')),
  title text DEFAULT '',
  principal_amount numeric(12,2) NOT NULL CHECK (principal_amount >= 0),
  interest_rate numeric(6,2) NOT NULL DEFAULT 0 CHECK (interest_rate >= 0),
  late_fee_percent numeric(6,2) NOT NULL DEFAULT 2.00 CHECK (late_fee_percent >= 0),
  daily_interest_percent numeric(6,3) NOT NULL DEFAULT 0.333 CHECK (daily_interest_percent >= 0),
  installments_count integer NOT NULL DEFAULT 1 CHECK (installments_count >= 1),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'late', 'paid', 'cancelled')),
  due_date date NOT NULL,
  reference_month text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 4. Parcelas
CREATE TABLE IF NOT EXISTS public.installments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  loan_id uuid NOT NULL REFERENCES public.loans(id) ON DELETE CASCADE,
  installment_number integer NOT NULL,
  amount numeric(12,2) NOT NULL CHECK (amount >= 0),
  principal_amount numeric(12,2) NOT NULL DEFAULT 0 CHECK (principal_amount >= 0),
  interest_amount numeric(12,2) NOT NULL DEFAULT 0 CHECK (interest_amount >= 0),
  late_fee_amount numeric(12,2) NOT NULL DEFAULT 0 CHECK (late_fee_amount >= 0),
  due_date date NOT NULL,
  paid_date date,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('paid', 'late', 'pending')),
  paid_amount numeric(12,2) NOT NULL DEFAULT 0 CHECK (paid_amount >= 0),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 5. Log Financeiro de Pagamentos
CREATE TABLE IF NOT EXISTS public.payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  loan_id uuid NOT NULL REFERENCES public.loans(id) ON DELETE CASCADE,
  installment_id uuid REFERENCES public.installments(id) ON DELETE SET NULL,
  payment_type text NOT NULL CHECK (payment_type IN ('interest_only', 'principal_only', 'interest_and_principal', 'full_payoff', 'partial')),
  payment_method text NOT NULL CHECK (payment_method IN ('pix', 'cash', 'card', 'transfer')),
  original_amount numeric(12,2) NOT NULL DEFAULT 0,
  waived_fees_amount numeric(12,2) NOT NULL DEFAULT 0,
  final_amount numeric(12,2) NOT NULL DEFAULT 0,
  paid_at timestamptz NOT NULL DEFAULT now(),
  notes text DEFAULT ''
);

-- 6. Log de Notificações e Cobranças
CREATE TABLE IF NOT EXISTS public.notifications_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  client_id uuid REFERENCES public.clients(id) ON DELETE CASCADE,
  loan_id uuid REFERENCES public.loans(id) ON DELETE CASCADE,
  installment_id uuid REFERENCES public.installments(id) ON DELETE CASCADE,
  channel text NOT NULL DEFAULT 'push' CHECK (channel IN ('push', 'whatsapp', 'system')),
  title text NOT NULL,
  message text NOT NULL,
  status text NOT NULL DEFAULT 'sent',
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Migração segura caso as tabelas já tenham sido criadas anteriormente sem user_id
ALTER TABLE public.settings ADD COLUMN IF NOT EXISTS user_id uuid DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE public.clients ADD COLUMN IF NOT EXISTS user_id uuid DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE public.loans ADD COLUMN IF NOT EXISTS user_id uuid DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE public.installments ADD COLUMN IF NOT EXISTS user_id uuid DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE public.payments ADD COLUMN IF NOT EXISTS user_id uuid DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE public.notifications_log ADD COLUMN IF NOT EXISTS user_id uuid DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE;

ALTER TABLE public.settings DROP CONSTRAINT IF EXISTS settings_profile_key_key;
CREATE UNIQUE INDEX IF NOT EXISTS idx_settings_user_id ON public.settings(user_id);

-- Índices para performance das consultas por usuário
CREATE INDEX IF NOT EXISTS idx_clients_user ON public.clients(user_id);
CREATE INDEX IF NOT EXISTS idx_clients_risk ON public.clients(risk_level);
CREATE INDEX IF NOT EXISTS idx_loans_user ON public.loans(user_id);
CREATE INDEX IF NOT EXISTS idx_loans_client ON public.loans(client_id);
CREATE INDEX IF NOT EXISTS idx_loans_month ON public.loans(reference_month);
CREATE INDEX IF NOT EXISTS idx_loans_modality ON public.loans(modality);
CREATE INDEX IF NOT EXISTS idx_loans_status ON public.loans(status);
CREATE INDEX IF NOT EXISTS idx_installments_user ON public.installments(user_id);
CREATE INDEX IF NOT EXISTS idx_installments_loan ON public.installments(loan_id);
CREATE INDEX IF NOT EXISTS idx_installments_due_date ON public.installments(due_date);
CREATE INDEX IF NOT EXISTS idx_installments_status ON public.installments(status);
CREATE INDEX IF NOT EXISTS idx_payments_user ON public.payments(user_id);
CREATE INDEX IF NOT EXISTS idx_payments_loan ON public.payments(loan_id);
CREATE INDEX IF NOT EXISTS idx_payments_paid_at ON public.payments(paid_at);
CREATE INDEX IF NOT EXISTS idx_notifications_user ON public.notifications_log(user_id);
CREATE INDEX IF NOT EXISTS idx_notifications_created ON public.notifications_log(created_at DESC);

-- Trigger para atualizar updated_at em settings
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_settings_updated_at ON public.settings;
CREATE TRIGGER trg_settings_updated_at
  BEFORE UPDATE ON public.settings
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- Políticas RLS isoladas por usuário autenticado (auth.uid() = user_id)
ALTER TABLE public.settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.clients ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.loans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.installments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications_log ENABLE ROW LEVEL SECURITY;

-- Remove políticas abertas antigas, se existirem
DROP POLICY IF EXISTS "allow_all_settings" ON public.settings;
DROP POLICY IF EXISTS "allow_all_clients" ON public.clients;
DROP POLICY IF EXISTS "allow_all_loans" ON public.loans;
DROP POLICY IF EXISTS "allow_all_installments" ON public.installments;
DROP POLICY IF EXISTS "allow_all_payments" ON public.payments;
DROP POLICY IF EXISTS "allow_all_notifications_log" ON public.notifications_log;

DROP POLICY IF EXISTS "users_own_settings" ON public.settings;
CREATE POLICY "users_own_settings" ON public.settings
  FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "users_own_clients" ON public.clients;
CREATE POLICY "users_own_clients" ON public.clients
  FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "users_own_loans" ON public.loans;
CREATE POLICY "users_own_loans" ON public.loans
  FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "users_own_installments" ON public.installments;
CREATE POLICY "users_own_installments" ON public.installments
  FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "users_own_payments" ON public.payments;
CREATE POLICY "users_own_payments" ON public.payments
  FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "users_own_notifications_log" ON public.notifications_log;
CREATE POLICY "users_own_notifications_log" ON public.notifications_log
  FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- Permissões explícitas apenas para usuários autenticados
REVOKE ALL ON TABLE
  public.settings,
  public.clients,
  public.loans,
  public.installments,
  public.payments,
  public.notifications_log
FROM anon;

GRANT USAGE ON SCHEMA public TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  public.settings,
  public.clients,
  public.loans,
  public.installments,
  public.payments,
  public.notifications_log
TO authenticated;
