-- ============================================================================
-- CredFlow - Schema SQL Completo (Auth E-mail + RLS + Assinatura Pix R$40 MP)
-- Execute este script no SQL Editor do seu projeto Supabase.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Assinaturas / Controle de Teste (3 dias) e Pagamento Pix R$ 40,00
CREATE TABLE IF NOT EXISTS public.subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid UNIQUE NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  email text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'trial' CHECK (status IN ('trial', 'active', 'expired')),
  trial_ends_at timestamptz NOT NULL DEFAULT (now() + interval '3 days'),
  paid_at timestamptz,
  subscription_expires_at timestamptz,
  amount_paid numeric(10,2),
  mp_payment_id text,
  mp_qr_code text,
  mp_qr_code_base64 text,
  mp_ticket_url text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 2. Configurações / Perfil por Usuário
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

-- 3. Clientes
CREATE TABLE IF NOT EXISTS public.clients (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL,
  whatsapp text NOT NULL,
  credit_limit numeric(12,2) NOT NULL DEFAULT 0,
  daily_late_fee numeric(12,2) NOT NULL DEFAULT 0,
  notes text DEFAULT '',
  risk_level text NOT NULL DEFAULT 'low' CHECK (risk_level IN ('low', 'medium', 'high')),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 4. Contratos / Empréstimos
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
  daily_late_fee numeric(12,2) NOT NULL DEFAULT 0 CHECK (daily_late_fee >= 0),
  installments_count integer NOT NULL DEFAULT 1 CHECK (installments_count >= 1),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'late', 'paid', 'cancelled')),
  due_date date NOT NULL,
  reference_month text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 5. Parcelas
CREATE TABLE IF NOT EXISTS public.installments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  loan_id uuid NOT NULL REFERENCES public.loans(id) ON DELETE CASCADE,
  installment_number integer NOT NULL,
  amount numeric(12,2) NOT NULL CHECK (amount >= 0),
  principal_amount numeric(12,2) NOT NULL DEFAULT 0 CHECK (principal_amount >= 0),
  interest_amount numeric(12,2) NOT NULL DEFAULT 0 CHECK (interest_amount >= 0),
  late_fee_amount numeric(12,2) NOT NULL DEFAULT 0 CHECK (late_fee_amount >= 0),
  principal_paid numeric(12,2) NOT NULL DEFAULT 0 CHECK (principal_paid >= 0),
  interest_paid numeric(12,2) NOT NULL DEFAULT 0 CHECK (interest_paid >= 0),
  late_fee_paid numeric(12,2) NOT NULL DEFAULT 0 CHECK (late_fee_paid >= 0),
  due_date date NOT NULL,
  paid_date date,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('paid', 'late', 'pending')),
  paid_amount numeric(12,2) NOT NULL DEFAULT 0 CHECK (paid_amount >= 0),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 6. Log Financeiro de Pagamentos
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
  principal_paid_amount numeric(12,2) NOT NULL DEFAULT 0,
  interest_paid_amount numeric(12,2) NOT NULL DEFAULT 0,
  late_fee_paid_amount numeric(12,2) NOT NULL DEFAULT 0,
  remaining_balance_after numeric(12,2),
  paid_at timestamptz NOT NULL DEFAULT now(),
  notes text DEFAULT ''
);

-- 7. Log de Notificações e Cobranças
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

-- Migração não destrutiva: diária individual e separação de juros/principal
ALTER TABLE public.clients ADD COLUMN IF NOT EXISTS daily_late_fee numeric(12,2) NOT NULL DEFAULT 0;
ALTER TABLE public.loans ADD COLUMN IF NOT EXISTS daily_late_fee numeric(12,2) NOT NULL DEFAULT 0;
ALTER TABLE public.installments ADD COLUMN IF NOT EXISTS principal_paid numeric(12,2) NOT NULL DEFAULT 0;
ALTER TABLE public.installments ADD COLUMN IF NOT EXISTS interest_paid numeric(12,2) NOT NULL DEFAULT 0;
ALTER TABLE public.installments ADD COLUMN IF NOT EXISTS late_fee_paid numeric(12,2) NOT NULL DEFAULT 0;
ALTER TABLE public.payments ADD COLUMN IF NOT EXISTS principal_paid_amount numeric(12,2) NOT NULL DEFAULT 0;
ALTER TABLE public.payments ADD COLUMN IF NOT EXISTS interest_paid_amount numeric(12,2) NOT NULL DEFAULT 0;
ALTER TABLE public.payments ADD COLUMN IF NOT EXISTS late_fee_paid_amount numeric(12,2) NOT NULL DEFAULT 0;
ALTER TABLE public.payments ADD COLUMN IF NOT EXISTS remaining_balance_after numeric(12,2);

-- Backfill seguro de parcelas já quitadas antes desta migração (preserva histórico)
UPDATE public.installments
SET
  principal_paid = principal_amount,
  interest_paid = interest_amount
WHERE status = 'paid'
  AND paid_amount >= amount - 0.01
  AND principal_paid = 0
  AND interest_paid = 0;

-- Índices para performance
CREATE INDEX IF NOT EXISTS idx_subscriptions_user ON public.subscriptions(user_id);
CREATE INDEX IF NOT EXISTS idx_subscriptions_status ON public.subscriptions(status);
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

-- Trigger para atualizar updated_at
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

DROP TRIGGER IF EXISTS trg_subscriptions_updated_at ON public.subscriptions;
CREATE TRIGGER trg_subscriptions_updated_at
  BEFORE UPDATE ON public.subscriptions
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- Trigger para NOVOS cadastros: ganham automaticamente 3 dias de teste gratuito
-- (Admin jonatan.jc1919@gmail.com liberado definitivamente).
CREATE OR REPLACE FUNCTION public.handle_new_user_subscription()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_is_admin boolean;
BEGIN
  v_is_admin := lower(coalesce(NEW.email, '')) = 'jonatan.jc1919@gmail.com';

  INSERT INTO public.subscriptions (
    user_id,
    email,
    status,
    trial_ends_at,
    paid_at,
    amount_paid
  )
  VALUES (
    NEW.id,
    coalesce(NEW.email, ''),
    CASE WHEN v_is_admin THEN 'active' ELSE 'trial' END,
    CASE WHEN v_is_admin THEN now() + interval '100 years' ELSE now() + interval '3 days' END,
    CASE WHEN v_is_admin THEN now() ELSE NULL END,
    CASE WHEN v_is_admin THEN 0 ELSE NULL END
  )
  ON CONFLICT (user_id) DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created_subscription ON auth.users;
CREATE TRIGGER on_auth_user_created_subscription
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user_subscription();

-- Backfill para USUÁRIOS JÁ CADASTRADOS antes desta regra:
-- Usuários já existentes NÃO recebem 3 dias de teste (entram como 'expired' e caem no Pix de R$40),
-- exceto o admin jonatan.jc1919@gmail.com que entra como 'active'.
INSERT INTO public.subscriptions (
  user_id,
  email,
  status,
  trial_ends_at,
  paid_at,
  amount_paid
)
SELECT
  u.id,
  coalesce(u.email, ''),
  CASE
    WHEN lower(coalesce(u.email, '')) = 'jonatan.jc1919@gmail.com' THEN 'active'
    ELSE 'expired'
  END,
  CASE
    WHEN lower(coalesce(u.email, '')) = 'jonatan.jc1919@gmail.com' THEN now() + interval '100 years'
    ELSE coalesce(u.created_at, now() - interval '1 day')
  END,
  CASE
    WHEN lower(coalesce(u.email, '')) = 'jonatan.jc1919@gmail.com' THEN now()
    ELSE NULL
  END,
  CASE
    WHEN lower(coalesce(u.email, '')) = 'jonatan.jc1919@gmail.com' THEN 0
    ELSE NULL
  END
FROM auth.users u
ON CONFLICT (user_id) DO NOTHING;

ALTER TABLE public.subscriptions ADD COLUMN IF NOT EXISTS subscription_expires_at timestamptz;

UPDATE public.subscriptions
SET subscription_expires_at = coalesce(paid_at, now()) + interval '30 days'
WHERE status = 'active'
  AND lower(email) <> 'jonatan.jc1919@gmail.com'
  AND subscription_expires_at IS NULL;

-- Função de segurança RLS: verifica se usuário é Admin, Pagante dentro dos 30 dias ou em Teste
CREATE OR REPLACE FUNCTION public.user_has_app_access()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    lower(coalesce((SELECT email FROM auth.users WHERE id = auth.uid()), '')) = 'jonatan.jc1919@gmail.com'
    OR EXISTS (
      SELECT 1
      FROM public.subscriptions s
      WHERE s.user_id = auth.uid()
        AND (
          (s.status = 'active' AND (s.subscription_expires_at IS NULL OR s.subscription_expires_at > now()))
          OR (s.status = 'trial' AND s.trial_ends_at > now())
        )
    );
$$;

-- Políticas RLS
ALTER TABLE public.subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.clients ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.loans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.installments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications_log ENABLE ROW LEVEL SECURITY;

-- Subscriptions: usuário só pode LER o próprio registro (atualização só via service_role/Mercado Pago)
DROP POLICY IF EXISTS "users_read_own_subscription" ON public.subscriptions;
CREATE POLICY "users_read_own_subscription" ON public.subscriptions
  FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

-- Remove políticas antigas
DROP POLICY IF EXISTS "allow_all_settings" ON public.settings;
DROP POLICY IF EXISTS "allow_all_clients" ON public.clients;
DROP POLICY IF EXISTS "allow_all_loans" ON public.loans;
DROP POLICY IF EXISTS "allow_all_installments" ON public.installments;
DROP POLICY IF EXISTS "allow_all_payments" ON public.payments;
DROP POLICY IF EXISTS "allow_all_notifications_log" ON public.notifications_log;

DROP POLICY IF EXISTS "users_own_settings" ON public.settings;
CREATE POLICY "users_own_settings" ON public.settings
  FOR ALL TO authenticated
  USING (auth.uid() = user_id AND public.user_has_app_access())
  WITH CHECK (auth.uid() = user_id AND public.user_has_app_access());

DROP POLICY IF EXISTS "users_own_clients" ON public.clients;
CREATE POLICY "users_own_clients" ON public.clients
  FOR ALL TO authenticated
  USING (auth.uid() = user_id AND public.user_has_app_access())
  WITH CHECK (auth.uid() = user_id AND public.user_has_app_access());

DROP POLICY IF EXISTS "users_own_loans" ON public.loans;
CREATE POLICY "users_own_loans" ON public.loans
  FOR ALL TO authenticated
  USING (auth.uid() = user_id AND public.user_has_app_access())
  WITH CHECK (auth.uid() = user_id AND public.user_has_app_access());

DROP POLICY IF EXISTS "users_own_installments" ON public.installments;
CREATE POLICY "users_own_installments" ON public.installments
  FOR ALL TO authenticated
  USING (auth.uid() = user_id AND public.user_has_app_access())
  WITH CHECK (auth.uid() = user_id AND public.user_has_app_access());

DROP POLICY IF EXISTS "users_own_payments" ON public.payments;
CREATE POLICY "users_own_payments" ON public.payments
  FOR ALL TO authenticated
  USING (auth.uid() = user_id AND public.user_has_app_access())
  WITH CHECK (auth.uid() = user_id AND public.user_has_app_access());

DROP POLICY IF EXISTS "users_own_notifications_log" ON public.notifications_log;
CREATE POLICY "users_own_notifications_log" ON public.notifications_log
  FOR ALL TO authenticated
  USING (auth.uid() = user_id AND public.user_has_app_access())
  WITH CHECK (auth.uid() = user_id AND public.user_has_app_access());

-- Permissões explícitas
REVOKE ALL ON TABLE
  public.subscriptions,
  public.settings,
  public.clients,
  public.loans,
  public.installments,
  public.payments,
  public.notifications_log
FROM anon;

GRANT USAGE ON SCHEMA public TO authenticated, service_role;
GRANT SELECT ON TABLE public.subscriptions TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  public.settings,
  public.clients,
  public.loans,
  public.installments,
  public.payments,
  public.notifications_log
TO authenticated;

GRANT ALL PRIVILEGES ON TABLE
  public.subscriptions,
  public.settings,
  public.clients,
  public.loans,
  public.installments,
  public.payments,
  public.notifications_log
TO service_role;
