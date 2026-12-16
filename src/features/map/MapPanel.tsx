import { useTranslation } from 'react-i18next';
import { MapContainer, Marker, Popup, TileLayer } from 'react-leaflet';
import { Link } from 'react-router-dom';
import type { Gym } from '@/features/gyms/types';
import { business } from '@/lib/business';
import L from 'leaflet';

// Inline SVG pin (copper with a dumbbell): self-hosted, no image CDN, no marker shadow.
const pinSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="42" viewBox="0 0 32 42" aria-hidden="true">
  <path d="M16 1.5C8 1.5 1.5 7.8 1.5 15.6 1.5 26 16 40.5 16 40.5S30.5 26 30.5 15.6C30.5 7.8 24 1.5 16 1.5Z" fill="#c2581b" stroke="#1c1b19" stroke-width="2.5"/>
  <g fill="#fbf8f3">
    <rect x="9.5" y="14.25" width="13" height="2.5"/>
    <rect x="7.5" y="10.5" width="3.5" height="10"/>
    <rect x="21" y="10.5" width="3.5" height="10"/>
    <rect x="5" y="12.5" width="2.5" height="6"/>
    <rect x="24.5" y="12.5" width="2.5" height="6"/>
  </g>
</svg>`;

const defaultIcon = L.divIcon({
  className: 'gym-marker',
  html: pinSvg,
  iconSize: [32, 42],
  iconAnchor: [16, 41],
  popupAnchor: [0, -38],
});

export function MapPanel({ gyms }: { gyms: Gym[] }) {
  const { t } = useTranslation();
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
            <Popup>
              <strong className="block text-sm text-[var(--ink)]">{gym.name}</strong>
              {gym.address ? <span className="mt-1 block text-xs text-[var(--muted)]">{gym.address}</span> : null}
              <Link to={`/gyms/${gym.slug}`} className="mt-2 inline-block text-xs font-semibold text-[var(--accent-deep)] underline">{t('home.viewGym')}</Link>
            </Popup>
          </Marker>
        ))}
      </MapContainer>
    </div>
  );
}
