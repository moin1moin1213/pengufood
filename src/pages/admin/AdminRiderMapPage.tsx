import React, { useEffect, useMemo, useState } from 'react';
import {
  Bike,
  Phone,
  Navigation,
  MapPin,
  Radio,
  Package,
  Store as StoreIcon,
  ExternalLink,
} from 'lucide-react';
import { Store, subscribeToStore } from '../../services/store';
import { Rider, Order, Restaurant } from '../../types';
import { useLanguage } from '../../context/LanguageContext';
import {
  MapContainer,
  MapMarkerItem,
  MapPolylineItem,
} from '../../components/common/MapContainer';
import {
  getOsmDirectionsUrl,
  getOsmViewUrl,
  resolveOrderGeoSummary,
} from '../../services/geo';

export const AdminRiderMapPage: React.FC = () => {
  const { lang, formatPrice } = useLanguage();
  const [riders, setRiders] = useState<Rider[]>(() => Store.getRiders());
  const [orders, setOrders] = useState<Order[]>(() => Store.getOrders());
  const [restaurants, setRestaurants] = useState<Restaurant[]>(() => Store.getRestaurants());
  const [selectedRider, setSelectedRider] = useState<Rider | null>(null);
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [mapCenter, setMapCenter] = useState({ lat: 22.2876, lng: 89.961 }); // Mathbaria center default
  const [clientGps, setClientGps] = useState<{
    lat: number;
    lng: number;
    accuracy?: number;
  } | null>(null);
  const [filterStatus, setFilterStatus] = useState<'all' | 'online' | 'offline'>('all');
  const [sidebarView, setSidebarView] = useState<'orders' | 'riders'>('orders');

  useEffect(() => {
    const refresh = () => {
      setRiders(Store.getRiders());
      setOrders(Store.getOrders());
      setRestaurants(Store.getRestaurants());
    };
    refresh();
    const unsub = subscribeToStore(refresh);
    return () => unsub();
  }, []);

  // Automatically watch client-side GPS coordinates and auto-sync all riders/orders in real time
  useEffect(() => {
    let watchId: number | null = null;
    if (typeof window !== 'undefined' && 'geolocation' in navigator) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setClientGps({
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
            accuracy: pos.coords.accuracy,
          });
        },
        () => {},
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 10000 }
      );

      watchId = navigator.geolocation.watchPosition(
        (pos) => {
          setClientGps({
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
            accuracy: pos.coords.accuracy,
          });
        },
        () => {},
        { enableHighAccuracy: true, timeout: 15000, maximumAge: 5000 }
      );
    }

    const syncTimer = window.setInterval(() => {
      Store.syncNow();
    }, 3000);

    return () => {
      if (watchId !== null && 'geolocation' in navigator) {
        navigator.geolocation.clearWatch(watchId);
      }
      window.clearInterval(syncTimer);
    };
  }, []);

  const onlineRiders = riders.filter((r) => r.status === 'online' || r.status === 'busy');
  const filteredRiders = riders.filter((r) => {
    if (filterStatus === 'online') return r.status === 'online' || r.status === 'busy';
    if (filterStatus === 'offline') return r.status === 'offline';
    return true;
  });

  const activeOrders = useMemo(
    () => orders.filter((o) => o.status !== 'delivered' && o.status !== 'cancelled'),
    [orders]
  );

  // Assign coordinates if latitude/longitude are missing on a rider
  const getRiderCoordinates = (rider: Rider, index: number) => {
    const lat =
      rider.latitude && !Number.isNaN(rider.latitude)
        ? rider.latitude
        : 22.2876 + index * 0.004 - 0.006;
    const lng =
      rider.longitude && !Number.isNaN(rider.longitude)
        ? rider.longitude
        : 89.961 + index * 0.004 - 0.006;
    return { lat, lng };
  };

  // Build OpenStreetMap markers and route polylines for all riders + active customer orders + client GPS
  const { markers, polylines } = useMemo(() => {
    const mList: MapMarkerItem[] = [];
    const pList: MapPolylineItem[] = [];

    if (clientGps) {
      mList.push({
        id: 'admin-client-gps',
        lat: clientGps.lat,
        lng: clientGps.lng,
        type: 'gps',
        label: 'আপনার বর্তমান অবস্থান (Admin GPS)',
        subLabel: `${clientGps.lat.toFixed(5)}, ${clientGps.lng.toFixed(5)}`,
        accuracyMeters: clientGps.accuracy,
      });
    }

    // 1. Add Riders
    filteredRiders.forEach((rider, idx) => {
      const coords = getRiderCoordinates(rider, idx);
      const assignedOrder = activeOrders.find((o) => o.assigned_rider_id === rider.id);
      mList.push({
        id: `rider-${rider.id}`,
        lat: coords.lat,
        lng: coords.lng,
        type: 'rider',
        label: rider.name_bn || rider.name,
        subLabel: assignedOrder
          ? `অর্ডার #${assignedOrder.order_code} ডেলিভারিতে`
          : rider.status === 'online'
          ? 'অনলাইন (ফ্রি)'
          : 'অফলাইন',
        phone: rider.phone,
        status: rider.status,
        badgeText: assignedOrder ? `#${assignedOrder.order_code}` : undefined,
      });
    });

    // 2. Add Active Order Customer & Restaurant Pins + Route Lines
    activeOrders.forEach((order) => {
      const rest = restaurants.find(
        (r) =>
          r.id === (order as any).restaurant_id ||
          r.id === order.items?.[0]?.restaurant_id ||
          r.name === order.restaurant_name ||
          r.name_bn === order.restaurant_name
      );
      const assignedRider = riders.find((r) => r.id === order.assigned_rider_id);
      const assignedRiderIdx = riders.findIndex((r) => r.id === order.assigned_rider_id);
      const riderCoords = assignedRider
        ? getRiderCoordinates(assignedRider, Math.max(0, assignedRiderIdx))
        : null;

      const geo = resolveOrderGeoSummary(
        order,
        rest,
        riderCoords ? { latitude: riderCoords.lat, longitude: riderCoords.lng } : null
      );

      const restName =
        order.restaurant_name ||
        order.items?.[0]?.restaurant_name ||
        rest?.name_bn ||
        rest?.name ||
        'রেস্তোরাঁ';

      // Restaurant Marker
      mList.push({
        id: `rest-${order.id}`,
        lat: geo.restaurantLat,
        lng: geo.restaurantLng,
        type: 'restaurant',
        label: restName,
        subLabel: `অর্ডার #${order.order_code} পিকআপ`,
      });

      // Customer Marker
      mList.push({
        id: `cust-${order.id}`,
        lat: geo.customerLat,
        lng: geo.customerLng,
        type: 'customer',
        label: `${order.customer_name} (#${order.order_code})`,
        subLabel: `${order.delivery_address} • দূরত্ব: ${geo.restaurantToCustomerKm} KM`,
        phone: order.customer_phone,
        badgeText: `${geo.restaurantToCustomerKm} KM`,
      });

      // Polyline: Restaurant -> Customer
      pList.push({
        id: `line-rest-cust-${order.id}`,
        points: [
          [geo.restaurantLat, geo.restaurantLng],
          [geo.customerLat, geo.customerLng],
        ],
        color: '#FF6B1A',
        dashed: true,
        label: `#${order.order_code}: ${geo.restaurantToCustomerKm} KM`,
      });

      // Polyline: Assigned Rider -> Customer
      if (riderCoords && geo.riderToCustomerKm !== null) {
        pList.push({
          id: `line-rider-cust-${order.id}`,
          points: [
            [riderCoords.lat, riderCoords.lng],
            [geo.customerLat, geo.customerLng],
          ],
          color: '#10B981',
          dashed: false,
          label: `রাইডার → কাস্টমার: ${geo.riderToCustomerKm} KM`,
        });
      }
    });

    return { markers: mList, polylines: pList };
  }, [filteredRiders, activeOrders, restaurants, riders, clientGps]);

  return (
    <div className="p-4 sm:p-6 space-y-4 min-h-[calc(100vh-4rem)] flex flex-col">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 shrink-0">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-[#202124] flex items-center gap-2">
            <Radio className="w-6 h-6 text-emerald-600 animate-pulse" />
            <span>
              {lang === 'bn'
                ? 'লাইভ কাস্টমার ও রাইডার ম্যাপ'
                : 'Live Customer & Rider Map'}
            </span>
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            {lang === 'bn'
              ? 'কাস্টমার অর্ডারের লাইভ লোকেশন, রেস্তোরাঁ থেকে দূরত্ব (KM) এবং রাইডার ট্র্যাকিং'
              : 'Real-time customer order locations, distances (KM), and live rider positions'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="bg-orange-50 border border-orange-200 px-3 py-1.5 rounded-xl flex items-center gap-2">
            <MapPin className="w-4 h-4 text-[#FF6B1A]" />
            <span className="text-xs font-bold text-orange-950">
              {activeOrders.length} {lang === 'bn' ? 'টি চলমান অর্ডার ম্যাপে' : 'Active Orders'}
            </span>
          </div>

          <div className="bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-xl flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-ping" />
            <span className="text-xs font-bold text-emerald-900">
              {onlineRiders.length} {lang === 'bn' ? 'জন রাইডার অনলাইন' : 'Riders Online'}
            </span>
          </div>

          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value as any)}
            className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700 cursor-pointer focus:outline-hidden focus:border-[#FF6B1A]"
          >
            <option value="all">সকল রাইডার ({riders.length})</option>
            <option value="online">সক্রিয় অনলাইন ({onlineRiders.length})</option>
            <option value="offline">অফলাইন</option>
          </select>
        </div>
      </div>

      {/* Main Layout: Sidebar + OpenStreetMap */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 flex-1 min-h-0">
        {/* Left Sidebar: Toggle between Active Customer Orders (with KM) and Riders */}
        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs flex flex-col overflow-hidden lg:col-span-4 max-h-[600px] lg:max-h-none">
          <div className="p-2 border-b border-slate-100 bg-slate-50 grid grid-cols-2 gap-1.5">
            <button
              onClick={() => setSidebarView('orders')}
              className={`py-2 px-3 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                sidebarView === 'orders'
                  ? 'bg-[#FF6B1A] text-white shadow-2xs'
                  : 'text-slate-600 hover:bg-slate-200/60'
              }`}
            >
              <Package className="w-3.5 h-3.5" />
              <span>কাস্টমার অর্ডার ও KM ({activeOrders.length})</span>
            </button>
            <button
              onClick={() => setSidebarView('riders')}
              className={`py-2 px-3 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                sidebarView === 'riders'
                  ? 'bg-[#202124] text-white shadow-2xs'
                  : 'text-slate-600 hover:bg-slate-200/60'
              }`}
            >
              <Bike className="w-3.5 h-3.5" />
              <span>রাইডার তালিকা ({filteredRiders.length})</span>
            </button>
          </div>

          <div className="divide-y divide-slate-100 overflow-y-auto flex-1 p-2.5 space-y-2.5">
            {sidebarView === 'orders' ? (
              activeOrders.length > 0 ? (
                activeOrders.map((order) => {
                  const rest = restaurants.find(
                    (r) =>
                      r.id === (order as any).restaurant_id ||
                      r.id === order.items?.[0]?.restaurant_id ||
                      r.name === order.restaurant_name ||
                      r.name_bn === order.restaurant_name
                  );
                  const assignedRider = riders.find((r) => r.id === order.assigned_rider_id);
                  const assignedRiderIdx = riders.findIndex(
                    (r) => r.id === order.assigned_rider_id
                  );
                  const riderCoords = assignedRider
                    ? getRiderCoordinates(assignedRider, Math.max(0, assignedRiderIdx))
                    : null;

                  const geo = resolveOrderGeoSummary(
                    order,
                    rest,
                    riderCoords ? { latitude: riderCoords.lat, longitude: riderCoords.lng } : null
                  );
                  const restName =
                    order.restaurant_name ||
                    order.items?.[0]?.restaurant_name ||
                    rest?.name_bn ||
                    rest?.name ||
                    'PenguFood Kitchen';

                  const isSelected = selectedOrderId === order.id;

                  return (
                    <div
                      key={order.id}
                      onClick={() => {
                        setSelectedOrderId(order.id);
                        setMapCenter({ lat: geo.customerLat, lng: geo.customerLng });
                      }}
                      className={`p-3 rounded-xl border transition-all cursor-pointer space-y-2 ${
                        isSelected
                          ? 'border-[#FF6B1A] bg-orange-50/50 shadow-xs'
                          : 'border-slate-200/80 hover:border-orange-300 bg-white'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-xs font-extrabold text-[#FF6B1A]">
                          #{order.order_code}
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[11px] font-black font-mono">
                          📏 দূরত্ব: {geo.restaurantToCustomerKm} KM
                        </span>
                      </div>

                      <div className="text-xs space-y-1">
                        <div className="font-bold text-slate-900 flex items-center gap-1.5">
                          <MapPin className="w-3.5 h-3.5 text-red-500 shrink-0" />
                          <span>
                            {order.customer_name} ({order.customer_phone})
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-600 pl-5">{order.delivery_address}</p>
                        <div className="text-[11px] text-slate-700 font-semibold flex items-center gap-1.5 pl-0.5">
                          <StoreIcon className="w-3.5 h-3.5 text-slate-700 shrink-0" />
                          <span>রেস্তোরাঁ: {restName}</span>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-1.5 p-2 rounded-lg bg-slate-50 border border-slate-200/70 text-[10px] font-mono font-bold">
                        <div className="text-orange-800">
                          🏪→📍 দূরত্ব: <strong>{geo.restaurantToCustomerKm} KM</strong>
                        </div>
                        <div className="text-emerald-800 text-right">
                          {geo.riderToCustomerKm !== null ? (
                            <span>
                              🛵→📍 রাইডার: <strong>{geo.riderToCustomerKm} KM</strong>
                            </span>
                          ) : (
                            <span className="text-amber-700">রাইডার অ্যাসাইন হয়নি</span>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-1">
                        <span className="text-[11px] font-mono font-bold text-slate-700">
                          মোট: {formatPrice(order.total_amount)}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <a
                            href={getOsmDirectionsUrl(
                              geo.restaurantLat,
                              geo.restaurantLng,
                              geo.customerLat,
                              geo.customerLng
                            )}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(e) => e.stopPropagation()}
                            className="px-2 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-bold flex items-center gap-1"
                          >
                            <Navigation className="w-3 h-3" />
                            <span>রুট</span>
                          </a>
                          <a
                            href={getOsmViewUrl(geo.customerLat, geo.customerLng)}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(e) => e.stopPropagation()}
                            className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[10px] font-bold flex items-center gap-1"
                          >
                            <ExternalLink className="w-2.5 h-2.5" />
                            <span>ম্যাপ</span>
                          </a>
                        </div>
                      </div>
                    </div>
                  );
                })
              ) : (
                <div className="text-center py-12 text-slate-400 text-xs">
                  বর্তমানে কোনো চলমান অর্ডার নেই
                </div>
              )
            ) : filteredRiders.length > 0 ? (
              filteredRiders.map((rider, idx) => {
                const coords = getRiderCoordinates(rider, idx);
                const isOnline = rider.status === 'online' || rider.status === 'busy';
                const assignedOrder = activeOrders.find((o) => o.assigned_rider_id === rider.id);

                return (
                  <div
                    key={rider.id}
                    onClick={() => {
                      setMapCenter(coords);
                      setSelectedRider(rider);
                    }}
                    className={`p-3 rounded-xl border transition-all cursor-pointer ${
                      selectedRider?.id === rider.id
                        ? 'border-[#FF6B1A] bg-orange-50/40 shadow-xs'
                        : 'border-slate-100 hover:border-slate-200 bg-white'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <div className="relative">
                          <img
                            src={
                              rider.image_url ||
                              'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150'
                            }
                            alt={rider.name}
                            className="w-10 h-10 rounded-full object-cover border border-slate-200"
                          />
                          <span
                            className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-white ${
                              isOnline ? 'bg-emerald-500' : 'bg-slate-300'
                            }`}
                          />
                        </div>
                        <div>
                          <h4 className="text-xs font-bold text-slate-900 line-clamp-1">
                            {rider.name_bn || rider.name}
                          </h4>
                          <span className="text-[10px] font-mono text-slate-500 block">
                            {rider.phone}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <a
                          href={`tel:${rider.phone}`}
                          onClick={(e) => e.stopPropagation()}
                          className="p-1.5 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-600 hover:text-white transition-colors"
                          title="কল করুন"
                        >
                          <Phone className="w-3.5 h-3.5" />
                        </a>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                            isOnline
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {isOnline ? 'অনলাইন' : 'অফলাইন'}
                        </span>
                      </div>
                    </div>

                    <div className="mt-2 flex items-center justify-between text-[10px] text-slate-500 font-medium">
                      <span>আজকের মোট রান:</span>
                      <span className="font-mono font-bold text-blue-700 bg-blue-50 px-1.5 py-0.5 rounded border border-blue-100">
                        🛵 {(rider.today_distance_km || 0).toFixed(1)} KM
                      </span>
                    </div>

                    {assignedOrder && (
                      <div className="mt-1.5 p-2 rounded-lg bg-orange-100/60 border border-orange-200 text-[10px] text-orange-950 font-semibold flex items-center justify-between">
                        <span>অর্ডার #{assignedOrder.order_code} ডেলিভারিতে আছে</span>
                        <span className="font-mono bg-orange-200/80 px-1.5 py-0.5 rounded">
                          {assignedOrder.rider_traveled_km
                            ? `${assignedOrder.rider_traveled_km.toFixed(1)} KM চালিত`
                            : assignedOrder.distance_km
                            ? `${assignedOrder.distance_km} KM`
                            : 'Active'}
                        </span>
                      </div>
                    )}
                  </div>
                );
              })
            ) : (
              <div className="text-center py-12 text-slate-400 text-xs">
                কোনো রাইডার পাওয়া যায়নি
              </div>
            )}
          </div>
        </div>

        {/* Right Area: Interactive Map */}
        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden lg:col-span-8 flex flex-col relative min-h-[460px]">
          <MapContainer
            center={mapCenter}
            zoom={14}
            markers={markers}
            polylines={polylines}
            heightClassName="h-full min-h-[460px] flex-1"
            autoFitBounds={!selectedOrderId && !selectedRider}
            defaultShowTraffic={true}
            onMarkerClick={(markerId) => {
              if (markerId.startsWith('rider-')) {
                const rId = markerId.replace('rider-', '');
                const foundRider = riders.find((r) => r.id === rId);
                if (foundRider) {
                  setSelectedRider(foundRider);
                  setSidebarView('riders');
                }
              } else if (markerId.startsWith('cust-') || markerId.startsWith('rest-')) {
                const oId = markerId.replace(/^(cust-|rest-)/, '');
                setSelectedOrderId(oId);
                setSidebarView('orders');
              }
            }}
            onClientGpsLocated={(lat, lng, accuracy) => {
              setClientGps({ lat, lng, accuracy });
              setSelectedOrderId(null);
              setSelectedRider(null);
              setMapCenter({ lat, lng });
            }}
          />
          <div className="p-2.5 bg-slate-900 text-white text-[11px] flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-4">
              <span className="flex items-center gap-1">
                <span>🏪</span> <span>রেস্তোরাঁ পিকআপ</span>
              </span>
              <span className="flex items-center gap-1">
                <span>📍</span> <span>কাস্টমার ডেলিভারি লোকেশন</span>
              </span>
              <span className="flex items-center gap-1">
                <span>🛵</span> <span>রাইডার জিপিএস</span>
              </span>
              {clientGps && (
                <span className="flex items-center gap-1 text-blue-300 font-mono">
                  <span>🧭</span>{' '}
                  <span>
                    GPS: {clientGps.lat.toFixed(4)}, {clientGps.lng.toFixed(4)}
                  </span>
                </span>
              )}
            </div>
            {(selectedOrderId || selectedRider) && (
              <button
                type="button"
                onClick={() => {
                  setSelectedOrderId(null);
                  setSelectedRider(null);
                }}
                className="px-2.5 py-1 rounded-lg bg-[#FF6B1A] hover:bg-[#E85B0D] text-white text-[10px] font-bold cursor-pointer"
              >
                সকল পিন দেখুন (Fit All)
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
