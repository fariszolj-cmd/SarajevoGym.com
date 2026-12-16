import { describe, expect, it } from 'vitest';
import { defaultGymValues } from './data';
import { findResearchEntry, planResearchImport, researchData } from './research-import';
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

  it('finds the research notes for a gym by name', () => {
    expect(findResearchEntry('btc fitness')?.sources[0]).toBe('https://btcfitness.ba/');
    expect(findResearchEntry('Unknown Gym')).toBeUndefined();
  });
});
