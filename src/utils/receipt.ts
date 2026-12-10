import { jsPDF } from 'jspdf';
import type { ReceiptData } from '../types/database';
import {
  MODALITY_LABELS,
  PAYMENT_METHOD_LABELS,
  PAYMENT_TYPE_LABELS,
  formatCurrency,
  formatDateBR,
  toWhatsAppDigits,
} from './finance';

export function downloadReceiptPDF(data: ReceiptData) {
  const { payment, client, loan, installment, remainingBalance } = data;
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });

  // Top fintech header band
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, 210, 40, 'F');

  doc.setTextColor(248, 250, 252);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(20);
  doc.text('CredFlow', 16, 18);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(148, 163, 184);
  doc.text('COMPROVANTE DE PAGAMENTO DE EMPRÉSTIMO', 16, 26);
  doc.text(`Emitido em ${formatDateBR(payment.paid_at)}`, 16, 32);

  doc.setTextColor(34, 197, 94);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('PAGAMENTO CONFIRMADO', 194, 22, { align: 'right' });

  // Client & Contract box
  doc.setDrawColor(226, 232, 240);
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(16, 50, 178, 42, 4, 4, 'FD');

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('Dados do Cliente e Contrato', 22, 59);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(71, 85, 105);
  doc.text(`Cliente: ${client.name}`, 22, 68);
  doc.text(`WhatsApp: ${client.whatsapp}`, 22, 75);
  doc.text(`Contrato: ${loan.title || MODALITY_LABELS[loan.modality]}`, 22, 82);
  doc.text(
    `Modalidade: ${MODALITY_LABELS[loan.modality]}${
      installment ? ` • Parcela ${installment.installment_number}/${loan.installments_count}` : ''
    }`,
    22,
    89
  );

  // Payment breakdown
  doc.setFillColor(255, 255, 255);
  doc.roundedRect(16, 100, 178, 92, 4, 4, 'FD');

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('Resumo Financeiro da Operação', 22, 110);

  const principalPaid = Number(payment.principal_paid_amount || 0);
  const interestFeesPaid =
    Number(payment.interest_paid_amount || 0) + Number(payment.late_fee_paid_amount || 0);

  const rows: Array<[string, string, boolean?]> = [
    ['Tipo de Pagamento', PAYMENT_TYPE_LABELS[payment.payment_type]],
    ['Forma de Pagamento', PAYMENT_METHOD_LABELS[payment.payment_method]],
    ['Data do Pagamento', formatDateBR(payment.paid_at)],
    ['Valor Original', formatCurrency(payment.original_amount)],
    ['Abatimento no Principal', formatCurrency(principalPaid)],
    ['Juros / Diárias Pagos', formatCurrency(interestFeesPaid)],
    ['Juros / Multas Perdoados', formatCurrency(payment.waived_fees_amount)],
    ['Valor Final Pago', formatCurrency(payment.final_amount), true],
    ['Saldo Devedor Restante', formatCurrency(remainingBalance)],
  ];

  let y = 120;
  for (const [label, value, highlight] of rows) {
    doc.setFont('helvetica', highlight ? 'bold' : 'normal');
    doc.setFontSize(highlight ? 11 : 10);
    doc.setTextColor(highlight ? 22 : 71, highlight ? 163 : 85, highlight ? 74 : 105);
    doc.text(label, 22, y);
    doc.text(value, 188, y, { align: 'right' });
    y += 7.5;
  }

  if (payment.notes) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(100, 116, 139);
    doc.text(`Observações: ${payment.notes}`, 16, 202, { maxWidth: 178 });
  }

  doc.setDrawColor(226, 232, 240);
  doc.line(16, 256, 194, 256);
  doc.setFontSize(8.5);
  doc.setTextColor(148, 163, 184);
  doc.text(`ID da Transação: ${payment.id}`, 16, 263);
  doc.text('Recibo gerado digitalmente pelo aplicativo CredFlow.', 16, 269);

  const safeClient = client.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  doc.save(`recibo-${safeClient}-${payment.paid_at.slice(0, 10)}.pdf`);
}

export function buildReceiptWhatsAppUrl(data: ReceiptData): string {
  const { payment, client, loan, installment, remainingBalance } = data;
  const lines = [
    `Olá *${client.name}*, tudo bem?`,
    '',
    '*COMPROVANTE DE PAGAMENTO — CredFlow*',
    `• Contrato: ${loan.title || MODALITY_LABELS[loan.modality]}`,
    installment
      ? `• Referência: Parcela ${installment.installment_number}/${loan.installments_count}`
      : '• Referência: Pagamento de contrato',
    `• Tipo: ${PAYMENT_TYPE_LABELS[payment.payment_type]}`,
    `• Forma: ${PAYMENT_METHOD_LABELS[payment.payment_method]}`,
    `• Data: ${formatDateBR(payment.paid_at)}`,
    `• Valor Pago: *${formatCurrency(payment.final_amount)}*`,
  ];

  const principalPaid = Number(payment.principal_paid_amount || 0);
  const interestFeesPaid =
    Number(payment.interest_paid_amount || 0) + Number(payment.late_fee_paid_amount || 0);
  if (principalPaid > 0) {
    lines.push(`• Abatido no Principal: ${formatCurrency(principalPaid)}`);
  }
  if (interestFeesPaid > 0) {
    lines.push(`• Juros / Diárias Pagos: ${formatCurrency(interestFeesPaid)}`);
  }

  if (payment.waived_fees_amount > 0) {
    lines.push(`• Desconto/Perdão de Encargos: ${formatCurrency(payment.waived_fees_amount)}`);
  }

  lines.push(
    `• Saldo Devedor Restante: ${formatCurrency(remainingBalance)}`,
    '',
    'Obrigado pela pontualidade e preferência!'
  );

  const digits = toWhatsAppDigits(client.whatsapp);
  const text = encodeURIComponent(lines.join('\n'));
  return `https://wa.me/${digits}?text=${text}`;
}
