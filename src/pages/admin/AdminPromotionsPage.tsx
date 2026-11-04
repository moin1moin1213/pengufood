import {
  Edit2,
  Image as ImageIcon,
  Megaphone,
  Percent,
  Plus,
  Tag,
  Trash2,
  Truck,
  X,
} from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { DirectImageUpload } from '../../components/admin/DirectImageUpload';
import { useLanguage } from '../../context/LanguageContext';
import { Store, subscribeToStore } from '../../services/store';
import { CampaignBanner, PromoCode } from '../../types';

export const AdminPromotionsPage: React.FC = () => {
  const { lang, formatPrice } = useLanguage();
  const [promotions, setPromotions] = useState<PromoCode[]>(() => Store.getPromotions());
  const [campaigns, setCampaigns] = useState<CampaignBanner[]>(() => Store.getCampaigns());

  // Promo Modal State
  const [isPromoModalOpen, setIsPromoModalOpen] = useState(false);
  const [editingPromo, setEditingPromo] = useState<PromoCode | null>(null);
  const [code, setCode] = useState('');
  const [title, setTitle] = useState('');
  const [titleBn, setTitleBn] = useState('');
  const [discountType, setDiscountType] = useState<'percentage' | 'fixed' | 'free_delivery'>(
    'percentage'
  );
  const [discountValue, setDiscountValue] = useState(20);
  const [minOrder, setMinOrder] = useState(200);
  const [promoActive, setPromoActive] = useState(true);

  // Campaign Banner Modal State
  const [isCampModalOpen, setIsCampModalOpen] = useState(false);
  const [editingCamp, setEditingCamp] = useState<CampaignBanner | null>(null);
  const [campTitle, setCampTitle] = useState('');
  const [campTitleBn, setCampTitleBn] = useState('');
  const [campSub, setCampSub] = useState('');
  const [campSubBn, setCampSubBn] = useState('');
  const [campPromoCode, setCampPromoCode] = useState('');
  const [campImage, setCampImage] = useState('');
  const [campActive, setCampActive] = useState(true);

  useEffect(() => {
    const refresh = () => {
      setPromotions(Store.getPromotions());
      setCampaigns(Store.getCampaigns());
    };
    refresh();
    const unsub = subscribeToStore(refresh);
    return () => unsub();
  }, []);

  // Promo Handlers
  const openAddPromo = () => {
    setEditingPromo(null);
    setCode('');
    setTitle('');
    setTitleBn('');
    setDiscountType('percentage');
    setDiscountValue(15);
    setMinOrder(200);
    setPromoActive(true);
    setIsPromoModalOpen(true);
  };

  const openEditPromo = (p: PromoCode) => {
    setEditingPromo(p);
    setCode(p.code);
    setTitle(p.title);
    setTitleBn(p.title_bn);
    setDiscountType(p.discount_type);
    setDiscountValue(p.discount_value);
    setMinOrder(p.min_order);
    setPromoActive(p.is_active);
    setIsPromoModalOpen(true);
  };

  const handleSavePromo = (e: React.FormEvent) => {
    e.preventDefault();
    const saved: PromoCode = {
      id: editingPromo ? editingPromo.id : `promo-${Date.now()}`,
      code: code.trim().toUpperCase(),
      title: title.trim() || titleBn.trim() || 'Special Discount',
      title_bn: titleBn.trim() || title.trim() || 'স্পেশাল ডিসকাউন্ট',
      discount_type: discountType,
      discount_value: Number(discountValue) || 0,
      min_order: Number(minOrder) || 0,
      is_active: promoActive,
      created_at: editingPromo ? editingPromo.created_at : new Date().toISOString(),
    };
    Store.savePromotion(saved);
    setIsPromoModalOpen(false);
  };

  // Campaign Handlers
  const openAddCampaign = () => {
    setEditingCamp(null);
    setCampTitle('');
    setCampTitleBn('');
    setCampSub('');
    setCampSubBn('');
    setCampPromoCode('MATHBARIA20');
    setCampImage('');
    setCampActive(true);
    setIsCampModalOpen(true);
  };

  const openEditCampaign = (c: CampaignBanner) => {
    setEditingCamp(c);
    setCampTitle(c.title);
    setCampTitleBn(c.title_bn);
    setCampSub(c.subtitle);
    setCampSubBn(c.subtitle_bn);
    setCampPromoCode(c.promo_code || '');
    setCampImage(c.image_url);
    setCampActive(c.is_active);
    setIsCampModalOpen(true);
  };

  const handleSaveCampaign = (e: React.FormEvent) => {
    e.preventDefault();
    const saved: CampaignBanner = {
      id: editingCamp ? editingCamp.id : `camp-${Date.now()}`,
      title: campTitle.trim() || campTitleBn.trim() || 'Special Campaign',
      title_bn: campTitleBn.trim() || campTitle.trim() || 'স্পেশাল অফার ক্যাম্পেইন',
      subtitle: campSub.trim() || campSubBn.trim(),
      subtitle_bn: campSubBn.trim() || campSub.trim(),
      promo_code: campPromoCode.trim().toUpperCase() || undefined,
      image_url:
        campImage.trim() ||
        'https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?w=800&auto=format&fit=crop&q=80',
      is_active: campActive,
      created_at: editingCamp ? editingCamp.created_at : new Date().toISOString(),
    };
    Store.saveCampaign(saved);
    setIsCampModalOpen(false);
  };

  return (
    <div className="p-4 sm:p-8 space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#202124]">
            {lang === 'bn'
              ? 'প্রমোশন ও অফার ম্যানেজমেন্ট (Promotions)'
              : 'Promotions, Coupons & Campaign Banners'}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            ডিসকাউন্ট, প্রোমো কোড, ফ্রি ডেলিভারি অফার এবং কাস্টমার সাইটের ক্যাম্পেইন ব্যানার নিয়ন্ত্রণ করুন
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={openAddPromo}
            className="px-4 py-2.5 rounded-xl bg-[#FF6B1A] hover:bg-[#E85B0D] text-white text-xs font-bold transition-all shadow-xs flex items-center gap-2 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>+ নতুন প্রোমো কোড</span>
          </button>
          <button
            onClick={openAddCampaign}
            className="px-4 py-2.5 rounded-xl bg-[#202124] hover:bg-slate-800 text-white text-xs font-bold transition-all shadow-xs flex items-center gap-2 cursor-pointer"
          >
            <ImageIcon className="w-4 h-4 text-[#FF6B1A]" />
            <span>+ ক্যাম্পেইন ব্যানার</span>
          </button>
        </div>
      </div>

      {/* Section 1: Promo Codes & Free Delivery Offers */}
      <div className="space-y-4">
        <h2 className="text-lg font-extrabold text-slate-900 flex items-center gap-2">
          <Tag className="w-5 h-5 text-[#FF6B1A]" />
          <span>প্রোমো কোড, ডিসকাউন্ট ও ফ্রি ডেলিভারি কুপন ({promotions.length})</span>
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {promotions.map((promo) => (
            <div
              key={promo.id}
              className={`bg-white p-5 rounded-2xl border shadow-2xs flex flex-col justify-between ${
                promo.is_active ? 'border-slate-200/90' : 'border-slate-200/50 opacity-60'
              }`}
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="px-3 py-1 rounded-lg bg-orange-50 border border-orange-200 text-[#FF6B1A] font-mono font-extrabold text-sm tracking-wider">
                    {promo.code}
                  </span>

                  <button
                    type="button"
                    onClick={() => Store.savePromotion({ ...promo, is_active: !promo.is_active })}
                    className={`px-2.5 py-0.5 rounded text-[11px] font-bold border cursor-pointer ${
                      promo.is_active
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'bg-red-50 text-red-600 border-red-200'
                    }`}
                  >
                    {promo.is_active ? 'Active' : 'Disabled'}
                  </button>
                </div>

                <div>
                  <h3 className="text-sm font-bold text-slate-900">{promo.title_bn}</h3>
                  <p className="text-xs text-slate-500">{promo.title}</p>
                </div>

                <div className="p-3 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-between text-xs">
                  <div>
                    <span className="text-slate-400 block text-[10px] uppercase font-bold">
                      ছাড়ের পরিমাণ
                    </span>
                    <span className="font-extrabold text-slate-900 font-mono text-sm">
                      {promo.discount_type === 'percentage'
                        ? `${promo.discount_value}% ছাড়`
                        : promo.discount_type === 'free_delivery'
                        ? '🚚 ফ্রি ডেলিভারি'
                        : `${formatPrice(promo.discount_value)} ছাড়`}
                    </span>
                  </div>
                  <div className="text-right">
                    <span className="text-slate-400 block text-[10px] uppercase font-bold">
                      ন্যূনতম অর্ডার
                    </span>
                    <span className="font-bold text-slate-700 font-mono">
                      {formatPrice(promo.min_order)}
                    </span>
                  </div>
                </div>
              </div>

              <div className="pt-4 mt-4 border-t border-slate-100 flex items-center justify-between">
                <span className="text-[11px] text-slate-400">Customer Checkout Coupon</span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => openEditPromo(promo)}
                    className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => Store.deletePromotion(promo.id)}
                    className="p-1.5 rounded-lg bg-red-50 hover:bg-red-100 text-red-600 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Section 2: Campaign Banners */}
      <div className="space-y-4">
        <h2 className="text-lg font-extrabold text-slate-900 flex items-center gap-2">
          <Megaphone className="w-5 h-5 text-[#FF6B1A]" />
          <span>ক্যাম্পেইন ব্যানার (Homepage Campaign Banners)</span>
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {campaigns.map((camp) => (
            <div
              key={camp.id}
              className={`bg-white rounded-2xl border overflow-hidden shadow-2xs flex flex-col justify-between ${
                camp.is_active ? 'border-slate-200/90' : 'border-slate-200/50 opacity-60'
              }`}
            >
              <div className="relative h-44 bg-slate-900 overflow-hidden">
                <img
                  src={camp.image_url}
                  alt={camp.title}
                  className="w-full h-full object-cover opacity-75"
                />
                <div className="absolute inset-0 bg-gradient-to-r from-black/80 via-black/45 to-transparent p-5 flex flex-col justify-between text-white">
                  <div className="flex items-center justify-between">
                    {camp.promo_code ? (
                      <span className="px-2.5 py-1 rounded bg-[#FF6B1A] text-white text-xs font-mono font-extrabold">
                        কুপন: {camp.promo_code}
                      </span>
                    ) : (
                      <span />
                    )}
                    <button
                      type="button"
                      onClick={() => Store.saveCampaign({ ...camp, is_active: !camp.is_active })}
                      className={`px-2.5 py-1 rounded text-xs font-bold cursor-pointer ${
                        camp.is_active ? 'bg-emerald-600 text-white' : 'bg-slate-700 text-slate-300'
                      }`}
                    >
                      {camp.is_active ? 'Active on Home' : 'Hidden'}
                    </button>
                  </div>

                  <div>
                    <h3 className="text-lg font-extrabold leading-snug">{camp.title_bn}</h3>
                    <p className="text-xs text-slate-200 mt-1 line-clamp-2">{camp.subtitle_bn}</p>
                  </div>
                </div>
              </div>

              <div className="p-4 flex items-center justify-between bg-white">
                <span className="text-xs text-slate-500 font-medium">{camp.title}</span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => openEditCampaign(camp)}
                    className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-700 flex items-center gap-1 cursor-pointer"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                    <span>এডিট</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => Store.deleteCampaign(camp.id)}
                    className="p-1.5 rounded-lg bg-red-50 hover:bg-red-100 text-red-600 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Add/Edit Promo Code Modal */}
      {isPromoModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-lg font-extrabold text-slate-900">
                {editingPromo ? 'প্রোমো কোড এডিট করুন' : 'নতুন প্রোমো কোড তৈরি করুন'}
              </h3>
              <button
                onClick={() => setIsPromoModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSavePromo} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  প্রোমো কোড (Promo Code) *
                </label>
                <input
                  type="text"
                  required
                  value={code}
                  onChange={(e) => setCode(e.target.value.toUpperCase())}
                  placeholder="যেমন: MATHBARIA20 বা FREEDEL"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-mono font-bold uppercase focus:bg-white focus:outline-hidden focus:border-[#FF6B1A]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  অফারের নাম (বাংলা) *
                </label>
                <input
                  type="text"
                  required
                  value={titleBn}
                  onChange={(e) => {
                    setTitleBn(e.target.value);
                    if (!title) setTitle(e.target.value);
                  }}
                  placeholder="যেমন: মঠবাড়িয়া স্পেশাল ২০% ডিসকাউন্ট"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs focus:bg-white focus:outline-hidden focus:border-[#FF6B1A]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    ছাড়ের ধরন
                  </label>
                  <select
                    value={discountType}
                    onChange={(e) =>
                      setDiscountType(
                        e.target.value as 'percentage' | 'fixed' | 'free_delivery'
                      )
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-slate-800"
                  >
                    <option value="percentage">% শতাংশ ছাড়</option>
                    <option value="fixed">৳ নির্দিষ্ট টাকা ছাড়</option>
                    <option value="free_delivery">🚚 ফ্রি ডেলিভারি</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    ছাড়ের মান ({discountType === 'percentage' ? '%' : '৳'})
                  </label>
                  <input
                    type="number"
                    disabled={discountType === 'free_delivery'}
                    value={discountValue}
                    onChange={(e) => setDiscountValue(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-mono"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Min Order (৳)
                  </label>
                  <input
                    type="number"
                    value={minOrder}
                    onChange={(e) => setMinOrder(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-mono"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 cursor-pointer text-xs font-bold text-slate-700">
                <input
                  type="checkbox"
                  checked={promoActive}
                  onChange={(e) => setPromoActive(e.target.checked)}
                  className="w-4 h-4 text-[#FF6B1A] rounded"
                />
                <span>কুপনটি সচল (Active for Customer Checkout)</span>
              </label>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setIsPromoModalOpen(false)}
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

      {/* Add/Edit Campaign Banner Modal */}
      {isCampModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 max-h-[90vh] overflow-y-auto space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-lg font-extrabold text-slate-900">
                {editingCamp ? 'ক্যাম্পেইন ব্যানার এডিট করুন' : 'নতুন ক্যাম্পেইন ব্যানার'}
              </h3>
              <button
                onClick={() => setIsCampModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveCampaign} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  ব্যানার হেডলাইন (বাংলা) *
                </label>
                <input
                  type="text"
                  required
                  value={campTitleBn}
                  onChange={(e) => {
                    setCampTitleBn(e.target.value);
                    if (!campTitle) setCampTitle(e.target.value);
                  }}
                  placeholder="এখনই অর্ডার করুন মঠবাড়িয়ায়! ২০% ছাড়"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  সাব-টাইটেল / বিবরণ (বাংলা)
                </label>
                <input
                  type="text"
                  value={campSubBn}
                  onChange={(e) => {
                    setCampSubBn(e.target.value);
                    if (!campSub) setCampSub(e.target.value);
                  }}
                  placeholder="২০০ টাকার বেশি অর্ডারে MATHBARIA20 কোড ব্যবহার করুন"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  যুক্ত প্রোমো কোড (ঐচ্ছিক)
                </label>
                <input
                  type="text"
                  value={campPromoCode}
                  onChange={(e) => setCampPromoCode(e.target.value.toUpperCase())}
                  placeholder="MATHBARIA20"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-mono uppercase"
                />
              </div>

              <DirectImageUpload
                value={campImage}
                onChange={setCampImage}
                label="ব্যানারের ছবি সরাসরি গ্যালারি থেকে আপলোড করুন *"
                required
              />

              <label className="flex items-center gap-2 cursor-pointer text-xs font-bold text-slate-700">
                <input
                  type="checkbox"
                  checked={campActive}
                  onChange={(e) => setCampActive(e.target.checked)}
                  className="w-4 h-4 text-[#FF6B1A] rounded"
                />
                <span>হোমপেজে প্রদর্শন করুন (Active Banner)</span>
              </label>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setIsCampModalOpen(false)}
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
