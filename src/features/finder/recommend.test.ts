import { describe, expect, it } from 'vitest';
import { defaultGymValues } from '@/features/gyms/data';
import type { Gym } from '@/features/gyms/types';
import { recommendGyms, type FinderAnswers } from './recommend';

function gym(slug: string, overrides: Partial<Gym>): Gym {
  return { ...defaultGymValues, slug, name: slug, ...overrides };
}
const price = (amount: number) => [{ plan: 'month', amount, currency: 'BAM' as const, friendlyLabel: 'Mjesečno' }];

const ironClub = gym('iron', { amenities: ['weights', 'powerlifting'], bestFor: ['strength'], prices: price(90), latitude: 43.86, longitude: 18.43 });
const cheapLift = gym('cheap-lift', { amenities: ['weights'], bestFor: ['beginners', 'students'], prices: price(45), latitude: 43.85, longitude: 18.35 });
const yoga = gym('yoga', { amenities: ['pilates', 'group-classes', 'sauna'], prices: price(70), latitude: 43.86, longitude: 18.43 });

const base: FinderAnswers = { goal: 'muscle', level: 'regular', budget: 'any', distance: 'anywhere', extras: [] };

describe('recommendGyms', () => {
  it('ranks gyms that match the goal first', () => {
    const [first] = recommendGyms([yoga, ironClub, cheapLift], base, null);
    expect(first?.gym.slug).toBe('iron');
    expect(first?.reasons).toEqual(expect.arrayContaining([{ kind: 'tag', tag: 'powerlifting' }]));
  });

  it('puts gyms within budget above better matches that cost too much', () => {
    const results = recommendGyms([ironClub, cheapLift], { ...base, budget: 'low' }, null);
    expect(results.map((match) => match.gym.slug)).toEqual(['cheap-lift', 'iron']);
    expect(results[1]?.withinBudget).toBe(false);
  });

  it('rewards beginner-friendly gyms and requested extras', () => {
    const [first] = recommendGyms([ironClub, cheapLift, yoga], { ...base, goal: 'classes', level: 'beginner', extras: ['sauna'] }, null);
    expect(first?.gym.slug).toBe('yoga');
    const [beginner] = recommendGyms([ironClub, cheapLift], { ...base, level: 'beginner', extras: ['students'] }, null);
    expect(beginner?.gym.slug).toBe('cheap-lift');
  });

  it('prefers nearby gyms when asked and reports the distance', () => {
    const nearIron = { latitude: 43.8601, longitude: 18.4301 };
    const [first] = recommendGyms([cheapLift, gym('iron-2', { ...ironClub, slug: 'iron-2', latitude: 43.85, longitude: 18.35 }), ironClub], { ...base, distance: 'near' }, nearIron);
    expect(first?.gym.slug).toBe('iron');
    expect(first?.reasons.some((reason) => reason.kind === 'distance')).toBe(true);
  });

  it('never counts a gym without a listed price as within budget', () => {
    const results = recommendGyms([gym('no-price', { prices: [] }), cheapLift], { ...base, budget: 'low' }, null);
    expect(results.map((match) => match.gym.slug)).toEqual(['cheap-lift', 'no-price']);
    expect(results[1]).toMatchObject({ withinBudget: false, priceKnown: false });
  });

  it('keeps match percentages between 0 and 100 and limits results', () => {
    const results = recommendGyms([ironClub, cheapLift, yoga, gym('empty', { prices: price(500) })], { ...base, budget: 'low', extras: ['parking'] }, null);
    expect(results).toHaveLength(3);
    for (const match of results) {
      expect(match.percent).toBeGreaterThanOrEqual(0);
      expect(match.percent).toBeLessThanOrEqual(100);
    }
  });
});
