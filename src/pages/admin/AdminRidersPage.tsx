import {
  Bike,
  CheckCircle2,
  Clock,
  DollarSign,
  Edit2,
  Package,
  Phone,
  Plus,
  ShieldAlert,
  ShieldCheck,
  Star,
  Trash2,
  Truck,
  UserCheck,
  Wallet,
  X,
} from 'lucide-react';
import React, { useEffect, useState } from 'react';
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
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingRider, setEditingRider] = useState<Rider | null>(null);
  const [selectedRiderHistory, setSelectedRiderHistory] = useState<Rider | null>(null);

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

  const handleDelete = (rider: Rider) => {
    if (confirm(`Delete rider "${rider.name_bn || rider.name}"?`)) {
      Store.deleteRider(rider.id);
    }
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

  return (
    <div className="p-4 sm:p-8 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#202124]">
            {lang === 'bn' ? 'রাইডার ম্যানেজমেন্ট (Rider Management)' : 'Rider Management'}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            রাইডার রেজিস্ট্রেশন, ভেরিফিকেশন, অনলাইন স্ট্যাটাস, অর্ডার অ্যাসাইন ও আয়ের হিসাব
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <select
            value={filterLocationId}
            onChange={(e) => setFilterLocationId(e.target.value)}
            className="px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700 cursor-pointer focus:outline-hidden focus:border-[#FF6B1A]"
          >
            <option value="all">📍 সকল শহর / All Locations ({riders.length})</option>
            {cities.map((c) => (
              <option key={c.id} value={c.id}>
                📍 {lang === 'bn' ? c.name_bn : c.name}
              </option>
            ))}
          </select>

          <button
            onClick={handleOpenAdd}
            className="px-4 py-2.5 rounded-xl bg-[#FF6B1A] hover:bg-[#E85B0D] text-white text-xs sm:text-sm font-bold transition-all shadow-xs flex items-center gap-2 self-start sm:self-auto cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>+ নতুন রাইডার রেজিস্ট্রেশন</span>
          </button>
        </div>
      </div>

      {/* Top Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-2xs">
          <span className="text-xs font-bold text-slate-500">মোট রাইডার (Total Riders)</span>
          <div className="text-2xl font-extrabold text-slate-900 font-mono mt-1">
            {riders.length}
          </div>
          <span className="text-[11px] text-emerald-600 font-semibold">
            {onlineRidersCount} জন এখন Online
          </span>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-2xs">
          <span className="text-xs font-bold text-slate-500">অপেক্ষমান ডিসপ্যাচ অর্ডার</span>
          <div className="text-2xl font-extrabold text-[#FF6B1A] font-mono mt-1">
            {assignableOrders.length}
          </div>
          <span className="text-[11px] text-slate-500">রাইডার অ্যাসাইন করার অপেক্ষায়</span>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-2xs">
          <span className="text-xs font-bold text-slate-500">রাইডারদের মোট আয় (Earnings)</span>
          <div className="text-2xl font-extrabold text-emerald-600 font-mono mt-1">
            {formatPrice(totalRiderEarnings)}
          </div>
          <span className="text-[11px] text-slate-500">ডেলিভারি কমিশন বাবদ</span>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-2xs">
          <span className="text-xs font-bold text-slate-500">রাইডারদের কাছে জমা COD</span>
          <div className="text-2xl font-extrabold text-amber-600 font-mono mt-1">
            {formatPrice(totalCodInHand)}
          </div>
          <span className="text-[11px] text-slate-500">ক্যাশ অন ডেলিভারি কালেকশন</span>
        </div>
      </div>

      {/* Quick Order Assign Bar if unassigned orders exist */}
      {assignableOrders.length > 0 && (
        <div className="bg-orange-50/90 border border-orange-200 rounded-2xl p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs sm:text-sm font-extrabold text-slate-900 flex items-center gap-2">
              <Truck className="w-4 h-4 text-[#FF6B1A]" />
              <span>দ্রুত রাইডার অ্যাসাইন করুন ({assignableOrders.length}টি অর্ডার অপেক্ষমান)</span>
            </h3>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {assignableOrders.slice(0, 4).map((ord) => (
              <div
                key={ord.id}
                className="bg-white p-3.5 rounded-xl border border-orange-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-xs text-[#FF6B1A]">
                      {ord.order_code}
                    </span>
                    <span className="text-xs font-bold text-slate-800">{ord.customer_name}</span>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    📍 {ord.delivery_area} — মোট: {formatPrice(ord.total_amount)}
                  </p>
                </div>

                <select
                  defaultValue=""
                  onChange={(e) => {
                    if (e.target.value) {
                      Store.assignRiderToOrder(ord.id, e.target.value);
                    }
                  }}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 bg-slate-50 text-xs font-bold text-slate-800 focus:border-[#FF6B1A] focus:outline-hidden cursor-pointer"
                >
                  <option value="">+ Rider Assign করুন...</option>
                  {riders
                    .filter((r) => r.is_verified)
                    .map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name_bn} ({r.vehicle_type === 'bike' ? '🏍️ বাইক' : '🚲 সাইকেল'} •{' '}
                        {r.status.toUpperCase()})
                      </option>
                    ))}
                </select>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Riders List Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {riders
          .filter(
            (r) =>
              filterLocationId === 'all' ||
              (r.location_id || r.city_id || 'city-mathbaria') === filterLocationId
          )
          .map((rider) => {
          const riderLocId = rider.location_id || rider.city_id || 'city-mathbaria';
          const riderCityObj = cities.find((c) => c.id === riderLocId);
          const riderOrders = orders.filter((o) => o.assigned_rider_id === rider.id);
          const activeRiderOrders = riderOrders.filter(
            (o) => o.status !== 'delivered' && o.status !== 'cancelled'
          );

          return (
            <div
              key={rider.id}
              className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden flex flex-col justify-between"
            >
              <div className="p-5 space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3.5">
                    <div className="w-14 h-14 rounded-2xl bg-orange-50 border border-orange-100 flex items-center justify-center overflow-hidden shrink-0 text-[#FF6B1A] font-bold text-lg">
                      {rider.image_url ? (
                        <img
                          src={rider.image_url}
                          alt={rider.name}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <Bike className="w-7 h-7" />
                      )}
                    </div>

                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="text-base font-extrabold text-slate-900">
                          {rider.name_bn || rider.name}
                        </h3>
                        <button
                          type="button"
                          onClick={() => handleToggleVerified(rider)}
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold cursor-pointer ${
                            rider.is_verified
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : 'bg-amber-50 text-amber-700 border border-amber-200'
                          }`}
                          title="Click to toggle verification"
                        >
                          {rider.is_verified ? (
                            <>
                              <ShieldCheck className="w-3 h-3" />
                              <span>Verified</span>
                            </>
                          ) : (
                            <>
                              <ShieldAlert className="w-3 h-3" />
                              <span>Unverified</span>
                            </>
                          )}
                        </button>
                        <span className="inline-flex items-center px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200 text-[10px] font-bold">
                          📍 {riderCityObj ? (lang === 'bn' ? riderCityObj.name_bn : riderCityObj.name) : 'মঠবাড়িয়া'}
                        </span>
                      </div>

                      <div className="flex items-center gap-2 text-xs text-slate-500 mt-1 font-mono">
                        <Phone className="w-3 h-3 text-[#FF6B1A]" />
                        <span>{rider.phone}</span>
                        <span>·</span>
                        <span className="font-sans font-semibold text-slate-700">
                          {rider.vehicle_type === 'bike' ? '🏍️ বাইকার (Bike)' : '🚲 সাইকেল (Cycle)'}
                        </span>
                      </div>

                      {rider.nid_number && (
                        <p className="text-[11px] text-slate-400 font-mono mt-0.5">
                          NID: {rider.nid_number}{' '}
                          {rider.vehicle_number ? `• ${rider.vehicle_number}` : ''}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Online / Offline Status Toggle */}
                  <button
                    type="button"
                    onClick={() => handleToggleStatus(rider)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-extrabold flex items-center gap-1.5 transition-all cursor-pointer ${
                      rider.status === 'online'
                        ? 'bg-emerald-600 text-white shadow-xs'
                        : rider.status === 'busy'
                        ? 'bg-amber-500 text-white'
                        : 'bg-slate-200 text-slate-700'
                    }`}
                  >
                    <span
                      className={`w-2 h-2 rounded-full ${
                        rider.status === 'online' ? 'bg-white animate-ping' : 'bg-current'
                      }`}
                    />
                    <span className="uppercase">{rider.status}</span>
                  </button>
                </div>

                {/* Rider Financial & Delivery Metrics */}
                <div className="grid grid-cols-3 gap-2.5 pt-2">
                  <div className="bg-slate-50 p-3 rounded-xl border border-slate-100">
                    <span className="text-[10px] font-bold text-slate-400 uppercase block">
                      মোট ডেলিভারি
                    </span>
                    <span className="text-base font-extrabold text-slate-900 font-mono">
                      {rider.total_deliveries} টি
                    </span>
                    <span className="text-[10px] text-slate-500 block mt-0.5">
                      চলমান: {activeRiderOrders.length} টি
                    </span>
                  </div>

                  <div className="bg-emerald-50/60 p-3 rounded-xl border border-emerald-100">
                    <span className="text-[10px] font-bold text-emerald-700 uppercase block">
                      রাইডার আয় (Earnings)
                    </span>
                    <span className="text-base font-extrabold text-emerald-800 font-mono">
                      {formatPrice(rider.total_earnings)}
                    </span>
                    <span className="text-[10px] text-emerald-600 block mt-0.5">
                      রেট: ৳{rider.per_delivery_fee}/ডেলিভারি
                    </span>
                  </div>

                  <div className="bg-amber-50/70 p-3 rounded-xl border border-amber-100">
                    <span className="text-[10px] font-bold text-amber-800 uppercase block">
                      হাতে জমা COD
                    </span>
                    <span className="text-base font-extrabold text-amber-900 font-mono">
                      {formatPrice(rider.cod_collected)}
                    </span>
                    {rider.cod_collected > 0 ? (
                      <button
                        type="button"
                        onClick={() => handleSettleCod(rider)}
                        className="mt-1 text-[10px] font-bold text-white bg-amber-600 hover:bg-amber-700 px-2 py-0.5 rounded cursor-pointer"
                      >
                        হিসাব বুঝে নিন
                      </button>
                    ) : (
                      <span className="text-[10px] text-slate-400 block mt-0.5">পরিশোধিত</span>
                    )}
                  </div>
                </div>
              </div>

              {/* Footer Actions */}
              <div className="px-5 py-3 bg-slate-50 border-t border-slate-100 flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setSelectedRiderHistory(rider)}
                  className="text-xs font-bold text-[#FF6B1A] hover:underline flex items-center gap-1 cursor-pointer"
                >
                  <Clock className="w-3.5 h-3.5" />
                  <span>ডেলিভারি হিস্ট্রি ({riderOrders.length})</span>
                </button>

                <div className="flex items-center gap-2">
                  <a
                    href={`tel:${rider.phone}`}
                    className="px-2.5 py-1.5 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100 text-xs font-bold flex items-center gap-1"
                  >
                    <Phone className="w-3.5 h-3.5" />
                    <span>কল</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => handleOpenEdit(rider)}
                    className="p-1.5 rounded-lg bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 cursor-pointer"
                    title="Edit Rider"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(rider)}
                    className="p-1.5 rounded-lg bg-red-50 text-red-600 hover:bg-red-100 cursor-pointer"
                    title="Delete Rider"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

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
                  শহর / লোকেশন পার্টিশন (`location_id`) *
                </label>
                <select
                  value={locationId}
                  onChange={(e) => setLocationId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-slate-800 focus:bg-white focus:outline-hidden focus:border-[#FF6B1A]"
                >
                  {cities.map((c) => (
                    <option key={c.id} value={c.id}>
                      📍 {c.name_bn} ({c.name}) — [{c.id}]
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
                    মোবাইল নম্বর (Phone) *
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
                    লগইন পাসওয়ার্ড (Password)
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
                    <option value="bike">🏍️ বাইক (Bike)</option>
                    <option value="cycle">🚲 সাইকেল (Cycle)</option>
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
                    স্ট্যাটাস (Status)
                  </label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as 'online' | 'offline' | 'busy')}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-slate-800"
                  >
                    <option value="online">🟢 Online</option>
                    <option value="offline">⚪ Offline</option>
                    <option value="busy">🟠 Busy</option>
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
                <span>রাইডার ভেরিফাইড (Verified & Approved for Dispatch)</span>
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

      {/* Rider Delivery History Modal */}
      {selectedRiderHistory && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-xl w-full p-6 shadow-2xl border border-slate-200 max-h-[85vh] overflow-y-auto space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-lg font-extrabold text-slate-900">
                  {selectedRiderHistory.name_bn} — ডেলিভারি হিস্ট্রি
                </h3>
                <p className="text-xs text-slate-500">
                  মোট সম্পন্ন ডেলিভারি: {selectedRiderHistory.total_deliveries} টি • মোট আয়:{' '}
                  {formatPrice(selectedRiderHistory.total_earnings)}
                </p>
              </div>
              <button
                onClick={() => setSelectedRiderHistory(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-2.5">
              {orders.filter((o) => o.assigned_rider_id === selectedRiderHistory.id).length > 0 ? (
                orders
                  .filter((o) => o.assigned_rider_id === selectedRiderHistory.id)
                  .map((ord) => (
                    <div
                      key={ord.id}
                      className="p-3.5 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-between text-xs"
                    >
                      <div>
                        <span className="font-mono font-bold text-[#FF6B1A]">{ord.order_code}</span>
                        <span className="mx-1.5">·</span>
                        <span className="font-bold text-slate-800">{ord.customer_name}</span>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          📍 {ord.delivery_area} ({ord.delivery_address})
                        </p>
                      </div>
                      <div className="text-right font-mono">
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
    </div>
  );
};
