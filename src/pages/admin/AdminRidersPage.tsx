import {
  Bike,
  Clock,
  Edit2,
  LayoutGrid,
  List,
  Phone,
  Plus,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Truck,
  X,
} from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import { DirectImageUpload } from '../../components/admin/DirectImageUpload';
import { useLanguage } from '../../context/LanguageContext';
import { Store, subscribeToStore } from '../../services/store';
import { Order, Rider } from '../../types';

export const AdminRidersPage: React.FC = () => {
  const { lang, formatPrice } = useLanguage();
  const [riders, setRiders] = useState<Rider[]>(() => Store.getRiders());
  const [orders, setOrders] = useState<Order[]>(() => Store.getOrders());
  const [cities, setCities] = useState(() => Store.getCities());
  const [filterLocationId, setFilterLocationId] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'online' | 'offline' | 'unverified'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState<'list' | 'grid'>('list');

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingRider, setEditingRider] = useState<Rider | null>(null);
  const [selectedRiderHistory, setSelectedRiderHistory] = useState<Rider | null>(null);
  const [payingRider, setPayingRider] = useState<Rider | null>(null);
  const [payoutAmount, setPayoutAmount] = useState('');
  const [payoutMethod, setPayoutMethod] = useState<'cash' | 'bkash' | 'nagad' | 'rocket'>('cash');
  const [payoutNote, setPayoutNote] = useState('');

  // Rider Form State
  const [locationId, setLocationId] = useState('city-mathbaria');
  const [name, setName] = useState('');
  const [nameBn, setNameBn] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [vehicleType, setVehicleType] = useState<'bike' | 'cycle'>('bike');
  const [vehicleNumber, setVehicleNumber] = useState('');
  const [nidNumber, setNidNumber] = useState('');
  const [perDeliveryFee, setPerDeliveryFee] = useState(35);
  const [imageUrl, setImageUrl] = useState('');
  const [isVerified, setIsVerified] = useState(true);
  const [status, setStatus] = useState<'online' | 'offline' | 'busy'>('online');

  useEffect(() => {
    const refresh = () => {
      setRiders(Store.getRiders());
      setOrders(Store.getOrders());
      setCities(Store.getCities());
    };
    refresh();
    const unsub = subscribeToStore(refresh);
    return () => unsub();
  }, []);

  const handleOpenAdd = () => {
    setEditingRider(null);
    setLocationId(filterLocationId !== 'all' ? filterLocationId : 'city-mathbaria');
    setName('');
    setNameBn('');
    setPhone('');
    setPassword('123456');
    setVehicleType('bike');
    setVehicleNumber('');
    setNidNumber('');
    setPerDeliveryFee(35);
    setImageUrl('');
    setIsVerified(true);
    setStatus('online');
    setIsModalOpen(true);
  };

  const handleOpenEdit = (rider: Rider) => {
    setEditingRider(rider);
    setLocationId(rider.location_id || rider.city_id || 'city-mathbaria');
    setName(rider.name);
    setNameBn(rider.name_bn);
    setPhone(rider.phone);
    setPassword(rider.password || '123456');
    setVehicleType(rider.vehicle_type);
    setVehicleNumber(rider.vehicle_number || '');
    setNidNumber(rider.nid_number || '');
    setPerDeliveryFee(rider.per_delivery_fee || 35);
    setImageUrl(rider.image_url || '');
    setIsVerified(rider.is_verified);
    setStatus(rider.status);
    setIsModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const saved: Rider = {
      id: editingRider ? editingRider.id : `rider-${Date.now()}`,
      location_id: locationId,
      city_id: locationId,
      name: name.trim() || nameBn.trim() || 'Rider',
      name_bn: nameBn.trim() || name.trim() || 'রাইডার',
      phone: phone.trim(),
      password: password.trim() || '123456',
      vehicle_type: vehicleType,
      vehicle_number: vehicleNumber.trim(),
      nid_number: nidNumber.trim(),
      image_url: imageUrl.trim() || undefined,
      is_verified: isVerified,
      status,
      rating: editingRider ? editingRider.rating : 4.9,
      per_delivery_fee: Number(perDeliveryFee) || 35,
      total_deliveries: editingRider ? editingRider.total_deliveries : 0,
      total_earnings: editingRider ? editingRider.total_earnings : 0,
      paid_earnings: editingRider ? editingRider.paid_earnings : 0,
      cod_collected: editingRider ? editingRider.cod_collected : 0,
      cod_settled: editingRider ? editingRider.cod_settled : 0,
      created_at: editingRider ? editingRider.created_at : new Date().toISOString(),
    };
    Store.saveRider(saved);
    setIsModalOpen(false);
  };

  const handleToggleStatus = (rider: Rider) => {
    const nextStatus =
      rider.status === 'online' ? 'offline' : rider.status === 'offline' ? 'online' : 'online';
    Store.saveRider({ ...rider, status: nextStatus });
  };

  const handleToggleVerified = (rider: Rider) => {
    Store.saveRider({ ...rider, is_verified: !rider.is_verified });
  };

  const handleSettleCod = (rider: Rider) => {
    if (rider.cod_collected <= 0) return;
    Store.settleRiderCod(rider.id);
  };

  const [deleteConfirmRider, setDeleteConfirmRider] = useState<Rider | null>(null);

  const handleDelete = (rider: Rider) => {
    setDeleteConfirmRider(rider);
  };

  const confirmDeleteRider = () => {
    if (!deleteConfirmRider) return;
    const targetId = deleteConfirmRider.id;
    Store.deleteRider(targetId);
    setRiders((prev) => prev.filter((r) => r.id !== targetId));
    setDeleteConfirmRider(null);
  };

  // Unassigned active orders that can be quickly assigned to a rider
  const assignableOrders = orders.filter(
    (o) =>
      o.status !== 'delivered' &&
      o.status !== 'cancelled' &&
      !o.assigned_rider_id
  );

  const onlineRidersCount = riders.filter((r) => r.status === 'online').length;
  const totalRiderEarnings = riders.reduce((sum, r) => sum + (r.total_earnings || 0), 0);
  const totalCodInHand = riders.reduce((sum, r) => sum + (r.cod_collected || 0), 0);

  const filteredRiders = useMemo(() => {
    return riders.filter((r) => {
      const locMatch =
        filterLocationId === 'all' ||
        (r.location_id || r.city_id || 'city-mathbaria') === filterLocationId;
      if (!locMatch) return false;

      if (statusFilter === 'online' && r.status !== 'online') return false;
      if (statusFilter === 'offline' && r.status === 'online') return false;
      if (statusFilter === 'unverified' && r.is_verified) return false;

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchName =
          r.name.toLowerCase().includes(q) ||
          (r.name_bn && r.name_bn.toLowerCase().includes(q));
        const matchPhone = r.phone.toLowerCase().includes(q);
        const matchVehicle = (r.vehicle_number || '').toLowerCase().includes(q);
        const matchNid = (r.nid_number || '').toLowerCase().includes(q);
        return matchName || matchPhone || matchVehicle || matchNid;
      }

      return true;
    });
  }, [riders, filterLocationId, statusFilter, searchQuery]);

  return (
    <div className="bg-[#F6F7FB] min-h-full p-4 sm:p-6 lg:p-8 space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-[26px] font-extrabold text-[#1E2026] tracking-tight">
            {lang === 'bn' ? 'রাইডার ম্যানেজমেন্ট' : 'Riders Management'}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            {lang === 'bn'
              ? 'রাইডার তালিকা, অনুমোদন, অনলাইন/অফলাইন স্ট্যাটাস ও পে-আউট হিসাব'
              : 'Rider directory, verification, duty toggle & payout settlements'}
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <select
            value={filterLocationId}
            onChange={(e) => setFilterLocationId(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700 cursor-pointer focus:outline-hidden focus:border-[#FF6B1A]"
          >
            <option value="all">সকল শহর ({riders.length})</option>
            {cities.map((c) => (
              <option key={c.id} value={c.id}>
                {lang === 'bn' ? c.name_bn : c.name}
              </option>
            ))}
          </select>

          <a
            href="/rider"
            onClick={(e) => {
              e.preventDefault();
              window.history.pushState({}, '', '/rider');
              window.dispatchEvent(new PopStateEvent('popstate'));
            }}
            className="px-3.5 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Bike className="w-4 h-4 text-emerald-600" />
            <span>{lang === 'bn' ? 'রাইডার পোর্টাল' : 'Rider Portal'}</span>
          </a>

          <button
            onClick={handleOpenAdd}
            className="px-4 py-2 rounded-xl bg-[#FF6B1A] hover:bg-[#E85B0D] text-white text-xs sm:text-sm font-bold transition-all shadow-xs flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>+ Add Rider</span>
          </button>
        </div>
      </div>

      {/* Compact Top Metrics Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white px-4 py-3 rounded-xl border border-slate-200/90 flex items-center justify-between">
          <div>
            <span className="text-[11px] font-bold text-slate-500 block">মোট রাইডার</span>
            <span className="text-lg font-extrabold text-slate-900 font-mono tabular-nums">
              {riders.length} জন
            </span>
          </div>
          <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md">
            {onlineRidersCount} জন অনলাইন
          </span>
        </div>

        <div className="bg-white px-4 py-3 rounded-xl border border-slate-200/90 flex items-center justify-between">
          <div>
            <span className="text-[11px] font-bold text-slate-500 block">অপেক্ষমান ডিসপ্যাচ</span>
            <span className="text-lg font-extrabold text-[#FF6B1A] font-mono tabular-nums">
              {assignableOrders.length} টি
            </span>
          </div>
          <span className="text-[11px] text-slate-400">অ্যাসাইন বাকি</span>
        </div>

        <div className="bg-white px-4 py-3 rounded-xl border border-slate-200/90 flex items-center justify-between">
          <div>
            <span className="text-[11px] font-bold text-slate-500 block">রাইডারদের মোট আয়</span>
            <span className="text-lg font-extrabold text-emerald-700 font-mono tabular-nums">
              {formatPrice(totalRiderEarnings)}
            </span>
          </div>
          <span className="text-[11px] text-slate-400">ডেলিভারি ফি</span>
        </div>

        <div className="bg-white px-4 py-3 rounded-xl border border-slate-200/90 flex items-center justify-between">
          <div>
            <span className="text-[11px] font-bold text-slate-500 block">রাইডারদের হাতে COD</span>
            <span className="text-lg font-extrabold text-amber-700 font-mono tabular-nums">
              {formatPrice(totalCodInHand)}
            </span>
          </div>
          <span className="text-[11px] text-slate-400">ক্যাশ কালেকশন</span>
        </div>
      </div>

      {/* Quick Order Assign Bar if unassigned orders exist */}
      {assignableOrders.length > 0 && (
        <div className="bg-orange-50/80 border border-orange-200 rounded-xl p-3.5 space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-extrabold text-slate-900 flex items-center gap-1.5">
              <Truck className="w-3.5 h-3.5 text-[#FF6B1A]" />
              <span>দ্রুত রাইডার অ্যাসাইন করুন ({assignableOrders.length}টি অর্ডার অপেক্ষমান)</span>
            </h3>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {assignableOrders.slice(0, 6).map((ord) => {
              const priorCount = Math.max(
                ord.unreceived_history_count || 0,
                Store.getCustomerUnreceivedCount(ord.customer_phone, ord.customer_id, ord.id)
              );
              const isFlagged = Boolean(ord.is_repeat_unreceived_customer || priorCount > 0);
              return (
                <div
                  key={ord.id}
                  className={`px-3 py-2 rounded-lg border flex items-center justify-between gap-2 ${
                    isFlagged ? 'bg-red-50/80 border-red-300' : 'bg-white border-orange-200/80'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono font-bold text-[11px] text-[#FF6B1A]">
                        {ord.order_code || `#${ord.id.slice(-5).toUpperCase()}`}
                      </span>
                      <span
                        className={`text-xs font-extrabold truncate ${
                          isFlagged ? 'text-red-600' : 'text-slate-800'
                        }`}
                      >
                        {ord.customer_name}
                      </span>
                    </div>
                    <p className="text-[10px] text-slate-500 truncate">
                      {ord.delivery_area} · {formatPrice(ord.total_amount)}
                      {isFlagged ? ' · আগে রিসিভ করেনি' : ''}
                    </p>
                  </div>

                <select
                  defaultValue=""
                  onChange={(e) => {
                    if (e.target.value) {
                      Store.assignRiderToOrder(ord.id, e.target.value);
                    }
                  }}
                  className="px-2.5 py-1 rounded-lg border border-slate-300 bg-slate-50 text-[11px] font-bold text-slate-800 focus:border-[#FF6B1A] focus:outline-hidden cursor-pointer shrink-0"
                >
                  <option value="">+ রাইডার দিন</option>
                  {riders
                    .filter((r) => r.is_verified)
                    .map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name_bn} ({r.vehicle_type === 'bike' ? 'বাইক' : 'সাইকেল'})
                      </option>
                    ))}
                </select>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Search, Filter Tabs & View Toggle Toolbar */}
      <div className="bg-white p-3 rounded-xl border border-slate-200/90 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0">
          {(
            [
              { id: 'all', label: `সব (${riders.length})` },
              { id: 'online', label: `অনলাইন (${onlineRidersCount})` },
              { id: 'offline', label: `অফলাইন (${riders.length - onlineRidersCount})` },
              {
                id: 'unverified',
                label: `আনভেরিফাইড (${riders.filter((r) => !r.is_verified).length})`,
              },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                statusFilter === tab.id
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <div className="relative flex-1 sm:w-64">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="রাইডারের নাম বা ফোন খুঁজুন..."
              className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-xs focus:bg-white focus:outline-hidden focus:border-[#FF6B1A]"
            />
          </div>

          <div className="flex items-center bg-slate-100 p-0.5 rounded-lg border border-slate-200 shrink-0">
            <button
              type="button"
              onClick={() => setViewMode('list')}
              title="টেবিল তালিকা ভিউ"
              className={`p-1.5 rounded-md text-xs font-bold flex items-center gap-1 cursor-pointer ${
                viewMode === 'list' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-500'
              }`}
            >
              <List className="w-3.5 h-3.5" />
              <span className="hidden sm:inline text-[11px]">তালিকা</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              title="কমপ্যাক্ট গ্রিড ভিউ"
              className={`p-1.5 rounded-md text-xs font-bold flex items-center gap-1 cursor-pointer ${
                viewMode === 'grid' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-500'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span className="hidden sm:inline text-[11px]">গ্রিড</span>
            </button>
          </div>
        </div>
      </div>

      {/* VIEW MODE 1: HIGH-DENSITY COMPACT TABLE LIST (Default) */}
      {viewMode === 'list' ? (
        <div className="bg-white rounded-xl border border-slate-200/90 shadow-2xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200/80 text-[11px] font-bold text-slate-500">
                  <th className="py-2.5 px-4">রাইডার ও যোগাযোগ</th>
                  <th className="py-2.5 px-3">যানবাহন ও শহর</th>
                  <th className="py-2.5 px-3 text-center">স্ট্যাটাস</th>
                  <th className="py-2.5 px-3 text-right">ডেলিভারি</th>
                  <th className="py-2.5 px-3 text-right">বাইক দূরত্ব</th>
                  <th className="py-2.5 px-3 text-right">মোট আয়</th>
                  <th className="py-2.5 px-3 text-right">বকেয়া পে-আউট</th>
                  <th className="py-2.5 px-3 text-right">হাতে জমা COD</th>
                  <th className="py-2.5 px-4 text-right">অ্যাকশন</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filteredRiders.length > 0 ? (
                  filteredRiders.map((rider) => {
                    const riderLocId = rider.location_id || rider.city_id || 'city-mathbaria';
                    const riderCityObj = cities.find((c) => c.id === riderLocId);
                    const riderOrders = orders.filter((o) => o.assigned_rider_id === rider.id);
                    const activeRiderOrders = riderOrders.filter(
                      (o) => o.status !== 'delivered' && o.status !== 'cancelled'
                    );
                    const dueAmount = Math.max(
                      0,
                      (rider.total_earnings || 0) - (rider.paid_earnings || 0)
                    );

                    return (
                      <tr key={rider.id} className="hover:bg-slate-50/80 transition-colors">
                        {/* Rider Info (Circular Avatar Matching Screen 7) */}
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-full bg-orange-50 border border-slate-200 flex items-center justify-center overflow-hidden shrink-0 text-[#FF6B1A]">
                              {rider.image_url ? (
                                <img
                                  src={rider.image_url}
                                  alt={rider.name}
                                  referrerPolicy="no-referrer"
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                <Bike className="w-4 h-4" />
                              )}
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="font-bold text-[#1E2026] truncate">
                                  {rider.name_bn || rider.name}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleToggleVerified(rider)}
                                  title="ভেরিফিকেশন পরিবর্তন করুন"
                                  className={`cursor-pointer ${
                                    rider.is_verified ? 'text-emerald-600' : 'text-amber-500'
                                  }`}
                                >
                                  {rider.is_verified ? (
                                    <ShieldCheck className="w-3.5 h-3.5" />
                                  ) : (
                                    <ShieldAlert className="w-3.5 h-3.5" />
                                  )}
                                </button>
                              </div>
                              <div className="text-[11px] font-mono tabular-nums text-slate-500 flex items-center gap-1.5">
                                <span>{rider.phone}</span>
                                {rider.nid_number && (
                                  <span className="text-[10px] text-slate-400">
                                    · NID: {rider.nid_number}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                        </td>

                        {/* Vehicle & City */}
                        <td className="py-3 px-3">
                          <div className="font-semibold text-slate-800">
                            {rider.vehicle_type === 'bike' ? 'বাইক' : 'সাইকেল'}
                            <span className="text-[11px] font-mono text-slate-500 ml-1 tabular-nums">
                              (৳{rider.per_delivery_fee || 35}/ডেলিভারি)
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {riderCityObj
                              ? lang === 'bn'
                                ? riderCityObj.name_bn
                                : riderCityObj.name
                              : (cities[0]?.name_bn || 'সদর জোন')}
                            {rider.vehicle_number ? ` · ${rider.vehicle_number}` : ''}
                          </div>
                        </td>

                        {/* Online / Offline Status Pill + Toggle Switch (Screen 7 Style) */}
                        <td className="py-3 px-3 text-center">
                          <div className="inline-flex items-center gap-2">
                            <span
                              className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold whitespace-nowrap ${
                                rider.status === 'online'
                                  ? 'bg-emerald-50 text-emerald-700'
                                  : rider.status === 'busy'
                                  ? 'bg-amber-50 text-amber-700'
                                  : 'bg-rose-50 text-rose-600'
                              }`}
                            >
                              {rider.status === 'online'
                                ? 'Online'
                                : rider.status === 'busy'
                                ? 'Busy'
                                : 'Offline'}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleToggleStatus(rider)}
                              aria-label="Toggle Rider Duty Status"
                              className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ${
                                rider.status === 'online' ? 'bg-emerald-500' : 'bg-slate-200'
                              }`}
                            >
                              <span
                                className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition duration-200 ${
                                  rider.status === 'online' ? 'translate-x-4' : 'translate-x-0'
                                }`}
                              />
                            </button>
                          </div>
                        </td>

                        {/* Deliveries */}
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                          <span className="font-bold text-slate-900">
                            {rider.total_deliveries} টি
                          </span>
                          {activeRiderOrders.length > 0 && (
                            <span className="block text-[10px] text-[#FF6B1A] font-sans font-bold">
                              চলমান: {activeRiderOrders.length} টি
                            </span>
                          )}
                        </td>

                        {/* Bike Distance */}
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                          <span className="font-bold text-blue-700">
                            {(rider.today_distance_km || 0).toFixed(1)} কিমি
                          </span>
                          <span className="block text-[10px] text-slate-400">
                            মোট: {(rider.total_distance_km || 0).toFixed(1)} কিমি
                          </span>
                        </td>

                        {/* Total Earnings */}
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                          <span className="font-bold text-emerald-700">
                            {formatPrice(rider.total_earnings)}
                          </span>
                          <span className="block text-[10px] text-slate-400">
                            পরিশোধিত: {formatPrice(rider.paid_earnings || 0)}
                          </span>
                        </td>

                        {/* Due Payout */}
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                          <span className="font-extrabold text-slate-900">
                            {formatPrice(dueAmount)}
                          </span>
                          <div>
                            <button
                              type="button"
                              onClick={() => {
                                setPayingRider(rider);
                                setPayoutAmount(dueAmount > 0 ? String(dueAmount) : '');
                                setPayoutMethod('cash');
                                setPayoutNote('');
                              }}
                              className="text-[10px] font-bold text-[#FF6B1A] hover:underline cursor-pointer"
                            >
                              + পে-আউট দিন
                            </button>
                          </div>
                        </td>

                        {/* COD in Hand */}
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                          <span className="font-bold text-amber-800">
                            {formatPrice(rider.cod_collected)}
                          </span>
                          {rider.cod_collected > 0 && (
                            <div>
                              <button
                                type="button"
                                onClick={() => handleSettleCod(rider)}
                                className="text-[10px] font-bold text-emerald-700 hover:underline cursor-pointer"
                              >
                                জমা নিন
                              </button>
                            </div>
                          )}
                        </td>

                        {/* Actions */}
                        <td className="py-2.5 px-4 text-right">
                          <div className="flex items-center justify-end gap-1">
                            <button
                              type="button"
                              onClick={() => setSelectedRiderHistory(rider)}
                              className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold cursor-pointer whitespace-nowrap"
                              title="ডেলিভারি ও পে-আউট হিস্ট্রি"
                            >
                              হিস্ট্রি ({riderOrders.length})
                            </button>
                            <a
                              href={`tel:${rider.phone}`}
                              className="p-1.5 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                              title="কল করুন"
                            >
                              <Phone className="w-3.5 h-3.5" />
                            </a>
                            <button
                              type="button"
                              onClick={() => handleOpenEdit(rider)}
                              className="p-1.5 rounded-lg bg-slate-100 text-slate-700 hover:bg-slate-200 cursor-pointer"
                              title="রাইডার এডিট করুন"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDelete(rider)}
                              className="p-1.5 rounded-lg bg-red-50 text-red-600 hover:bg-red-100 cursor-pointer"
                              title="ডিলিট করুন"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td colSpan={8} className="py-10 text-center text-slate-400 text-xs">
                      কোনো রাইডার পাওয়া যায়নি।
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        /* VIEW MODE 2: SLEEK 3-COLUMN COMPACT GRID */
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {filteredRiders.map((rider) => {
            const riderOrders = orders.filter((o) => o.assigned_rider_id === rider.id);
            const dueAmount = Math.max(
              0,
              (rider.total_earnings || 0) - (rider.paid_earnings || 0)
            );

            return (
              <div
                key={rider.id}
                className="bg-white rounded-xl border border-slate-200/90 p-3.5 flex flex-col justify-between gap-3 hover:border-slate-300 transition-colors"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-orange-50 border border-orange-100 flex items-center justify-center overflow-hidden shrink-0 text-[#FF6B1A]">
                      {rider.image_url ? (
                        <img
                          src={rider.image_url}
                          alt={rider.name}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <Bike className="w-5 h-5" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <h3 className="text-sm font-extrabold text-slate-900 truncate">
                          {rider.name_bn || rider.name}
                        </h3>
                        <button
                          type="button"
                          onClick={() => handleToggleVerified(rider)}
                          className={`cursor-pointer ${
                            rider.is_verified ? 'text-emerald-600' : 'text-amber-500'
                          }`}
                        >
                          {rider.is_verified ? (
                            <ShieldCheck className="w-3.5 h-3.5" />
                          ) : (
                            <ShieldAlert className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                      <p className="text-[11px] font-mono text-slate-500 truncate">
                        {rider.phone} · {rider.vehicle_type === 'bike' ? 'বাইক' : 'সাইকেল'}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleToggleStatus(rider)}
                    className={`px-2 py-0.5 rounded-md text-[10px] font-bold cursor-pointer shrink-0 ${
                      rider.status === 'online'
                        ? 'bg-emerald-600 text-white'
                        : 'bg-slate-200 text-slate-700'
                    }`}
                  >
                    {rider.status === 'online' ? 'অনলাইন' : 'অফলাইন'}
                  </button>
                </div>

                {/* Compact single-row metrics with hairline divider */}
                <div className="grid grid-cols-5 gap-1 pt-2 border-t border-slate-100 text-[11px]">
                  <div>
                    <span className="text-slate-400 block text-[10px]">ডেলিভারি</span>
                    <span className="font-mono font-bold text-slate-900 tabular-nums">
                      {rider.total_deliveries} টি
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[10px]">দূরত্ব (KM)</span>
                    <span className="font-mono font-bold text-blue-700 tabular-nums">
                      {(rider.today_distance_km || 0).toFixed(1)} <span className="text-[9px]">কিমি</span>
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[10px]">মোট আয়</span>
                    <span className="font-mono font-bold text-emerald-700 tabular-nums">
                      {formatPrice(rider.total_earnings)}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[10px]">বকেয়া</span>
                    <span className="font-mono font-bold text-[#FF6B1A] tabular-nums">
                      {formatPrice(dueAmount)}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[10px]">হাতে COD</span>
                    <span className="font-mono font-bold text-amber-800 tabular-nums">
                      {formatPrice(rider.cod_collected)}
                    </span>
                  </div>
                </div>

                {/* Compact Footer Actions */}
                <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-1.5">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setPayingRider(rider);
                        setPayoutAmount(dueAmount > 0 ? String(dueAmount) : '');
                        setPayoutMethod('cash');
                        setPayoutNote('');
                      }}
                      className="px-2 py-1 rounded-lg bg-[#FF6B1A] hover:bg-[#E85B0D] text-white text-[10px] font-bold cursor-pointer"
                    >
                      পে-আউট দিন
                    </button>
                    {rider.cod_collected > 0 && (
                      <button
                        type="button"
                        onClick={() => handleSettleCod(rider)}
                        className="px-2 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[10px] font-bold cursor-pointer"
                      >
                        COD নিন
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setSelectedRiderHistory(rider)}
                      className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[10px] font-bold cursor-pointer"
                    >
                      হিস্ট্রি ({riderOrders.length})
                    </button>
                  </div>

                  <div className="flex items-center gap-1">
                    <a
                      href={`tel:${rider.phone}`}
                      className="p-1.5 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                    >
                      <Phone className="w-3 h-3" />
                    </a>
                    <button
                      type="button"
                      onClick={() => handleOpenEdit(rider)}
                      className="p-1.5 rounded-lg bg-slate-100 text-slate-700 hover:bg-slate-200 cursor-pointer"
                    >
                      <Edit2 className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(rider)}
                      className="p-1.5 rounded-lg bg-red-50 text-red-600 hover:bg-red-100 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add / Edit Rider Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 max-h-[90vh] overflow-y-auto space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-lg font-extrabold text-slate-900">
                {editingRider ? 'রাইডার তথ্য পরিবর্তন করুন' : 'নতুন রাইডার রেজিস্ট্রেশন'}
              </h3>
              <button
                onClick={() => setIsModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  শহর / এলাকা *
                </label>
                <select
                  value={locationId}
                  onChange={(e) => setLocationId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-slate-800 focus:bg-white focus:outline-hidden focus:border-[#FF6B1A]"
                >
                  {cities.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name_bn} ({c.name})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    রাইডারের নাম (বাংলা) *
                  </label>
                  <input
                    type="text"
                    required
                    value={nameBn}
                    onChange={(e) => {
                      setNameBn(e.target.value);
                      if (!name) setName(e.target.value);
                    }}
                    placeholder="যেমন: ইমরান হোসেন"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs focus:bg-white focus:outline-hidden focus:border-[#FF6B1A]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Name (English)
                  </label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Imran Hossain"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs focus:bg-white focus:outline-hidden focus:border-[#FF6B1A]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    মোবাইল নম্বর *
                  </label>
                  <input
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="01711223344"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-mono focus:bg-white focus:outline-hidden focus:border-[#FF6B1A]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    লগইন পাসওয়ার্ড
                  </label>
                  <input
                    type="text"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="123456"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-mono focus:bg-white focus:outline-hidden focus:border-[#FF6B1A]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    যানবাহনের ধরন
                  </label>
                  <select
                    value={vehicleType}
                    onChange={(e) => setVehicleType(e.target.value as 'bike' | 'cycle')}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-slate-800"
                  >
                    <option value="bike">বাইক (Bike)</option>
                    <option value="cycle">সাইকেল (Cycle)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    প্রতি ডেলিভারি রেট (৳)
                  </label>
                  <input
                    type="number"
                    value={perDeliveryFee}
                    onChange={(e) => setPerDeliveryFee(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-mono"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    স্ট্যাটাস
                  </label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as 'online' | 'offline' | 'busy')}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-slate-800"
                  >
                    <option value="online">অনলাইন</option>
                    <option value="offline">অফলাইন</option>
                    <option value="busy">ব্যস্ত</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    NID / জন্ম নিবন্ধন নম্বর
                  </label>
                  <input
                    type="text"
                    value={nidNumber}
                    onChange={(e) => setNidNumber(e.target.value)}
                    placeholder="NID Number"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    বাইক/সাইকেল নম্বর
                  </label>
                  <input
                    type="text"
                    value={vehicleNumber}
                    onChange={(e) => setVehicleNumber(e.target.value)}
                    placeholder="Pirojpur-Ha-11-..."
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs"
                  />
                </div>
              </div>

              <DirectImageUpload
                value={imageUrl}
                onChange={setImageUrl}
                label="রাইডারের ছবি আপলোড করুন (ঐচ্ছিক)"
              />

              <label className="flex items-center gap-2 cursor-pointer text-xs font-bold text-slate-700">
                <input
                  type="checkbox"
                  checked={isVerified}
                  onChange={(e) => setIsVerified(e.target.checked)}
                  className="w-4 h-4 text-[#FF6B1A] rounded"
                />
                <span>ভেরিফাইড ও অনুমোদিত</span>
              </label>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 cursor-pointer"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-[#FF6B1A] hover:bg-[#E85B0D] text-white text-xs font-bold cursor-pointer"
                >
                  সেভ করুন
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Rider Delivery & Payout History Modal */}
      {selectedRiderHistory && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-xl w-full p-6 shadow-2xl border border-slate-200 max-h-[85vh] overflow-y-auto space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-lg font-extrabold text-slate-900">
                  {selectedRiderHistory.name_bn} — ডেলিভারি ও পে-আউট হিস্ট্রি
                </h3>
                <p className="text-xs text-slate-500">
                  মোট আয়: {formatPrice(selectedRiderHistory.total_earnings)} • পরিশোধিত পে-আউট:{' '}
                  {formatPrice(selectedRiderHistory.paid_earnings || 0)} • বকেয়া:{' '}
                  {formatPrice(
                    Math.max(
                      0,
                      (selectedRiderHistory.total_earnings || 0) -
                        (selectedRiderHistory.paid_earnings || 0)
                    )
                  )}
                </p>
              </div>
              <button
                onClick={() => setSelectedRiderHistory(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Payout & COD Ledger for this Rider */}
            {Store.getRiderPayouts(selectedRiderHistory.id).length > 0 && (
              <div className="space-y-2">
                <h4 className="text-xs font-extrabold text-slate-700">
                  পে-আউট ও COD সেটেলমেন্ট রেকর্ড:
                </h4>
                <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                  {Store.getRiderPayouts(selectedRiderHistory.id).map((rec) => (
                    <div
                      key={rec.id}
                      className="p-2.5 rounded-xl bg-emerald-50/60 border border-emerald-200 flex items-center justify-between text-xs"
                    >
                      <div>
                        <span className="font-bold text-slate-900">
                          {rec.payout_type === 'rider_payment'
                            ? 'রাইডার পে-আউট পরিশোধ'
                            : 'COD ক্যাশ জমা'}
                        </span>
                        <span className="block text-[10px] text-slate-500">
                          {new Date(rec.created_at).toLocaleString('bn-BD')} ·{' '}
                          {rec.payout_method.toUpperCase()} ({rec.reference_number})
                        </span>
                      </div>
                      <span className="font-mono font-extrabold text-emerald-800 tabular-nums">
                        {formatPrice(rec.amount)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-2.5">
              <h4 className="text-xs font-extrabold text-slate-700">অর্ডার ডেলিভারি রেকর্ড:</h4>
              {orders.filter((o) => o.assigned_rider_id === selectedRiderHistory.id).length > 0 ? (
                orders
                  .filter((o) => o.assigned_rider_id === selectedRiderHistory.id)
                  .map((ord) => (
                    <div
                      key={ord.id}
                      className="p-3 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-between text-xs"
                    >
                      <div>
                        <span className="font-mono font-bold text-[#FF6B1A]">
                          {ord.order_code || `#${ord.id.slice(-5).toUpperCase()}`}
                        </span>
                        <span className="mx-1.5">·</span>
                        <span className="font-bold text-slate-800">{ord.customer_name}</span>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          {ord.delivery_area} ({ord.delivery_address})
                        </p>
                      </div>
                      <div className="text-right font-mono tabular-nums">
                        <div className="font-bold text-slate-900">
                          COD: {formatPrice(ord.total_amount)}
                        </div>
                        <div className="text-[11px] text-emerald-700 font-bold">
                          রাইডার ফি: {formatPrice(ord.rider_payment || 35)}
                        </div>
                      </div>
                    </div>
                  ))
              ) : (
                <div className="py-10 text-center text-xs text-slate-400">
                  এই রাইডারের কোনো ডেলিভারি রেকর্ড এখনো নেই।
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Pay Rider Modal */}
      {payingRider && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-extrabold text-slate-900">
                  রাইডার পে-আউট পরিশোধ করুন
                </h3>
                <p className="text-xs text-slate-500">
                  {payingRider.name_bn || payingRider.name} ({payingRider.phone})
                </p>
              </div>
              <button
                onClick={() => setPayingRider(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                const amt = Math.round(Number(payoutAmount) || 0);
                if (amt <= 0) return;
                Store.recordRiderPayout({
                  rider_id: payingRider.id,
                  amount: amt,
                  payout_method: payoutMethod,
                  admin_note: payoutNote.trim() || 'রাইডার পে-আউট পরিশোধ',
                });
                setPayingRider(null);
              }}
              className="space-y-3.5"
            >
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  পে-আউট টাকার পরিমাণ (৳) *
                </label>
                <input
                  type="number"
                  required
                  min={1}
                  value={payoutAmount}
                  onChange={(e) => setPayoutAmount(e.target.value)}
                  placeholder="500"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono font-bold"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">পেমেন্ট মাধ্যম</label>
                <select
                  value={payoutMethod}
                  onChange={(e) => setPayoutMethod(e.target.value as any)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold"
                >
                  <option value="cash">Cash (নগদ ক্যাশ)</option>
                  <option value="bkash">bKash (বিকাশ)</option>
                  <option value="nagad">Nagad (নগদ)</option>
                  <option value="rocket">Rocket (রকেট)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">নোট (ঐচ্ছিক)</label>
                <input
                  type="text"
                  value={payoutNote}
                  onChange={(e) => setPayoutNote(e.target.value)}
                  placeholder="যেমন: ডেলিভারি ফি বাবদ পরিশোধ"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                />
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setPayingRider(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 cursor-pointer"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-[#FF6B1A] hover:bg-[#E85B0D] text-white text-xs font-extrabold cursor-pointer"
                >
                  পে-আউট সেভ করুন
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* In-App Delete Rider Confirmation Modal */}
      {deleteConfirmRider && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-sm w-full p-5 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-red-50 border border-red-100 text-red-600 flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-extrabold text-slate-900">
                  রাইডার ডিলিট নিশ্চিত করুন
                </h3>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  আপনি কি নিশ্চিতভাবে{' '}
                  <span className="font-bold text-slate-900">
                    "{deleteConfirmRider.name_bn || deleteConfirmRider.name}"
                  </span>{' '}
                  রাইডারকে ডিলিট করতে চান?
                </p>
              </div>
            </div>

            <div className="pt-2 border-t border-slate-100 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteConfirmRider(null)}
                className="px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                বাতিল
              </button>
              <button
                type="button"
                onClick={confirmDeleteRider}
                className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>হ্যাঁ, ডিলিট করুন</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
