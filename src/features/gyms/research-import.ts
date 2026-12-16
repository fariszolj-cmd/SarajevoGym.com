import { z } from 'zod';
import { pricePlanLabels, isPricePlan } from './price-plans';
import research from './research-gyms.json';
import { slugify, uniqueSlug } from './slug';
import type { Gym } from './types';

const researchGymSchema = z.object({
  name: z.string().min(2),
  address: z.string(),
  latitude: z.number(),
  longitude: z.number(),
  locationApproximate: z.boolean(),
  phone: z.string(),
  website: z.string(),
  instagram: z.string(),
  openingHours: z.record(z.string(), z.string()),
  prices: z.array(z.object({ plan: z.string(), amount: z.number().min(0) })),
  amenities: z.array(z.string()),
  bestFor: z.array(z.string()),
  description: z.object({ bs: z.string(), en: z.string() }),
  confidence: z.enum(['high', 'medium', 'low']),
  sources: z.array(z.string().url()).min(1),
  note: z.string(),
});

const researchSchema = z.object({
  researchedAt: z.string(),
  gyms: z.array(researchGymSchema),
  leads: z.array(z.object({ name: z.string(), note: z.string(), source: z.string().url() })),
});

export type ResearchGym = z.infer<typeof researchGymSchema>;
export type ResearchLead = z.infer<typeof researchSchema>['leads'][number];

/** Gyms found by web research (2026-12), with a source for every fact. Not verified by the owner. */
export const researchData = researchSchema.parse(research);

export function findResearchEntry(gymName: string): ResearchGym | undefined {
  const key = slugify(gymName);
  return researchData.gyms.find((entry) => slugify(entry.name) === key);
}

export function researchToDraft(entry: ResearchGym, takenSlugs: Pick<Gym, 'slug'>[]): Gym {
  return {
    slug: uniqueSlug(entry.name, takenSlugs),
    status: 'draft',
    source: 'manual',
    name: entry.name,
    address: entry.address,
    latitude: entry.latitude,
    longitude: entry.longitude,
    phone: entry.phone,
    website: entry.website,
    instagram: entry.instagram,
    contactEmail: '',
    coverPhoto: null,
    photos: [],
    recommended: false,
    lastVerified: '',
    description: entry.description,
    bestFor: entry.bestFor,
    amenities: entry.amenities,
    prices: entry.prices.flatMap((price) => (isPricePlan(price.plan)
      ? [{ plan: price.plan, amount: price.amount, currency: 'BAM' as const, friendlyLabel: pricePlanLabels[price.plan] }]
      : [])),
    openingHours: entry.openingHours,
    pros: { bs: [], en: [] },
    cons: { bs: [], en: [] },
  };
}

/**
 * Fills empty fields of drafts that came from earlier research imports. Published gyms and
 * fields the owner already filled are never touched. Returns only drafts that changed.
 */
export function planResearchUpdates(entries: ResearchGym[], existingGyms: Gym[]): Gym[] {
  const updates: Gym[] = [];
  for (const gym of existingGyms) {
    if (gym.status !== 'draft' || gym.source !== 'manual') continue;
    const entry = entries.find((candidate) => slugify(candidate.name) === slugify(gym.name));
    if (!entry) continue;
    const fresh = researchToDraft(entry, []);
    const filled: Gym = {
      ...gym,
      phone: gym.phone || fresh.phone,
      website: gym.website || fresh.website,
      instagram: gym.instagram || fresh.instagram,
      prices: gym.prices.length ? gym.prices : fresh.prices,
      amenities: gym.amenities.length ? gym.amenities : fresh.amenities,
      bestFor: gym.bestFor.length ? gym.bestFor : fresh.bestFor,
      openingHours: Object.keys(gym.openingHours).length ? gym.openingHours : fresh.openingHours,
      description: {
        bs: gym.description.bs || fresh.description.bs,
        en: gym.description.en || fresh.description.en,
      },
    };
    if (JSON.stringify(filled) !== JSON.stringify(gym)) updates.push(filled);
  }
  return updates;
}

/** New drafts only: skips researched gyms whose name matches an existing gym. */
export function planResearchImport(entries: ResearchGym[], existingGyms: Gym[]): Gym[] {
  const knownNames = new Set(existingGyms.map((gym) => slugify(gym.name)));
  const taken: Pick<Gym, 'slug'>[] = [...existingGyms];
  const drafts: Gym[] = [];
  for (const entry of entries) {
    if (knownNames.has(slugify(entry.name))) continue;
    const draft = researchToDraft(entry, taken);
    drafts.push(draft);
    taken.push(draft);
    knownNames.add(slugify(entry.name));
  }
  return drafts;
}
