import { describe, expect, it } from 'vitest';
import { buildGeocodeUrl } from './geocode';

describe('buildGeocodeUrl', () => {
  it('limits the search to one result inside the city bounds', () => {
    const url = new URL(buildGeocodeUrl('Ferhadija 1', { south: 43.78, west: 18.2, north: 43.92, east: 18.5 }));
    expect(url.searchParams.get('q')).toBe('Ferhadija 1');
    expect(url.searchParams.get('limit')).toBe('1');
    expect(url.searchParams.get('bounded')).toBe('1');
    expect(url.searchParams.get('viewbox')).toBe('18.2,43.92,18.5,43.78');
  });
});
