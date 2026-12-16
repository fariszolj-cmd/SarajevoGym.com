// Refreshes src/features/gyms/osm-snapshot.json, the OpenStreetMap data behind the admin
// "Import gyms" button. Run with `npm run osm:refresh`, review the diff, and commit it.
// Querying from here (not from visitors' browsers) lets us retry patiently when the
// public Overpass servers are busy, as their usage policy asks.
import { writeFile } from 'node:fs/promises';

// Keep in sync with business.bounds in src/lib/business.ts (greater Sarajevo).
const bounds = { south: 43.78, west: 18.2, north: 43.92, east: 18.5 };
const box = `${bounds.south},${bounds.west},${bounds.north},${bounds.east}`;
const query = `[out:json][timeout:90];(`
  + `nwr["leisure"="fitness_centre"]["name"](${box});`
  + `nwr["leisure"="sports_centre"]["sport"~"fitness|crossfit|boxing|martial_arts|weightlifting"]["name"](${box});`
  + `);out center tags;`;
const servers = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter', 'https://overpass.private.coffee/api/interpreter'];
const retryDelaysMs = [0, 10_000, 30_000, 60_000];
const keptTags = ['name', 'addr:street', 'addr:housenumber', 'phone', 'contact:phone', 'contact:mobile', 'website', 'contact:website', 'contact:instagram', 'opening_hours', 'sport', 'leisure'];
const output = new URL('../src/features/gyms/osm-snapshot.json', import.meta.url);

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function fetchElements() {
  for (const delay of retryDelaysMs) {
    if (delay) {
      console.log(`All servers busy, waiting ${delay / 1000}s…`);
      await sleep(delay);
    }
    for (const server of servers) {
      try {
        const response = await fetch(server, {
          method: 'POST',
          headers: { 'User-Agent': 'SarajevoGym-snapshot/1.0 (+https://github.com/fariszolj-cmd/SarajevoGym.com)' },
          body: new URLSearchParams({ data: query }),
          signal: AbortSignal.timeout(120_000),
        });
        const type = response.headers.get('content-type') ?? '';
        if (!response.ok || !type.includes('json')) {
          console.log(`${server}: HTTP ${response.status} ${type.split(';')[0]}`);
          continue;
        }
        const body = await response.json();
        if (!Array.isArray(body.elements) || /error/i.test(body.remark ?? '')) {
          console.log(`${server}: ${body.remark ?? 'unexpected data'}`);
          continue;
        }
        console.log(`${server}: ${body.elements.length} elements`);
        return body.elements;
      } catch (error) {
        console.log(`${server}: ${error.message}`);
      }
    }
  }
  throw new Error('Every Overpass server failed. The snapshot was not changed; try again later.');
}

const elements = (await fetchElements())
  .map(({ type, id, lat, lon, center, tags = {} }) => ({
    type,
    id,
    ...(lat !== undefined ? { lat, lon } : { center }),
    tags: Object.fromEntries(keptTags.filter((key) => tags[key]).map((key) => [key, tags[key]])),
  }))
  .sort((a, b) => `${a.type}/${a.id}`.localeCompare(`${b.type}/${b.id}`));

await writeFile(output, `${JSON.stringify({ fetchedAt: new Date().toISOString().slice(0, 10), elements }, null, 2)}\n`);
console.log(`Saved ${elements.length} gyms to src/features/gyms/osm-snapshot.json`);
