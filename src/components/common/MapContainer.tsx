import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import {
  buildFallbackGeoJsonRoute,
  calculateHaversineDistanceKm,
  fetchOsrmRouteGeoJson,
  RouteGeoJsonFeature,
  RouteGeoJsonResult,
} from '../../services/geo';

export interface MapMarkerItem {
  id: string;
  lat: number;
  lng: number;
  type: 'customer' | 'restaurant' | 'rider' | 'gps';
  label: string;
  subLabel?: string;
  phone?: string;
  badgeText?: string;
  status?: 'online' | 'busy' | 'offline';
  draggable?: boolean;
  accuracyMeters?: number;
}

export interface MapPolylineItem {
  id: string;
  points: [number, number][];
  color?: string;
  dashed?: boolean;
  weight?: number;
  label?: string;
  distanceKm?: number;
  useGeoJsonRoute?: boolean;
}

export interface TrafficHotspotItem {
  id: string;
  lat: number;
  lng: number;
  severity: 'low' | 'moderate' | 'heavy';
  title: string;
  delayMinutes: number;
}

export interface MapContainerProps {
  center: { lat: number; lng: number };
  zoom?: number;
  markers?: MapMarkerItem[];
  polylines?: MapPolylineItem[];
  geoJsonRoutes?: RouteGeoJsonFeature[];
  heightClassName?: string;
  interactivePin?: boolean;
  onSelectLocation?: (lat: number, lng: number) => void;
  onMarkerClick?: (markerId: string) => void;
  autoFitBounds?: boolean;
  showLocateButton?: boolean;
  showTrafficToggle?: boolean;
  defaultShowTraffic?: boolean;
  fullScreen?: boolean;
  hideRouteSummaryBadge?: boolean;
  recenterTrigger?: number;
  onClientGpsLocated?: (lat: number, lng: number, accuracy?: number) => void;
  liveProgressPercent?: number;
  liveStatusLabel?: string;
}

function buildMarkerHtml(marker: MapMarkerItem): string {
  const bg =
    marker.type === 'customer'
      ? '#EF4444'
      : marker.type === 'restaurant'
      ? '#202124'
      : marker.type === 'gps'
      ? '#2563EB'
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
      : marker.type === 'gps'
      ? 'rgba(37, 99, 235, 0.30)'
      : 'rgba(16, 185, 129, 0.28)';

  const emoji =
    marker.type === 'customer'
      ? '📍'
      : marker.type === 'restaurant'
      ? '🏪'
      : marker.type === 'gps'
      ? '🧭'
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
      <div style="margin-top:3px;background:rgba(255,255,255,0.96);color:#0f172a;font-size:10px;font-weight:800;padding:1.5px 6px;border-radius:6px;border:1px solid #cbd5e1;white-space:nowrap;box-shadow:0 2px 4px rgba(0,0,0,0.12);max-width:155px;overflow:hidden;text-overflow:ellipsis;">
        ${safeLabel}
      </div>
    </div>
  `;
}

function buildRouteDistanceBadgeHtml(
  distanceKm: number,
  durationMinutes: number,
  color = '#FF6B1A',
  delayMinutes = 0
): string {
  const delayBadge =
    delayMinutes > 0
      ? `<span style="color:#fca5a5;margin-left:3px;">(+${delayMinutes}m জ্যাম)</span>`
      : '';
  return `
    <div style="transform:translate(-50%, -50%);pointer-events:auto;display:inline-flex;align-items:center;gap:4px;background:#0f172a;color:#ffffff;border:1.5px solid ${color};border-radius:999px;padding:2px 8px;font-size:10px;font-weight:800;font-family:monospace;white-space:nowrap;box-shadow:0 3px 8px rgba(15,23,42,0.28);">
      <span style="color:${color};">📏 ${distanceKm} KM</span>
      <span style="color:#94a3b8;">•</span>
      <span style="color:#e2e8f0;">~${durationMinutes + delayMinutes}m</span>
      ${delayBadge}
    </div>
  `;
}

function buildTrafficAlertPinHtml(title: string, delayMinutes: number, severity: 'moderate' | 'heavy'): string {
  const bg = severity === 'heavy' ? '#DC2626' : '#D97706';
  return `
    <div style="transform:translate(-50%, -50%);pointer-events:auto;display:inline-flex;align-items:center;gap:3px;background:${bg};color:#ffffff;border:1.5px solid #ffffff;border-radius:999px;padding:1.5px 7px;font-size:9px;font-weight:800;white-space:nowrap;box-shadow:0 2px 6px rgba(0,0,0,0.28);">
      <span>🚦 ${title}</span>
      <span style="background:rgba(0,0,0,0.25);padding:0 4px;border-radius:999px;font-family:monospace;">+${delayMinutes}m</span>
    </div>
  `;
}

const EMPTY_MARKERS: MapMarkerItem[] = [];
const EMPTY_POLYLINES: MapPolylineItem[] = [];
const EMPTY_GEOJSON_ROUTES: RouteGeoJsonFeature[] = [];

export const MapContainer: React.FC<MapContainerProps> = ({
  center,
  zoom = 14,
  markers = EMPTY_MARKERS,
  polylines = EMPTY_POLYLINES,
  geoJsonRoutes = EMPTY_GEOJSON_ROUTES,
  heightClassName = 'h-72',
  interactivePin = false,
  onSelectLocation,
  onMarkerClick,
  autoFitBounds = true,
  showLocateButton = true,
  showTrafficToggle = true,
  defaultShowTraffic = false,
  fullScreen = false,
  hideRouteSummaryBadge = false,
  recenterTrigger = 0,
  onClientGpsLocated,
  liveProgressPercent,
  liveStatusLabel,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const trafficTileLayerRef = useRef<L.TileLayer | null>(null);
  const trafficVectorLayerRef = useRef<L.LayerGroup | null>(null);
  const routeLayerRef = useRef<L.LayerGroup | null>(null);
  const markerLayerRef = useRef<L.LayerGroup | null>(null);
  const gpsLayerRef = useRef<L.LayerGroup | null>(null);
  const latestRoutesRef = useRef<RouteGeoJsonResult[]>([]);

  const [isLocatingClient, setIsLocatingClient] = useState(false);
  const [showTraffic, setShowTraffic] = useState(defaultShowTraffic);
  const [trafficDelayMinutes, setTrafficDelayMinutes] = useState(0);
  const [primaryRouteSummary, setPrimaryRouteSummary] = useState<{
    distanceKm: number;
    durationMinutes: number;
  } | null>(null);

  const onSelectLocationRef = useRef(onSelectLocation);
  onSelectLocationRef.current = onSelectLocation;

  const onMarkerClickRef = useRef(onMarkerClick);
  onMarkerClickRef.current = onMarkerClick;

  const onClientGpsLocatedRef = useRef(onClientGpsLocated);
  onClientGpsLocatedRef.current = onClientGpsLocated;

  // Initialize Leaflet Map with OpenStreetMap Tiles & ResizeObserver
  useEffect(() => {
    if (!containerRef.current) return;

    const initialLat =
      typeof center.lat === 'number' && !Number.isNaN(center.lat) ? center.lat : 22.2876;
    const initialLng =
      typeof center.lng === 'number' && !Number.isNaN(center.lng) ? center.lng : 89.961;

    const map = L.map(containerRef.current, {
      center: [initialLat, initialLng],
      zoom,
      zoomControl: true,
      attributionControl: true,
    });

    const tileLayer = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      subdomains: ['a', 'b', 'c'],
      maxZoom: 19,
      detectRetina: true,
      crossOrigin: true,
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a>',
    }).addTo(map);

    // Fallback tile URL if a subdomain tile fails
    tileLayer.on('tileerror', (err: any) => {
      if (err?.tile && err.tile.src && !err.tile.dataset.retried) {
        err.tile.dataset.retried = 'true';
        err.tile.src = err.tile.src.replace(
          /^https:\/\/[abc]\.tile\.openstreetmap\.org\//,
          'https://tile.openstreetmap.org/'
        );
      }
    });

    // Transparent Road / Humanitarian OSM overlay tile layer for traffic road emphasis
    const trafficTileLayer = L.tileLayer(
      'https://{s}.tile.openstreetmap.fr/hot/{z}/{x}/{y}.png',
      {
        subdomains: ['a', 'b', 'c'],
        maxZoom: 19,
        opacity: 0.42,
        crossOrigin: true,
      }
    );

    const trafficVectorLayer = L.layerGroup().addTo(map);
    const routeLayer = L.layerGroup().addTo(map);
    const markerLayer = L.layerGroup().addTo(map);
    const gpsLayer = L.layerGroup().addTo(map);

    mapInstanceRef.current = map;
    trafficTileLayerRef.current = trafficTileLayer;
    trafficVectorLayerRef.current = trafficVectorLayer;
    routeLayerRef.current = routeLayer;
    markerLayerRef.current = markerLayer;
    gpsLayerRef.current = gpsLayer;

    map.on('click', (e: L.LeafletMouseEvent) => {
      if (onSelectLocationRef.current && e?.latlng) {
        onSelectLocationRef.current(e.latlng.lat, e.latlng.lng);
      }
    });

    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && containerRef.current) {
      resizeObserver = new ResizeObserver(() => {
        try {
          map.invalidateSize({ animate: false });
        } catch {
          // ignore
        }
      });
      resizeObserver.observe(containerRef.current);
    }

    const timer1 = setTimeout(() => {
      try {
        map.invalidateSize();
      } catch {
        // ignore
      }
    }, 100);

    const timer2 = setTimeout(() => {
      try {
        map.invalidateSize();
      } catch {
        // ignore
      }
    }, 400);

    return () => {
      clearTimeout(timer1);
      clearTimeout(timer2);
      if (resizeObserver) {
        resizeObserver.disconnect();
      }
      map.remove();
      mapInstanceRef.current = null;
      trafficTileLayerRef.current = null;
      trafficVectorLayerRef.current = null;
      routeLayerRef.current = null;
      markerLayerRef.current = null;
      gpsLayerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Helper to render traffic congestion segments and road delay hotspots on trafficVectorLayer
  const renderTrafficOverlay = () => {
    const map = mapInstanceRef.current;
    const trafficTileLayer = trafficTileLayerRef.current;
    const trafficVectorLayer = trafficVectorLayerRef.current;
    if (!map || !trafficTileLayer || !trafficVectorLayer) return;

    trafficVectorLayer.clearLayers();

    if (!showTraffic) {
      if (map.hasLayer(trafficTileLayer)) {
        map.removeLayer(trafficTileLayer);
      }
      setTrafficDelayMinutes(0);
      return;
    }

    if (!map.hasLayer(trafficTileLayer)) {
      trafficTileLayer.addTo(map);
    }

    let totalDelayMins = 0;
    const routes = latestRoutesRef.current;

    if (routes.length > 0) {
      routes.forEach((routeRes, rIdx) => {
        const coords = routeRes.feature.geometry.coordinates;
        if (!Array.isArray(coords) || coords.length < 3) return;

        // Split route into 3 segments: Clear (Green), Moderate (Amber), and Busy Intersection (Red/Amber)
        const totalPts = coords.length;
        const seg1End = Math.max(2, Math.floor(totalPts * 0.38));
        const seg2End = Math.max(seg1End + 1, Math.floor(totalPts * 0.72));

        const seg1LatLngs: [number, number][] = coords
          .slice(0, seg1End)
          .map((c) => [c[1], c[0]]);
        const seg2LatLngs: [number, number][] = coords
          .slice(seg1End - 1, seg2End)
          .map((c) => [c[1], c[0]]);
        const seg3LatLngs: [number, number][] = coords
          .slice(seg2End - 1)
          .map((c) => [c[1], c[0]]);

        // Segment 1: Fast / Normal Flow (Green halo)
        if (seg1LatLngs.length >= 2) {
          L.polyline(seg1LatLngs, {
            color: '#10B981',
            weight: 10,
            opacity: 0.45,
            lineCap: 'round',
          })
            .bindTooltip('স্বাভাবিক গতি (Clear Road)', { direction: 'center' })
            .addTo(trafficVectorLayer);
        }

        // Segment 2: Moderate / Heavy Congestion in Bazar/Intersection middle section
        if (seg2LatLngs.length >= 2) {
          const isHeavy = routeRes.distanceKm >= 1.8;
          const segDelay = isHeavy ? 4 : 2;
          if (rIdx === 0) totalDelayMins += segDelay;

          L.polyline(seg2LatLngs, {
            color: isHeavy ? '#EF4444' : '#F59E0B',
            weight: 11,
            opacity: 0.55,
            lineCap: 'round',
          })
            .bindTooltip(
              isHeavy
                ? `ভারী যানজট / রোড ডিলে (+${segDelay} মিনিট)`
                : `মাঝারি ট্রাফিক (+${segDelay} মিনিট)`,
              { direction: 'center' }
            )
            .addTo(trafficVectorLayer);

          const midSegPt = seg2LatLngs[Math.floor(seg2LatLngs.length / 2)];
          if (midSegPt && rIdx <= 2) {
            const alertIcon = L.divIcon({
              className: 'pengufood-osm-pin',
              html: buildTrafficAlertPinHtml(
                isHeavy ? 'যানজট' : 'ধীর গতি',
                segDelay,
                isHeavy ? 'heavy' : 'moderate'
              ),
              iconSize: [0, 0],
              iconAnchor: [0, 0],
            });
            L.marker(midSegPt, { icon: alertIcon })
              .bindPopup(
                `<div style="font-family:sans-serif;font-size:11px;">
                  <div style="font-weight:800;color:${isHeavy ? '#DC2626' : '#D97706'};">
                    🚦 ${isHeavy ? 'ভারী যানজট (Road Delay)' : 'মাঝারি যানজট (Moderate Traffic)'}
                  </div>
                  <div style="color:#475569;margin-top:2px;">আনুমানিক বিলম্ব: <strong>+${segDelay} মিনিট</strong></div>
                </div>`
              )
              .addTo(trafficVectorLayer);
          }
        }

        // Segment 3: Approach to destination (Amber/Green halo)
        if (seg3LatLngs.length >= 2) {
          L.polyline(seg3LatLngs, {
            color: '#10B981',
            weight: 10,
            opacity: 0.45,
            lineCap: 'round',
          }).addTo(trafficVectorLayer);
        }
      });
    } else {
      // Ambient arterial traffic corridors around map center when no specific order route is active
      const cLat =
        typeof center.lat === 'number' && !Number.isNaN(center.lat) ? center.lat : 22.2876;
      const cLng =
        typeof center.lng === 'number' && !Number.isNaN(center.lng) ? center.lng : 89.961;

      // Main Bazar Crossing (Moderate Delay)
      L.polyline(
        [
          [cLat - 0.0035, cLng - 0.004],
          [cLat, cLng],
          [cLat + 0.003, cLng + 0.0035],
        ],
        {
          color: '#F59E0B',
          weight: 9,
          opacity: 0.5,
          lineCap: 'round',
        }
      ).addTo(trafficVectorLayer);

      // Thana / Bridge Road Hotspot (Heavy Delay)
      L.polyline(
        [
          [cLat + 0.0022, cLng - 0.0025],
          [cLat + 0.0005, cLng + 0.0005],
          [cLat - 0.002, cLng + 0.003],
        ],
        {
          color: '#EF4444',
          weight: 10,
          opacity: 0.55,
          lineCap: 'round',
        }
      ).addTo(trafficVectorLayer);

      const hotspotIcon = L.divIcon({
        className: 'pengufood-osm-pin',
        html: buildTrafficAlertPinHtml('বাজার মোড় জ্যাম', 3, 'heavy'),
        iconSize: [0, 0],
        iconAnchor: [0, 0],
      });
      L.marker([cLat + 0.0005, cLng + 0.0005], { icon: hotspotIcon })
        .bindPopup(
          `<div style="font-family:sans-serif;font-size:11px;font-weight:700;color:#DC2626;">🚦 প্রধান বাজার মোড় - আনুমানিক +৩ মিনিট রোড ডিলে</div>`
        )
        .addTo(trafficVectorLayer);

      totalDelayMins = 3;
    }

    setTrafficDelayMinutes((prev) => (prev === totalDelayMins ? prev : totalDelayMins));
  };

  // Re-render traffic layer whenever showTraffic toggles
  useEffect(() => {
    renderTrafficOverlay();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showTraffic, center.lat, center.lng]);

  // Helper to render a GeoJSON route feature onto routeLayer
  const renderGeoJsonRouteOnLayer = (
    routeLayer: L.LayerGroup,
    routeRes: RouteGeoJsonResult,
    showDistancePillOnMidpoint: boolean,
    extraDelayMins = 0
  ) => {
    const color = routeRes.feature.properties.color || '#FF6B1A';
    const dashed = Boolean(routeRes.feature.properties.dashed);

    // Outer casing for high contrast over map streets
    L.geoJSON(routeRes.feature as any, {
      style: {
        color: '#ffffff',
        weight: 7,
        opacity: 0.75,
        lineCap: 'round',
        lineJoin: 'round',
      },
    }).addTo(routeLayer);

    // Main GeoJSON route polyline
    const geoJsonLayer = L.geoJSON(routeRes.feature as any, {
      style: {
        color,
        weight: 4.5,
        opacity: 0.92,
        dashArray: dashed ? '8, 6' : undefined,
        lineCap: 'round',
        lineJoin: 'round',
      },
    }).addTo(routeLayer);

    if (routeRes.feature.properties.label) {
      geoJsonLayer.bindTooltip(routeRes.feature.properties.label, {
        permanent: false,
        direction: 'center',
      });
    }

    // Plot calculated distance pill marker at the midpoint of the GeoJSON route
    if (
      showDistancePillOnMidpoint &&
      routeRes.midpoint &&
      !Number.isNaN(routeRes.midpoint.lat) &&
      !Number.isNaN(routeRes.midpoint.lng)
    ) {
      const distIcon = L.divIcon({
        className: 'pengufood-osm-pin',
        html: buildRouteDistanceBadgeHtml(
          routeRes.distanceKm,
          routeRes.durationMinutes,
          color,
          extraDelayMins
        ),
        iconSize: [0, 0],
        iconAnchor: [0, 0],
      });
      L.marker([routeRes.midpoint.lat, routeRes.midpoint.lng], {
        icon: distIcon,
        interactive: false,
      }).addTo(routeLayer);
    }
  };

  const mapDataSignature = JSON.stringify({
    m: markers.map((m) => [
      m.id,
      Number(m.lat || 0).toFixed(5),
      Number(m.lng || 0).toFixed(5),
      m.type,
      m.label,
      m.subLabel,
      m.badgeText,
      m.status,
    ]),
    p: polylines.map((p) => [
      p.id,
      p.color,
      p.dashed,
      p.distanceKm,
      (p.points || []).map((pt) => [
        Number(pt?.[0] || 0).toFixed(5),
        Number(pt?.[1] || 0).toFixed(5),
      ]),
    ]),
    g: geoJsonRoutes.length,
  });

  // Update markers, GeoJSON route polylines, and map bounds/view
  useEffect(() => {
    let isCancelled = false;
    const map = mapInstanceRef.current;
    const routeLayer = routeLayerRef.current;
    const markerLayer = markerLayerRef.current;
    if (!map || !routeLayer || !markerLayer) return;

    routeLayer.clearLayers();
    markerLayer.clearLayers();

    const boundsPoints: [number, number][] = [];

    // 1. Plot markers & optional GPS accuracy circles
    markers.forEach((m) => {
      if (
        typeof m.lat !== 'number' ||
        typeof m.lng !== 'number' ||
        Number.isNaN(m.lat) ||
        Number.isNaN(m.lng)
      ) {
        return;
      }
      boundsPoints.push([m.lat, m.lng]);

      if (m.accuracyMeters && m.accuracyMeters > 0 && m.accuracyMeters < 5000) {
        L.circle([m.lat, m.lng], {
          radius: m.accuracyMeters,
          color: m.type === 'rider' ? '#10B981' : '#2563EB',
          fillColor: m.type === 'rider' ? '#10B981' : '#3B82F6',
          fillOpacity: 0.12,
          weight: 1.5,
        }).addTo(markerLayer);
      }

      const icon = L.divIcon({
        className: 'pengufood-osm-pin',
        html: buildMarkerHtml(m),
        iconSize: [0, 0],
        iconAnchor: [0, 0],
      });

      const leafletMarker = L.marker([m.lat, m.lng], {
        icon,
        draggable: Boolean(m.draggable || (interactivePin && m.type === 'customer')),
      }).addTo(markerLayer);

      const coordText = `${m.lat.toFixed(5)}, ${m.lng.toFixed(5)}`;
      const popupLines: string[] = [
        `<div style="font-family:sans-serif;min-width:160px;padding:2px;">`,
        `<div style="font-weight:800;font-size:12px;color:#0f172a;">${m.label}</div>`,
      ];
      if (m.subLabel) {
        popupLines.push(
          `<div style="font-size:11px;color:#475569;margin-top:2px;">${m.subLabel}</div>`
        );
      }
      popupLines.push(
        `<div style="font-size:10px;font-family:monospace;color:#64748b;margin-top:2px;">GPS: ${coordText}</div>`
      );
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

      leafletMarker.on('dragend', (ev: L.LeafletEvent) => {
        const target = ev.target as L.Marker;
        const pos = target?.getLatLng?.();
        if (pos && onSelectLocationRef.current) {
          onSelectLocationRef.current(pos.lat, pos.lng);
        }
      });
    });

    // 2. Render explicit GeoJSON routes if provided
    const collectedRoutes: RouteGeoJsonResult[] = [];
    geoJsonRoutes.forEach((feature, idx) => {
      if (!feature?.geometry?.coordinates || feature.geometry.coordinates.length < 2) return;
      const coords = feature.geometry.coordinates;
      const midIdx = Math.floor(coords.length / 2);
      const routeRes: RouteGeoJsonResult = {
        feature,
        distanceKm: feature.properties?.distanceKm || 1.5,
        durationMinutes: feature.properties?.durationMinutes || 10,
        midpoint: {
          lat: Number(coords[midIdx][1]),
          lng: Number(coords[midIdx][0]),
        },
      };
      collectedRoutes.push(routeRes);
      renderGeoJsonRouteOnLayer(
        routeLayer,
        routeRes,
        idx === 0,
        showTraffic ? trafficDelayMinutes : 0
      );
    });

    // 3. Render polylines as GeoJSON LineStrings (instant curved fallback + real-time OSRM road GeoJSON upgrade)
    const validPolylines = polylines.filter(
      (line) =>
        Array.isArray(line.points) &&
        line.points.length >= 2 &&
        line.points.every(
          (pt) =>
            Array.isArray(pt) &&
            typeof pt[0] === 'number' &&
            typeof pt[1] === 'number' &&
            !Number.isNaN(pt[0]) &&
            !Number.isNaN(pt[1])
        )
    );

    if (validPolylines.length === 0 && geoJsonRoutes.length === 0) {
      const restMarker = markers.find((m) => m.type === 'restaurant');
      const custMarker = markers.find((m) => m.type === 'customer');
      if (restMarker && custMarker) {
        validPolylines.push({
          id: `auto-route-${restMarker.id}-${custMarker.id}`,
          points: [
            [restMarker.lat, restMarker.lng],
            [custMarker.lat, custMarker.lng],
          ],
          color: '#FF6B1A',
          dashed: false,
          useGeoJsonRoute: true,
        });
      } else {
        latestRoutesRef.current = [];
        setPrimaryRouteSummary((prev) => (prev === null ? null : null));
        renderTrafficOverlay();
      }
    }

    if (validPolylines.length > 0) {
      const initialFallbackResults = validPolylines.map((line) => {
        const start = line.points[0];
        const end = line.points[line.points.length - 1];
        return buildFallbackGeoJsonRoute(start[0], start[1], end[0], end[1], {
          id: line.id,
          color: line.color || '#FF6B1A',
          dashed: line.dashed,
          label: line.label,
          overrideDistanceKm: line.distanceKm,
        });
      });

      latestRoutesRef.current = initialFallbackResults;
      initialFallbackResults.forEach((res, idx) => {
        renderGeoJsonRouteOnLayer(
          routeLayer,
          res,
          idx === 0 && validPolylines.length <= 4,
          showTraffic ? trafficDelayMinutes : 0
        );
      });
      renderTrafficOverlay();

      if (initialFallbackResults[0]) {
        const nextDist = initialFallbackResults[0].distanceKm;
        const nextDur = initialFallbackResults[0].durationMinutes;
        setPrimaryRouteSummary((prev) =>
          prev && prev.distanceKm === nextDist && prev.durationMinutes === nextDur
            ? prev
            : { distanceKm: nextDist, durationMinutes: nextDur }
        );
      }

      // Upgrade to real-time OSRM road-network GeoJSON polylines
      if (validPolylines.length <= 6) {
        Promise.all(
          validPolylines.map((line) => {
            const start = line.points[0];
            const end = line.points[line.points.length - 1];
            return fetchOsrmRouteGeoJson(start[0], start[1], end[0], end[1], {
              id: line.id,
              color: line.color || '#FF6B1A',
              dashed: line.dashed,
              label: line.label,
              overrideDistanceKm: line.distanceKm,
            });
          })
        )
          .then((osrmResults) => {
            if (isCancelled || !routeLayerRef.current) return;
            latestRoutesRef.current = osrmResults;
            routeLayerRef.current.clearLayers();
            osrmResults.forEach((res, idx) => {
              renderGeoJsonRouteOnLayer(
                routeLayerRef.current!,
                res,
                idx === 0 && osrmResults.length <= 4,
                showTraffic ? trafficDelayMinutes : 0
              );
            });
            renderTrafficOverlay();
            if (osrmResults[0]) {
              const nextDist = osrmResults[0].distanceKm;
              const nextDur = osrmResults[0].durationMinutes;
              setPrimaryRouteSummary((prev) =>
                prev && prev.distanceKm === nextDist && prev.durationMinutes === nextDur
                  ? prev
                  : { distanceKm: nextDist, durationMinutes: nextDur }
              );
            }
          })
          .catch(() => {
            // Keep fallback GeoJSON routes
          });
      }
    }

    // 4. Fit bounds or pan to center
    const validCenterLat =
      typeof center.lat === 'number' && !Number.isNaN(center.lat) ? center.lat : 22.2876;
    const validCenterLng =
      typeof center.lng === 'number' && !Number.isNaN(center.lng) ? center.lng : 89.961;

    if (autoFitBounds && boundsPoints.length >= 2) {
      try {
        const bounds = L.latLngBounds(boundsPoints);
        map.fitBounds(bounds, { padding: [46, 46], maxZoom: 16 });
      } catch {
        map.setView([validCenterLat, validCenterLng], zoom);
      }
    } else if (autoFitBounds && boundsPoints.length === 1) {
      map.setView(boundsPoints[0], zoom);
    } else {
      map.setView([validCenterLat, validCenterLng], zoom);
    }

    setTimeout(() => {
      try {
        map.invalidateSize();
      } catch {
        // ignore
      }
    }, 100);

    return () => {
      isCancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    center.lat,
    center.lng,
    zoom,
    mapDataSignature,
    interactivePin,
    autoFitBounds,
    showTraffic,
  ]);

  // Client-side GPS locator handler
  const handleLocateClientGps = () => {
    if (typeof window === 'undefined' || !('geolocation' in navigator)) return;
    setIsLocatingClient(true);

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setIsLocatingClient(false);
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        const accuracy = pos.coords.accuracy;

        if (mapInstanceRef.current && gpsLayerRef.current) {
          gpsLayerRef.current.clearLayers();

          if (accuracy && accuracy < 3000) {
            L.circle([lat, lng], {
              radius: accuracy,
              color: '#2563EB',
              fillColor: '#3B82F6',
              fillOpacity: 0.15,
              weight: 1.5,
            }).addTo(gpsLayerRef.current);
          }

          const selfIcon = L.divIcon({
            className: 'pengufood-osm-pin',
            html: buildMarkerHtml({
              id: 'client-gps-live',
              lat,
              lng,
              type: 'gps',
              label: 'আমার GPS অবস্থান',
            }),
            iconSize: [0, 0],
            iconAnchor: [0, 0],
          });

          L.marker([lat, lng], { icon: selfIcon })
            .addTo(gpsLayerRef.current)
            .bindPopup(
              `<div style="font-family:sans-serif;font-size:11px;font-weight:700;">🧭 আপনার বর্তমান GPS লোকেশন<br/><span style="font-family:monospace;font-size:10px;color:#475569;">${lat.toFixed(
                6
              )}, ${lng.toFixed(6)}</span></div>`
            );

          mapInstanceRef.current.setView([lat, lng], 16, { animate: true });
        }

        if (onSelectLocationRef.current && interactivePin) {
          onSelectLocationRef.current(lat, lng);
        }
        if (onClientGpsLocatedRef.current) {
          onClientGpsLocatedRef.current(lat, lng, accuracy);
        }
      },
      () => {
        setIsLocatingClient(false);
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 }
    );
  };

  // Compute restaurant-to-customer distance if markers exist
  const restToCustomerSummary = React.useMemo(() => {
    const rest = markers.find((m) => m.type === 'restaurant');
    const cust = markers.find((m) => m.type === 'customer');
    if (rest && cust) {
      const km = calculateHaversineDistanceKm(rest.lat, rest.lng, cust.lat, cust.lng);
      const mins = Math.max(4, Math.round(km * 4 + 3));
      return { distanceKm: km, durationMinutes: mins };
    }
    return primaryRouteSummary;
  }, [markers, primaryRouteSummary]);

  // Smoothly pan/fly to center when recenterTrigger increments
  useEffect(() => {
    if (!recenterTrigger || !mapInstanceRef.current) return;
    const validLat =
      typeof center.lat === 'number' && !Number.isNaN(center.lat) ? center.lat : 22.2876;
    const validLng =
      typeof center.lng === 'number' && !Number.isNaN(center.lng) ? center.lng : 89.961;
    try {
      mapInstanceRef.current.flyTo([validLat, validLng], 16, { duration: 0.6 });
    } catch {
      mapInstanceRef.current.setView([validLat, validLng], 16);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recenterTrigger]);

  return (
    <div
      className={`relative w-full overflow-hidden bg-slate-100 ${
        fullScreen ? 'rounded-none border-0' : 'rounded-2xl border border-slate-200'
      } ${heightClassName}`}
    >
      <div ref={containerRef} className="w-full h-full z-0" />

      {typeof liveProgressPercent === 'number' && (
        <div className="absolute top-2.5 left-12 right-48 z-[400] bg-white/95 backdrop-blur-xs border border-slate-200/90 rounded-xl px-3 py-1.5 shadow-sm pointer-events-none hidden sm:block">
          <div className="flex items-center justify-between text-[10px] font-extrabold text-slate-700 mb-1">
            <span className="truncate">{liveStatusLabel || 'লাইভ ডেলিভারি অগ্রগতি'}</span>
            <span className="font-mono text-[#FF6B1A] ml-2">{Math.round(liveProgressPercent)}%</span>
          </div>
          <div className="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-[#FF6B1A] to-emerald-500 rounded-full transition-all duration-500"
              style={{ width: `${Math.min(100, Math.max(5, liveProgressPercent))}%` }}
            />
          </div>
        </div>
      )}

      {/* Top-Right Controls: Traffic Overlay Toggle + Client GPS Locator */}
      <div className="absolute top-2.5 right-2.5 z-[400] flex items-center gap-1.5">
        {showTrafficToggle && (
          <button
            type="button"
            onClick={() => setShowTraffic((prev) => !prev)}
            title="রাস্তার যানজট ও রোড ডিলে ওভারলে দেখুন"
            className={`px-2.5 py-1.5 rounded-xl text-[11px] font-extrabold flex items-center gap-1.5 cursor-pointer transition-all shadow-md border ${
              showTraffic
                ? 'bg-slate-900 text-white border-amber-400'
                : 'bg-white/95 hover:bg-white text-slate-800 border-slate-300'
            }`}
          >
            <span>🚦</span>
            <span>{showTraffic ? 'ট্রাফিক: চালু' : 'ট্রাফিক'}</span>
          </button>
        )}

        {showLocateButton && (
          <button
            type="button"
            onClick={handleLocateClientGps}
            disabled={isLocatingClient}
            title="আমার বর্তমান GPS অবস্থান দেখুন"
            className="bg-white/95 hover:bg-white text-slate-800 border border-slate-300 shadow-md px-2.5 py-1.5 rounded-xl text-[11px] font-extrabold flex items-center gap-1.5 cursor-pointer transition-all disabled:opacity-60"
          >
            <span className={isLocatingClient ? 'animate-spin' : ''}>🧭</span>
            <span>{isLocatingClient ? 'GPS...' : 'আমার GPS'}</span>
          </button>
        )}
      </div>

      {/* Traffic Legend & Delay Indicator */}
      {showTraffic && (
        <div className="absolute bottom-2.5 left-2.5 z-[400] bg-slate-900/90 backdrop-blur-xs text-white border border-slate-700 px-2.5 py-1.5 rounded-xl text-[10px] font-bold flex flex-wrap items-center gap-2.5 shadow-md pointer-events-none">
          <span className="flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-emerald-400 inline-block" />
            <span>স্বাভাবিক</span>
          </span>
          <span className="flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-amber-400 inline-block" />
            <span>ধীর গতি</span>
          </span>
          <span className="flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-red-500 inline-block" />
            <span>যানজট</span>
          </span>
          {trafficDelayMinutes > 0 && (
            <span className="px-1.5 py-0.5 rounded bg-red-500/25 border border-red-400/50 text-red-200 font-mono">
              +{trafficDelayMinutes}m ডিলে
            </span>
          )}
        </div>
      )}

      {restToCustomerSummary && !hideRouteSummaryBadge && (
        <div className="absolute bottom-2.5 right-2.5 z-[400] bg-slate-900/90 backdrop-blur-xs text-white border border-slate-700 px-3 py-1.5 rounded-xl text-[11px] font-mono font-extrabold flex items-center gap-2 shadow-md pointer-events-none">
          <span className="text-[#FF6B1A]">🏪→📍 রুট দূরত্ব: {restToCustomerSummary.distanceKm} KM</span>
          <span className="text-slate-400">•</span>
          <span className="text-emerald-400">
            ~{restToCustomerSummary.durationMinutes + (showTraffic ? trafficDelayMinutes : 0)} মিনিট
          </span>
        </div>
      )}

      {interactivePin && !showTraffic && (
        <div className="absolute bottom-2.5 left-2.5 z-[400] bg-slate-900/85 backdrop-blur-xs text-white text-[10px] font-bold px-2.5 py-1 rounded-lg pointer-events-none shadow-sm">
          💡 ম্যাপে ট্যাপ করে বা 📍 পিন টেনে আপনার সঠিক বাসা/লোকেশন সেট করুন
        </div>
      )}
    </div>
  );
};

export default MapContainer;
