import React, { useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  LogIn,
  Mail,
  UserPlus,
  Wallet,
} from 'lucide-react';
import { supabase } from '../lib/supabase';

export type AuthMode =
  | 'choice'
  | 'login'
  | 'signup'
  | 'forgot'
  | 'update_password';

interface AuthEmailScreenProps {
  initialMode?: AuthMode;
  actionHint?: string | null;
  onAuthenticated: () => void;
  onPasswordUpdated?: () => void;
  onBackToBrowse?: () => void;
}

export const AuthEmailScreen: React.FC<AuthEmailScreenProps> = ({
  initialMode = 'choice',
  actionHint,
  onAuthenticated,
  onPasswordUpdated,
  onBackToBrowse,
}) => {
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setError(null);
    setInfo(null);
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);

    if (!supabase) {
      setError('Cliente Supabase não configurado no .env.');
      return;
    }

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !password) {
      setError('Preencha seu e-mail e senha.');
      return;
    }

    setLoading(true);
    try {
      const { data, error: signInErr } = await supabase.auth.signInWithPassword({
        email: cleanEmail,
        password,
      });
      if (signInErr) throw signInErr;
      if (data.session) {
        onAuthenticated();
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao entrar.';
      if (msg.toLowerCase().includes('invalid login credentials')) {
        setError('E-mail ou senha incorretos.');
      } else if (msg.toLowerCase().includes('email not confirmed')) {
        setError('E-mail ainda não confirmado. Verifique sua caixa de entrada ou spam.');
      } else {
        setError(msg);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);

    if (!supabase) {
      setError('Cliente Supabase não configurado no .env.');
      return;
    }

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail) {
      setError('Informe um e-mail válido.');
      return;
    }
    if (password.length < 6) {
      setError('A senha deve ter pelo menos 6 caracteres.');
      return;
    }
    if (password !== confirmPassword) {
      setError('As senhas não coincidem.');
      return;
    }

    setLoading(true);
    try {
      let createdViaApi = false;
      try {
        const apiRes = await fetch('/api/signup', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email: cleanEmail,
            password,
            displayName: displayName.trim() || 'Gestor Financeiro',
          }),
        });
        if (apiRes.ok) {
          createdViaApi = true;
        } else if (apiRes.status !== 404) {
          const errPayload = (await apiRes.json().catch(() => ({}))) as {
            error?: string;
          };
          throw new Error(errPayload.error || 'Erro ao criar conta.');
        }
      } catch (apiErr) {
        if (apiErr instanceof Error && apiErr.message !== 'Failed to fetch') {
          throw apiErr;
        }
      }

      if (createdViaApi) {
        const { data: loginData, error: loginErr } =
          await supabase.auth.signInWithPassword({
            email: cleanEmail,
            password,
          });
        if (loginErr) throw loginErr;
        if (loginData.session) {
          onAuthenticated();
          return;
        }
      }

      // Fallback when running without /api/signup (e.g. local Vite dev)
      const { data, error: signUpErr } = await supabase.auth.signUp({
        email: cleanEmail,
        password,
        options: {
          data: {
            display_name: displayName.trim() || 'Gestor Financeiro',
          },
        },
      });
      if (signUpErr) throw signUpErr;

      if (data.session) {
        onAuthenticated();
      } else {
        setError(
          'Conta criada, mas o login automático exige desativar "Confirm email" no painel do Supabase (Authentication → Providers → Email).'
        );
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao criar conta.';
      if (msg.toLowerCase().includes('already registered')) {
        setError('Este e-mail já está cadastrado. Faça login ou recupere sua senha.');
      } else {
        setError(msg);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);

    if (!supabase) {
      setError('Cliente Supabase não configurado no .env.');
      return;
    }

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail) {
      setError('Informe o e-mail cadastrado para recuperar a senha.');
      return;
    }

    setLoading(true);
    try {
      const { error: resetErr } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
        redirectTo: window.location.origin,
      });
      if (resetErr) throw resetErr;

      setInfo(
        `Enviamos as instruções de recuperação de senha para ${cleanEmail}. Verifique sua caixa de entrada e spam.`
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Erro ao enviar e-mail de recuperação.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);

    if (!supabase) {
      setError('Cliente Supabase não configurado.');
      return;
    }
    if (password.length < 6) {
      setError('A nova senha deve ter pelo menos 6 caracteres.');
      return;
    }
    if (password !== confirmPassword) {
      setError('As senhas não coincidem.');
      return;
    }

    setLoading(true);
    try {
      const { error: updErr } = await supabase.auth.updateUser({ password });
      if (updErr) throw updErr;

      if (onPasswordUpdated) {
        onPasswordUpdated();
      } else {
        onAuthenticated();
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Não foi possível atualizar a senha.'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[100dvh] w-full max-w-full overflow-x-hidden flex flex-col justify-center px-4 py-8 safe-top safe-bottom">
      <div className="mx-auto w-full max-w-sm space-y-5">
        {/* Branding */}
        <div className="text-center space-y-2">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-3xl bg-gradient-to-br from-sky-500 to-emerald-500 text-white shadow-lg shadow-sky-500/25">
            <Wallet className="h-7 w-7" />
          </div>
          <h1 className="text-2xl font-black tracking-tight text-[var(--text-primary)]">
            CredFlow
          </h1>
          <p className="text-xs text-[var(--text-secondary)]">
            Gestão individual de empréstimos e cobranças na nuvem
          </p>
        </div>

        {/* Card de Autenticação */}
        <div className="rounded-3xl app-surface p-5 space-y-4">
          {/* TELA DE ESCOLHA (quando visitante tenta fazer qualquer ação) */}
          {mode === 'choice' && (
            <div className="space-y-4 text-center">
              <div className="space-y-1.5">
                <h2 className="text-base font-extrabold text-[var(--text-primary)]">
                  Cadastre-se para continuar
                </h2>
                <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                  {actionHint ||
                    'Você está apenas navegando pelo app. Crie sua conta ou entre para cadastrar clientes, contratos e cobranças.'}
                </p>
              </div>

              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={() => switchMode('signup')}
                  className="flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-sky-500 to-emerald-500 py-3.5 text-xs font-bold text-white shadow-md shadow-sky-500/20 hover:opacity-95 transition"
                >
                  <UserPlus className="h-4 w-4" />
                  <span>Cadastre-se para continuar</span>
                </button>

                <button
                  type="button"
                  onClick={() => switchMode('login')}
                  className="flex w-full items-center justify-center gap-2 rounded-2xl border border-[var(--border-subtle)] app-elevated py-3.5 text-xs font-bold text-[var(--text-primary)] hover:border-sky-500/40 transition"
                >
                  <LogIn className="h-4 w-4 text-sky-400" />
                  <span>Já tenho cadastro (entrar com login e senha)</span>
                </button>
              </div>
            </div>
          )}

          {/* Tabs Entrar / Criar Conta */}
          {(mode === 'login' || mode === 'signup') && (
            <div className="grid grid-cols-2 gap-1.5 rounded-2xl app-elevated p-1">
              <button
                type="button"
                onClick={() => switchMode('signup')}
                className={`rounded-xl py-2 text-xs font-bold transition ${
                  mode === 'signup'
                    ? 'bg-sky-500 text-white shadow-sm shadow-sky-500/25'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                Cadastre-se
              </button>
              <button
                type="button"
                onClick={() => switchMode('login')}
                className={`rounded-xl py-2 text-xs font-bold transition ${
                  mode === 'login'
                    ? 'bg-sky-500 text-white shadow-sm shadow-sky-500/25'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                Já tenho cadastro
              </button>
            </div>
          )}

          {/* LOGIN */}
          {mode === 'login' && (
            <form onSubmit={handleLogin} className="space-y-3.5">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                  E-mail
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
                  <input
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="seu@email.com"
                    className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] py-2.5 pl-10 pr-4 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-sky-500 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label className="text-xs font-semibold text-[var(--text-secondary)]">
                    Senha
                  </label>
                  <button
                    type="button"
                    onClick={() => switchMode('forgot')}
                    className="text-[11px] font-semibold text-sky-400 hover:underline"
                  >
                    Esqueci minha senha
                  </button>
                </div>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Sua senha"
                    className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] py-2.5 pl-10 pr-10 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-sky-500 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>

              {error && (
                <p className="rounded-2xl bg-rose-500/15 border border-rose-500/25 px-3 py-2 text-xs text-rose-400 break-words">
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={loading}
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-sky-500 to-emerald-500 py-3 text-xs font-bold text-white shadow-md shadow-sky-500/20 hover:opacity-95 transition disabled:opacity-60"
              >
                {loading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Entrando...</span>
                  </>
                ) : (
                  <>
                    <LogIn className="h-4 w-4" />
                    <span>Entrar na Conta</span>
                  </>
                )}
              </button>
            </form>
          )}

          {/* CADASTRO */}
          {mode === 'signup' && (
            <form onSubmit={handleSignUp} className="space-y-3.5">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                  Seu Nome (opcional)
                </label>
                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Ex.: Jonatan Gomes"
                  className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-sky-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                  E-mail *
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
                  <input
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="seu@email.com"
                    className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] py-2.5 pl-10 pr-4 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-sky-500 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                  Senha (mín. 6 caracteres) *
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Crie uma senha"
                    className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] py-2.5 pl-10 pr-10 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-sky-500 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                  Confirmar Senha *
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    required
                    minLength={6}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Repita a senha"
                    className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] py-2.5 pl-10 pr-4 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-sky-500 focus:outline-none"
                  />
                </div>
              </div>

              {info && (
                <p className="rounded-2xl bg-emerald-500/15 border border-emerald-500/25 px-3 py-2.5 text-xs text-emerald-400 leading-relaxed">
                  {info}
                </p>
              )}

              {error && (
                <p className="rounded-2xl bg-rose-500/15 border border-rose-500/25 px-3 py-2 text-xs text-rose-400 break-words">
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={loading}
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-500 py-3 text-xs font-bold text-white shadow-md shadow-emerald-500/25 hover:bg-emerald-600 transition disabled:opacity-60"
              >
                {loading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Criando conta...</span>
                  </>
                ) : (
                  <>
                    <UserPlus className="h-4 w-4" />
                    <span>Cadastrar com E-mail</span>
                  </>
                )}
              </button>
            </form>
          )}

          {/* RECUPERAÇÃO DE SENHA */}
          {mode === 'forgot' && (
            <form onSubmit={handleForgotPassword} className="space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-amber-500/15 text-amber-400">
                    <KeyRound className="h-4.5 w-4.5" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-sm font-bold text-[var(--text-primary)]">
                      Recuperar Senha
                    </h2>
                    <p className="text-[11px] text-[var(--text-secondary)]">
                      Enviaremos um link de redefinição para seu e-mail
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => switchMode('login')}
                  className="flex shrink-0 items-center gap-1 rounded-xl app-pill px-2.5 py-1 text-[11px] font-semibold text-sky-400"
                >
                  <ArrowLeft className="h-3 w-3" />
                  Voltar
                </button>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                  E-mail cadastrado
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
                  <input
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="seu@email.com"
                    className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] py-2.5 pl-10 pr-4 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-sky-500 focus:outline-none"
                  />
                </div>
              </div>

              {info && (
                <p className="rounded-2xl bg-emerald-500/15 border border-emerald-500/25 px-3 py-2.5 text-xs text-emerald-400 leading-relaxed">
                  {info}
                </p>
              )}

              {error && (
                <p className="rounded-2xl bg-rose-500/15 border border-rose-500/25 px-3 py-2 text-xs text-rose-400 break-words">
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={loading}
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-sky-500 py-3 text-xs font-bold text-white shadow-md shadow-sky-500/20 hover:bg-sky-600 transition disabled:opacity-60"
              >
                {loading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Enviando e-mail...</span>
                  </>
                ) : (
                  <>
                    <Mail className="h-4 w-4" />
                    <span>Enviar link de recuperação</span>
                  </>
                )}
              </button>
            </form>
          )}

          {/* DEFINIR NOVA SENHA (após clicar no link de recuperação) */}
          {mode === 'update_password' && (
            <form onSubmit={handleUpdatePassword} className="space-y-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-400">
                  <KeyRound className="h-4.5 w-4.5" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-sm font-bold text-[var(--text-primary)]">
                    Definir Nova Senha
                  </h2>
                  <p className="text-[11px] text-[var(--text-secondary)]">
                    Escolha uma nova senha para acessar sua conta
                  </p>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                  Nova Senha (mín. 6 caracteres)
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Nova senha"
                    className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] py-2.5 pl-10 pr-10 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-emerald-500 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                  Confirmar Nova Senha
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    required
                    minLength={6}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Repita a nova senha"
                    className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] py-2.5 pl-10 pr-4 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-emerald-500 focus:outline-none"
                  />
                </div>
              </div>

              {error && (
                <p className="rounded-2xl bg-rose-500/15 border border-rose-500/25 px-3 py-2 text-xs text-rose-400 break-words">
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={loading}
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-500 py-3 text-xs font-bold text-white shadow-md shadow-emerald-500/25 hover:bg-emerald-600 transition disabled:opacity-60"
              >
                {loading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Salvando...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="h-4 w-4" />
                    <span>Salvar Nova Senha e Entrar</span>
                  </>
                )}
              </button>
            </form>
          )}
        </div>

        {onBackToBrowse && mode !== 'update_password' && (
          <button
            type="button"
            onClick={onBackToBrowse}
            className="flex w-full items-center justify-center gap-1.5 rounded-2xl app-pill py-2.5 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Continuar apenas navegando
          </button>
        )}

        <p className="text-center text-[11px] text-[var(--text-muted)] leading-relaxed">
          Sessão individual protegida por Supabase Auth. Seus clientes, contratos e
          recibos são privados da sua conta.
        </p>
      </div>
    </div>
  );
};
