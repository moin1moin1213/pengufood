import { Bike, Edit2, Info, Plus, Truck, X } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import { MATHBARIA_DELIVERY_AREAS, Store, subscribeToStore } from '../../services/store';
import { DeliverySetting } from '../../types';

export const AdminDeliveryPage: React.FC = () => {
  const { lang, t, formatPrice } = useLanguage();
  const [settings, setSettings] = useState<DeliverySetting[]>(() => Store.getDeliverySettings());
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingTier, setEditingTier] = useState<DeliverySetting | null>(null);

  // Form Fields
  const [tierName, setTierName] = useState('');
  const [tierNameBn, setTierNameBn] = useState('');
  const [distanceRange, setDistanceRange] = useState('0-2 km');
  const [fee, setFee] = useState(40);
  const [cycleFee, setCycleFee] = useState(30);
  const [bikeFee, setBikeFee] = useState(40);
  const [zoneType, setZoneType] = useState<'regular' | 'special'>('regular');
  const [desc, setDesc] = useState('');
  const [descBn, setDescBn] = useState('');
  const [isActive, setIsActive] = useState(true);

  // Test Calculator State
  const [testAreaId, setTestAreaId] = useState(MATHBARIA_DELIVERY_AREAS[0].id);
  const [testVehicle, setTestVehicle] = useState<'bike' | 'cycle'>('bike');

  useEffect(() => {
    setSettings(Store.getDeliverySettings());
    const unsub = subscribeToStore(() => {
      setSettings(Store.getDeliverySettings());
    });
    return () => unsub();
  }, []);

  const handleOpenAdd = () => {
    setEditingTier(null);
    setTierName('Extended Special Zone');
    setTierNameBn('বর্ধিত স্পেশাল ডেলিভারি জোন');
    setDistanceRange('8-12 km');
    setFee(140);
    setCycleFee(110);
    setBikeFee(140);
    setZoneType('special');
    setDesc('Outlying rural unions outside Mathbaria municipal town');
    setDescBn('মঠবাড়িয়া পৌরসভার বাইরের দূরবর্তী ইউনিয়নসমূহ');
    setIsActive(true);
    setIsModalOpen(true);
  };

  const handleOpenEdit = (tier: DeliverySetting) => {
    setEditingTier(tier);
    setTierName(tier.tier_name);
    setTierNameBn(tier.tier_name_bn);
    setDistanceRange(tier.distance_range);
    setFee(tier.delivery_fee);
    setCycleFee(tier.cycle_fee ?? Math.max(20, tier.delivery_fee - 10));
    setBikeFee(tier.bike_fee ?? tier.delivery_fee);
    setZoneType(tier.zone_type || 'regular');
    setDesc(tier.description || '');
    setDescBn(tier.description_bn || '');
    setIsActive(tier.is_active);
    setIsModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const data: DeliverySetting = {
      id: editingTier ? editingTier.id : `tier-${Date.now()}`,
      tier_name: tierName.trim(),
      tier_name_bn: tierNameBn.trim(),
      distance_range: distanceRange.trim(),
      delivery_fee: Number(bikeFee) || Number(fee) || 0,
      cycle_fee: Number(cycleFee) || 0,
      bike_fee: Number(bikeFee) || Number(fee) || 0,
      zone_type: zoneType,
      is_active: isActive,
      description: desc.trim(),
      description_bn: descBn.trim(),
    };
    Store.saveDeliverySetting(data);
    setIsModalOpen(false);
  };

  const handleToggleActive = (tier: DeliverySetting) => {
    Store.saveDeliverySetting({ ...tier, is_active: !tier.is_active });
  };

  const testArea =
    MATHBARIA_DELIVERY_AREAS.find((a) => a.id === testAreaId) || MATHBARIA_DELIVERY_AREAS[0];
  const testTier = settings.find((s) => s.id === testArea.tierId);
  const calculatedTestFee = testTier
    ? testVehicle === 'cycle'
      ? testTier.cycle_fee ?? testTier.delivery_fee
      : testTier.bike_fee ?? testTier.delivery_fee
    : 40;

  return (
    <div className="p-4 sm:p-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#202124]">
            {lang === 'bn'
              ? 'ডেলিভারি জোন ও চার্জ ম্যানেজমেন্ট (Delivery Zones)'
              : t('admin.delivery')}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            দূরত্ব অনুযায়ী Regular ও Special Zone এবং সাইকেল ও বাইকারের আলাদা চার্জ নির্ধারণ করুন
          </p>
        </div>

        <button
          onClick={handleOpenAdd}
          className="px-4 py-2.5 rounded-xl bg-[#FF6B1A] hover:bg-[#E85B0D] text-white text-xs sm:text-sm font-bold transition-all shadow-xs flex items-center gap-2 self-start sm:self-auto cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>+ নতুন ডেলিভারি জোন</span>
        </button>
      </div>

      {/* Info Notice */}
      <div className="p-4 rounded-xl bg-orange-50/80 border border-orange-200 text-xs text-orange-950 flex items-start gap-3">
        <Info className="w-5 h-5 text-[#FF6B1A] shrink-0 mt-0.5" />
        <div className="space-y-1">
          <p className="font-bold">ডাইনামিক ডেলিভারি চার্জ কন্ট্রোল:</p>
          <p>
            এখান থেকে আপনি যেকোনো দূরত্বের জন্য Regular বা Special Zone এবং সাইকেল ও বাইকের আলাদা ডেলিভারি চার্জ পরিবর্তন করতে পারবেন। পরিবর্তন করার সাথে সাথে কাস্টমার কার্ট ও চেকআউটে নতুন চার্জ কার্যকর হবে।
          </p>
        </div>
      </div>

      {/* Tiers Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {settings.map((tier) => (
          <div
            key={tier.id}
            className={`bg-white rounded-2xl border p-6 flex flex-col justify-between shadow-2xs transition-all ${
              tier.is_active ? 'border-slate-200/90' : 'border-slate-200/50 opacity-60'
            }`}
          >
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <span className="px-2.5 py-1 rounded-lg text-xs font-mono font-bold bg-slate-100 text-slate-800">
                    {tier.distance_range}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                      tier.zone_type === 'special'
                        ? 'bg-purple-50 text-purple-700 border border-purple-200'
                        : 'bg-blue-50 text-blue-700 border border-blue-200'
                    }`}
                  >
                    {tier.zone_type === 'special' ? 'Special Zone' : 'Regular Zone'}
                  </span>
                </div>

                <button
                  onClick={() => handleToggleActive(tier)}
                  className={`px-2 py-0.5 rounded text-[11px] font-bold border transition-colors cursor-pointer ${
                    tier.is_active
                      ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                      : 'bg-red-50 text-red-700 border-red-200'
                  }`}
                >
                  {tier.is_active ? 'Active' : 'Disabled'}
                </button>
              </div>

              <div>
                <h3 className="text-base font-bold text-slate-900">{tier.tier_name_bn}</h3>
                <p className="text-xs font-medium text-slate-500 mt-0.5">{tier.tier_name}</p>
              </div>

              {/* Separate Cycle & Bike Charges */}
              <div className="grid grid-cols-2 gap-2.5 pt-1">
                <div className="p-3 rounded-xl bg-orange-50/70 border border-orange-100">
                  <span className="text-[10px] font-bold text-slate-500 block">
                    🏍️ বাইকার চার্জ (Bike)
                  </span>
                  <span className="text-xl font-extrabold text-[#FF6B1A] font-mono">
                    {formatPrice(tier.bike_fee ?? tier.delivery_fee)}
                  </span>
                </div>

                <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-100">
                  <span className="text-[10px] font-bold text-slate-500 block">
                    🚲 সাইকেল চার্জ (Cycle)
                  </span>
                  <span className="text-xl font-extrabold text-emerald-700 font-mono">
                    {formatPrice(tier.cycle_fee ?? Math.max(20, tier.delivery_fee - 10))}
                  </span>
                </div>
              </div>

              <p className="text-xs text-slate-500 leading-relaxed">
                {lang === 'bn' && tier.description_bn ? tier.description_bn : tier.description}
              </p>
            </div>

            <div className="pt-4 mt-4 border-t border-slate-100 flex items-center justify-between">
              <span className="text-[11px] text-slate-400 font-mono">{tier.id}</span>
              <button
                onClick={() => handleOpenEdit(tier)}
                className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-[#FF6B1A] hover:text-white text-xs font-semibold text-slate-700 transition-colors flex items-center gap-1.5 cursor-pointer"
              >
                <Edit2 className="w-3.5 h-3.5" />
                <span>চার্জ পরিবর্তন করুন</span>
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Live Calculator Simulation */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200/90 shadow-2xs space-y-4">
        <h3 className="text-sm font-bold text-slate-900 border-b border-slate-100 pb-2 flex items-center gap-2">
          <Truck className="w-4 h-4 text-[#FF6B1A]" />
          <span>লাইভ মঠবাড়িয়া ডেলিভারি চার্জ ক্যালকুলেটর (সাইকেল বনাম বাইক)</span>
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
          <div className="sm:col-span-5">
            <label className="block text-xs font-bold text-slate-700 mb-1">
              ডেলিভারি এলাকা নির্বাচন করুন:
            </label>
            <select
              value={testAreaId}
              onChange={(e) => setTestAreaId(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs sm:text-sm font-semibold text-slate-800"
            >
              {MATHBARIA_DELIVERY_AREAS.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name_bn} ({a.name})
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-3">
            <label className="block text-xs font-bold text-slate-700 mb-1">
              রাইডারের বাহন:
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setTestVehicle('bike')}
                className={`py-2 px-3 rounded-xl border text-xs font-bold cursor-pointer ${
                  testVehicle === 'bike'
                    ? 'border-[#FF6B1A] bg-orange-50 text-[#FF6B1A]'
                    : 'border-slate-200 bg-white text-slate-600'
                }`}
              >
                🏍️ বাইক
              </button>
              <button
                type="button"
                onClick={() => setTestVehicle('cycle')}
                className={`py-2 px-3 rounded-xl border text-xs font-bold cursor-pointer ${
                  testVehicle === 'cycle'
                    ? 'border-emerald-600 bg-emerald-50 text-emerald-700'
                    : 'border-slate-200 bg-white text-slate-600'
                }`}
              >
                🚲 সাইকেল
              </button>
            </div>
          </div>

          <div className="sm:col-span-4 bg-slate-50 p-4 rounded-xl border border-slate-100 flex items-center justify-between">
            <div>
              <span className="text-xs text-slate-500 block">প্রযোজ্য ডেলিভারি চার্জ:</span>
              <span className="text-xl font-extrabold text-[#FF6B1A] font-mono tabular-nums">
                {formatPrice(calculatedTestFee)}
              </span>
            </div>
            <div className="text-right text-xs text-slate-500">
              <span className="block font-medium">সম্ভাব্য সময়:</span>
              <span className="font-mono font-bold text-slate-800">
                {testArea.estimatedTimeBn}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 max-h-[90vh] overflow-y-auto space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-lg font-bold text-slate-900">
                {editingTier ? 'ডেলিভারি জোন ও চার্জ এডিট' : 'নতুন ডেলিভারি জোন তৈরি'}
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
                  জোনের নাম (বাংলা) *
                </label>
                <input
                  type="text"
                  required
                  value={tierNameBn}
                  onChange={(e) => {
                    setTierNameBn(e.target.value);
                    if (!tierName) setTierName(e.target.value);
                  }}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs focus:bg-white focus:outline-hidden focus:border-[#FF6B1A]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Zone Title (English)
                </label>
                <input
                  type="text"
                  value={tierName}
                  onChange={(e) => setTierName(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs focus:bg-white focus:outline-hidden focus:border-[#FF6B1A]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    দূরত্বের সীমা (Distance)
                  </label>
                  <input
                    type="text"
                    required
                    value={distanceRange}
                    onChange={(e) => setDistanceRange(e.target.value)}
                    placeholder="0-2 km"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    জোনের ধরন (Zone Type)
                  </label>
                  <select
                    value={zoneType}
                    onChange={(e) => setZoneType(e.target.value as 'regular' | 'special')}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-slate-800"
                  >
                    <option value="regular">Regular Zone</option>
                    <option value="special">Special Zone</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    🏍️ বাইকার চার্জ (৳) *
                  </label>
                  <input
                    type="number"
                    required
                    value={bikeFee}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      setBikeFee(val);
                      setFee(val);
                    }}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-mono font-bold text-[#FF6B1A]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    🚲 সাইকেল চার্জ (৳) *
                  </label>
                  <input
                    type="number"
                    required
                    value={cycleFee}
                    onChange={(e) => setCycleFee(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-mono font-bold text-emerald-700"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  বিবরণ (বাংলা)
                </label>
                <input
                  type="text"
                  value={descBn}
                  onChange={(e) => setDescBn(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs"
                />
              </div>

              <label className="flex items-center gap-2 cursor-pointer text-xs font-bold text-slate-700">
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="w-4 h-4 text-[#FF6B1A] rounded"
                />
                <span>Active Zone</span>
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
    </div>
  );
};
