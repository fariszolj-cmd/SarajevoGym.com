import type { GymPrice } from './types';

export const pricePlanLabels = {
  month: 'Mjesečno',
  day: 'Dnevna karta',
  week: 'Sedmično',
  '3month': '3 mjeseca',
  year: 'Godišnje',
  student_month: 'Studentska mjesečna',
} as const;

export type PricePlan = keyof typeof pricePlanLabels;

/** Editable form row; amount stays a string so an empty field means "not entered". */
export type PriceRow = { plan: PricePlan; amount: string; label: string };

export function isPricePlan(value: string): value is PricePlan {
  return value in pricePlanLabels;
}

export function toPriceRows(prices: GymPrice[]): PriceRow[] {
  return prices.map((price) => ({
    plan: isPricePlan(price.plan) ? price.plan : 'month',
    amount: String(price.amount),
    label: price.friendlyLabel,
  }));
}

export function newPriceRow(taken: PriceRow[]): PriceRow {
  const plan = (Object.keys(pricePlanLabels) as PricePlan[]).find((candidate) => !taken.some((row) => row.plan === candidate)) ?? 'month';
  return { plan, amount: '', label: pricePlanLabels[plan] };
}

/** Rows with an empty amount are skipped; a plan may appear only once. */
export function fromPriceRows(rows: PriceRow[]): { prices: GymPrice[] } | { duplicatePlan: PricePlan } {
  const filled = rows.filter((row) => row.amount.trim() !== '');
  const duplicate = filled.find((row, index) => filled.findIndex((other) => other.plan === row.plan) !== index);
  if (duplicate) return { duplicatePlan: duplicate.plan };
  return {
    prices: filled.map((row) => ({
      plan: row.plan,
      amount: Number(row.amount),
      currency: 'BAM',
      friendlyLabel: row.label.trim() || pricePlanLabels[row.plan],
    })),
  };
}
