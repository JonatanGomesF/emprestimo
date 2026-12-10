import React, { useEffect, useState } from 'react';
import { ExternalLink, KeyRound, MessageCircle, Sparkles } from 'lucide-react';
import type { Client, Installment, Loan } from '../types/database';
import {
  MODALITY_LABELS,
  computeInstallmentCharges,
  formatCurrency,
  formatDateBR,
  getTodayISO,
  toWhatsAppDigits,
} from '../utils/finance';
import { ModalDrawer } from './ui/ModalDrawer';

export interface ChargeTarget {
  client: Client;
  loan: Loan;
  installment: Installment;
}

interface WhatsAppChargeModalProps {
  open: boolean;
  onClose: () => void;
  target: ChargeTarget | null;
  defaultPixKey: string;
  onLogWhatsApp: (entry: {
    client_id: string;
    loan_id: string;
    installment_id: string;
    title: string;
    message: string;
  }) => Promise<void>;
}

function buildChargeMessage(
  target: ChargeTarget,
  includePix: boolean,
  pixKey: string
): string {
  const { client, loan, installment } = target;
  const charges = computeInstallmentCharges(
    installment,
    loan,
    getTodayISO(),
    client.daily_late_fee || 0
  );
  const firstName = client.name.split(' ')[0];

  const lines: string[] = [
    `Olá *${firstName}*, tudo bem?`,
    '',
    `Passando para lembrar sobre seu contrato *${
      loan.title || MODALITY_LABELS[loan.modality]
    }* (Parcela ${installment.installment_number}/${loan.installments_count}).`,
    `• Vencimento: ${formatDateBR(installment.due_date)}${
      charges.isLate ? ` (${charges.daysLate} dia(s) em atraso)` : ''
    }`,
    `• Valor original: ${formatCurrency(charges.baseRemaining)}`,
  ];

  if (charges.isLate) {
    if (charges.fineAmount > 0) {
      lines.push(`• Multa fixa: ${formatCurrency(charges.fineAmount)}`);
    }
    if (charges.dailyInterestAmount > 0) {
      lines.push(
        `• Diária acumulada (${charges.daysLate}d × ${formatCurrency(
          charges.dailyLateFeeRate
        )}): ${formatCurrency(charges.dailyInterestAmount)}`
      );
    }
  }

  lines.push(`• *Total Atualizado: ${formatCurrency(charges.totalDue)}*`);

  if (includePix && pixKey.trim()) {
    lines.push('', `Para agilizar, segue a chave Pix para pagamento:`, `*${pixKey.trim()}*`);
  }

  lines.push('', 'Assim que realizar o pagamento, por favor me envie o comprovante. Obrigado!');
  return lines.join('\n');
}

export const WhatsAppChargeModal: React.FC<WhatsAppChargeModalProps> = ({
  open,
  onClose,
  target,
  defaultPixKey,
  onLogWhatsApp,
}) => {
  const [phone, setPhone] = useState('');
  const [includePix, setIncludePix] = useState(true);
  const [pixKey, setPixKey] = useState(defaultPixKey);
  const [message, setMessage] = useState('');
  const [userEdited, setUserEdited] = useState(false);

  useEffect(() => {
    if (!open || !target) return;
    setPhone(target.client.whatsapp);
    const hasDefaultPix = Boolean(defaultPixKey.trim());
    setIncludePix(hasDefaultPix);
    setPixKey(defaultPixKey);
    setUserEdited(false);
    setMessage(buildChargeMessage(target, hasDefaultPix, defaultPixKey));
  }, [open, target, defaultPixKey]);

  useEffect(() => {
    if (!open || !target || userEdited) return;
    setMessage(buildChargeMessage(target, includePix, pixKey));
  }, [open, target, includePix, pixKey, userEdited]);

  if (!target) return null;

  const charges = computeInstallmentCharges(
    target.installment,
    target.loan,
    getTodayISO(),
    target.client.daily_late_fee || 0
  );
  const waDigits = toWhatsAppDigits(phone);
  const waUrl = `https://wa.me/${waDigits}?text=${encodeURIComponent(message)}`;

  const handleOpenWhatsApp = () => {
    onLogWhatsApp({
      client_id: target.client.id,
      loan_id: target.loan.id,
      installment_id: target.installment.id,
      title: `Cobrança WhatsApp • ${target.client.name}`,
      message: `Parcela ${target.installment.installment_number}/${target.loan.installments_count} (${formatCurrency(
        charges.totalDue
      )})`,
    }).catch(() => undefined);
    window.open(waUrl, '_blank', 'noopener,noreferrer');
  };

  return (
    <ModalDrawer
      open={open}
      onClose={onClose}
      title="Cobrança via WhatsApp"
      subtitle={target.client.name}
    >
      <div className="space-y-4">
        {/* Card de Resumo Financeiro */}
        <div className="rounded-2xl app-elevated p-3.5 space-y-2 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="font-bold text-[var(--text-primary)]">
              Parcela {target.installment.installment_number}/{target.loan.installments_count}
            </span>
            <span
              className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                charges.isLate
                  ? 'bg-rose-500/15 text-rose-400'
                  : 'bg-sky-500/15 text-sky-400'
              }`}
            >
              {charges.isLate
                ? `${charges.daysLate} dia(s) de atraso`
                : `Venc. ${formatDateBR(target.installment.due_date)}`}
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2 pt-1">
            <div>
              <p className="text-[10px] text-[var(--text-muted)]">Original</p>
              <p className="font-bold tabular-nums text-[var(--text-primary)]">
                {formatCurrency(charges.baseRemaining)}
              </p>
            </div>
            <div>
              <p className="text-[10px] text-[var(--text-muted)]">Multa fixa</p>
              <p className="font-bold tabular-nums text-amber-400">
                {formatCurrency(charges.fineAmount)}
              </p>
            </div>
            <div>
              <p className="text-[10px] text-[var(--text-muted)]">Diária acum.</p>
              <p className="font-bold tabular-nums text-rose-400">
                {formatCurrency(charges.dailyInterestAmount)}
              </p>
            </div>
          </div>

          <div className="flex items-center justify-between border-t border-[var(--border-subtle)] pt-2">
            <span className="font-bold text-[var(--text-secondary)]">Total Atualizado</span>
            <span className="text-base font-black tabular-nums text-emerald-400">
              {formatCurrency(charges.totalDue)}
            </span>
          </div>
        </div>

        {/* Destino WhatsApp */}
        <div>
          <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
            WhatsApp de destino
          </label>
          <input
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-2 text-sm font-semibold text-[var(--text-primary)] focus:border-emerald-500 focus:outline-none"
          />
        </div>

        {/* Switch Incluir Chave Pix + Input editável */}
        <div className="rounded-2xl app-elevated p-3 space-y-2.5">
          <label className="flex items-center justify-between gap-2 cursor-pointer">
            <div className="flex items-center gap-2 min-w-0">
              <KeyRound className="h-4 w-4 shrink-0 text-sky-400" />
              <span className="text-xs font-bold text-[var(--text-primary)]">
                Incluir chave Pix na mensagem
              </span>
            </div>
            <input
              type="checkbox"
              checked={includePix}
              onChange={(e) => {
                setIncludePix(e.target.checked);
                setUserEdited(false);
              }}
              className="h-4.5 w-4.5 accent-emerald-500 rounded"
            />
          </label>

          {includePix && (
            <input
              type="text"
              value={pixKey}
              onChange={(e) => {
                setPixKey(e.target.value);
                setUserEdited(false);
              }}
              placeholder="Digite sua chave Pix (CPF, CNPJ, e-mail ou aleatória)"
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs text-[var(--text-primary)] focus:border-sky-500 focus:outline-none"
            />
          )}
        </div>

        {/* Mensagem Pronta Editável */}
        <div>
          <div className="mb-1 flex items-center justify-between">
            <label className="text-xs font-semibold text-[var(--text-secondary)]">
              Mensagem editável
            </label>
            {userEdited && (
              <button
                type="button"
                onClick={() => {
                  setUserEdited(false);
                  setMessage(buildChargeMessage(target, includePix, pixKey));
                }}
                className="flex items-center gap-1 text-[11px] font-semibold text-sky-400 hover:underline"
              >
                <Sparkles className="h-3 w-3" />
                Regerar texto padrão
              </button>
            )}
          </div>
          <textarea
            rows={7}
            value={message}
            onChange={(e) => {
              setUserEdited(true);
              setMessage(e.target.value);
            }}
            className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 text-xs leading-relaxed text-[var(--text-primary)] focus:border-emerald-500 focus:outline-none"
          />
        </div>

        <button
          type="button"
          disabled={!waDigits}
          onClick={handleOpenWhatsApp}
          className="flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-500 py-3 text-xs font-bold text-white shadow-md shadow-emerald-500/25 hover:bg-emerald-600 transition disabled:opacity-50"
        >
          <MessageCircle className="h-4 w-4" />
          <span>Abrir no WhatsApp</span>
          <ExternalLink className="h-3.5 w-3.5" />
        </button>
      </div>
    </ModalDrawer>
  );
};
