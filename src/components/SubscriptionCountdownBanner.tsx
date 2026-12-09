import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2 } from 'lucide-react';

interface SubscriptionCountdownBannerProps {
  expiresAt: string;
  onExpired: () => void;
}

function formatSubscriptionRemaining(ms: number): string {
  if (ms <= 0) return 'plano expirado';
  const totalMinutes = Math.floor(ms / 60000);
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const minutes = totalMinutes % 60;

  if (days > 0) {
    return `faltam ${days} ${days === 1 ? 'dia' : 'dias'} e ${hours}hrs`;
  }
  if (hours > 0) {
    return `faltam ${hours}hrs e ${minutes}min`;
  }
  return `faltam ${Math.max(1, minutes)}min`;
}

export const SubscriptionCountdownBanner: React.FC<
  SubscriptionCountdownBannerProps
> = ({ expiresAt, onExpired }) => {
  const [remainingMs, setRemainingMs] = useState<number>(() =>
    Math.max(0, Date.parse(expiresAt) - Date.now())
  );
  const expiredFiredRef = useRef(false);

  useEffect(() => {
    expiredFiredRef.current = false;
    const update = () => {
      const diff = Math.max(0, Date.parse(expiresAt) - Date.now());
      setRemainingMs(diff);
      if (diff <= 0 && !expiredFiredRef.current) {
        expiredFiredRef.current = true;
        onExpired();
      }
    };
    update();
    const timer = window.setInterval(update, 15000);
    return () => window.clearInterval(timer);
  }, [expiresAt, onExpired]);

  const isWarning = remainingMs <= 3 * 24 * 60 * 60 * 1000;

  return (
    <div
      className={`rounded-2xl border px-3.5 py-2.5 flex items-center justify-between gap-2 ${
        isWarning
          ? 'bg-amber-500/10 border-amber-500/30'
          : 'bg-emerald-500/10 border-emerald-500/25'
      }`}
    >
      <div className="flex items-center gap-2 min-w-0">
        <CheckCircle2
          className={`h-4 w-4 shrink-0 ${
            isWarning ? 'text-amber-400' : 'text-emerald-400'
          }`}
        />
        <p className="text-xs font-semibold text-[var(--text-primary)] truncate">
          Assinatura ativa{' '}
          <span
            className={`font-bold tabular-nums ${
              isWarning ? 'text-amber-400' : 'text-emerald-400'
            }`}
          >
            ({formatSubscriptionRemaining(remainingMs)})
          </span>
        </p>
      </div>
      <span className="shrink-0 text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
        30 dias
      </span>
    </div>
  );
};
