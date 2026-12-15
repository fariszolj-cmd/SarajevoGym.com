import { MapContainer, Marker, Popup, TileLayer } from 'react-leaflet';
import type { Gym } from '@/features/gyms/types';
import { business } from '@/lib/business';
import L from 'leaflet';

// Drawn with CSS (.gym-marker in index.css): no third-party image CDN, no marker shadow.
const defaultIcon = L.divIcon({
  className: 'gym-marker',
  iconSize: [22, 22],
  iconAnchor: [11, 11],
  popupAnchor: [0, -12],
});

export function MapPanel({ gyms }: { gyms: Gym[] }) {
  const center: [number, number] =
    gyms.length > 0 ? [gyms[0].latitude, gyms[0].longitude] : [business.fallbackCenter.latitude, business.fallbackCenter.longitude];

  return (
    <div className="h-72 overflow-hidden border border-stone-300 bg-stone-100">
      <MapContainer center={center} zoom={12} scrollWheelZoom={false} className="h-full w-full">
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        {gyms.map((gym) => (
          <Marker key={gym.slug} position={[gym.latitude, gym.longitude]} icon={defaultIcon}>
            <Popup>{gym.name}</Popup>
          </Marker>
        ))}
      </MapContainer>
    </div>
  );
}
