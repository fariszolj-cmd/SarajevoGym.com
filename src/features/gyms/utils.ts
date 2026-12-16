import { business } from '@/lib/business';

export type Coordinates = {
  latitude: number;
  longitude: number;
};

type MapPlace = Coordinates & { name: string; address: string };

// Plain links that open the visitor's own maps app; no Google or Apple API or data is used.
export function getGoogleMapsUrl(place: MapPlace): string {
  const query = place.address ? `${place.name}, ${place.address}` : `${place.latitude},${place.longitude}`;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}

export function getAppleMapsUrl(place: MapPlace): string {
  return `https://maps.apple.com/?ll=${place.latitude},${place.longitude}&q=${encodeURIComponent(place.name)}`;
}

export function calculateDistanceKm(from: Coordinates, to: Coordinates): number {
  const earthRadiusKm = 6371;
  const dLat = ((to.latitude - from.latitude) * Math.PI) / 180;
  const dLon = ((to.longitude - from.longitude) * Math.PI) / 180;
  const lat1 = (from.latitude * Math.PI) / 180;
  const lat2 = (to.latitude * Math.PI) / 180;

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.sin(dLon / 2) * Math.sin(dLon / 2) * Math.cos(lat1) * Math.cos(lat2);

  return earthRadiusKm * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function formatPrice(value: number): string {
  return new Intl.NumberFormat('de-DE', {
    style: 'currency',
    currency: business.currency,
    maximumFractionDigits: 0,
  }).format(value);
}

export function getFallbackCenter(): Coordinates {
  return {
    latitude: business.fallbackCenter.latitude,
    longitude: business.fallbackCenter.longitude,
  };
}
