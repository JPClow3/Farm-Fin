/**
 * pt-BR number formatting shared by every screen, so money, percentages and
 * areas read the same everywhere (R$ 1.453.430,00 · 90,6% · 237,79/ha).
 */

const brl = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const brlCompact = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
  notation: 'compact',
  maximumFractionDigits: 1,
});

export function formatBRL(value: number | null | undefined): string {
  return brl.format(Number.isFinite(value) ? (value as number) : 0);
}

/** Short form for tight spaces such as chart axes: R$ 1,5 mi. */
export function formatBRLCompact(value: number | null | undefined): string {
  return brlCompact.format(Number.isFinite(value) ? (value as number) : 0);
}

export function formatNumber(value: number | null | undefined, fractionDigits = 0): string {
  return (Number.isFinite(value) ? (value as number) : 0).toLocaleString('pt-BR', {
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  });
}

export function formatPercent(value: number | null | undefined, fractionDigits = 1): string {
  return `${formatNumber(value, fractionDigits)}%`;
}

export { formatDateToBR as formatDate } from './dateUtils';
