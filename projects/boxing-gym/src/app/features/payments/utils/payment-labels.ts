import { PaymentMethod, PaymentType } from '../../../core/api/payments.service';

export const PAYMENT_METHOD_LABELS: Readonly<Record<PaymentMethod, string>> = {
  cash:     'Efectivo',
  transfer: 'Transferencia',
  bizum:    'Bizum',
};

export const PAYMENT_TYPE_LABELS: Readonly<Record<PaymentType, string>> = {
  monthly_fee: 'Mensualidad',
  material:    'Material',
};
