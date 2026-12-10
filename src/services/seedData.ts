import type {
  Client,
  Installment,
  Loan,
  NotificationLog,
  Payment,
} from '../types/database';
import { addDaysISO, addMonthsISO, getTodayISO } from '../utils/finance';

export interface SeedBundle {
  clients: Client[];
  loans: Loan[];
  installments: Installment[];
  payments: Payment[];
  notifications: NotificationLog[];
}

function makeUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function buildPortugueseSeedData(): SeedBundle {
  const today = getTodayISO();
  const currentMonth = today.slice(0, 7);
  const prevMonthDate = addMonthsISO(today, -1);
  const prevMonth = prevMonthDate.slice(0, 7);

  const clientIds = Array.from({ length: 6 }, () => makeUuid());
  const loanIds = Array.from({ length: 8 }, () => makeUuid());
  const instIds = Array.from({ length: 18 }, () => makeUuid());

  const clients: Client[] = [
    {
      id: clientIds[0],
      name: 'Carlos Eduardo Mendes',
      whatsapp: '+55 (11) 98765-4321',
      credit_limit: 8000,
      daily_late_fee: 30,
      notes: 'Comerciante no centro. Sempre paga via Pix no início do dia.',
      risk_level: 'low',
      created_at: `${prevMonth}-04T10:00:00.000Z`,
    },
    {
      id: clientIds[1],
      name: 'Mariana Almeida Costa',
      whatsapp: '+55 (21) 99432-1188',
      credit_limit: 5000,
      daily_late_fee: 50,
      notes: 'Salão de beleza. Costuma avisar quando precisa de 2 ou 3 dias.',
      risk_level: 'medium',
      created_at: `${prevMonth}-08T14:30:00.000Z`,
    },
    {
      id: clientIds[2],
      name: 'Roberto Ferreira Lima',
      whatsapp: '+55 (31) 98112-7740',
      credit_limit: 4500,
      daily_late_fee: 100,
      notes: 'Motorista de aplicativo. Exige acompanhamento próximo nas datas.',
      risk_level: 'high',
      created_at: `${addMonthsISO(today, -2).slice(0, 7)}-12T09:15:00.000Z`,
    },
    {
      id: clientIds[3],
      name: 'Juliana Santos Oliveira',
      whatsapp: '+55 (11) 97654-3090',
      credit_limit: 10000,
      daily_late_fee: 30,
      notes: 'Cliente recorrente VIP, excelente histórico de pontualidade.',
      risk_level: 'low',
      created_at: `${addMonthsISO(today, -2).slice(0, 7)}-18T11:00:00.000Z`,
    },
    {
      id: clientIds[4],
      name: 'Rafael Augusto Souza',
      whatsapp: '+55 (41) 99201-5534',
      credit_limit: 6500,
      daily_late_fee: 40,
      notes: 'Compra de equipamentos parcelados e giro rápido.',
      risk_level: 'low',
      created_at: `${prevMonth}-02T16:20:00.000Z`,
    },
    {
      id: clientIds[5],
      name: 'Fernanda Pereira Rocha',
      whatsapp: '+55 (19) 99810-4429',
      credit_limit: 3500,
      daily_late_fee: 50,
      notes: 'Loja de roupas femininas. Modalidade em aberto.',
      risk_level: 'medium',
      created_at: `${prevMonth}-15T13:10:00.000Z`,
    },
  ];

  const loans: Loan[] = [
    {
      id: loanIds[0],
      client_id: clients[0].id,
      modality: 'installment_sales',
      title: 'Venda Notebook Corporativo',
      principal_amount: 3600,
      interest_rate: 10,
      late_fee_percent: 0,
      daily_interest_percent: 0,
      daily_late_fee: 30,
      installments_count: 3,
      status: 'active',
      due_date: today,
      reference_month: currentMonth,
      created_at: `${prevMonth}-10T10:00:00.000Z`,
    },
    {
      id: loanIds[1],
      client_id: clients[1].id,
      modality: 'fixed_installments',
      title: 'Capital de Giro Salão',
      principal_amount: 2400,
      interest_rate: 15,
      late_fee_percent: 0,
      daily_interest_percent: 0,
      daily_late_fee: 50,
      installments_count: 3,
      status: 'late',
      due_date: addDaysISO(today, -4),
      reference_month: currentMonth,
      created_at: `${prevMonth}-05T15:00:00.000Z`,
    },
    {
      id: loanIds[2],
      client_id: clients[2].id,
      modality: 'open_credit',
      title: 'Crédito Emergencial Oficina',
      principal_amount: 2000,
      interest_rate: 12,
      late_fee_percent: 0,
      daily_interest_percent: 0,
      daily_late_fee: 100,
      installments_count: 1,
      status: 'late',
      due_date: addDaysISO(today, -18),
      reference_month: currentMonth,
      created_at: `${prevMonth}-01T09:00:00.000Z`,
    },
    {
      id: loanIds[3],
      client_id: clients[2].id,
      modality: 'fixed_installments',
      title: 'Reforço Semanal',
      principal_amount: 1200,
      interest_rate: 15,
      late_fee_percent: 0,
      daily_interest_percent: 0,
      daily_late_fee: 100,
      installments_count: 2,
      status: 'late',
      due_date: addDaysISO(today, -7),
      reference_month: currentMonth,
      created_at: `${prevMonth}-12T10:30:00.000Z`,
    },
    {
      id: loanIds[4],
      client_id: clients[3].id,
      modality: 'fixed_installments',
      title: 'Expansão Estoque Boutique',
      principal_amount: 4000,
      interest_rate: 12,
      late_fee_percent: 0,
      daily_interest_percent: 0,
      daily_late_fee: 30,
      installments_count: 4,
      status: 'active',
      due_date: addDaysISO(today, 2),
      reference_month: currentMonth,
      created_at: `${prevMonth}-14T11:45:00.000Z`,
    },
    {
      id: loanIds[5],
      client_id: clients[4].id,
      modality: 'installment_sales',
      title: 'Smartphone Samsung S24',
      principal_amount: 2500,
      interest_rate: 12,
      late_fee_percent: 0,
      daily_interest_percent: 0,
      daily_late_fee: 40,
      installments_count: 2,
      status: 'paid',
      due_date: `${prevMonth}-25`,
      reference_month: prevMonth,
      created_at: `${addMonthsISO(today, -2).slice(0, 7)}-20T14:00:00.000Z`,
    },
    {
      id: loanIds[6],
      client_id: clients[4].id,
      modality: 'installment_sales',
      title: 'Impressora Térmica + Leitor',
      principal_amount: 1800,
      interest_rate: 10,
      late_fee_percent: 0,
      daily_interest_percent: 0,
      daily_late_fee: 40,
      installments_count: 3,
      status: 'active',
      due_date: addDaysISO(today, 5),
      reference_month: currentMonth,
      created_at: `${currentMonth}-01T09:30:00.000Z`,
    },
    {
      id: loanIds[7],
      client_id: clients[5].id,
      modality: 'open_credit',
      title: 'Giro em Aberto — Coleção Verão',
      principal_amount: 1500,
      interest_rate: 14,
      late_fee_percent: 0,
      daily_interest_percent: 0,
      daily_late_fee: 50,
      installments_count: 1,
      status: 'active',
      due_date: today,
      reference_month: currentMonth,
      created_at: `${prevMonth}-18T17:00:00.000Z`,
    },
  ];

  const mkInst = (
    id: string,
    loan_id: string,
    installment_number: number,
    principal_amount: number,
    interest_amount: number,
    due_date: string,
    paid: boolean,
    paid_date: string | null = null,
    statusOverride?: Installment['status']
  ): Installment => {
    const amount = principal_amount + interest_amount;
    return {
      id,
      loan_id,
      installment_number,
      amount,
      principal_amount,
      interest_amount,
      late_fee_amount: 0,
      principal_paid: paid ? principal_amount : 0,
      interest_paid: paid ? interest_amount : 0,
      late_fee_paid: 0,
      due_date,
      paid_date,
      status: statusOverride || (paid ? 'paid' : due_date < today ? 'late' : 'pending'),
      paid_amount: paid ? amount : 0,
    };
  };

  const installments: Installment[] = [
    mkInst(instIds[0], loans[0].id, 1, 1200, 120, addMonthsISO(today, -1), true, addMonthsISO(today, -1)),
    mkInst(instIds[1], loans[0].id, 2, 1200, 120, today, false),
    mkInst(instIds[2], loans[0].id, 3, 1200, 120, addMonthsISO(today, 1), false),

    mkInst(instIds[3], loans[1].id, 1, 800, 120, addDaysISO(today, -34), true, addDaysISO(today, -34)),
    mkInst(instIds[4], loans[1].id, 2, 800, 120, addDaysISO(today, -4), false),
    mkInst(instIds[5], loans[1].id, 3, 800, 120, addDaysISO(today, 26), false),

    mkInst(instIds[6], loans[2].id, 1, 2000, 240, addDaysISO(today, -18), false),

    mkInst(instIds[7], loans[3].id, 1, 600, 90, addDaysISO(today, -7), false),
    mkInst(instIds[8], loans[3].id, 2, 600, 90, addDaysISO(today, 23), false),

    mkInst(instIds[9], loans[4].id, 1, 1000, 120, addDaysISO(today, -2), true, addDaysISO(today, -2)),
    mkInst(instIds[10], loans[4].id, 2, 1000, 120, addDaysISO(today, 2), false),
    mkInst(instIds[11], loans[4].id, 3, 1000, 120, addMonthsISO(today, 1), false),
    mkInst(instIds[12], loans[4].id, 4, 1000, 120, addMonthsISO(today, 2), false),

    mkInst(instIds[13], loans[5].id, 1, 1250, 150, `${prevMonth}-10`, true, `${prevMonth}-10`),
    mkInst(instIds[14], loans[5].id, 2, 1250, 150, `${prevMonth}-25`, true, `${prevMonth}-24`),

    mkInst(instIds[15], loans[6].id, 1, 600, 60, addDaysISO(today, 5), false),
    mkInst(instIds[16], loans[6].id, 2, 600, 60, addDaysISO(addMonthsISO(today, 1), 5), false),
    mkInst(instIds[17], loans[6].id, 3, 600, 60, addDaysISO(addMonthsISO(today, 2), 5), false),

    mkInst(makeUuid(), loans[7].id, 1, 1500, 210, today, false),
  ];

  const payments: Payment[] = [
    {
      id: makeUuid(),
      loan_id: loans[0].id,
      installment_id: installments[0].id,
      payment_type: 'interest_and_principal',
      payment_method: 'pix',
      original_amount: 1320,
      waived_fees_amount: 0,
      final_amount: 1320,
      principal_paid_amount: 1200,
      interest_paid_amount: 120,
      late_fee_paid_amount: 0,
      remaining_balance_after: 2640,
      paid_at: `${addMonthsISO(today, -1)}T10:15:00.000Z`,
      notes: 'Parcela 1/3 quitada no vencimento via Pix.',
    },
    {
      id: makeUuid(),
      loan_id: loans[1].id,
      installment_id: installments[3].id,
      payment_type: 'interest_and_principal',
      payment_method: 'transfer',
      original_amount: 920,
      waived_fees_amount: 0,
      final_amount: 920,
      principal_paid_amount: 800,
      interest_paid_amount: 120,
      late_fee_paid_amount: 0,
      remaining_balance_after: 1840,
      paid_at: `${addDaysISO(today, -34)}T14:40:00.000Z`,
      notes: 'Primeira parcela recebida por TED.',
    },
    {
      id: makeUuid(),
      loan_id: loans[4].id,
      installment_id: installments[9].id,
      payment_type: 'interest_and_principal',
      payment_method: 'pix',
      original_amount: 1120,
      waived_fees_amount: 0,
      final_amount: 1120,
      principal_paid_amount: 1000,
      interest_paid_amount: 120,
      late_fee_paid_amount: 0,
      remaining_balance_after: 3360,
      paid_at: `${addDaysISO(today, -2)}T09:20:00.000Z`,
      notes: 'Parcela 1/4 paga antecipadamente.',
    },
    {
      id: makeUuid(),
      loan_id: loans[5].id,
      installment_id: installments[13].id,
      payment_type: 'interest_and_principal',
      payment_method: 'pix',
      original_amount: 1400,
      waived_fees_amount: 0,
      final_amount: 1400,
      principal_paid_amount: 1250,
      interest_paid_amount: 150,
      late_fee_paid_amount: 0,
      remaining_balance_after: 1400,
      paid_at: `${prevMonth}-10T11:00:00.000Z`,
      notes: 'Parcela 1/2 recebida.',
    },
    {
      id: makeUuid(),
      loan_id: loans[5].id,
      installment_id: installments[14].id,
      payment_type: 'full_payoff',
      payment_method: 'pix',
      original_amount: 1400,
      waived_fees_amount: 0,
      final_amount: 1400,
      principal_paid_amount: 1250,
      interest_paid_amount: 150,
      late_fee_paid_amount: 0,
      remaining_balance_after: 0,
      paid_at: `${prevMonth}-24T16:10:00.000Z`,
      notes: 'Quitação total do contrato.',
    },
    {
      id: makeUuid(),
      loan_id: loans[7].id,
      installment_id: null,
      payment_type: 'interest_only',
      payment_method: 'cash',
      original_amount: 210,
      waived_fees_amount: 0,
      final_amount: 210,
      principal_paid_amount: 0,
      interest_paid_amount: 210,
      late_fee_paid_amount: 0,
      remaining_balance_after: 1710,
      paid_at: `${currentMonth}-01T15:00:00.000Z`,
      notes: 'Recebimento de juros mensais da renovação do ciclo.',
    },
  ];

  const notifications: NotificationLog[] = [
    {
      id: makeUuid(),
      client_id: clients[2].id,
      loan_id: loans[2].id,
      installment_id: installments[6].id,
      channel: 'system',
      title: 'Parcela em atraso crítico (18 dias)',
      message:
        'Roberto Ferreira Lima possui saldo vencido com diária de R$ 100,00 no contrato Crédito Emergencial Oficina.',
      status: 'unread',
      created_at: `${today}T08:00:00.000Z`,
    },
    {
      id: makeUuid(),
      client_id: clients[0].id,
      loan_id: loans[0].id,
      installment_id: installments[1].id,
      channel: 'system',
      title: 'Vencimento hoje',
      message: 'Carlos Eduardo Mendes tem parcela de R$ 1.320,00 vencendo hoje.',
      status: 'unread',
      created_at: `${today}T08:05:00.000Z`,
    },
    {
      id: makeUuid(),
      client_id: clients[3].id,
      loan_id: loans[4].id,
      installment_id: installments[10].id,
      channel: 'system',
      title: 'Vencimento próximo (em 2 dias)',
      message: 'Juliana Santos Oliveira possui parcela de R$ 1.120,00 vencendo em 2 dias.',
      status: 'unread',
      created_at: `${today}T08:10:00.000Z`,
    },
  ];

  return { clients, loans, installments, payments, notifications };
}
