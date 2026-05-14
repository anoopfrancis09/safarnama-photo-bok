import type { Money } from '../types/shopify';

export function formatMoney(money?: Money | null) {
  if (!money) return '';

  return new Intl.NumberFormat('en-AU', {
    style: 'currency',
    currency: money.currencyCode,
  }).format(Number(money.amount));
}
