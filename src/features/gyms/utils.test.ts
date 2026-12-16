import { describe, expect, it } from 'vitest';
import { getAppleMapsUrl, getGoogleMapsUrl } from './utils';

const place = { name: 'BTC Fitness', address: 'Grbavička 74, Sarajevo', latitude: 43.848824, longitude: 18.396449 };

describe('maps links', () => {
  it('searches Google Maps for the gym name and address', () => {
    const url = new URL(getGoogleMapsUrl(place));
    expect(url.origin + url.pathname).toBe('https://www.google.com/maps/search/');
    expect(url.searchParams.get('api')).toBe('1');
    expect(url.searchParams.get('query')).toBe('BTC Fitness, Grbavička 74, Sarajevo');
  });

  it('falls back to coordinates when there is no address', () => {
    expect(new URL(getGoogleMapsUrl({ ...place, address: '' })).searchParams.get('query')).toBe('43.848824,18.396449');
  });

  it('drops a named pin in Apple Maps', () => {
    const url = new URL(getAppleMapsUrl(place));
    expect(url.searchParams.get('ll')).toBe('43.848824,18.396449');
    expect(url.searchParams.get('q')).toBe('BTC Fitness');
  });
});
