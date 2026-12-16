import { describe, expect, it } from 'vitest';
import { defaultGymValues } from './data';
import { gymSchema } from './schema';
import { mapOsmElementToDraft, parseOverpassBody, planOsmImport, type OsmElement } from './osm-import';

const node: OsmElement = {
  type: 'node',
  id: 101,
  lat: 43.85,
  lon: 18.39,
  tags: {
    name: 'Progres Fitness',
    'addr:street': 'Zmaja od Bosne',
    'addr:housenumber': '7',
    phone: '+387 33 111 222',
    website: 'progres.ba',
  },
};

describe('mapOsmElementToDraft', () => {
  it('creates a valid hidden draft with only the facts OpenStreetMap provides', () => {
    const draft = mapOsmElementToDraft(node, []);
    expect(draft).toMatchObject({
      slug: 'progres-fitness',
      status: 'draft',
      source: 'osm:node/101',
      address: 'Zmaja od Bosne 7, Sarajevo',
      phone: '+387 33 111 222',
      website: 'https://progres.ba/',
      prices: [],
      openingHours: {},
      lastVerified: '',
    });
    expect(gymSchema.safeParse(draft).success).toBe(true);
  });

  it('uses the center of ways and drops non-http links', () => {
    const way: OsmElement = { type: 'way', id: 5, center: { lat: 43.86, lon: 18.41 }, tags: { name: 'Box Club', website: 'javascript:alert(1)' } };
    expect(mapOsmElementToDraft(way, [])).toMatchObject({ latitude: 43.86, longitude: 18.41, website: '', address: '' });
  });

  it('skips elements without a name or location', () => {
    expect(mapOsmElementToDraft({ type: 'node', id: 1, lat: 43.8, lon: 18.4, tags: {} }, [])).toBeNull();
    expect(mapOsmElementToDraft({ type: 'way', id: 2, tags: { name: 'No Center' } }, [])).toBeNull();
  });
});

describe('planOsmImport', () => {
  it('skips gyms already imported or already entered under the same name', () => {
    const existing = [
      { ...defaultGymValues, slug: 'progres-fitness', name: 'Progres Fitness' },
      { ...defaultGymValues, slug: 'other', name: 'Renamed by admin', source: 'osm:node/202' },
    ];
    const elements: OsmElement[] = [
      node,
      { type: 'node', id: 202, lat: 43.8, lon: 18.4, tags: { name: 'Original OSM name' } },
      { type: 'node', id: 303, lat: 43.8, lon: 18.4, tags: { name: 'All In Fitness' } },
      { type: 'node', id: 304, lat: 43.81, lon: 18.41, tags: { name: 'All In Fitness' } },
    ];
    const drafts = planOsmImport(elements, existing);
    // Two OSM gyms with the same name are kept (likely two branches) with unique slugs.
    expect(drafts.map((draft) => draft.slug)).toEqual(['all-in-fitness', 'all-in-fitness-2']);
  });
});

describe('parseOverpassBody', () => {
  it('rejects the HTML error pages some servers send with status 200', () => {
    expect(parseOverpassBody('text/html; charset=utf-8', '<?xml version="1.0"?><html>Error: runtime error</html>')).toBe('server sent an error page instead of data');
  });

  it('rejects JSON that reports a runtime error', () => {
    expect(parseOverpassBody('application/json', '{"elements":[],"remark":"runtime error: Query timed out"}')).toBe('runtime error: Query timed out');
  });

  it('accepts real Overpass JSON', () => {
    expect(parseOverpassBody('application/json', '{"elements":[{"type":"node","id":1}]}')).toEqual({ elements: [{ type: 'node', id: 1 }] });
  });
});
