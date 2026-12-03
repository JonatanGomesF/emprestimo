import React from 'react';
import type { RiskLevel } from '../../types/database';
import { RISK_LABELS } from '../../utils/finance';

interface RiskBadgeProps {
  level: RiskLevel;
}

export const RiskBadge: React.FC<RiskBadgeProps> = ({ level }) => {
  const styles: Record<RiskLevel, string> = {
    low: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
    medium: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
    high: 'bg-rose-500/15 text-rose-400 border-rose-500/30',
  };

  const lightFriendlyDots: Record<RiskLevel, string> = {
    low: 'bg-emerald-500',
    medium: 'bg-amber-500',
    high: 'bg-rose-500',
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold whitespace-nowrap ${styles[level]}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${lightFriendlyDots[level]}`} />
      {RISK_LABELS[level]}
    </span>
  );
};
