// =========================================================================
// PenguFood Geolocation, OpenStreetMap (OSM) & Haversine Distance Engine
// 100% Free OpenStreetMap + Nominatim Reverse Geocoding + KM Distance Calc
// Zero API keys required.
// =========================================================================
import { safeResponseJson } from '../utils/safeFetch';

export interface Coordinates {
  latitude: number;
  longitude: number;
  accuracy?: number;
  timestamp?: number;
}

export interface CityCoordinateTarget {
  id: string;
  name: string;
  name_bn: string;
  latitude: number;
  longitude: number;
}

// Known regional geographic centers for multi-location cities
export const REGIONAL_CITY_COORDINATES: Record<string, { lat: number; lng: number }> = {
  'city-mathbaria': { lat: 22.2876, lng: 89.961 }, // Mathbaria Thana / Bazar Center
  'city-pirojpur': { lat: 22.5793, lng: 89.9752 }, // Pirojpur Sadar
  'city-bhandaria': { lat: 22.4883, lng: 90.0637 }, // Bhandaria
  'city-patharghata': { lat: 22.0465, lng: 89.9686 }, // Patharghata, Barguna
  'city-bamna': { lat: 22.3023, lng: 90.0827 }, // Bamna, Barguna
  'city-barishal': { lat: 22.701, lng: 90.3535 }, // Barishal City Sadar
  'city-dhaka': { lat: 23.8103, lng: 90.4125 }, // Dhaka City
};

const CUSTOMER_COORDS_STORAGE_KEY = 'pengufood_customer_gps_coords_v1';

/**
 * Calculates the great-circle distance between two GPS coordinates using the Haversine formula.
 * Returns distance in Kilometers (KM) rounded to 1 decimal place (e.g. 2.4).
 */
export function calculateHaversineDistanceKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  if (
    typeof lat1 !== 'number' ||
    typeof lon1 !== 'number' ||
    typeof lat2 !== 'number' ||
    typeof lon2 !== 'number' ||
    isNaN(lat1) ||
    isNaN(lon1) ||
    isNaN(lat2) ||
    isNaN(lon2)
  ) {
    return 1.5; // Default fallback distance (1.5 KM)
  }

  // Earth's radius in kilometers
  const R = 6371;

  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  const distance = R * c;

  // Round to 1 decimal place (e.g. 2.3 KM), min 0.2 km
  const rounded = Math.round(Math.max(0.2, distance) * 10) / 10;
  return rounded;
}

/**
 * Calculates raw, unrounded distance in KM between two geographic coordinates (Haversine formula).
 * Useful for high-resolution live trip odometer tracking and breadcrumbs.
 */
export function calculatePreciseDistanceKm(
  lat1?: number | null,
  lon1?: number | null,
  lat2?: number | null,
  lon2?: number | null
): number {
  if (
    lat1 === undefined ||
    lat1 === null ||
    lon1 === undefined ||
    lon1 === null ||
    lat2 === undefined ||
    lat2 === null ||
    lon2 === undefined ||
    lon2 === null ||
    isNaN(lat1) ||
    isNaN(lon1) ||
    isNaN(lat2) ||
    isNaN(lon2)
  ) {
    return 0;
  }

  const R = 6371; // Earth's radius in KM
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

/**
 * Calculates dynamic delivery fee based on real GPS distance in KM.
 * Model:
 *  - Up to 1.5 KM: Base fee (30 Tk)
 *  - 1.5 KM to 3.0 KM: 40 Tk
 *  - 3.0 KM to 5.0 KM: 50 Tk
 *  - 5.0 KM to 7.0 KM: 70 Tk
 *  - 7.0 KM+: 85 Tk + 10 Tk per additional km
 */
export function calculateDeliveryFeeFromDistance(
  distanceKm: number,
  baseFee = 30,
  vehicle: 'bike' | 'cycle' = 'bike'
): { fee: number; estimatedMinutes: string } {
  let fee = baseFee;
  let estimatedMinutes = '20-30 মিনিট';

  if (distanceKm <= 1.5) {
    fee = baseFee;
    estimatedMinutes = vehicle === 'cycle' ? '20-25 মিনিট' : '15-20 মিনিট';
  } else if (distanceKm <= 3.0) {
    fee = baseFee + 10; // 40
    estimatedMinutes = vehicle === 'cycle' ? '25-35 মিনিট' : '20-30 মিনিট';
  } else if (distanceKm <= 5.0) {
    fee = baseFee + 20; // 50
    estimatedMinutes = vehicle === 'cycle' ? '35-45 মিনিট' : '25-35 মিনিট';
  } else if (distanceKm <= 7.0) {
    fee = baseFee + 40; // 70
    estimatedMinutes = vehicle === 'cycle' ? '45-60 মিনিট' : '35-45 মিনিট';
  } else {
    // 7 km and above
    const extraKm = Math.ceil(distanceKm - 7.0);
    fee = baseFee + 55 + extraKm * 10;
    estimatedMinutes = '45-65 মিনিট';
  }

  // 5 Tk discount for cycle if within 3 km
  if (vehicle === 'cycle' && distanceKm <= 3.0) {
    fee = Math.max(25, fee - 5);
  }

  return { fee, estimatedMinutes };
}

/**
 * Returns saved customer GPS coordinates from localStorage if available.
 */
export function getSavedCustomerCoordinates(): Coordinates | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(CUSTOMER_COORDS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (
        parsed &&
        typeof parsed.latitude === 'number' &&
        typeof parsed.longitude === 'number'
      ) {
        return parsed;
      }
    }
  } catch {
    // ignore
  }
  return null;
}

/**
 * Saves customer GPS coordinates to localStorage.
 */
export function saveCustomerCoordinates(coords: Coordinates): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(CUSTOMER_COORDS_STORAGE_KEY, JSON.stringify(coords));
  } catch {
    // ignore
  }
}

/**
 * Request real-time GPS location from the customer's device browser (Mobile/Desktop).
 * High accuracy enabled with graceful fallbacks.
 */
export function requestDeviceLocation(): Promise<{
  success: boolean;
  coords?: Coordinates;
  error?: string;
  closestCityId?: string;
}> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined' || !navigator.geolocation) {
      resolve({
        success: false,
        error: 'আপনার ডিভাইসে জিপিএস (GPS) লোকেশন সাপোর্ট করে না।',
      });
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const coords: Coordinates = {
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          accuracy: position.coords.accuracy,
          timestamp: position.timestamp,
        };

        saveCustomerCoordinates(coords);

        // Determine closest known city by distance
        let closestCityId = 'city-mathbaria';
        let minDistance = Infinity;

        for (const [cityId, center] of Object.entries(REGIONAL_CITY_COORDINATES)) {
          const dist = calculateHaversineDistanceKm(
            coords.latitude,
            coords.longitude,
            center.lat,
            center.lng
          );
          if (dist < minDistance) {
            minDistance = dist;
            closestCityId = cityId;
          }
        }

        resolve({
          success: true,
          coords,
          closestCityId,
        });
      },
      (err) => {
        let msg = 'মোবাইলের লোকেশন অন করে অনুমতি (Allow) দিন।';
        if (err.code === 1) {
          msg = 'লোকেশন পারমিশন দেওয়া নেই। ব্রাউজার সেটিংস থেকে লোকেশন অন করুন অথবা ঠিকানাটি লিখুন।';
        } else if (err.code === 2) {
          msg = 'বর্তমান অবস্থান পাওয়া যায়নি। ঠিকানাটি হাতে লিখে দিন।';
        } else if (err.code === 3) {
          msg = 'লোকেশন পেতে সময় বেশি লাগছে। আবার চেষ্টা করুন অথবা ঠিকানাটি লিখুন।';
        }
        resolve({
          success: false,
          error: msg,
        });
      },
      {
        enableHighAccuracy: true,
        timeout: 15000,
        maximumAge: 0,
      }
    );
  });
}

/**
 * Free OpenStreetMap Nominatim Reverse Geocoding (No API Key Required).
 * Converts (lat, lng) into a readable Bengali/English address string.
 */
export async function reverseGeocodeOsm(lat: number, lng: number): Promise<string | null> {
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat.toFixed(6)}&lon=${lng.toFixed(6)}&accept-language=bn,en`,
      {
        headers: {
          Accept: 'application/json',
        },
      }
    );
    if (!res.ok) return null;
    const { data } = await safeResponseJson<any>(res);
    if (data) {
      if (data.address) {
        const addr = data.address;
        const parts = [
          addr.village || addr.suburb || addr.hamlet || addr.neighbourhood || addr.road || addr.residential || addr.quarter,
          addr.town || addr.city || addr.municipality || addr.county,
          addr.state_district || addr.state,
        ].filter(Boolean);

        if (parts.length > 0) {
          return parts.join(', ');
        }
      }
      if (data.display_name) {
        return String(data.display_name);
      }
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Formats latitude and longitude into Decimal Degrees (DD) string: "22.287612, 89.961045"
 */
export function formatGoogleMapsCoords(lat?: number | null, lng?: number | null): string {
  if (
    typeof lat !== 'number' ||
    typeof lng !== 'number' ||
    isNaN(lat) ||
    isNaN(lng)
  ) {
    return '';
  }
  return `${lat.toFixed(6)}, ${lng.toFixed(6)}`;
}

/**
 * Builds an OpenStreetMap (OSM) direct view URL with marker pin.
 */
export function getOsmViewUrl(lat?: number | null, lng?: number | null): string {
  if (
    typeof lat === 'number' &&
    typeof lng === 'number' &&
    !isNaN(lat) &&
    !isNaN(lng)
  ) {
    return `https://www.openstreetmap.org/?mlat=${lat.toFixed(6)}&mlon=${lng.toFixed(6)}#map=16/${lat.toFixed(6)}/${lng.toFixed(6)}`;
  }
  return 'https://www.openstreetmap.org/#map=14/22.2876/89.9610';
}

/**
 * Builds an OpenStreetMap (OSM) OSRM route directions URL from origin to destination.
 */
export function getOsmDirectionsUrl(
  fromLat: number,
  fromLng: number,
  toLat: number,
  toLng: number
): string {
  return `https://www.openstreetmap.org/directions?engine=fossgis_osrm_car&route=${fromLat.toFixed(6)}%2C${fromLng.toFixed(6)}%3B${toLat.toFixed(6)}%2C${toLng.toFixed(6)}`;
}

/**
 * Builds a universal OpenStreetMap URL optimized for both mobile & web browser.
 */
export function getGoogleMapsSearchUrl(
  lat?: number | null,
  lng?: number | null,
  fallbackUrl?: string
): string {
  if (
    typeof lat === 'number' &&
    typeof lng === 'number' &&
    !isNaN(lat) &&
    !isNaN(lng)
  ) {
    return getOsmViewUrl(lat, lng);
  }
  return fallbackUrl || '';
}

/**
 * Extracts { latitude, longitude } from an order's customer_lat/customer_lng
 * or parses them from live_location_url if present.
 */
export function extractOrderCoordinates(order: {
  customer_lat?: number | null;
  customer_lng?: number | null;
  live_location_url?: string | null;
}): { latitude: number; longitude: number } | null {
  if (
    typeof order.customer_lat === 'number' &&
    typeof order.customer_lng === 'number' &&
    !isNaN(order.customer_lat) &&
    !isNaN(order.customer_lng)
  ) {
    return {
      latitude: order.customer_lat,
      longitude: order.customer_lng,
    };
  }

  if (order.live_location_url) {
    const match = order.live_location_url.match(/(-?\d+\.\d+)\s*,\s*(-?\d+\.\d+)/);
    if (match) {
      const lat = parseFloat(match[1]);
      const lng = parseFloat(match[2]);
      if (!isNaN(lat) && !isNaN(lng)) {
        return { latitude: lat, longitude: lng };
      }
    }
  }

  return null;
}

/**
 * Resolves Restaurant, Customer, and Rider coordinates for an Order and computes
 * accurate KM distances (Restaurant -> Customer, Rider -> Customer, Rider -> Restaurant).
 */
export function resolveOrderGeoSummary(
  order: {
    city_id?: string;
    location_id?: string;
    customer_lat?: number | null;
    customer_lng?: number | null;
    restaurant_lat?: number | null;
    restaurant_lng?: number | null;
    distance_km?: number | null;
    live_location_url?: string | null;
  },
  restaurant?: { latitude?: number; longitude?: number } | null,
  rider?: { latitude?: number; longitude?: number } | null
): {
  customerLat: number;
  customerLng: number;
  hasExactCustomerGps: boolean;
  restaurantLat: number;
  restaurantLng: number;
  riderLat: number | null;
  riderLng: number | null;
  restaurantToCustomerKm: number;
  riderToCustomerKm: number | null;
  riderToRestaurantKm: number | null;
} {
  const cityKey = order.city_id || order.location_id || 'city-mathbaria';
  const cityCenter = REGIONAL_CITY_COORDINATES[cityKey] || REGIONAL_CITY_COORDINATES['city-mathbaria'];

  const rLat =
    (typeof order.restaurant_lat === 'number' && !isNaN(order.restaurant_lat)
      ? order.restaurant_lat
      : null) ??
    (typeof restaurant?.latitude === 'number' && !isNaN(restaurant.latitude)
      ? restaurant.latitude
      : null) ??
    cityCenter.lat;

  const rLng =
    (typeof order.restaurant_lng === 'number' && !isNaN(order.restaurant_lng)
      ? order.restaurant_lng
      : null) ??
    (typeof restaurant?.longitude === 'number' && !isNaN(restaurant.longitude)
      ? restaurant.longitude
      : null) ??
    cityCenter.lng;

  const extractedCustomer = extractOrderCoordinates(order);
  const hasExactCustomerGps = Boolean(extractedCustomer);
  const cLat = extractedCustomer ? extractedCustomer.latitude : rLat + 0.0065;
  const cLng = extractedCustomer ? extractedCustomer.longitude : rLng + 0.0055;

  const restaurantToCustomerKm =
    typeof order.distance_km === 'number' && !isNaN(order.distance_km) && order.distance_km > 0
      ? order.distance_km
      : calculateHaversineDistanceKm(rLat, rLng, cLat, cLng);

  const riderLat =
    rider && typeof rider.latitude === 'number' && !isNaN(rider.latitude)
      ? rider.latitude
      : null;
  const riderLng =
    rider && typeof rider.longitude === 'number' && !isNaN(rider.longitude)
      ? rider.longitude
      : null;

  const riderToCustomerKm =
    riderLat !== null && riderLng !== null
      ? calculateHaversineDistanceKm(riderLat, riderLng, cLat, cLng)
      : null;

  const riderToRestaurantKm =
    riderLat !== null && riderLng !== null
      ? calculateHaversineDistanceKm(riderLat, riderLng, rLat, rLng)
      : null;

  return {
    customerLat: cLat,
    customerLng: cLng,
    hasExactCustomerGps: hasExactCustomerGps,
    restaurantLat: rLat,
    restaurantLng: rLng,
    riderLat,
    riderLng,
    restaurantToCustomerKm,
    riderToCustomerKm,
    riderToRestaurantKm,
  };
}

export interface RouteGeoJsonFeature {
  type: 'Feature';
  properties: {
    id: string;
    distanceKm: number;
    durationMinutes: number;
    color?: string;
    dashed?: boolean;
    label?: string;
  };
  geometry: {
    type: 'LineString';
    coordinates: [number, number][]; // GeoJSON standard: [longitude, latitude]
  };
}

export interface RouteGeoJsonResult {
  feature: RouteGeoJsonFeature;
  distanceKm: number;
  durationMinutes: number;
  midpoint: { lat: number; lng: number };
}

const osrmGeoJsonCache = new Map<string, RouteGeoJsonResult>();

/**
 * Generates a smooth multi-point GeoJSON LineString between origin and destination
 * when OSRM road network routing is loading or unavailable.
 */
export function buildFallbackGeoJsonRoute(
  fromLat: number,
  fromLng: number,
  toLat: number,
  toLng: number,
  options?: {
    id?: string;
    color?: string;
    dashed?: boolean;
    label?: string;
    overrideDistanceKm?: number;
  }
): RouteGeoJsonResult {
  const distanceKm =
    options?.overrideDistanceKm && options.overrideDistanceKm > 0
      ? options.overrideDistanceKm
      : calculateHaversineDistanceKm(fromLat, fromLng, toLat, toLng);

  const durationMinutes = Math.max(3, Math.round(distanceKm * 4 + 3));

  // Create a subtle curved intermediate path (9 points) in [lng, lat] GeoJSON order
  const steps = 8;
  const coordinates: [number, number][] = [];
  const dLat = toLat - fromLat;
  const dLng = toLng - fromLng;
  // Perpendicular offset for a realistic road curve
  const curveOffsetLat = -dLng * 0.08;
  const curveOffsetLng = dLat * 0.08;

  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const arc = Math.sin(t * Math.PI);
    const lat = fromLat + dLat * t + curveOffsetLat * arc;
    const lng = fromLng + dLng * t + curveOffsetLng * arc;
    coordinates.push([Number(lng.toFixed(6)), Number(lat.toFixed(6))]);
  }

  const midIdx = Math.floor(coordinates.length / 2);
  const midpoint = {
    lat: coordinates[midIdx][1],
    lng: coordinates[midIdx][0],
  };

  return {
    feature: {
      type: 'Feature',
      properties: {
        id: options?.id || `route-${fromLat.toFixed(4)}-${toLat.toFixed(4)}`,
        distanceKm,
        durationMinutes,
        color: options?.color || '#FF6B1A',
        dashed: options?.dashed ?? false,
        label: options?.label || `${distanceKm} KM`,
      },
      geometry: {
        type: 'LineString',
        coordinates,
      },
    },
    distanceKm,
    durationMinutes,
    midpoint,
  };
}

/**
 * Fetches real-time road-network GeoJSON LineString route from OpenStreetMap OSRM API
 * with automatic caching and instant fallback to Haversine GeoJSON LineString.
 */
export async function fetchOsrmRouteGeoJson(
  fromLat: number,
  fromLng: number,
  toLat: number,
  toLng: number,
  options?: {
    id?: string;
    color?: string;
    dashed?: boolean;
    label?: string;
    overrideDistanceKm?: number;
  }
): Promise<RouteGeoJsonResult> {
  const cacheKey = `${fromLat.toFixed(4)},${fromLng.toFixed(4)}->${toLat.toFixed(4)},${toLng.toFixed(4)}`;
  const cached = osrmGeoJsonCache.get(cacheKey);
  if (cached) {
    const dist =
      options?.overrideDistanceKm && options.overrideDistanceKm > 0
        ? options.overrideDistanceKm
        : cached.distanceKm;
    return {
      ...cached,
      distanceKm: dist,
      feature: {
        ...cached.feature,
        properties: {
          ...cached.feature.properties,
          id: options?.id || cached.feature.properties.id,
          distanceKm: dist,
          color: options?.color || cached.feature.properties.color,
          dashed: options?.dashed ?? cached.feature.properties.dashed,
          label: options?.label || `${dist} KM`,
        },
      },
    };
  }

  const fallback = buildFallbackGeoJsonRoute(fromLat, fromLng, toLat, toLng, options);

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 4500);

    const url = `https://router.project-osrm.org/route/v1/driving/${fromLng.toFixed(
      6
    )},${fromLat.toFixed(6)};${toLng.toFixed(6)},${toLat.toFixed(
      6
    )}?overview=full&geometries=geojson`;

    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timeoutId);

    if (!res.ok) {
      osrmGeoJsonCache.set(cacheKey, fallback);
      return fallback;
    }

    const { data } = await safeResponseJson<any>(res);
    const route = data?.routes?.[0];
    const coords = route?.geometry?.coordinates;

    if (Array.isArray(coords) && coords.length >= 2) {
      const osrmKm =
        typeof route.distance === 'number' && route.distance > 0
          ? Math.round(Math.max(0.2, route.distance / 1000) * 10) / 10
          : fallback.distanceKm;
      const distanceKm =
        options?.overrideDistanceKm && options.overrideDistanceKm > 0
          ? options.overrideDistanceKm
          : osrmKm;
      const durationMinutes =
        typeof route.duration === 'number' && route.duration > 0
          ? Math.max(2, Math.round(route.duration / 60))
          : fallback.durationMinutes;

      const midIdx = Math.floor(coords.length / 2);
      const midpoint = {
        lat: Number(coords[midIdx][1]),
        lng: Number(coords[midIdx][0]),
      };

      const result: RouteGeoJsonResult = {
        feature: {
          type: 'Feature',
          properties: {
            id: options?.id || `osrm-${cacheKey}`,
            distanceKm,
            durationMinutes,
            color: options?.color || '#FF6B1A',
            dashed: options?.dashed ?? false,
            label: options?.label || `${distanceKm} KM`,
          },
          geometry: {
            type: 'LineString',
            coordinates: coords,
          },
        },
        distanceKm,
        durationMinutes,
        midpoint,
      };

      osrmGeoJsonCache.set(cacheKey, result);
      return result;
    }
  } catch {
    // Fallback gracefully on network/CORS/timeout error
  }

  osrmGeoJsonCache.set(cacheKey, fallback);
  return fallback;
}
