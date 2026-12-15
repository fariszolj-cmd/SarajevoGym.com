import { z } from 'zod';
import { business } from '@/lib/business';
import { slugify, uniqueSlug } from './slug';
import type { Gym } from './types';

// The main Overpass server is often overloaded (HTTP 429/502/504), so a public mirror is tried next.
const OVERPASS_URLS = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter'];

const osmElementSchema = z.object({
  type: z.enum(['node', 'way', 'relation']),
  id: z.number(),
  lat: z.number().optional(),
  lon: z.number().optional(),
  center: z.object({ lat: z.number(), lon: z.number() }).optional(),
  tags: z.record(z.string(), z.string()).default({}),
});

export type OsmElement = z.infer<typeof osmElementSchema>;

export function buildOverpassQuery(bounds = business.bounds): string {
  const box = `${bounds.south},${bounds.west},${bounds.north},${bounds.east}`;
  return `[out:json][timeout:60];(`
    + `nwr["leisure"="fitness_centre"]["name"](${box});`
    + `nwr["leisure"="sports_centre"]["sport"~"fitness|crossfit|boxing|martial_arts|weightlifting"]["name"](${box});`
    + `);out center tags;`;
}

async function postOverpassQuery(): Promise<Response> {
  let lastFailure = '';
  for (const url of OVERPASS_URLS) {
    try {
      const response = await fetch(url, {
        method: 'POST',
        body: new URLSearchParams({ data: buildOverpassQuery() }),
        signal: AbortSignal.timeout(60_000),
      });
      if (response.ok) return response;
      lastFailure = `HTTP ${response.status}`;
    } catch (error) {
      lastFailure = error instanceof Error ? error.message : String(error);
    }
  }
  throw new Error(`OpenStreetMap did not respond (${lastFailure}). Try again in a minute.`);
}

export async function fetchOsmGymElements(): Promise<OsmElement[]> {
  const response = await postOverpassQuery();
  const body = z.object({ elements: z.array(z.unknown()) }).parse(await response.json());
  return body.elements.flatMap((element) => {
    const parsed = osmElementSchema.safeParse(element);
    return parsed.success ? [parsed.data] : [];
  });
}

function firstTag(tags: Record<string, string>, ...keys: string[]): string {
  for (const key of keys) {
    const value = tags[key]?.trim();
    if (value) return value;
  }
  return '';
}

// Only http(s) links are allowed for website fields.
function safeWebsite(value: string): string {
  try {
    const url = new URL(value.startsWith('http') ? value : `https://${value}`);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.toString() : '';
  } catch {
    return '';
  }
}

export function osmSource(element: Pick<OsmElement, 'type' | 'id'>): string {
  return `osm:${element.type}/${element.id}`;
}

/** Maps an OpenStreetMap element to a hidden draft. Returns null when it has no name or location. */
export function mapOsmElementToDraft(element: OsmElement, takenSlugs: Pick<Gym, 'slug'>[]): Gym | null {
  const { tags } = element;
  const name = firstTag(tags, 'name');
  const latitude = element.lat ?? element.center?.lat;
  const longitude = element.lon ?? element.center?.lon;
  if (name.length < 2 || latitude === undefined || longitude === undefined) {
    return null;
  }

  const street = firstTag(tags, 'addr:street');
  const houseNumber = firstTag(tags, 'addr:housenumber');
  const address = street ? `${[street, houseNumber].filter(Boolean).join(' ')}, ${business.city}` : '';

  return {
    slug: uniqueSlug(name, takenSlugs),
    status: 'draft',
    source: osmSource(element),
    name,
    address,
    latitude,
    longitude,
    phone: firstTag(tags, 'phone', 'contact:phone', 'contact:mobile'),
    website: safeWebsite(firstTag(tags, 'website', 'contact:website')),
    instagram: firstTag(tags, 'contact:instagram'),
    contactEmail: '',
    coverPhoto: null,
    photos: [],
    recommended: false,
    lastVerified: '',
    description: { bs: '', en: '' },
    bestFor: [],
    amenities: [],
    prices: [],
    openingHours: {},
    pros: { bs: [], en: [] },
    cons: { bs: [], en: [] },
  };
}

/** New drafts only: skips gyms already imported (same OSM id) or already entered under the same name. */
export function planOsmImport(elements: OsmElement[], existingGyms: Gym[]): Gym[] {
  const knownSources = new Set(existingGyms.map((gym) => gym.source));
  const knownNames = new Set(existingGyms.map((gym) => slugify(gym.name)));
  const taken: Pick<Gym, 'slug'>[] = [...existingGyms];
  const drafts: Gym[] = [];

  for (const element of elements) {
    if (knownSources.has(osmSource(element))) continue;
    const draft = mapOsmElementToDraft(element, taken);
    if (!draft || knownNames.has(slugify(draft.name))) continue;
    drafts.push(draft);
    taken.push(draft);
  }

  return drafts;
}
