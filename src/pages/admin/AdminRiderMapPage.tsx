import React, { useEffect, useState } from 'react';
import { APIProvider, Map, AdvancedMarker, InfoWindow, useMap } from '@vis.gl/react-google-maps';
import { Bike, Phone, Navigation, ShieldCheck, UserCheck, RefreshCw, MapPin, Radio } from 'lucide-react';
import { Store, subscribeToStore } from '../../services/store';
import { Rider, Order } from '../../types';
import { useLanguage } from '../../context/LanguageContext';

export const AdminRiderMapPage: React.FC = () => {
  const { lang } = useLanguage();
  const [riders, setRiders] = useState<Rider[]>(() => Store.getRiders());
  const [orders, setOrders] = useState<Order[]>(() => Store.getOrders());
  const [apiKey, setApiKey] = useState<string>(import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '');
  const [selectedRider, setSelectedRider] = useState<Rider | null>(null);
  const [mapCenter, setMapCenter] = useState({ lat: 22.2876, lng: 89.9610 }); // Mathbaria center default
  const [filterStatus, setFilterStatus] = useState<'all' | 'online' | 'offline'>('all');

  useEffect(() => {
    // Fetch maps API key from backend if not in env
    fetch('/api/maps/config')
      .then((res) => res.json())
      .then((data) => {
        if (data?.apiKey) setApiKey(data.apiKey);
      })
      .catch(() => {});

    const refresh = () => {
      setRiders(Store.getRiders());
      setOrders(Store.getOrders());
    };
    refresh();
    const unsub = subscribeToStore(refresh);
    return () => unsub();
  }, []);

  const onlineRiders = riders.filter((r) => r.status === 'online');
  const filteredRiders = riders.filter((r) => {
    if (filterStatus === 'online') return r.status === 'online';
    if (filterStatus === 'offline') return r.status !== 'online';
    return true;
  });

  // Assign mock coordinates if latitude/longitude are missing
  const getRiderCoordinates = (rider: Rider, index: number) => {
    const lat = rider.latitude && !Number.isNaN(rider.latitude) ? rider.latitude : 22.2876 + (index * 0.006) - 0.01;
    const lng = rider.longitude && !Number.isNaN(rider.longitude) ? rider.longitude : 89.9610 + (index * 0.006) - 0.01;
    return { lat, lng };
  };

  return (
    <div className="p-4 sm:p-6 space-y-4 h-[calc(100vh-4rem)] flex flex-col">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 shrink-0">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-[#202124] flex items-center gap-2">
            <Radio className="w-6 h-6 text-emerald-600 animate-pulse" />
            <span>{lang === 'bn' ? 'লাইভ রাইডার ট্র্যাকিং ম্যাপ' : 'Live Rider Tracking Map'}</span>
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            {lang === 'bn'
              ? 'গুগল ম্যাপস এপিআই এর মাধ্যমে সকল সক্রিয় রাইডারদের রিয়েল-টাইম লোকেশন ও ডেলিভারি ট্র্যাকিং'
              : 'Real-time active rider location tracking and delivery monitoring via Google Maps API'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-xl flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-ping" />
            <span className="text-xs font-bold text-emerald-900">
              {onlineRiders.length} {lang === 'bn' ? 'জন রাইডার অনলাইনে আছেন' : 'Riders Online'}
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

      {/* Main Layout: Map + Sidebar Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-4 flex-1 min-h-0">
        {/* Left Sidebar: Rider List */}
        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs flex flex-col overflow-hidden lg:col-span-1">
          <div className="p-3.5 border-b border-slate-100 bg-slate-50/50 flex items-center justify-between">
            <span className="text-xs font-extrabold text-slate-700">
              {lang === 'bn' ? 'রাইডার তালিকা' : 'Riders List'} ({filteredRiders.length})
            </span>
            <Bike className="w-4 h-4 text-[#FF6B1A]" />
          </div>

          <div className="divide-y divide-slate-100 overflow-y-auto flex-1 p-2 space-y-2">
            {filteredRiders.map((rider, idx) => {
              const coords = getRiderCoordinates(rider, idx);
              const isOnline = rider.status === 'online';
              const assignedOrder = orders.find(
                (o) => o.assigned_rider_id === rider.id && o.status !== 'delivered' && o.status !== 'cancelled'
              );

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
                          src={rider.image_url || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150'}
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
                        <h4 className="text-xs font-bold text-slate-900 line-clamp-1">{rider.name_bn || rider.name}</h4>
                        <span className="text-[10px] font-mono text-slate-500 block">{rider.phone}</span>
                      </div>
                    </div>

                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                        isOnline ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {isOnline ? 'অনলাইন' : 'অফলাইন'}
                    </span>
                  </div>

                  {assignedOrder && (
                    <div className="mt-2 p-2 rounded-lg bg-orange-100/60 border border-orange-200 text-[10px] text-orange-950 font-semibold flex items-center justify-between">
                      <span>অর্ডার #{assignedOrder.order_code} ডেলিভারিতে আছে</span>
                      <span className="font-mono bg-orange-200/80 px-1.5 py-0.5 rounded">Active</span>
                    </div>
                  )}
                </div>
              );
            })}

            {filteredRiders.length === 0 && (
              <div className="text-center py-12 text-slate-400 text-xs">
                কোনো রাইডার পাওয়া যায়নি
              </div>
            )}
          </div>
        </div>

        {/* Right Area: Google Map Component */}
        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden lg:col-span-3 flex flex-col relative">
          {apiKey ? (
            <APIProvider apiKey={apiKey}>
              <Map
                mapId="DEMO_MAP_ID"
                defaultCenter={mapCenter}
                center={mapCenter}
                defaultZoom={13}
                gestureHandling="greedy"
                className="w-full h-full flex-1"
                internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
              >
                {filteredRiders.map((rider, idx) => {
                  const coords = getRiderCoordinates(rider, idx);
                  const isOnline = rider.status === 'online';

                  return (
                    <AdvancedMarker
                      key={rider.id}
                      position={coords}
                      onClick={() => setSelectedRider(rider)}
                    >
                      <div
                        className={`p-2 rounded-full shadow-lg border-2 flex items-center justify-center transition-transform hover:scale-110 ${
                          isOnline
                            ? 'bg-emerald-600 text-white border-white animate-bounce'
                            : 'bg-slate-500 text-white border-white'
                        }`}
                        title={rider.name}
                      >
                        <Bike className="w-5 h-5" />
                      </div>
                    </AdvancedMarker>
                  );
                })}

                {selectedRider && (
                  <InfoWindow
                    position={getRiderCoordinates(selectedRider, filteredRiders.findIndex((r) => r.id === selectedRider.id))}
                    onCloseClick={() => setSelectedRider(null)}
                  >
                    <div className="p-2 space-y-2 max-w-[220px]">
                      <div className="flex items-center gap-2">
                        <img
                          src={selectedRider.image_url || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150'}
                          alt={selectedRider.name}
                          className="w-9 h-9 rounded-full object-cover"
                        />
                        <div>
                          <h4 className="text-xs font-bold text-slate-900">{selectedRider.name_bn || selectedRider.name}</h4>
                          <span className="text-[10px] text-slate-500 font-mono">{selectedRider.phone}</span>
                        </div>
                      </div>

                      <div className="text-[11px] text-slate-600 space-y-1">
                        <div className="flex justify-between">
                          <span>গাড়ি:</span>
                          <span className="font-semibold">{selectedRider.vehicle_type === 'bike' ? 'মোটরসাইকেল' : 'সাইকেল'}</span>
                        </div>
                        <div className="flex justify-between">
                          <span>স্ট্যাটাস:</span>
                          <span className={`font-bold ${selectedRider.status === 'online' ? 'text-emerald-600' : 'text-slate-500'}`}>
                            {selectedRider.status === 'online' ? 'অনলাইন' : 'অফলাইন'}
                          </span>
                        </div>
                      </div>

                      <a
                        href={`tel:${selectedRider.phone}`}
                        className="w-full py-1.5 rounded-lg bg-[#FF6B1A] hover:bg-[#E85B0D] text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
                      >
                        <Phone className="w-3.5 h-3.5" />
                        <span>রাইডারকে কল করুন</span>
                      </a>
                    </div>
                  </InfoWindow>
                )}
              </Map>
            </APIProvider>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center bg-slate-50">
              <MapPin className="w-12 h-12 text-[#FF6B1A] mb-3 animate-bounce" />
              <h3 className="text-base font-bold text-slate-800 mb-1">গুগল ম্যাপস এপিআই কি প্রয়োজন</h3>
              <p className="text-xs text-slate-500 max-w-md mb-4">
                সঠিক রিয়েল-টাইম লোকেশন ও রাইডার ট্র্যাকিং দেখতে গুগল ম্যাপস এপিআই কি কনফিগার করা আবশ্যক।
              </p>
              <div className="p-3 bg-white rounded-xl border border-slate-200 text-xs font-mono text-slate-700">
                VITE_GOOGLE_MAPS_API_KEY
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
