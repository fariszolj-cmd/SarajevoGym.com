import { describe, expect, it } from 'vitest';
import { defaultGymValues } from './data';
import { gymSchema } from './schema';

const draft = {
  ...defaultGymValues,
  slug: 'osm-gym',
  name: 'OSM Gym',
  status: 'draft' as const,
  source: 'osm:node/1',
  address: '',
  phone: '',
  lastVerified: '',
  prices: [],
};

describe('gymSchema', () => {
  it('accepts an incomplete draft that has a name and location', () => {
    expect(gymSchema.safeParse(draft).success).toBe(true);
  });

  it('rejects publishing until visitor-facing details are filled in', () => {
    const result = gymSchema.safeParse({ ...draft, status: 'published' });
    expect(result.success).toBe(false);
    const failedPaths = result.error?.issues.map((issue) => issue.path.join('.'));
    expect(failedPaths).toEqual(['address', 'lastVerified']);
  });

  it('publishes a confirmed gym without a price, phone or description', () => {
    expect(gymSchema.safeParse({ ...draft, status: 'published', address: 'Ferhadija 1, Sarajevo', lastVerified: '2026-12-16' }).success).toBe(true);
  });

  it('accepts a complete published gym', () => {
    const result = gymSchema.safeParse({
      ...draft,
      status: 'published',
      address: 'Ferhadija 1, Sarajevo',
      phone: '+387 33 000 000',
      lastVerified: '2026-12-15',
      description: { bs: 'Opis teretane', en: 'Gym description' },
      prices: [{ plan: 'month', amount: 60, currency: 'BAM', friendlyLabel: 'Mjesečno' }],
    });
    expect(result.success).toBe(true);
  });
});
