import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Loader2,
  MessageSquareCode,
  ShieldCheck,
  Smartphone,
  Wallet,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { formatWhatsAppMask, toE164BrazilPhone } from '../utils/finance';

interface AuthPhoneScreenProps {
  onAuthenticated: () => void;
}

export const AuthPhoneScreen: React.FC<AuthPhoneScreenProps> = ({
  onAuthenticated,
}) => {
  const [step, setStep] = useState<'phone' | 'otp'>('phone');
  const [phoneInput, setPhoneInput] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [cooldown, setCooldown] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setInterval(() => {
      setCooldown((c) => (c > 0 ? c - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  const e164Phone = toE164BrazilPhone(phoneInput);
  const localDigitsCount = phoneInput.replace(/\D/g, '').replace(/^55/, '').length;

  const handleSendSms = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);

    if (!supabase) {
      setError('Cliente Supabase não configurado no .env.');
      return;
    }

    if (localDigitsCount < 10) {
      setError('Informe um número de celular válido com DDD (ex.: +55 (11) 99999-9999).');
      return;
    }

    setLoading(true);
    try {
      const { error: authErr } = await supabase.auth.signInWithOtp({
        phone: e164Phone,
      });
      if (authErr) {
        throw authErr;
      }
      setStep('otp');
      setOtpCode('');
      setCooldown(60);
      setInfo(`Código de verificação enviado por SMS para ${formatWhatsAppMask(phoneInput)}.`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Não foi possível enviar o SMS.';
      if (msg.toLowerCase().includes('phone') || msg.toLowerCase().includes('provider')) {
        setError(
          `Erro no provedor SMS do Supabase: ${msg}. Verifique em Authentication > Providers > Phone no painel do Supabase se o provedor de SMS está ativo.`
        );
      } else {
        setError(msg);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleVerifySms = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);

    if (!supabase) {
      setError('Cliente Supabase não configurado.');
      return;
    }

    const cleanToken = otpCode.replace(/\D/g, '');
    if (cleanToken.length < 6) {
      setError('Digite o código de 6 dígitos recebido via SMS.');
      return;
    }

    setLoading(true);
    try {
      const { data, error: verifyErr } = await supabase.auth.verifyOtp({
        phone: e164Phone,
        token: cleanToken,
        type: 'sms',
      });
      if (verifyErr) {
        throw verifyErr;
      }
      if (data.session) {
        onAuthenticated();
      } else {
        setError('Sessão não iniciada. Solicite um novo código.');
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Código inválido ou expirado. Tente novamente.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    if (cooldown > 0 || !supabase) return;
    setError(null);
    setInfo(null);
    setLoading(true);
    try {
      const { error: authErr } = await supabase.auth.signInWithOtp({
        phone: e164Phone,
      });
      if (authErr) throw authErr;
      setCooldown(60);
      setInfo('Novo código SMS reenviado!');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao reenviar SMS.');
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
            Acesse sua carteira individual de empréstimos e cobranças
          </p>
        </div>

        {/* Card de Login por Celular + SMS */}
        <div className="rounded-3xl app-surface p-5 space-y-4">
          {step === 'phone' ? (
            <form onSubmit={handleSendSms} className="space-y-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-sky-500/15 text-sky-400">
                  <Smartphone className="h-4.5 w-4.5" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-sm font-bold text-[var(--text-primary)]">
                    Entrar com Celular
                  </h2>
                  <p className="text-[11px] text-[var(--text-secondary)]">
                    Enviaremos um código de confirmação por SMS
                  </p>
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)]">
                  Número do Celular (Brasil)
                </label>
                <input
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  required
                  value={phoneInput}
                  onChange={(e) => setPhoneInput(formatWhatsAppMask(e.target.value))}
                  placeholder="+55 (11) 99999-9999"
                  className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 py-3 text-sm font-bold tracking-wide text-[var(--text-primary)] placeholder:font-normal placeholder:text-[var(--text-muted)] focus:border-sky-500 focus:outline-none"
                />
              </div>

              {error && (
                <p className="rounded-2xl bg-rose-500/15 border border-rose-500/25 px-3 py-2.5 text-xs text-rose-400 leading-relaxed break-words">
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
                    <span>Enviando SMS...</span>
                  </>
                ) : (
                  <>
                    <MessageSquareCode className="h-4 w-4" />
                    <span>Enviar código por SMS</span>
                  </>
                )}
              </button>
            </form>
          ) : (
            <form onSubmit={handleVerifySms} className="space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-400">
                    <ShieldCheck className="h-4.5 w-4.5" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-sm font-bold text-[var(--text-primary)]">
                      Confirmar Código SMS
                    </h2>
                    <p className="truncate text-[11px] text-[var(--text-secondary)]">
                      Enviado para {formatWhatsAppMask(phoneInput)}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setStep('phone');
                    setError(null);
                    setInfo(null);
                  }}
                  className="flex shrink-0 items-center gap-1 rounded-xl app-pill px-2.5 py-1 text-[11px] font-semibold text-sky-400"
                >
                  <ArrowLeft className="h-3 w-3" />
                  Alterar
                </button>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)]">
                  Código de 6 dígitos
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  required
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="000000"
                  className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 py-3 text-center text-xl font-black tracking-[0.45em] tabular-nums text-[var(--text-primary)] placeholder:tracking-normal placeholder:font-normal placeholder:text-[var(--text-muted)] focus:border-emerald-500 focus:outline-none"
                />
              </div>

              {info && (
                <p className="rounded-2xl bg-sky-500/10 border border-sky-500/20 px-3 py-2 text-xs text-sky-300">
                  {info}
                </p>
              )}

              {error && (
                <p className="rounded-2xl bg-rose-500/15 border border-rose-500/25 px-3 py-2.5 text-xs text-rose-400 leading-relaxed break-words">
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
                    <span>Validando código...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="h-4 w-4" />
                    <span>Confirmar e Entrar</span>
                  </>
                )}
              </button>

              <button
                type="button"
                disabled={cooldown > 0 || loading}
                onClick={handleResend}
                className="w-full rounded-2xl app-pill py-2.5 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-50 transition"
              >
                {cooldown > 0
                  ? `Reenviar código em ${cooldown}s`
                  : 'Reenviar código SMS'}
              </button>
            </form>
          )}
        </div>

        <p className="text-center text-[11px] text-[var(--text-muted)] leading-relaxed">
          Sessão criptografada via Supabase Auth. Seus clientes, contratos e recibos ficam
          isolados na sua conta.
        </p>
      </div>
    </div>
  );
};
