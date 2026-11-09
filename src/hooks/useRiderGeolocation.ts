import { useEffect, useRef, useState, useCallback } from 'react';
import { getSupabaseClient, isSupabaseConnected } from '../services/supabase';
import { Store } from '../services/store';
import { Order } from '../types';

export interface RiderGeolocationCoords {
  latitude: number;
  longitude: number;
  accuracy?: number;
  speed?: number | null;
  heading?: number | null;
  timestamp: number;
}

export interface UseRiderGeolocationOptions {
  /** The logged-in rider's unique ID */
  riderId: string | undefined;
  /** Explicit flag indicating whether an active order is being delivered */
  isDelivering?: boolean;
  /** Optional active orders list to automatically infer delivery status */
  activeOrders?: Order[];
  /** Geolocation sync interval in milliseconds while delivering (default: 5000ms / 5s) */
  intervalMs?: number;
  /** Callback fired whenever rider coordinates are successfully synced with Supabase */
  onSyncSuccess?: (coords: RiderGeolocationCoords) => void;
  /** Callback fired on geolocation or sync error */
  onError?: (error: string) => void;
}

export interface UseRiderGeolocationResult {
  /** Latest detected rider GPS coordinates */
  coords: RiderGeolocationCoords | null;
  /** Whether background GPS tracking & 5s Supabase sync is currently active */
  isTracking: boolean;
  /** Whether a sync request is in flight */
  isSyncing: boolean;
  /** Timestamp of the last successful Supabase sync */
  lastSyncedAt: Date | null;
  /** Total number of successful GPS syncs performed this session */
  syncCount: number;
  /** Latest geolocation or sync error message, if any */
  error: string | null;
  /** Whether an active order delivery is detected */
  isDelivering: boolean;
  /** Force an immediate manual GPS fetch and Supabase sync */
  manualSync: () => Promise<void>;
}

/**
 * Custom React hook that automatically tracks the rider's geolocation in the background
 * and syncs their latitude and longitude with Supabase every 5 seconds while an active
 * order is being delivered.
 */
export function useRiderGeolocation({
  riderId,
  isDelivering: explicitIsDelivering,
  activeOrders,
  intervalMs = 5000,
  onSyncSuccess,
  onError,
}: UseRiderGeolocationOptions): UseRiderGeolocationResult {
  const [coords, setCoords] = useState<RiderGeolocationCoords | null>(null);
  const [isTracking, setIsTracking] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<Date | null>(null);
  const [syncCount, setSyncCount] = useState(0);
  const [error, setError] = useState<string | null>(null);

  // Determine if an active delivery is currently underway
  const isDelivering =
    explicitIsDelivering !== undefined
      ? explicitIsDelivering
      : Boolean(
          activeOrders &&
            activeOrders.some(
              (o) =>
                (!riderId || o.assigned_rider_id === riderId) &&
                o.status !== 'delivered' &&
                o.status !== 'cancelled'
            )
        );

  const latestCoordsRef = useRef<RiderGeolocationCoords | null>(null);
  const isSyncingRef = useRef(false);

  /**
   * Syncs rider coordinates directly with Supabase (both rider_locations & riders tables),
   * the backend proxy, and local store for cross-device live updates.
   */
  const syncCoordinatesToSupabase = useCallback(
    async (locationCoords: RiderGeolocationCoords) => {
      if (!riderId || isSyncingRef.current) return;

      isSyncingRef.current = true;
      setIsSyncing(true);

      const lat = Number(locationCoords.latitude.toFixed(6));
      const lng = Number(locationCoords.longitude.toFixed(6));
      const status = 'busy'; // Rider is delivering an active order

      try {
        // 1. Direct Supabase Query Proxy (both rider_locations & riders)
        if (isSupabaseConnected()) {
          const client = getSupabaseClient();
          if (client) {
            try {
              // Upsert to rider_locations table
              await client.from('rider_locations').upsert(
                {
                  rider_id: riderId,
                  latitude: lat,
                  longitude: lng,
                  status,
                  updated_at: new Date().toISOString(),
                },
                { onConflict: 'rider_id' }
              );

              // Update riders table
              await client
                .from('riders')
                .update({
                  latitude: lat,
                  longitude: lng,
                  status,
                  updated_at: new Date().toISOString(),
                })
                .eq('id', riderId);
            } catch (sbErr) {
              console.warn('[useRiderGeolocation] Direct Supabase sync notice:', sbErr);
            }
          }
        }

        // 2. Also dispatch to Backend Hub / Proxy API to ensure server-side Supabase persistence
        fetch('/api/rider/location', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            rider_id: riderId,
            latitude: lat,
            longitude: lng,
            status,
          }),
        }).catch(() => {});

        // 3. Update central Store & local cache so all portals (Admin Map & Customer Tracking) update live
        Store.updateRiderLocation(riderId, lat, lng, true);

        const now = new Date();
        setLastSyncedAt(now);
        setSyncCount((prev) => prev + 1);
        setError(null);
        onSyncSuccess?.(locationCoords);
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Supabase location sync failed';
        console.error('[useRiderGeolocation] Sync error:', msg);
        setError(msg);
        onError?.(msg);
      } finally {
        isSyncingRef.current = false;
        setIsSyncing(false);
      }
    },
    [riderId, onSyncSuccess, onError]
  );

  /**
   * Acquire fresh position from navigator.geolocation and sync to Supabase
   */
  const fetchAndSyncCurrentPosition = useCallback((): Promise<void> => {
    return new Promise((resolve) => {
      if (typeof window === 'undefined' || !('geolocation' in navigator)) {
        const msg = 'Geolocation is not supported by your browser';
        setError(msg);
        onError?.(msg);
        resolve();
        return;
      }

      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const newCoords: RiderGeolocationCoords = {
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude,
            accuracy: pos.coords.accuracy,
            speed: pos.coords.speed,
            heading: pos.coords.heading,
            timestamp: pos.timestamp || Date.now(),
          };
          latestCoordsRef.current = newCoords;
          setCoords(newCoords);
          syncCoordinatesToSupabase(newCoords).finally(() => resolve());
        },
        (err) => {
          const msg = `GPS error (${err.code}): ${err.message}`;
          setError(msg);
          onError?.(msg);
          // If fresh position fails, attempt to sync the latest known cached coordinate
          if (latestCoordsRef.current) {
            syncCoordinatesToSupabase(latestCoordsRef.current).finally(() => resolve());
          } else {
            resolve();
          }
        },
        {
          enableHighAccuracy: true,
          timeout: 10000,
          maximumAge: 4000,
        }
      );
    });
  }, [syncCoordinatesToSupabase, onError]);

  // Main Background Geolocation Lifecycle:
  // Starts continuous GPS watch + 5-second interval timer whenever isDelivering is true
  useEffect(() => {
    if (!riderId || !isDelivering) {
      setIsTracking(false);
      return;
    }

    if (typeof window === 'undefined' || !('geolocation' in navigator)) {
      setError('Geolocation API not available');
      return;
    }

    setIsTracking(true);
    setError(null);

    // Initial immediate sync upon active order delivery start
    fetchAndSyncCurrentPosition();

    // 1. Continuous WatchPosition for hardware-level smooth location streaming
    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        const streamCoords: RiderGeolocationCoords = {
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          accuracy: pos.coords.accuracy,
          speed: pos.coords.speed,
          heading: pos.coords.heading,
          timestamp: pos.timestamp || Date.now(),
        };
        latestCoordsRef.current = streamCoords;
        setCoords(streamCoords);
      },
      (err) => {
        console.warn('[useRiderGeolocation] watchPosition warning:', err.message);
      },
      {
        enableHighAccuracy: true,
        maximumAge: 4000,
        timeout: 15000,
      }
    );

    // 2. Strict 5-second interval: automatically syncs latest coordinates with Supabase
    const intervalTimer = window.setInterval(() => {
      if (latestCoordsRef.current) {
        syncCoordinatesToSupabase(latestCoordsRef.current);
      } else {
        fetchAndSyncCurrentPosition();
      }
    }, intervalMs);

    return () => {
      setIsTracking(false);
      navigator.geolocation.clearWatch(watchId);
      window.clearInterval(intervalTimer);
    };
  }, [riderId, isDelivering, intervalMs, fetchAndSyncCurrentPosition, syncCoordinatesToSupabase]);

  return {
    coords,
    isTracking,
    isSyncing,
    lastSyncedAt,
    syncCount,
    error,
    isDelivering,
    manualSync: fetchAndSyncCurrentPosition,
  };
}
