import { describe, expect, it } from 'vitest';
import { defaultGymValues } from './data';
import { findResearchEntry, planResearchImport, planResearchUpdates, researchData } from './research-import';
import { gymSchema } from './schema';

describe('research gyms', () => {
  it('every researched gym becomes a valid draft that could be published once verified', () => {
    const drafts = planResearchImport(researchData.gyms, []);
    expect(drafts).toHaveLength(researchData.gyms.length);
    for (const draft of drafts) {
      expect(gymSchema.safeParse(draft).success).toBe(true);
      expect(gymSchema.safeParse({ ...draft, status: 'published', lastVerified: '2026-12-16' }).success).toBe(true);
    }
  });

  it('skips gyms that already exist under the same name', () => {
    const existing = [{ ...defaultGymValues, slug: 'btc', name: 'BTC Fitness' }];
    const drafts = planResearchImport(researchData.gyms, existing);
    expect(drafts.some((draft) => draft.name === 'BTC Fitness')).toBe(false);
    expect(drafts).toHaveLength(researchData.gyms.length - 1);
  });

  it('fills only empty fields of existing drafts and never touches published gyms', () => {
    const [btc] = planResearchImport(researchData.gyms.filter((entry) => entry.name === 'BTC Fitness'), []);
    const stale = { ...btc!, phone: '', prices: [], description: { bs: 'Moj opis', en: '' } };
    const [updated] = planResearchUpdates(researchData.gyms, [stale]);
    expect(updated?.phone).toBe('+387 33 522 722');
    expect(updated?.prices.length).toBeGreaterThan(0);
    expect(updated?.description.bs).toBe('Moj opis');
    expect(updated?.description.en).not.toBe('');
    expect(planResearchUpdates(researchData.gyms, [{ ...stale, status: 'published' }])).toEqual([]);
    expect(planResearchUpdates(researchData.gyms, [btc!])).toEqual([]);
  });

  it('finds the research notes for a gym by name', () => {
    expect(findResearchEntry('btc fitness')?.sources[0]).toBe('https://btcfitness.ba/');
    expect(findResearchEntry('Unknown Gym')).toBeUndefined();
  });
});
