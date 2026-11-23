import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { Router, type Request, type Response } from 'express';
import { serverSupabase, stripSensitiveFields } from '../config/supabaseServer.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.resolve(__dirname, '../data');
const HUB_DB_FILE = path.join(DATA_DIR, 'pengufood_hub_state.json');

export const hubRouter = Router();

interface HubDatabaseWrapper {
  version: number;
  updatedAt: string;
  lastActor: string;
  state: Record<string, any>;
  deletedIds?: Record<string, string[]>;
}

let hubMemory: HubDatabaseWrapper = {
  version: 1,
  updatedAt: new Date().toISOString(),
  lastActor: 'server_init',
  state: {},
  deletedIds: {},
};

function getHubDeletedSet(entityType: string): Set<string> {
  if (!hubMemory.deletedIds) hubMemory.deletedIds = {};
  const list = hubMemory.deletedIds[entityType];
  return Array.isArray(list) ? new Set(list.map(String)) : new Set();
}

function markHubEntityDeleted(entityType: string, id: string): void {
  if (!entityType || !id) return;
  if (!hubMemory.deletedIds) hubMemory.deletedIds = {};
  const set = getHubDeletedSet(entityType);
  set.add(String(id));
  hubMemory.deletedIds[entityType] = Array.from(set);
}

function unmarkHubEntityDeleted(entityType: string, id: string): void {
  if (!entityType || !id || !hubMemory.deletedIds) return;
  const set = getHubDeletedSet(entityType);
  if (set.delete(String(id))) {
    hubMemory.deletedIds[entityType] = Array.from(set);
  }
}

function mergeDeletedIdsMap(incomingDeleted?: Record<string, string[]>): void {
  if (!incomingDeleted || typeof incomingDeleted !== 'object') return;
  if (!hubMemory.deletedIds) hubMemory.deletedIds = {};
  for (const [entityType, ids] of Object.entries(incomingDeleted)) {
    if (!Array.isArray(ids)) continue;
    const set = getHubDeletedSet(entityType);
    for (const id of ids) {
      if (id) set.add(String(id));
    }
    hubMemory.deletedIds[entityType] = Array.from(set);
  }
}

function filterArrayByDeletedSet(arr: any[] | undefined, entityType: string): any[] {
  if (!Array.isArray(arr)) return [];
  const delSet = getHubDeletedSet(entityType);
  const deletedRestSet = entityType === 'foods' ? getHubDeletedSet('restaurants') : null;
  const deletedCitySet = entityType === 'delivery_areas' ? getHubDeletedSet('cities') : null;

  return arr.filter((item) => {
    if (!item || typeof item !== 'object') return false;
    const id = item.id ? String(item.id) : '';
    const code = item.order_code ? String(item.order_code) : '';
    if (id && delSet.has(id)) return false;
    if (code && delSet.has(code)) return false;
    if (deletedRestSet && item.restaurant_id && deletedRestSet.has(String(item.restaurant_id))) {
      return false;
    }
    if (deletedCitySet && item.city_id && deletedCitySet.has(String(item.city_id))) {
      return false;
    }
    return true;
  });
}

function loadHubFromDisk(): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (fs.existsSync(HUB_DB_FILE)) {
      const raw = fs.readFileSync(HUB_DB_FILE, 'utf-8');
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && parsed.state) {
        hubMemory = {
          version: Number(parsed.version) || 1,
          updatedAt: parsed.updatedAt || new Date().toISOString(),
          lastActor: parsed.lastActor || 'disk',
          state: parsed.state,
          deletedIds: parsed.deletedIds && typeof parsed.deletedIds === 'object' ? parsed.deletedIds : {},
        };
      }
    }
  } catch (err) {
    console.warn('Failed to load hub state from disk:', err);
  }
}

function saveHubToDisk(): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(HUB_DB_FILE, JSON.stringify(hubMemory), 'utf-8');
  } catch (err) {
    console.warn('Failed to persist hub state to disk:', err);
  }
}

loadHubFromDisk();

function normalizeCustomerPhoneKey(phone?: unknown): string {
  const digits = String(phone || '').replace(/\D/g, '');
  if (!digits) return '';
  return digits.length >= 10 ? digits.slice(-10) : digits;
}

function isOrderNotReceivedRecord(order: any): boolean {
  if (!order || typeof order !== 'object') return false;
  if (order.customer_not_received === true) return true;
  return order.status === 'cancelled' && order.cancel_reason !== 'restaurant_cancelled' && order.cancel_reason !== 'cleared_by_admin';
}

function isOrderBlockedForRiderAccept(targetOrder: any, allOrders: any[] = [], profiles: any[] = []): boolean {
  if (!targetOrder) return false;
  if (targetOrder.admin_unlocked_for_riders === true) return false;
  if (targetOrder.rider_accept_locked === true) return true;

  const targetPhoneKey = normalizeCustomerPhoneKey(targetOrder.customer_phone);
  const targetCustId = targetOrder.customer_id ? String(targetOrder.customer_id) : '';
  if (!targetPhoneKey && !targetCustId) return false;

  const matchedProfile = Array.isArray(profiles)
    ? profiles.find((p: any) => {
        if (!p) return false;
        if (targetCustId && p.id === targetCustId) return true;
        const pKey = normalizeCustomerPhoneKey(p.phone);
        return Boolean(targetPhoneKey && pKey === targetPhoneKey);
      })
    : null;
  const clearedAtMs = matchedProfile?.unreceived_flag_cleared_at
    ? new Date(matchedProfile.unreceived_flag_cleared_at).getTime()
    : 0;

  return (Array.isArray(allOrders) ? allOrders : []).some((o: any) => {
    if (!o || o.id === targetOrder.id || o.order_code === targetOrder.order_code) return false;
    const matchesCustomer =
      (targetCustId && o.customer_id === targetCustId) ||
      (targetPhoneKey && normalizeCustomerPhoneKey(o.customer_phone) === targetPhoneKey);
    if (!matchesCustomer) return false;
    if (!isOrderNotReceivedRecord(o)) return false;
    const ordTime = new Date(o.updated_at || o.created_at || 0).getTime();
    return clearedAtMs > 0 ? ordTime > clearedAtMs : true;
  });
}

/**
 * Helper to merge arrays of entities by `id` (or `order_code` for orders)
 * so concurrent actions from Customer, Partner, Rider, and Admin websites never overwrite each other's new records,
 * while strictly respecting deleted entity tombstones.
 */
function mergeEntityArrays(
  existingArr: any[] | undefined,
  incomingArr: any[] | undefined,
  replaceCompletely = false,
  entityType = ''
): any[] {
  if (!Array.isArray(incomingArr)) {
    const fallback = Array.isArray(existingArr) ? existingArr : [];
    return entityType ? filterArrayByDeletedSet(fallback, entityType) : fallback;
  }
  if (replaceCompletely || !Array.isArray(existingArr) || existingArr.length === 0) {
    return entityType ? filterArrayByDeletedSet(incomingArr, entityType) : incomingArr;
  }

  const map = new Map<string, any>();
  for (const item of existingArr) {
    if (!item || typeof item !== 'object') continue;
    const key = String(item.id || item.order_code || '');
    if (key) map.set(key, item);
  }

  for (const item of incomingArr) {
    if (!item || typeof item !== 'object') continue;
    const key = String(item.id || item.order_code || '');
    if (!key) continue;
    const prev = map.get(key);
    if (!prev) {
      map.set(key, item);
    } else {
      const prevTime = prev.updated_at ? new Date(prev.updated_at).getTime() : 0;
      const nextTime = item.updated_at ? new Date(item.updated_at).getTime() : 0;
      const base = nextTime >= prevTime ? { ...prev, ...item } : { ...item, ...prev };
      const newer = nextTime >= prevTime ? item : prev;
      const older = nextTime >= prevTime ? prev : item;

      if (base.customer_lat == null && older.customer_lat != null) base.customer_lat = older.customer_lat;
      if (base.customer_lng == null && older.customer_lng != null) base.customer_lng = older.customer_lng;
      if (base.restaurant_lat == null && older.restaurant_lat != null) base.restaurant_lat = older.restaurant_lat;
      if (base.restaurant_lng == null && older.restaurant_lng != null) base.restaurant_lng = older.restaurant_lng;
      if (base.distance_km == null && older.distance_km != null) base.distance_km = older.distance_km;
      if (!base.live_location_url && older.live_location_url) base.live_location_url = older.live_location_url;
      if (newer.latitude != null) base.latitude = newer.latitude;
      else if (older.latitude != null) base.latitude = older.latitude;
      if (newer.longitude != null) base.longitude = newer.longitude;
      else if (older.longitude != null) base.longitude = older.longitude;

      map.set(key, base);
    }
  }

  const merged = Array.from(map.values());
  return entityType ? filterArrayByDeletedSet(merged, entityType) : merged;
}

function sanitizeHubProfiles(profiles: any): any[] {
  if (!Array.isArray(profiles)) return [];
  return profiles.map((p: any) => {
    if (!p || typeof p !== 'object') return p;
    const copy = { ...p };
    delete copy.password;
    delete copy.password_hash;
    delete copy.password_verifier;
    delete copy.admin_password_hash;
    return copy;
  });
}

// 1. GET /api/hub/state — Central Backend State Pull for all 4 Websites (Customer, Partner, Rider, Admin)
hubRouter.get('/state', async (req: Request, res: Response) => {
  const clientSince = Number(req.query.since) || 0;

  if (serverSupabase) {
    try {
      const { data: vaultRow } = await serverSupabase
        .from('admin_security_vault')
        .select('password_salt, password_hash, updated_at')
        .eq('id', 'hub_live_state')
        .maybeSingle();

      if (vaultRow && vaultRow.password_hash) {
        const remoteVersion = Number(vaultRow.password_salt) || 1;
        if (remoteVersion > hubMemory.version || Object.keys(hubMemory.state).length === 0) {
          const parsedPayload = JSON.parse(vaultRow.password_hash);
          if (parsedPayload && typeof parsedPayload === 'object') {
            const nextState = parsedPayload.__hub_state_v2 ? parsedPayload.state : parsedPayload;
            const nextDeleted = parsedPayload.__hub_state_v2 ? parsedPayload.deletedIds : hubMemory.deletedIds;
            mergeDeletedIdsMap(nextDeleted);
            hubMemory = {
              version: remoteVersion,
              updatedAt: vaultRow.updated_at || new Date().toISOString(),
              lastActor: 'supabase_hub',
              state: nextState || {},
              deletedIds: hubMemory.deletedIds || {},
            };
            saveHubToDisk();
          }
        }
      }
    } catch {
      // ignore
    }
  }

  // If hubMemory is still empty and Supabase is connected, hydrate from Supabase tables once
  if (Object.keys(hubMemory.state).length === 0 && serverSupabase) {
    try {
      const [rests, foods, cats, orders, riders, settings] = await Promise.all([
        serverSupabase.from('restaurants').select('*'),
        serverSupabase.from('foods').select('*'),
        serverSupabase.from('categories').select('*').order('sort_order', { ascending: true }),
        serverSupabase.from('orders').select('*, order_items(*)').order('created_at', { ascending: false }),
        serverSupabase.from('riders').select('*'),
        serverSupabase.from('site_settings').select('*').limit(1).maybeSingle(),
      ]);

      if (rests.data?.length) hubMemory.state.restaurants = filterArrayByDeletedSet(rests.data, 'restaurants');
      if (foods.data?.length) hubMemory.state.foods = filterArrayByDeletedSet(foods.data, 'foods');
      if (cats.data?.length) hubMemory.state.categories = filterArrayByDeletedSet(cats.data, 'categories');
      if (orders.data?.length) hubMemory.state.orders = filterArrayByDeletedSet(orders.data, 'orders');
      if (riders.data?.length) hubMemory.state.riders = filterArrayByDeletedSet(riders.data, 'riders');
      if (settings.data) hubMemory.state.site_settings = stripSensitiveFields(settings.data);
      hubMemory.version += 1;
      hubMemory.updatedAt = new Date().toISOString();
      saveHubToDisk();
    } catch {
      // ignore initial supabase hydration error
    }
  }

  if (clientSince > 0 && clientSince >= hubMemory.version) {
    res.json({
      connected: true,
      unchanged: true,
      version: hubMemory.version,
      updatedAt: hubMemory.updatedAt,
      lastActor: hubMemory.lastActor,
      deletedIds: hubMemory.deletedIds || {},
    });
    return;
  }

  const s = hubMemory.state || {};
  const safeState = {
    ...s,
    ...(Array.isArray(s.orders) ? { orders: filterArrayByDeletedSet(s.orders, 'orders') } : {}),
    ...(Array.isArray(s.riders) ? { riders: filterArrayByDeletedSet(s.riders, 'riders') } : {}),
    ...(Array.isArray(s.restaurants) ? { restaurants: filterArrayByDeletedSet(s.restaurants, 'restaurants') } : {}),
    ...(Array.isArray(s.foods) ? { foods: filterArrayByDeletedSet(s.foods, 'foods') } : {}),
    ...(Array.isArray(s.categories) ? { categories: filterArrayByDeletedSet(s.categories, 'categories') } : {}),
    ...(Array.isArray(s.profiles)
      ? { profiles: sanitizeHubProfiles(filterArrayByDeletedSet(s.profiles, 'profiles')) }
      : {}),
    ...(Array.isArray(s.rider_payouts) ? { rider_payouts: filterArrayByDeletedSet(s.rider_payouts, 'rider_payouts') } : {}),
    ...(Array.isArray(s.restaurant_payouts)
      ? { restaurant_payouts: filterArrayByDeletedSet(s.restaurant_payouts, 'restaurant_payouts') }
      : {}),
    ...(Array.isArray(s.promotions) ? { promotions: filterArrayByDeletedSet(s.promotions, 'promotions') } : {}),
    ...(Array.isArray(s.campaigns) ? { campaigns: filterArrayByDeletedSet(s.campaigns, 'campaigns') } : {}),
    ...(Array.isArray(s.cities) ? { cities: filterArrayByDeletedSet(s.cities, 'cities') } : {}),
    ...(Array.isArray(s.delivery_areas)
      ? { delivery_areas: filterArrayByDeletedSet(s.delivery_areas, 'delivery_areas') }
      : {}),
    ...(Array.isArray(s.delivery_settings)
      ? { delivery_settings: filterArrayByDeletedSet(s.delivery_settings, 'delivery_settings') }
      : {}),
    ...(Array.isArray(s.custom_notifications)
      ? { custom_notifications: filterArrayByDeletedSet(s.custom_notifications, 'custom_notifications') }
      : {}),
    ...(Array.isArray(s.restaurant_reviews)
      ? { restaurant_reviews: filterArrayByDeletedSet(s.restaurant_reviews, 'restaurant_reviews') }
      : {}),
  };

  res.json({
    connected: true,
    unchanged: false,
    version: hubMemory.version,
    updatedAt: hubMemory.updatedAt,
    lastActor: hubMemory.lastActor,
    deletedIds: hubMemory.deletedIds || {},
    state: safeState,
  });
});

// 2. POST /api/hub/sync — Central Backend State Push from any of the 4 Websites
hubRouter.post('/sync', async (req: Request, res: Response) => {
  const {
    state: incomingState,
    deletedIds: incomingDeletedIds,
    unmarkDeleted,
    actor = 'portal',
    eventType = 'STATE_SYNC',
  } = req.body || {};

  if (!incomingState || typeof incomingState !== 'object') {
    res.status(400).json({ success: false, message: 'Missing state payload' });
    return;
  }

  // Pull latest remote version from Supabase before merging
  if (serverSupabase) {
    try {
      const { data: vaultRow } = await serverSupabase
        .from('admin_security_vault')
        .select('password_salt, password_hash, updated_at')
        .eq('id', 'hub_live_state')
        .maybeSingle();

      if (vaultRow && vaultRow.password_hash) {
        const remoteVersion = Number(vaultRow.password_salt) || 1;
        if (remoteVersion > hubMemory.version || Object.keys(hubMemory.state).length === 0) {
          const parsedPayload = JSON.parse(vaultRow.password_hash);
          if (parsedPayload && typeof parsedPayload === 'object') {
            const nextState = parsedPayload.__hub_state_v2 ? parsedPayload.state : parsedPayload;
            const nextDeleted = parsedPayload.__hub_state_v2 ? parsedPayload.deletedIds : hubMemory.deletedIds;
            mergeDeletedIdsMap(nextDeleted);
            hubMemory.version = remoteVersion;
            hubMemory.state = nextState || {};
          }
        }
      }
    } catch {
      // ignore
    }
  }

  mergeDeletedIdsMap(incomingDeletedIds);

  if (unmarkDeleted && typeof unmarkDeleted === 'object') {
    for (const [entityType, idOrIds] of Object.entries(unmarkDeleted)) {
      const list = Array.isArray(idOrIds) ? idOrIds : [idOrIds];
      list.forEach((id) => {
        if (id) unmarkHubEntityDeleted(entityType, String(id));
      });
    }
  }

  if (eventType === 'STORE_RESET' || eventType === 'SAMPLE_DATA_LOADED') {
    hubMemory.deletedIds = {};
  }

  const isDestructiveEvent =
    eventType.includes('DELETED') ||
    eventType.includes('CLEARED') ||
    eventType.includes('RESET');

  const isAdminConfigSync = isDestructiveEvent || actor === 'admin_website';

  const current = hubMemory.state || {};

  if (eventType === 'ORDERS_CLEARED' && Array.isArray(current.orders)) {
    current.orders.forEach((o: any) => {
      if (o?.id) markHubEntityDeleted('orders', String(o.id));
      if (o?.order_code) markHubEntityDeleted('orders', String(o.order_code));
    });
  }
  if (eventType === 'CUSTOM_NOTIFICATIONS_CLEARED' && Array.isArray(current.custom_notifications)) {
    current.custom_notifications.forEach((n: any) => {
      if (n?.id) markHubEntityDeleted('custom_notifications', String(n.id));
    });
  }

  hubMemory.state = {
    ...current,
    ...incomingState,
    orders: mergeEntityArrays(current.orders, incomingState.orders, isDestructiveEvent, 'orders'),
    riders: mergeEntityArrays(current.riders, incomingState.riders, isDestructiveEvent, 'riders'),
    restaurants: mergeEntityArrays(
      current.restaurants,
      incomingState.restaurants,
      isDestructiveEvent,
      'restaurants'
    ),
    foods: mergeEntityArrays(
      current.foods,
      incomingState.foods,
      isDestructiveEvent || actor === 'partner_website' || actor === 'admin_website',
      'foods'
    ),
    categories: mergeEntityArrays(
      current.categories,
      incomingState.categories,
      isAdminConfigSync,
      'categories'
    ),
    profiles: sanitizeHubProfiles(
      mergeEntityArrays(current.profiles, incomingState.profiles, isDestructiveEvent, 'profiles')
    ),
    rider_payouts: mergeEntityArrays(
      current.rider_payouts,
      incomingState.rider_payouts,
      isDestructiveEvent,
      'rider_payouts'
    ),
    restaurant_payouts: mergeEntityArrays(
      current.restaurant_payouts,
      incomingState.restaurant_payouts,
      isDestructiveEvent,
      'restaurant_payouts'
    ),
    promotions: mergeEntityArrays(
      current.promotions,
      incomingState.promotions,
      isAdminConfigSync,
      'promotions'
    ),
    campaigns: mergeEntityArrays(
      current.campaigns,
      incomingState.campaigns,
      isAdminConfigSync,
      'campaigns'
    ),
    cities: mergeEntityArrays(current.cities, incomingState.cities, isAdminConfigSync, 'cities'),
    delivery_areas: mergeEntityArrays(
      current.delivery_areas,
      incomingState.delivery_areas,
      isAdminConfigSync,
      'delivery_areas'
    ),
    delivery_settings: mergeEntityArrays(
      current.delivery_settings,
      incomingState.delivery_settings,
      isAdminConfigSync,
      'delivery_settings'
    ),
    custom_notifications: mergeEntityArrays(
      current.custom_notifications,
      incomingState.custom_notifications,
      isAdminConfigSync,
      'custom_notifications'
    ),
    restaurant_reviews: mergeEntityArrays(
      current.restaurant_reviews,
      incomingState.restaurant_reviews,
      isDestructiveEvent,
      'restaurant_reviews'
    ),
    points_transactions: mergeEntityArrays(
      current.points_transactions,
      incomingState.points_transactions,
      isDestructiveEvent,
      'points_transactions'
    ),
    rewards: mergeEntityArrays(
      current.rewards,
      incomingState.rewards,
      isAdminConfigSync,
      'rewards'
    ),
    reward_redemptions: mergeEntityArrays(
      current.reward_redemptions,
      incomingState.reward_redemptions,
      isDestructiveEvent,
      'reward_redemptions'
    ),
    points_earning_rules:
      incomingState.points_earning_rules &&
      (actor === 'admin_website' ||
        eventType === 'POINTS_RULES_SAVED' ||
        eventType === 'INITIAL_SEED' ||
        !current.points_earning_rules)
        ? { ...(current.points_earning_rules || {}), ...incomingState.points_earning_rules }
        : current.points_earning_rules || incomingState.points_earning_rules,
    site_settings:
      incomingState.site_settings &&
      (actor === 'admin_website' ||
        eventType === 'SITE_SETTINGS_UPDATED' ||
        eventType === 'INITIAL_SEED' ||
        !current.site_settings)
        ? { ...(current.site_settings || {}), ...incomingState.site_settings }
        : current.site_settings || incomingState.site_settings,
  };

  // Sort orders newest first
  if (Array.isArray(hubMemory.state.orders)) {
    hubMemory.state.orders.sort(
      (a: any, b: any) =>
        new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime()
    );
  }

  hubMemory.version += 1;
  hubMemory.updatedAt = new Date().toISOString();
  hubMemory.lastActor = String(actor);

  saveHubToDisk();

  if (serverSupabase) {
    try {
      await serverSupabase.from('admin_security_vault').upsert(
        {
          id: 'hub_live_state',
          password_salt: String(hubMemory.version),
          password_hash: JSON.stringify({
            __hub_state_v2: true,
            state: hubMemory.state,
            deletedIds: hubMemory.deletedIds || {},
          }),
          algorithm: 'json-hub-v2',
          updated_at: hubMemory.updatedAt,
        },
        { onConflict: 'id' }
      );
    } catch {
      // ignore
    }
  }

  res.json({
    success: true,
    version: hubMemory.version,
    updatedAt: hubMemory.updatedAt,
    lastActor: hubMemory.lastActor,
    deletedIds: hubMemory.deletedIds || {},
  });
});

// 2b. POST /api/hub/delete-entity — Explicit entity deletion from Central Hub Memory, Disk & Supabase
hubRouter.post('/delete-entity', async (req: Request, res: Response) => {
  const { entityType, id, ids, clearAll } = req.body || {};
  if (!entityType) {
    res.status(400).json({ success: false, message: 'Missing entityType' });
    return;
  }

  const targetIds: string[] = Array.isArray(ids)
    ? ids.map(String).filter(Boolean)
    : id
    ? [String(id)]
    : [];

  if (!clearAll && targetIds.length === 0) {
    res.status(400).json({ success: false, message: 'Missing id, ids, or clearAll' });
    return;
  }

  const currentArr = Array.isArray(hubMemory.state[entityType])
    ? hubMemory.state[entityType]
    : [];

  if (clearAll) {
    for (const item of currentArr) {
      if (item?.id) markHubEntityDeleted(entityType, String(item.id));
      if (item?.order_code) markHubEntityDeleted(entityType, String(item.order_code));
    }
    hubMemory.state[entityType] = [];
  } else {
    const targetSet = new Set(targetIds);
    for (const tid of targetIds) {
      markHubEntityDeleted(entityType, tid);
    }

    if (entityType === 'orders') {
      for (const item of currentArr) {
        if (item && (targetSet.has(String(item.id)) || targetSet.has(String(item.order_code)))) {
          if (item.id) markHubEntityDeleted('orders', String(item.id));
          if (item.order_code) markHubEntityDeleted('orders', String(item.order_code));
        }
      }
    }

    hubMemory.state[entityType] = currentArr.filter(
      (item: any) =>
        item &&
        !targetSet.has(String(item.id || '')) &&
        !targetSet.has(String(item.order_code || ''))
    );

    // Cascade deletions
    if (entityType === 'cities' && Array.isArray(hubMemory.state.delivery_areas)) {
      const removedAreas = hubMemory.state.delivery_areas.filter(
        (area: any) => area && targetSet.has(String(area.city_id || ''))
      );
      removedAreas.forEach((a: any) => {
        if (a?.id) markHubEntityDeleted('delivery_areas', String(a.id));
      });
      hubMemory.state.delivery_areas = hubMemory.state.delivery_areas.filter(
        (area: any) => area && !targetSet.has(String(area.city_id || ''))
      );
    }

    if (entityType === 'restaurants' && Array.isArray(hubMemory.state.foods)) {
      const removedFoods = hubMemory.state.foods.filter(
        (food: any) => food && targetSet.has(String(food.restaurant_id || ''))
      );
      removedFoods.forEach((f: any) => {
        if (f?.id) markHubEntityDeleted('foods', String(f.id));
      });
      hubMemory.state.foods = hubMemory.state.foods.filter(
        (food: any) => food && !targetSet.has(String(food.restaurant_id || ''))
      );
    }
  }

  hubMemory.version += 1;
  hubMemory.updatedAt = new Date().toISOString();
  hubMemory.lastActor = 'admin_delete';
  saveHubToDisk();

  if (serverSupabase) {
    try {
      await serverSupabase.from('admin_security_vault').upsert(
        {
          id: 'hub_live_state',
          password_salt: String(hubMemory.version),
          password_hash: JSON.stringify({
            __hub_state_v2: true,
            state: hubMemory.state,
            deletedIds: hubMemory.deletedIds || {},
          }),
          algorithm: 'json-hub-v2',
          updated_at: hubMemory.updatedAt,
        },
        { onConflict: 'id' }
      );

      // Also delete from the corresponding Supabase table if applicable
      const tableMap: Record<string, string> = {
        foods: 'foods',
        categories: 'categories',
        restaurants: 'restaurants',
        riders: 'riders',
        orders: 'orders',
        profiles: 'profiles',
        cities: 'locations',
        delivery_areas: 'delivery_areas',
        delivery_settings: 'delivery_settings',
        restaurant_payouts: 'restaurant_payouts',
        restaurant_reviews: 'restaurant_reviews',
      };
      const tableName = tableMap[entityType];
      if (tableName) {
        if (clearAll) {
          await serverSupabase.from(tableName).delete().neq('id', '__none__');
        } else {
          for (const tid of targetIds) {
            if (entityType === 'orders') {
              await serverSupabase.from('order_items').delete().eq('order_id', tid);
              await serverSupabase
                .from('orders')
                .delete()
                .or(`id.eq.${tid},order_code.eq.${tid}`);
            } else {
              await serverSupabase.from(tableName).delete().eq('id', tid);
            }
          }
        }
      }
    } catch {
      // ignore
    }
  }

  res.json({
    success: true,
    entityType,
    id,
    ids: targetIds,
    clearAll: Boolean(clearAll),
    version: hubMemory.version,
    deletedIds: hubMemory.deletedIds || {},
  });
});

// 2c. POST /api/hub/assign-rider — Atomic Rider Acceptance & Admin Rider Assignment
hubRouter.post('/assign-rider', async (req: Request, res: Response) => {
  const { orderId, riderId, rider: incomingRider, mode = 'rider_accept' } = req.body || {};

  if (!orderId) {
    res.status(400).json({ success: false, message: 'Missing orderId' });
    return;
  }

  // Pull latest remote state if Supabase vault is newer
  if (serverSupabase) {
    try {
      const { data: vaultRow } = await serverSupabase
        .from('admin_security_vault')
        .select('password_salt, password_hash, updated_at')
        .eq('id', 'hub_live_state')
        .maybeSingle();

      if (vaultRow && vaultRow.password_hash) {
        const remoteVersion = Number(vaultRow.password_salt) || 1;
        if (remoteVersion > hubMemory.version || Object.keys(hubMemory.state).length === 0) {
          const parsedPayload = JSON.parse(vaultRow.password_hash);
          if (parsedPayload && typeof parsedPayload === 'object') {
            const nextState = parsedPayload.__hub_state_v2 ? parsedPayload.state : parsedPayload;
            const nextDeleted = parsedPayload.__hub_state_v2 ? parsedPayload.deletedIds : hubMemory.deletedIds;
            mergeDeletedIdsMap(nextDeleted);
            hubMemory.version = remoteVersion;
            hubMemory.state = nextState || {};
          }
        }
      }
    } catch {
      // ignore
    }
  }

  if (!Array.isArray(hubMemory.state.orders)) {
    res.status(404).json({ success: false, message: 'অর্ডার পাওয়া যায়নি।' });
    return;
  }

  const orderIndex = hubMemory.state.orders.findIndex(
    (o: any) => o && (o.id === orderId || o.order_code === orderId)
  );

  if (orderIndex < 0) {
    res.status(404).json({ success: false, message: 'অর্ডারটি খুঁজে পাওয়া যায়নি।' });
    return;
  }

  const targetOrder = { ...hubMemory.state.orders[orderIndex] };

  if (mode === 'rider_accept') {
    if (!riderId) {
      res.status(400).json({ success: false, message: 'Missing riderId' });
      return;
    }

    if (targetOrder.status === 'cancelled' || targetOrder.status === 'delivered') {
      res.status(409).json({
        success: false,
        alreadyAssigned: true,
        message: 'এই অর্ডারটি ইতিমধ্যে সম্পন্ন বা বাতিল হয়ে গেছে।',
      });
      return;
    }

    if (targetOrder.assigned_rider_id && targetOrder.assigned_rider_id !== riderId) {
      res.status(409).json({
        success: false,
        alreadyAssigned: true,
        assignedRiderName: targetOrder.assigned_rider_name || '',
        message: `দুঃখিত! অর্ডারটি ইতিমধ্যে ${targetOrder.assigned_rider_name || 'অন্য রাইডার'} গ্রহণ করেছেন।`,
      });
      return;
    }

    if (
      !targetOrder.assigned_rider_id &&
      isOrderBlockedForRiderAccept(
        targetOrder,
        hubMemory.state.orders,
        hubMemory.state.profiles
      )
    ) {
      res.status(403).json({
        success: false,
        restrictedOrder: true,
        message:
          'এই কাস্টমার পূর্বে অর্ডার রিসিভ করেননি। অ্যাডমিন রাইডার সিলেক্ট না করা পর্যন্ত রাইডার সরাসরি Accept করতে পারবেন না।',
      });
      return;
    }
  }

  const ridersList = Array.isArray(hubMemory.state.riders) ? hubMemory.state.riders : [];
  const matchedRider =
    ridersList.find((r: any) => r && r.id === riderId) ||
    (incomingRider && incomingRider.id === riderId ? incomingRider : null);

  if (!riderId || !matchedRider) {
    targetOrder.assigned_rider_id = undefined;
    targetOrder.assigned_rider_name = undefined;
    targetOrder.assigned_rider_phone = undefined;
  } else {
    targetOrder.assigned_rider_id = matchedRider.id;
    targetOrder.assigned_rider_name = matchedRider.name_bn || matchedRider.name;
    targetOrder.assigned_rider_phone = matchedRider.phone;
    targetOrder.rider_payment = targetOrder.rider_payment || matchedRider.per_delivery_fee || 35;
    if (targetOrder.status === 'pending') {
      targetOrder.status = 'confirmed';
    }
  }

  targetOrder.updated_at = new Date().toISOString();
  hubMemory.state.orders[orderIndex] = targetOrder;
  hubMemory.version += 1;
  hubMemory.updatedAt = targetOrder.updated_at;
  hubMemory.lastActor = mode === 'admin_assign' ? 'admin_assign_rider' : 'rider_accept_order';
  saveHubToDisk();

  if (serverSupabase) {
    try {
      await serverSupabase.from('admin_security_vault').upsert(
        {
          id: 'hub_live_state',
          password_salt: String(hubMemory.version),
          password_hash: JSON.stringify({
            __hub_state_v2: true,
            state: hubMemory.state,
            deletedIds: hubMemory.deletedIds || {},
          }),
          algorithm: 'json-hub-v2',
          updated_at: hubMemory.updatedAt,
        },
        { onConflict: 'id' }
      );
    } catch {
      // ignore
    }
  }

  res.json({
    success: true,
    order: targetOrder,
    version: hubMemory.version,
  });
});

// 3. GET /api/hub/portals — Status overview of the 4 Separate Websites connected via Backend
hubRouter.get('/portals', (_req: Request, res: Response) => {
  const s = hubMemory.state || {};
  res.json({
    connected: true,
    architecture: '4-Website Isolated Architecture Connected via Central Express Backend & Supabase',
    version: hubMemory.version,
    updatedAt: hubMemory.updatedAt,
    stats: {
      ordersCount: Array.isArray(s.orders) ? s.orders.length : 0,
      restaurantsCount: Array.isArray(s.restaurants) ? s.restaurants.length : 0,
      ridersCount: Array.isArray(s.riders) ? s.riders.length : 0,
      foodsCount: Array.isArray(s.foods) ? s.foods.length : 0,
    },
    websites: [
      {
        id: 'customer',
        name: 'PenguFood Customer Website',
        path: '/',
        subdomain: 'pengufood.com',
        role: 'Customer Food Ordering, Cart, Checkout & Live Order Tracking',
      },
      {
        id: 'partner',
        name: 'PenguFood Partner Website',
        path: '/partner',
        subdomain: 'partner.pengufood.com',
        role: 'Restaurant Partner Registration, Menu Management, Order Preparation & Payouts',
      },
      {
        id: 'rider',
        name: 'PenguFood Rider Website',
        path: '/rider',
        subdomain: 'rider.pengufood.com',
        role: 'Delivery Rider Dispatch, Open Order Pool, Live GPS Map, Earnings & Password Control',
      },
      {
        id: 'admin',
        name: 'PenguFood Admin Website',
        path: '/admin',
        subdomain: 'admin.pengufood.com',
        role: 'Central Super Admin Control, Multi-City, Restaurant/Rider Verification & Finance',
      },
    ],
  });
});

/**
 * Server-side atomic update of an order's payment & order status in the Central 4-Website Hub.
 * Invoked by ZiniPay payment initiation, verification, webhook, and refund routes.
 */
export async function updateHubOrderPaymentState(params: {
  orderId?: string;
  orderCode: string;
  paymentStatus: 'unpaid' | 'pending' | 'paid' | 'failed' | 'refunded';
  orderStatusIfPaid?: 'confirmed';
  invoiceId?: string;
  transactionId?: string;
  paymentGatewayMethod?: string;
  verifiedBy?: 'webhook' | 'manual';
  failureReason?: string;
  paidAmount?: number;
  paidAt?: string;
  refundedAt?: string;
  refundReason?: string;
}): Promise<any | null> {
  if (!Array.isArray(hubMemory.state.orders) && serverSupabase) {
    try {
      const { data: vaultRow } = await serverSupabase
        .from('admin_security_vault')
        .select('password_salt, password_hash, updated_at')
        .eq('id', 'hub_live_state')
        .maybeSingle();
      if (vaultRow?.password_hash) {
        const parsedPayload = JSON.parse(vaultRow.password_hash);
        if (parsedPayload && typeof parsedPayload === 'object') {
          const nextState = parsedPayload.__hub_state_v2 ? parsedPayload.state : parsedPayload;
          const nextDeleted = parsedPayload.__hub_state_v2 ? parsedPayload.deletedIds : hubMemory.deletedIds;
          mergeDeletedIdsMap(nextDeleted);
          hubMemory = {
            version: Number(vaultRow.password_salt) || hubMemory.version,
            updatedAt: vaultRow.updated_at || new Date().toISOString(),
            lastActor: 'supabase_hub',
            state: nextState || {},
            deletedIds: hubMemory.deletedIds || {},
          };
        }
      }
    } catch {
      // ignore
    }
  }
  if (!Array.isArray(hubMemory.state.orders)) {
    return null;
  }

  const idx = hubMemory.state.orders.findIndex(
    (o: any) =>
      o &&
      (o.order_code === params.orderCode ||
        (params.orderId && o.id === params.orderId))
  );

  if (idx < 0) return null;

  const existing = hubMemory.state.orders[idx];
  const updated: any = {
    ...existing,
    payment_status: params.paymentStatus,
    updated_at: new Date().toISOString(),
  };

  if (params.invoiceId) updated.invoice_id = params.invoiceId;
  if (params.transactionId) updated.transaction_id = params.transactionId;
  if (params.paymentGatewayMethod) updated.payment_gateway_method = params.paymentGatewayMethod;
  if (params.verifiedBy) updated.payment_verified_by = params.verifiedBy;
  if (params.failureReason !== undefined) {
    updated.payment_failure_reason = params.failureReason;
  } else if (params.paymentStatus === 'paid') {
    updated.payment_failure_reason = undefined;
  }
  if (params.paidAmount !== undefined) updated.paid_amount = params.paidAmount;
  if (params.paidAt) updated.paid_at = params.paidAt;
  if (params.refundedAt) updated.refunded_at = params.refundedAt;
  if (params.refundReason) updated.refund_reason = params.refundReason;

  if (params.paymentStatus === 'paid') {
    updated.preorder_awaiting_payment = false;
    if (updated.status === 'pending' && params.orderStatusIfPaid === 'confirmed') {
      updated.status = 'confirmed';
    }
  } else if (params.paymentStatus === 'failed' || params.paymentStatus === 'unpaid') {
    if (updated.order_type === 'preorder') {
      updated.preorder_awaiting_payment = true;
      if (updated.status !== 'cancelled') {
        updated.status = 'pending';
      }
    }
  }

  hubMemory.state.orders[idx] = updated;
  hubMemory.version += 1;
  hubMemory.updatedAt = updated.updated_at;
  hubMemory.lastActor = 'zinipay_server_verifier';
  saveHubToDisk();

  if (serverSupabase) {
    try {
      await serverSupabase.from('admin_security_vault').upsert(
        {
          id: 'hub_live_state',
          password_salt: String(hubMemory.version),
          password_hash: JSON.stringify({
            __hub_state_v2: true,
            state: hubMemory.state,
            deletedIds: hubMemory.deletedIds || {},
          }),
          algorithm: 'json-hub-v2',
          updated_at: hubMemory.updatedAt,
        },
        { onConflict: 'id' }
      );
      await serverSupabase
        .from('orders')
        .update({
          payment_status: updated.payment_status,
          status: updated.status,
          invoice_id: updated.invoice_id || null,
          transaction_id: updated.transaction_id || null,
          payment_gateway_method: updated.payment_gateway_method || null,
          paid_amount: updated.paid_amount || null,
          paid_at: updated.paid_at || null,
          refunded_at: updated.refunded_at || null,
          refund_reason: updated.refund_reason || null,
          updated_at: updated.updated_at,
        })
        .eq('order_code', params.orderCode);
    } catch {
      // ignore
    }
  }

  return updated;
}

