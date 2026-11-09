import React, { useEffect, useRef, useState } from 'react';

export interface OsmMarkerItem {
  id: string;
  lat: number;
  lng: number;
  type: 'customer' | 'restaurant' | 'rider';
  label: string;
  subLabel?: string;
  phone?: string;
  badgeText?: string;
  status?: 'online' | 'busy' | 'offline';
  draggable?: boolean;
}

export interface OsmPolylineItem {
  id: string;
  points: [number, number][];
  color?: string;
  dashed?: boolean;
  label?: string;
}

interface OsmMapProps {
  center: { lat: number; lng: number };
  zoom?: number;
  markers?: OsmMarkerItem[];
  polylines?: OsmPolylineItem[];
  heightClassName?: string;
  interactivePin?: boolean;
  onSelectLocation?: (lat: number, lng: number) => void;
  onMarkerClick?: (markerId: string) => void;
  autoFitBounds?: boolean;
}

declare global {
  interface Window {
    L: any;
  }
}

let leafletLoadPromise: Promise<any> | null = null;

function loadLeafletFromCdn(): Promise<any> {
  if (typeof window === 'undefined') return Promise.reject('No window');
  if (window.L) return Promise.resolve(window.L);
  if (leafletLoadPromise) return leafletLoadPromise;

  leafletLoadPromise = new Promise((resolve, reject) => {
    // Inject Leaflet CSS if not present
    if (!document.getElementById('pengufood-leaflet-css')) {
      const link = document.createElement('link');
      link.id = 'pengufood-leaflet-css';
      link.rel = 'stylesheet';
      link.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
      link.crossOrigin = '';
      document.head.appendChild(link);
    }

    // Inject Leaflet JS if not present
    const existingScript = document.getElementById('pengufood-leaflet-js') as HTMLScriptElement | null;
    if (existingScript) {
      existingScript.addEventListener('load', () => resolve(window.L));
      existingScript.addEventListener('error', (err) => reject(err));
      return;
    }

    const script = document.createElement('script');
    script.id = 'pengufood-leaflet-js';
    script.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
    script.async = true;
    script.crossOrigin = '';
    script.onload = () => resolve(window.L);
    script.onerror = (err) => reject(err);
    document.head.appendChild(script);
  });

  return leafletLoadPromise;
}

function buildMarkerHtml(marker: OsmMarkerItem): string {
  const bg =
    marker.type === 'customer'
      ? '#EF4444'
      : marker.type === 'restaurant'
      ? '#202124'
      : marker.status === 'offline'
      ? '#64748B'
      : marker.status === 'busy'
      ? '#F59E0B'
      : '#10B981';

  const ringColor =
    marker.type === 'customer'
      ? 'rgba(239, 68, 68, 0.28)'
      : marker.type === 'restaurant'
      ? 'rgba(255, 107, 26, 0.28)'
      : 'rgba(16, 185, 129, 0.28)';

  const emoji =
    marker.type === 'customer'
      ? '📍'
      : marker.type === 'restaurant'
      ? '🏪'
      : '🛵';

  const safeLabel = marker.label.replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const safeBadge = marker.badgeText
    ? marker.badgeText.replace(/</g, '&lt;').replace(/>/g, '&gt;')
    : '';

  return `
    <div style="display:flex;flex-direction:column;align-items:center;transform:translate(-50%, -90%);pointer-events:auto;">
      ${
        safeBadge
          ? `<div style="background:#FF6B1A;color:#fff;font-size:10px;font-weight:800;padding:1px 6px;border-radius:999px;margin-bottom:2px;white-space:nowrap;box-shadow:0 2px 6px rgba(0,0,0,0.2);">${safeBadge}</div>`
          : ''
      }
      <div style="width:36px;height:36px;border-radius:999px;background:${bg};border:2.5px solid #ffffff;box-shadow:0 0 0 5px ${ringColor}, 0 4px 10px rgba(0,0,0,0.28);display:flex;align-items:center;justify-content:center;font-size:17px;">
        ${emoji}
      </div>
      <div style="margin-top:3px;background:rgba(255,255,255,0.96);color:#0f172a;font-size:10px;font-weight:800;padding:1.5px 6px;border-radius:6px;border:1px solid #cbd5e1;white-space:nowrap;box-shadow:0 2px 4px rgba(0,0,0,0.12);max-width:140px;overflow:hidden;text-overflow:ellipsis;">
        ${safeLabel}
      </div>
    </div>
  `;
}

export const OsmMap: React.FC<OsmMapProps> = ({
  center,
  zoom = 14,
  markers = [],
  polylines = [],
  heightClassName = 'h-72',
  interactivePin = false,
  onSelectLocation,
  onMarkerClick,
  autoFitBounds = true,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<any>(null);
  const layerGroupRef = useRef<any>(null);
  const [isLoaded, setIsLoaded] = useState(false);

  const onSelectLocationRef = useRef(onSelectLocation);
  onSelectLocationRef.current = onSelectLocation;

  const onMarkerClickRef = useRef(onMarkerClick);
  onMarkerClickRef.current = onMarkerClick;

  // Initialize Leaflet Map
  useEffect(() => {
    let isMounted = true;

    loadLeafletFromCdn()
      .then((L) => {
        if (!isMounted || !containerRef.current) return;
        if (!mapInstanceRef.current) {
          const map = L.map(containerRef.current, {
            center: [center.lat, center.lng],
            zoom,
            zoomControl: true,
            attributionControl: true,
          });

          L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
            maxZoom: 19,
            attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
          }).addTo(map);

          const layerGroup = L.layerGroup().addTo(map);
          mapInstanceRef.current = map;
          layerGroupRef.current = layerGroup;

          map.on('click', (e: any) => {
            if (onSelectLocationRef.current && e?.latlng) {
              onSelectLocationRef.current(e.latlng.lat, e.latlng.lng);
            }
          });
        }
        setIsLoaded(true);
      })
      .catch(() => {});

    return () => {
      isMounted = false;
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
        layerGroupRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Update markers, polylines, and map view
  useEffect(() => {
    if (!isLoaded || !mapInstanceRef.current || !layerGroupRef.current || !window.L) return;
    const L = window.L;
    const map = mapInstanceRef.current;
    const layerGroup = layerGroupRef.current;

    layerGroup.clearLayers();

    // Draw polylines first so markers appear on top
    polylines.forEach((line) => {
      if (!line.points || line.points.length < 2) return;
      const poly = L.polyline(line.points, {
        color: line.color || '#FF6B1A',
        weight: 4,
        opacity: 0.85,
        dashArray: line.dashed ? '8, 6' : undefined,
      }).addTo(layerGroup);

      if (line.label) {
        poly.bindTooltip(line.label, {
          permanent: false,
          direction: 'center',
        });
      }
    });

    const boundsPoints: [number, number][] = [];

    markers.forEach((m) => {
      if (typeof m.lat !== 'number' || typeof m.lng !== 'number' || isNaN(m.lat) || isNaN(m.lng)) {
        return;
      }
      boundsPoints.push([m.lat, m.lng]);

      const icon = L.divIcon({
        className: 'pengufood-osm-pin',
        html: buildMarkerHtml(m),
        iconSize: [0, 0],
        iconAnchor: [0, 0],
      });

      const leafletMarker = L.marker([m.lat, m.lng], {
        icon,
        draggable: Boolean(m.draggable || (interactivePin && m.type === 'customer')),
      }).addTo(layerGroup);

      const popupLines: string[] = [
        `<div style="font-family:sans-serif;min-width:150px;padding:2px;">`,
        `<div style="font-weight:800;font-size:12px;color:#0f172a;">${m.label}</div>`,
      ];
      if (m.subLabel) {
        popupLines.push(`<div style="font-size:11px;color:#475569;margin-top:2px;">${m.subLabel}</div>`);
      }
      if (m.badgeText) {
        popupLines.push(
          `<div style="font-size:11px;font-weight:800;color:#FF6B1A;margin-top:3px;">${m.badgeText}</div>`
        );
      }
      if (m.phone) {
        popupLines.push(
          `<a href="tel:${m.phone}" style="display:inline-block;margin-top:5px;padding:3px 8px;background:#10B981;color:#fff;border-radius:6px;font-size:11px;font-weight:700;text-decoration:none;">📞 কল করুন (${m.phone})</a>`
        );
      }
      popupLines.push(`</div>`);

      leafletMarker.bindPopup(popupLines.join(''));

      leafletMarker.on('click', () => {
        if (onMarkerClickRef.current) {
          onMarkerClickRef.current(m.id);
        }
      });

      leafletMarker.on('dragend', (ev: any) => {
        const pos = ev.target?.getLatLng?.();
        if (pos && onSelectLocationRef.current) {
          onSelectLocationRef.current(pos.lat, pos.lng);
        }
      });
    });

    if (autoFitBounds && boundsPoints.length >= 2) {
      try {
        const bounds = L.latLngBounds(boundsPoints);
        map.fitBounds(bounds, { padding: [42, 42], maxZoom: 16 });
      } catch {
        map.setView([center.lat, center.lng], zoom);
      }
    } else if (boundsPoints.length === 1) {
      map.setView(boundsPoints[0], zoom);
    } else {
      map.setView([center.lat, center.lng], zoom);
    }

    setTimeout(() => {
      try {
        map.invalidateSize();
      } catch {
        // ignore
      }
    }, 120);
  }, [isLoaded, center.lat, center.lng, zoom, markers, polylines, interactivePin, autoFitBounds]);

  return (
    <div className={`relative w-full rounded-2xl overflow-hidden border border-slate-200 bg-slate-100 ${heightClassName}`}>
      <div ref={containerRef} className="w-full h-full z-0" />
      {!isLoaded && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-100/90 text-xs font-bold text-slate-600 gap-2 z-10">
          <div className="w-6 h-6 border-2 border-[#FF6B1A] border-t-transparent rounded-full animate-spin" />
          <span>OpenStreetMap লোড হচ্ছে...</span>
        </div>
      )}
      {interactivePin && (
        <div className="absolute bottom-2.5 left-2.5 z-[400] bg-slate-900/85 backdrop-blur-xs text-white text-[10px] font-bold px-2.5 py-1 rounded-lg pointer-events-none shadow-sm">
          💡 ম্যাপে ট্যাপ করে বা 📍 পিন টেনে আপনার সঠিক বাসা/লোকেশন সেট করুন
        </div>
      )}
    </div>
  );
};
