import { business } from '@/lib/business';

export type Coordinates = {
  latitude: number;
  longitude: number;
};

export function getOpenStreetMapUrl(destination: Coordinates): string {
  return `https://www.openstreetmap.org/?mlat=${destination.latitude}&mlon=${destination.longitude}#map=16/${destination.latitude}/${destination.longitude}`;
}

export function getDirectionsUrl(destination: Coordinates, origin?: Coordinates): string {
  if (!origin) {
    return `geo:${destination.latitude},${destination.longitude}?q=${destination.latitude},${destination.longitude}`;
  }

  return `https://www.openstreetmap.org/directions?engine=fossgis_osrm_car&route=${origin.latitude},${origin.longitude};${destination.latitude},${destination.longitude}`;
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
