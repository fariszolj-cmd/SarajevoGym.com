import type { Budget, DistancePreference, Extra, FinderAnswers, Goal, Level } from './recommend';

type Option<T extends string> = { value: T; icon: string };

export type FinderQuestion =
  | { id: 'goal'; options: Option<Goal>[] }
  | { id: 'level'; options: Option<Level>[] }
  | { id: 'budget'; options: Option<Budget>[] }
  | { id: 'distance'; options: Option<DistancePreference>[] }
  | { id: 'extras'; multiple: true; options: Option<Extra>[] };

export type SingleQuestionId = Exclude<FinderQuestion['id'], 'extras'>;

const goal: FinderQuestion = {
  id: 'goal',
  options: [
    { value: 'muscle', icon: '💪' },
    { value: 'fitness', icon: '🔥' },
    { value: 'classes', icon: '🤸' },
    { value: 'coach', icon: '📋' },
  ],
};
const level: FinderQuestion = {
  id: 'level',
  options: [
    { value: 'beginner', icon: '🌱' },
    { value: 'regular', icon: '🏃' },
    { value: 'advanced', icon: '🏆' },
  ],
};
const budget: FinderQuestion = {
  id: 'budget',
  options: [
    { value: 'low', icon: '🪙' },
    { value: 'mid', icon: '💳' },
    { value: 'any', icon: '💎' },
  ],
};
const distance: FinderQuestion = {
  id: 'distance',
  options: [
    { value: 'near', icon: '📍' },
    { value: 'anywhere', icon: '🗺️' },
  ],
};
const extras: FinderQuestion = {
  id: 'extras',
  multiple: true,
  options: [
    { value: 'sauna', icon: '♨️' },
    { value: 'showers', icon: '🚿' },
    { value: 'lockers', icon: '🔒' },
    { value: 'parking', icon: '🚗' },
    { value: 'women', icon: '👩' },
    { value: 'students', icon: '🎓' },
  ],
};

/** "Close to me" only makes sense when the browser shared a location. */
export function getFinderQuestions(hasLocation: boolean): FinderQuestion[] {
  return hasLocation ? [goal, level, budget, distance, extras] : [goal, level, budget, extras];
}

export const emptyAnswers: Partial<FinderAnswers> = { extras: [] };

export function completeAnswers(answers: Partial<FinderAnswers>): FinderAnswers {
  return {
    goal: answers.goal ?? 'fitness',
    level: answers.level ?? 'regular',
    budget: answers.budget ?? 'any',
    distance: answers.distance ?? 'anywhere',
    extras: answers.extras ?? [],
  };
}
