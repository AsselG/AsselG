'use client';
import { useState } from 'react';
import { atOnePoint, pinGroups, spread, SPREAD_FROM_ZOOM } from '@/lib/spread';
import { t } from '@/lib/i18n';
import type { Lang } from '@/lib/types';
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import { MapContainer, Marker, TileLayer, CircleMarker, useMap, useMapEvents } from 'react-leaflet';
import type { CardView } from '@/lib/view';

interface Props {
  center: [number, number];
  me: [number, number] | null;
  cards: CardView[];
  selected: string | null;
  onSelect: (id: string) => void;
  plans: { id: string; title: string; lat: number | null; lng: number | null }[];
  lang: string;
}

/** Titles come from other websites: they are text, never HTML. */
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

function icon(c: CardView, selected: boolean, [dx, dy]: [number, number]) {
  return L.divIcon({
    className: '',
    html: `<div class="pin t-${c.themes[0]}${selected ? ' selected' : ''}" data-testid="pin" data-id="${c.id}" aria-label="${esc(c.title)}"></div>`,
    iconSize: [30, 30],
    iconAnchor: [15 - dx, 15 - dy],
  });
}

function planIcon(title: string) {
  return L.divIcon({
    className: '',
    html: `<div class="plan-pin" data-testid="plan-pin" data-title="${esc(title)}" aria-label="${esc(title)}"></div>`,
    iconSize: [28, 28],
    iconAnchor: [14, 14],
  });
}

function groupIcon(group: CardView[], selected: boolean, label: string) {
  return L.divIcon({
    className: '',
    // The round pin is 36 px; the tap area around it 44.
    html: `<div class="pin-tap" data-testid="pin-group" aria-label="${esc(label)}"><div class="pin many t-${group[0].themes[0]}${selected ? ' selected' : ''}">${group.length}</div></div>`,
    iconSize: [44, 44],
    iconAnchor: [22, 22],
  });
}

function Pins({ cards, selected, onSelect, lang }: Pick<Props, 'cards' | 'selected' | 'onSelect' | 'lang'>) {
  const map = useMap();
  const [zoom, setZoom] = useState(map.getZoom());
  useMapEvents({ zoomend: () => setZoom(map.getZoom()) });
  const offsets = spread(cards);
  const closer = (g: CardView[]) => {
    const all = L.latLngBounds(g.map((c) => [c.lat, c.lng] as [number, number]));
    map.setView(all.getCenter(), Math.min(SPREAD_FROM_ZOOM, Math.max(zoom + 1, map.getBoundsZoom(all, false, L.point(40, 40)))));
  };
  const groups = zoom < SPREAD_FROM_ZOOM ? pinGroups(cards, (c) => { const p = map.project([c.lat, c.lng], zoom); return [p.x, p.y]; }) : atOnePoint(cards);
  return groups.map((g) => (g.length > 1 && zoom < SPREAD_FROM_ZOOM ? (
    <Marker
      key={`group-${g[0].id}-${g.length}-${g.some((c) => c.id === selected)}`}
      position={[g[0].lat, g[0].lng]}
      icon={groupIcon(g, g.some((c) => c.id === selected), t(lang as Lang, 'pinGroup', { n: g.length }))}
      zIndexOffset={800 + g.length} // above single pins, the biggest on top
      eventHandlers={{ click: () => closer(g) }}
    />
  ) : g.map((c) => (
    <Marker
      key={`${c.id}-${selected === c.id}`}
      position={[c.lat, c.lng]}
      icon={icon(c, selected === c.id, offsets.get(c.id)!)}
      zIndexOffset={selected === c.id ? 1000 : 0}
      eventHandlers={{ click: () => onSelect(c.id) }}
    />
  ))));
}

export default function MapView({ center, me, cards, selected, onSelect, plans, lang }: Props) {
  return (
    <MapContainer center={center} zoom={12} style={{ height: '100%', width: '100%' }} scrollWheelZoom={false}>
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <Pins cards={cards} selected={selected} onSelect={onSelect} lang={lang} />
      {plans.filter((p) => p.lat != null && p.lng != null).map((p) => (
        <Marker key={`plan-${p.id}`} position={[p.lat!, p.lng!]} icon={planIcon(p.title)} zIndexOffset={900}
          eventHandlers={{ click: () => { window.location.href = `/${lang}/p/${p.id}`; } }} />
      ))}
      {me && <CircleMarker center={me} radius={8} pathOptions={{ color: '#3d7bf5' }} />}
    </MapContainer>
  );
}
