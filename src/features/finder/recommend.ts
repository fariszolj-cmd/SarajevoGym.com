import { getMonthlyPrice } from '@/features/gyms/data';
import type { Gym } from '@/features/gyms/types';
import { calculateDistanceKm, type Coordinates } from '@/features/gyms/utils';

export type Goal = 'muscle' | 'fitness' | 'classes' | 'coach';
export type Level = 'beginner' | 'regular' | 'advanced';
export type Budget = 'low' | 'mid' | 'any';
export type DistancePreference = 'near' | 'anywhere';
export type Extra = 'sauna' | 'parking' | 'showers' | 'lockers' | 'women' | 'students';

export type FinderAnswers = {
  goal: Goal;
  level: Level;
  budget: Budget;
  distance: DistancePreference;
  extras: Extra[];
};

export type MatchReason =
  | { kind: 'tag'; tag: string }
  | { kind: 'level'; level: Exclude<Level, 'regular'> }
  | { kind: 'budget'; price: number }
  | { kind: 'distance'; km: number }
  | { kind: 'recommended' };

export type GymMatch = {
  gym: Gym;
  percent: number;
  reasons: MatchReason[];
  withinBudget: boolean;
  priceKnown: boolean;
};

// Each answer maps to amenity / best-for keys that admins set on a gym.
export const goalTags: Record<Goal, string[]> = {
  muscle: ['strength', 'bodybuilding', 'weights', 'powerlifting'],
  fitness: ['cardio', 'functional-training', 'fitness', 'group-classes'],
  classes: ['group-classes', 'pilates', 'crossfit', 'fitness'],
  coach: ['personal-training'],
};
const advancedTags = ['powerlifting', 'crossfit', 'bodybuilding', 'strength'];
export const budgetLimits: Record<Exclude<Budget, 'any'>, number> = { low: 60, mid: 100 };

const GOAL_POINTS = 6;
const LEVEL_POINTS = 3;
const BUDGET_POINTS = 4;
const EXTRA_POINTS = 2;
const DISTANCE_POINTS = 4;
const RECOMMENDED_POINTS = 1;
const DISTANCE_ZERO_KM = 8;
const SHOW_DISTANCE_REASON_KM = 3;

function maxScore(answers: FinderAnswers, hasLocation: boolean): number {
  return GOAL_POINTS
    + (answers.level === 'regular' ? 0 : LEVEL_POINTS)
    + (answers.budget === 'any' ? 0 : BUDGET_POINTS)
    + answers.extras.length * EXTRA_POINTS
    + (answers.distance === 'near' && hasLocation ? DISTANCE_POINTS : 0)
    + RECOMMENDED_POINTS;
}

function scoreGym(gym: Gym, answers: FinderAnswers, location: Coordinates | null) {
  const tags = new Set([...gym.amenities, ...gym.bestFor]);
  const reasons: MatchReason[] = [];
  let score = 0;

  const wanted = goalTags[answers.goal];
  const goalMatches = wanted.filter((tag) => tags.has(tag));
  score += GOAL_POINTS * Math.min(1, goalMatches.length / Math.min(3, wanted.length));
  reasons.push(...goalMatches.map((tag) => ({ kind: 'tag' as const, tag })));

  if (answers.level === 'beginner' && tags.has('beginners')) {
    score += LEVEL_POINTS;
    reasons.push({ kind: 'level', level: 'beginner' });
  } else if (answers.level === 'advanced' && advancedTags.some((tag) => tags.has(tag))) {
    score += LEVEL_POINTS;
    reasons.push({ kind: 'level', level: 'advanced' });
  }

  const price = getMonthlyPrice(gym);
  // A gym without a listed price never counts as within a chosen budget.
  const withinBudget = answers.budget === 'any' || (price !== null && price <= budgetLimits[answers.budget]);
  if (answers.budget !== 'any') {
    score += withinBudget ? BUDGET_POINTS : -BUDGET_POINTS;
    if (withinBudget && price !== null) reasons.push({ kind: 'budget', price });
  }

  for (const extra of answers.extras) {
    if (tags.has(extra)) {
      score += EXTRA_POINTS;
      reasons.push({ kind: 'tag', tag: extra });
    }
  }

  if (answers.distance === 'near' && location) {
    const km = calculateDistanceKm(location, gym);
    score += DISTANCE_POINTS * Math.max(0, 1 - km / DISTANCE_ZERO_KM);
    if (km <= SHOW_DISTANCE_REASON_KM) reasons.push({ kind: 'distance', km });
  }

  if (gym.recommended) {
    score += RECOMMENDED_POINTS;
    reasons.push({ kind: 'recommended' });
  }

  return { score, reasons, withinBudget, priceKnown: price !== null };
}

/**
 * Ranks gyms for the finder quiz. Gyms within budget always rank above gyms over budget,
 * so an over-budget gym only appears when too few affordable ones exist.
 */
export function recommendGyms(gyms: Gym[], answers: FinderAnswers, location: Coordinates | null, limit = 3): GymMatch[] {
  const max = maxScore(answers, location !== null);
  return gyms
    .map((gym) => {
      const { score, reasons, withinBudget, priceKnown } = scoreGym(gym, answers, location);
      return { gym, reasons, withinBudget, priceKnown, score, percent: Math.round((100 * Math.max(0, score)) / max) };
    })
    .sort((left, right) => Number(right.withinBudget) - Number(left.withinBudget) || right.score - left.score)
    .slice(0, limit)
    .map(({ gym, reasons, withinBudget, priceKnown, percent }) => ({ gym, reasons, withinBudget, priceKnown, percent }));
}
