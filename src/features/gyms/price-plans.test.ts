import { describe, expect, it } from 'vitest';
import { fromPriceRows, newPriceRow, toPriceRows } from './price-plans';

describe('price plan rows', () => {
  it('round-trips every plan of a gym instead of keeping only the first', () => {
    const prices = [
      { plan: 'month', amount: 70, currency: 'BAM' as const, friendlyLabel: 'Mjesečno' },
      { plan: 'year', amount: 600, currency: 'BAM' as const, friendlyLabel: 'Godišnje' },
    ];
    expect(fromPriceRows(toPriceRows(prices))).toEqual({ prices });
  });

  it('skips empty amounts and fills a missing label from the plan', () => {
    expect(fromPriceRows([
      { plan: 'day', amount: '10', label: ' ' },
      { plan: 'month', amount: '', label: 'Mjesečno' },
    ])).toEqual({ prices: [{ plan: 'day', amount: 10, currency: 'BAM', friendlyLabel: 'Dnevna karta' }] });
  });

  it('reports a plan entered twice', () => {
    expect(fromPriceRows([
      { plan: 'month', amount: '50', label: '' },
      { plan: 'month', amount: '60', label: '' },
    ])).toEqual({ duplicatePlan: 'month' });
  });

  it('suggests the next unused plan for a new row', () => {
    expect(newPriceRow([{ plan: 'month', amount: '50', label: '' }]).plan).toBe('day');
  });
});
