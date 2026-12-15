import { z } from 'zod';
import { business } from '@/lib/business';
import type { Coordinates } from './utils';

export type GeocodeResult = Coordinates & { label: string };

const NOMINATIM_URL = 'https://nominatim.openstreetmap.org/search';
// Nominatim usage policy: at most one request per second, and cache results.
const MIN_INTERVAL_MS = 1100;
const cache = new Map<string, GeocodeResult | null>();
let lastRequestAt = 0;

const resultSchema = z.array(z.object({ lat: z.coerce.number(), lon: z.coerce.number(), display_name: z.string() }));

export function buildGeocodeUrl(address: string, bounds = business.bounds): string {
  const params = new URLSearchParams({
    q: address,
    format: 'jsonv2',
    limit: '1',
    countrycodes: 'ba',
    viewbox: `${bounds.west},${bounds.north},${bounds.east},${bounds.south}`,
    bounded: '1',
  });
  return `${NOMINATIM_URL}?${params.toString()}`;
}

/** Finds an address inside the city bounds. Returns null when nothing matches. */
export async function geocodeAddress(address: string): Promise<GeocodeResult | null> {
  const key = address.trim().toLowerCase();
  if (cache.has(key)) return cache.get(key) ?? null;

  const wait = lastRequestAt + MIN_INTERVAL_MS - Date.now();
  if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
  lastRequestAt = Date.now();

  const response = await fetch(buildGeocodeUrl(address.trim()), {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) {
    throw new Error(`Address search failed (HTTP ${response.status}). Try again shortly.`);
  }
  const [match] = resultSchema.parse(await response.json());
  const result = match ? { latitude: match.lat, longitude: match.lon, label: match.display_name } : null;
  cache.set(key, result);
  return result;
}
