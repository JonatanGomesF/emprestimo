import React, { useEffect, useRef, useState } from 'react';
import { Clock, QrCode } from 'lucide-react';

interface TrialCountdownBannerProps {
  trialEndsAt: string;
  onPayWithPix: () => void;
  onExpired: () => void;
}

function formatTrialCountdown(ms: number): string {
  if (ms <= 0) return '0 minutos e 0 segundos';
  const totalSeconds = Math.floor(ms / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  const parts: string[] = [];
  if (days > 0) parts.push(`${days} ${days === 1 ? 'dia' : 'dias'}`);
  if (days > 0 || hours > 0) parts.push(`${hours}h`);
  parts.push(`${minutes} ${minutes === 1 ? 'minuto' : 'minutos'}`);
  parts.push(`${String(seconds).padStart(2, '0')}s`);

  if (parts.length === 2) return `${parts[0]} e ${parts[1]}`;
  return `${parts.slice(0, -1).join(', ')} e ${parts[parts.length - 1]}`;
}

export const TrialCountdownBanner: React.FC<TrialCountdownBannerProps> = ({
  trialEndsAt,
  onPayWithPix,
  onExpired,
}) => {
  const [remainingMs, setRemainingMs] = useState<number>(() =>
    Math.max(0, Date.parse(trialEndsAt) - Date.now())
  );
  const expiredFiredRef = useRef(false);

  useEffect(() => {
    expiredFiredRef.current = false;
    const update = () => {
      const diff = Math.max(0, Date.parse(trialEndsAt) - Date.now());
      setRemainingMs(diff);
      if (diff <= 0 && !expiredFiredRef.current) {
        expiredFiredRef.current = true;
        onExpired();
      }
    };
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, [trialEndsAt, onExpired]);

  const threeDaysMs = 3 * 24 * 60 * 60 * 1000;
  const pct = Math.min(100, Math.max(2, Math.round((remainingMs / threeDaysMs) * 100)));

  return (
    <div className="rounded-3xl app-surface border-amber-500/35 bg-gradient-to-r from-amber-500/12 via-transparent to-emerald-500/10 p-3.5 space-y-2.5">
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-2.5 min-w-0">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-amber-500/20 text-amber-400">
            <Clock className="h-4.5 w-4.5 animate-pulse" />
          </div>
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-wider text-amber-400">
              Período de Teste Gratuito
            </p>
            <p className="text-xs font-bold tabular-nums text-[var(--text-primary)] leading-snug">
              Seu teste acaba em{' '}
              <span className="text-amber-400">
                {formatTrialCountdown(remainingMs)}
              </span>
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onPayWithPix}
          className="flex shrink-0 items-center justify-center gap-1.5 rounded-2xl bg-emerald-500 px-3.5 py-2.5 text-xs font-bold text-white shadow-md shadow-emerald-500/25 hover:bg-emerald-600 transition active:scale-95"
        >
          <QrCode className="h-4 w-4" />
          <span>Fazer pagamento via Pix</span>
        </button>
      </div>

      <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-700/35">
        <div
          className="h-full rounded-full bg-gradient-to-r from-amber-400 to-emerald-400 transition-all duration-500"
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
};
