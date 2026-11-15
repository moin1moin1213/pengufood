import { Bike, Edit2, Info, MapPin, Plus, Search, Trash2, Truck, X } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import { DeliveryArea, Store, subscribeToStore } from '../../services/store';
import { DeliverySetting, ServiceCity } from '../../types';

export const AdminDeliveryPage: React.FC = () => {
  const { lang, t, formatPrice } = useLanguage();
  const [settings, setSettings] = useState<DeliverySetting[]>(() => Store.getDeliverySettings());
  const [cities, setCities] = useState<ServiceCity[]>(() => Store.getCities());
  const [areas, setAreas] = useState<DeliveryArea[]>(() => Store.getDeliveryAreas('all'));
  const [zoneSearch, setZoneSearch] = useState('');

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingTier, setEditingTier] = useState<DeliverySetting | null>(null);

  // New City Modal State
  const [isCityModalOpen, setIsCityModalOpen] = useState(false);
  const [cityNameBn, setCityNameBn] = useState('');
  const [cityNameEn, setCityNameEn] = useState('');
  const [districtBn, setDistrictBn] = useState('');
  const [districtEn, setDistrictEn] = useState('');

  // New Area Modal State
  const [isAreaModalOpen, setIsAreaModalOpen] = useState(false);
  const [editingArea, setEditingArea] = useState<DeliveryArea | null>(null);
  const [areaCityId, setAreaCityId] = useState('city-mathbaria');
  const [areaNameBn, setAreaNameBn] = useState('');
  const [areaNameEn, setAreaNameEn] = useState('');
  const [areaTierId, setAreaTierId] = useState('tier-1');
  const [areaTimeBn, setAreaTimeBn] = useState('২০-৩০ মিনিট');
  const [areaTimeEn, setAreaTimeEn] = useState('20-30 mins');
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => {
      setToastMsg((prev) => (prev === msg ? null : prev));
    }, 3000);
  };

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
  const [testAreaId, setTestAreaId] = useState(areas[0]?.id || 'area-sadar');
  const [testVehicle, setTestVehicle] = useState<'bike' | 'cycle'>('bike');

  useEffect(() => {
    const refresh = () => {
      setSettings(Store.getDeliverySettings());
      setCities(Store.getCities());
      setAreas(Store.getDeliveryAreas('all'));
    };
    refresh();
    const unsub = subscribeToStore(refresh);
    return () => unsub();
  }, []);

  const handleSaveCity = (e: React.FormEvent) => {
    e.preventDefault();
    if (!cityNameBn.trim() && !cityNameEn.trim()) return;
    const newCity: ServiceCity = {
      id: `city-${Date.now()}`,
      name: cityNameEn.trim() || cityNameBn.trim(),
      name_bn: cityNameBn.trim() || cityNameEn.trim(),
      district: districtEn.trim() || districtBn.trim() || undefined,
      district_bn: districtBn.trim() || districtEn.trim() || undefined,
      is_active: true,
    };
    Store.saveCity(newCity);
    // Also create a default Town Center area for this new city so customers immediately have an area
    Store.saveDeliveryArea({
      id: `area-${Date.now()}`,
      city_id: newCity.id,
      name: `${newCity.name} Sadar / Town Center`,
      name_bn: `${newCity.name_bn} সদর ও বাজার এলাকা`,
      tierId: settings[0]?.id || 'tier-1',
      estimatedTime: '20-30 mins',
      estimatedTimeBn: '২০-৩০ মিনিট',
    });
    setCityNameBn('');
    setCityNameEn('');
    setDistrictBn('');
    setDistrictEn('');
    setIsCityModalOpen(false);
    showToast('নতুন শহর ও সদর ডেলিভারি জোন যুক্ত করা হয়েছে');
  };

  const handleOpenAddArea = (defaultCityId?: string) => {
    setEditingArea(null);
    setAreaCityId(defaultCityId || cities[0]?.id || 'city-mathbaria');
    setAreaNameBn('');
    setAreaNameEn('');
    setAreaTierId(settings[0]?.id || 'tier-1');
    setAreaTimeBn('২০-৩০ মিনিট');
    setAreaTimeEn('20-30 mins');
    setIsAreaModalOpen(true);
  };

  const handleOpenEditArea = (area: DeliveryArea) => {
    setEditingArea(area);
    setAreaCityId(area.city_id || cities[0]?.id || 'city-mathbaria');
    setAreaNameBn(area.name_bn);
    setAreaNameEn(area.name);
    setAreaTierId(area.tierId);
    setAreaTimeBn(area.estimatedTimeBn || '২০-৩০ মিনিট');
    setAreaTimeEn(area.estimatedTime || '20-30 mins');
    setIsAreaModalOpen(true);
  };

  const handleSaveArea = (e: React.FormEvent) => {
    e.preventDefault();
    if (!areaNameBn.trim() && !areaNameEn.trim()) return;
    Store.saveDeliveryArea({
      id: editingArea ? editingArea.id : `area-${Date.now()}`,
      city_id: areaCityId,
      name: areaNameEn.trim() || areaNameBn.trim(),
      name_bn: areaNameBn.trim() || areaNameEn.trim(),
      tierId: areaTierId,
      estimatedTime: areaTimeEn.trim() || '25-35 mins',
      estimatedTimeBn: areaTimeBn.trim() || '২৫-৩৫ মিনিট',
    });
    setEditingArea(null);
    setAreaNameBn('');
    setAreaNameEn('');
    setIsAreaModalOpen(false);
    showToast(editingArea ? 'ডেলিভারি জোন আপডেট করা হয়েছে' : 'নতুন ডেলিভারি জোন যুক্ত করা হয়েছে');
  };

  const handleDeleteArea = (area: DeliveryArea) => {
    Store.deleteDeliveryArea(area.id);
    setAreas(Store.getDeliveryAreas('all'));
    showToast(`"${area.name_bn}" জোনটি ডিলিট করা হয়েছে`);
  };

  const handleDeleteCity = (city: ServiceCity) => {
    Store.deleteCity(city.id);
    setCities(Store.getCities());
    setAreas(Store.getDeliveryAreas('all'));
    showToast(`"${city.name_bn}" শহর ও সংশ্লিষ্ট জোন ডিলিট করা হয়েছে`);
  };

  const handleDeleteTier = (tier: DeliverySetting) => {
    Store.deleteDeliverySetting(tier.id);
    setSettings(Store.getDeliverySettings());
    showToast(`"${tier.tier_name_bn}" চার্জ টিয়ার ডিলিট করা হয়েছে`);
  };

  const handleOpenAdd = () => {
    setEditingTier(null);
    setTierName('Extended Special Zone');
    setTierNameBn('বর্ধিত স্পেশাল ডেলিভারি জোন');
    setDistanceRange('8-12 km');
    setFee(140);
    setCycleFee(110);
    setBikeFee(140);
    setZoneType('special');
    setDesc('Outlying rural unions outside municipal town');
    setDescBn('পৌরসভার বাইরের দূরবর্তী ইউনিয়নসমূহ');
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
    showToast('ডেলিভারি চার্জ টিয়ার সেভ করা হয়েছে');
  };

  const handleToggleActive = (tier: DeliverySetting) => {
    Store.saveDeliverySetting({ ...tier, is_active: !tier.is_active });
  };

  const testArea = areas.find((a) => a.id === testAreaId) || areas[0];
  const testTier = settings.find((s) => s.id === testArea?.tierId);
  const calculatedTestFee = testTier
    ? testVehicle === 'cycle'
      ? testTier.cycle_fee ?? testTier.delivery_fee
      : testTier.bike_fee ?? testTier.delivery_fee
    : 40;

  const filteredAreas = areas.filter((ar) => {
    const q = zoneSearch.trim().toLowerCase();
    if (!q) return true;
    const city = cities.find((c) => c.id === ar.city_id);
    return (
      ar.name.toLowerCase().includes(q) ||
      ar.name_bn.toLowerCase().includes(q) ||
      (city?.name || '').toLowerCase().includes(q) ||
      (city?.name_bn || '').toLowerCase().includes(q)
    );
  });

  return (
    <div className="bg-[#F6F7FB] min-h-full p-4 sm:p-6 lg:p-8 space-y-5">
      {toastMsg && (
        <div className="fixed bottom-5 right-5 z-50 bg-[#1E2026] text-white px-4 py-3 rounded-xl shadow-lg border border-slate-700 text-xs sm:text-sm font-bold flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-[#FF6B1A]" />
          <span>{toastMsg}</span>
        </div>
      )}

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-[26px] font-extrabold text-[#1E2026] tracking-tight">
            {lang === 'bn'
              ? 'ডেলিভারি জোন ও চার্জ ম্যানেজমেন্ট'
              : 'Delivery Zones & Charges'}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            {lang === 'bn'
              ? 'শহর, উপজেলা, এলাকা ও ডেলিভারি চার্জ পরিচালনা করুন'
              : t('admin.delivery')}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setIsCityModalOpen(true)}
            className="px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-[#1E2026] text-xs font-bold transition-all shadow-2xs flex items-center gap-1.5 cursor-pointer"
          >
            <MapPin className="w-4 h-4 text-[#FF6B1A]" />
            <span>{lang === 'bn' ? '+ নতুন শহর' : '+ Add City'}</span>
          </button>

          <button
            onClick={handleOpenAdd}
            className="px-3.5 py-2.5 rounded-xl bg-[#1E2026] hover:bg-neutral-800 text-white text-xs font-bold transition-all shadow-2xs flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4 text-[#FF6B1A]" />
            <span>{lang === 'bn' ? '+ চার্জ টিয়ার' : '+ Add Tier'}</span>
          </button>

          <button
            onClick={() => handleOpenAddArea()}
            className="px-4 py-2.5 rounded-xl bg-[#FF6B1A] hover:bg-[#E85B0D] text-white text-xs font-bold transition-all shadow-2xs flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{lang === 'bn' ? '+ Add Zone' : '+ Add Zone'}</span>
          </button>
        </div>
      </div>

      {/* Screen 10 Searchable Zones & Charges Table Card */}
      <div className="bg-white rounded-2xl border border-slate-100 shadow-2xs overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={zoneSearch}
              onChange={(e) => setZoneSearch(e.target.value)}
              placeholder={lang === 'bn' ? 'ডেলিভারি এলাকা বা শহর খুঁজুন...' : 'Search zone...'}
              className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[#F6F7FB] border border-slate-200/80 text-xs sm:text-sm text-[#1E2026] placeholder:text-slate-400 focus:bg-white focus:outline-hidden focus:border-[#FF6B1A]"
            />
          </div>
          <span className="text-xs font-bold text-slate-500 font-mono tabular-nums">
            {filteredAreas.length} {lang === 'bn' ? 'টি ডেলিভারি জোন' : 'Zones'}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50/70 border-b border-slate-100 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                <th className="py-3 px-4 sm:px-5">Area</th>
                <th className="py-3 px-4">City</th>
                <th className="py-3 px-4">Charge</th>
                <th className="py-3 px-4">Est. Time</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 sm:px-5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs sm:text-sm">
              {filteredAreas.map((ar) => {
                const city = cities.find((c) => c.id === ar.city_id);
                const tier = settings.find((s) => s.id === ar.tierId);
                const isZoneActive = city?.is_active !== false && tier?.is_active !== false;
                const charge = tier?.bike_fee ?? tier?.delivery_fee ?? 40;
                return (
                  <tr key={ar.id} className="hover:bg-slate-50/60 transition-colors">
                    <td className="py-3.5 px-4 sm:px-5 font-bold text-[#1E2026]">
                      <div>{lang === 'bn' ? ar.name_bn : ar.name}</div>
                      <div className="text-[11px] font-medium text-slate-400">
                        {lang === 'bn' ? ar.name : ar.name_bn}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-slate-600 font-medium">
                      {city ? (lang === 'bn' ? city.name_bn : city.name) : 'Mathbaria'}
                    </td>
                    <td className="py-3.5 px-4 font-bold text-[#1E2026] font-mono tabular-nums">
                      {formatPrice(charge)}
                    </td>
                    <td className="py-3.5 px-4 text-slate-500 text-xs font-mono tabular-nums">
                      {lang === 'bn' ? ar.estimatedTimeBn : ar.estimatedTime}
                    </td>
                    <td className="py-3.5 px-4">
                      <span
                        className={`inline-flex items-center px-2.5 py-1 rounded-lg text-[11px] font-bold ${
                          isZoneActive
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-slate-100 text-slate-500'
                        }`}
                      >
                        {isZoneActive ? 'Active' : 'Paused'}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 sm:px-5 text-right">
                      <div className="inline-flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => handleOpenEditArea(ar)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-[#FF6B1A] hover:bg-orange-50 transition-colors cursor-pointer"
                          title="Edit Zone"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteArea(ar)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                          title="Delete Zone"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {filteredAreas.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-xs text-slate-400">
                    কোনো ডেলিভারি এলাকা পাওয়া যায়নি।
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Multi-City & Areas Management Section */}
      <div className="bg-white rounded-2xl border border-slate-100 p-5 sm:p-6 shadow-2xs space-y-5">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div>
            <h2 className="text-base sm:text-lg font-extrabold text-slate-900 flex items-center gap-2">
              <MapPin className="w-5 h-5 text-[#FF6B1A]" />
              <span>চালুকৃত শহর ও ডেলিভারি লোকেশনসমূহ ({cities.length}টি শহর)</span>
            </h2>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {cities.map((city) => {
            const cityAreas = areas.filter((a) => a.city_id === city.id);
            return (
              <div
                key={city.id}
                className={`rounded-xl border p-4 space-y-3 ${
                  city.is_active
                    ? 'border-slate-200 bg-slate-50/50'
                    : 'border-slate-200/60 bg-slate-100/50 opacity-60'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-[#FF6B1A] shrink-0" />
                      <span>{city.name_bn}</span>
                      <span className="text-xs font-normal text-slate-500">({city.name})</span>
                    </h3>
                    {(city.district_bn || city.district) && (
                      <span className="text-[11px] text-slate-500 block">
                        জেলা: {city.district_bn || city.district}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => Store.saveCity({ ...city, is_active: !city.is_active })}
                      className={`px-2 py-0.5 rounded text-[10px] font-bold border cursor-pointer ${
                        city.is_active
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : 'bg-slate-200 text-slate-600 border-slate-300'
                      }`}
                    >
                      {city.is_active ? 'Active' : 'Hidden'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteCity(city)}
                      className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                      title="Delete City"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5 pt-2 border-t border-slate-200/70">
                  <div className="flex items-center justify-between text-[11px] font-bold text-slate-600">
                    <span>ডেলিভারি এলাকা ({cityAreas.length}টি):</span>
                    <button
                      type="button"
                      onClick={() => handleOpenAddArea(city.id)}
                      className="text-[#FF6B1A] hover:underline cursor-pointer"
                    >
                      + এলাকা যোগ করুন
                    </button>
                  </div>
                  <div className="max-h-36 overflow-y-auto space-y-1 pr-1">
                    {cityAreas.map((ar) => (
                      <div
                        key={ar.id}
                        className="bg-white px-2.5 py-1.5 rounded-lg border border-slate-200/80 flex items-center justify-between text-xs"
                      >
                        <span className="font-semibold text-slate-800 truncate">{ar.name_bn}</span>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className="text-[10px] font-mono text-slate-400">
                            {ar.estimatedTimeBn}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleDeleteArea(ar)}
                            className="text-slate-400 hover:text-red-600 cursor-pointer"
                            title="Delete Zone"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            );
          })}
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
                    বাইকার চার্জ (Bike)
                  </span>
                  <span className="text-xl font-extrabold text-[#FF6B1A] font-mono">
                    {formatPrice(tier.bike_fee ?? tier.delivery_fee)}
                  </span>
                </div>

                <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-100">
                  <span className="text-[10px] font-bold text-slate-500 block">
                    সাইকেল চার্জ (Cycle)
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

            <div className="pt-4 mt-4 border-t border-slate-100 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => handleDeleteTier(tier)}
                className="p-2 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                title="Delete Tier"
              >
                <Trash2 className="w-4 h-4" />
              </button>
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
          <span>লাইভ ডেলিভারি চার্জ ক্যালকুলেটর (সাইকেল বনাম বাইক)</span>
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
              {areas.map((a) => (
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
                বাইক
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
                সাইকেল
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
                {testArea?.estimatedTimeBn || '২০-৩০ মিনিট'}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Add City Modal */}
      {isCityModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-lg font-bold text-slate-900">+ নতুন শহর বা উপজেলা যুক্ত করুন</h3>
              <button
                onClick={() => setIsCityModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveCity} className="space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  শহর / উপজেলার নাম (বাংলা) *
                </label>
                <input
                  type="text"
                  required
                  value={cityNameBn}
                  onChange={(e) => setCityNameBn(e.target.value)}
                  placeholder="যেমন: খুলনা সিটি / কলাপাড়া"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  City / Upazila Name (English) *
                </label>
                <input
                  type="text"
                  required
                  value={cityNameEn}
                  onChange={(e) => setCityNameEn(e.target.value)}
                  placeholder="e.g. Khulna City / Kalapara"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    জেলা (বাংলা)
                  </label>
                  <input
                    type="text"
                    value={districtBn}
                    onChange={(e) => setDistrictBn(e.target.value)}
                    placeholder="যেমন: পটুয়াখালী"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    District (English)
                  </label>
                  <input
                    type="text"
                    value={districtEn}
                    onChange={(e) => setDistrictEn(e.target.value)}
                    placeholder="e.g. Patuakhali"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs"
                  />
                </div>
              </div>
              <div className="pt-3 border-t border-slate-100 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsCityModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 cursor-pointer"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-[#FF6B1A] text-white text-xs font-bold cursor-pointer"
                >
                  শহর যোগ করুন
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Delivery Area Modal */}
      {isAreaModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-lg font-bold text-slate-900">
                {editingArea ? 'ডেলিভারি এলাকা এডিট করুন' : '+ নতুন ডেলিভারি এলাকা যোগ করুন'}
              </h3>
              <button
                onClick={() => {
                  setEditingArea(null);
                  setIsAreaModalOpen(false);
                }}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveArea} className="space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  শহর / উপজেলা নির্বাচন করুন *
                </label>
                <select
                  value={areaCityId}
                  onChange={(e) => setAreaCityId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold"
                >
                  {cities.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name_bn} ({c.name})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  এলাকার নাম (বাংলা) *
                </label>
                <input
                  type="text"
                  required
                  value={areaNameBn}
                  onChange={(e) => setAreaNameBn(e.target.value)}
                  placeholder="যেমন: সদর রোড ও কলেজ পাড়া"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Area Name (English) *
                </label>
                <input
                  type="text"
                  required
                  value={areaNameEn}
                  onChange={(e) => setAreaNameEn(e.target.value)}
                  placeholder="e.g. Sadar Road & College Para"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    ডেলিভারি চার্জ টিয়ার
                  </label>
                  <select
                    value={areaTierId}
                    onChange={(e) => setAreaTierId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold"
                  >
                    {settings.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.tier_name_bn} (৳{s.delivery_fee})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    সম্ভাব্য সময় (বাংলা)
                  </label>
                  <input
                    type="text"
                    value={areaTimeBn}
                    onChange={(e) => setAreaTimeBn(e.target.value)}
                    placeholder="২০-৩০ মিনিট"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs"
                  />
                </div>
              </div>
              <div className="pt-3 border-t border-slate-100 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsAreaModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 cursor-pointer"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold cursor-pointer"
                >
                  এলাকা সেভ করুন
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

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
                    বাইকার চার্জ (৳) *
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
                    সাইকেল চার্জ (৳) *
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
