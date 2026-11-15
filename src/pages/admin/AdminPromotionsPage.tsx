import {
  Bell,
  CheckCircle2,
  Edit2,
  Eye,
  Image as ImageIcon,
  Link2,
  Megaphone,
  Play,
  Plus,
  Send,
  Sliders,
  Store as StoreIcon,
  Tag,
  Trash2,
  Utensils,
  X,
} from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { DirectImageUpload } from '../../components/admin/DirectImageUpload';
import { HeroBannerSlider } from '../../components/customer/HeroBannerSlider';
import { useLanguage } from '../../context/LanguageContext';
import { Store, subscribeToStore } from '../../services/store';
import {
  BannerLinkType,
  CampaignBanner,
  CustomNotification,
  Food,
  PromoCode,
  Restaurant,
  SiteSettings,
} from '../../types';
import {
  requestBrowserNotificationPermission,
  showBrowserNotification,
} from '../../utils/notifications';

const BUTTON_COLOR_PRESETS = [
  { label: 'অরেঞ্জ', color: '#FF6B1A' },
  { label: 'এমেরাল্ড গ্রিন', color: '#10B981' },
  { label: 'ক্রিমসন রেড', color: '#E11D48' },
  { label: 'রয়্যাল পার্পল', color: '#7C3AED' },
  { label: 'ডার্ক ব্ল্যাক', color: '#202124' },
];

export const AdminPromotionsPage: React.FC = () => {
  const { lang, formatPrice } = useLanguage();
  const [promotions, setPromotions] = useState<PromoCode[]>(() => Store.getPromotions());
  const [campaigns, setCampaigns] = useState<CampaignBanner[]>(() => Store.getCampaigns());
  const [foods, setFoods] = useState<Food[]>(() => Store.getFoods());
  const [restaurants, setRestaurants] = useState<Restaurant[]>(() => Store.getRestaurants());
  const [siteSettings, setSiteSettings] = useState<SiteSettings>(() => Store.getSiteSettings());
  const [customNotifications, setCustomNotifications] = useState<CustomNotification[]>(() =>
    Store.getCustomNotifications()
  );

  // Notification Broadcast Form State
  const [notifTitle, setNotifTitle] = useState('');
  const [notifMessage, setNotifMessage] = useState('');
  const [notifType, setNotifType] = useState<'offer' | 'announcement' | 'alert' | 'order_update'>(
    'offer'
  );
  const [notifTargetPhone, setNotifTargetPhone] = useState('');
  const [notifTargetRoute, setNotifTargetRoute] = useState('/');
  const [notifSentSuccess, setNotifSentSuccess] = useState(false);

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

  // Campaign Slide Banner Modal State
  const [isCampModalOpen, setIsCampModalOpen] = useState(false);
  const [editingCamp, setEditingCamp] = useState<CampaignBanner | null>(null);
  const [campTitle, setCampTitle] = useState('');
  const [campTitleBn, setCampTitleBn] = useState('');
  const [campSub, setCampSub] = useState('');
  const [campSubBn, setCampSubBn] = useState('');
  const [campPromoCode, setCampPromoCode] = useState('');
  const [campImage, setCampImage] = useState('');
  const [campActive, setCampActive] = useState(true);
  const [campLinkType, setCampLinkType] = useState<BannerLinkType>('menu');
  const [campTargetFoodId, setCampTargetFoodId] = useState('');
  const [campTargetRestId, setCampTargetRestId] = useState('');
  const [campTargetUrl, setCampTargetUrl] = useState('/menu');
  const [campShowButton, setCampShowButton] = useState(true);
  const [campBtnTextBn, setCampBtnTextBn] = useState('অর্ডার করুন');
  const [campBtnTextEn, setCampBtnTextEn] = useState('Order Now');
  const [campBtnColor, setCampBtnColor] = useState('#FF6B1A');

  useEffect(() => {
    const refresh = () => {
      setPromotions(Store.getPromotions());
      setCampaigns(Store.getCampaigns());
      setFoods(Store.getFoods());
      setRestaurants(Store.getRestaurants());
      setSiteSettings(Store.getSiteSettings());
      setCustomNotifications(Store.getCustomNotifications());
    };
    refresh();
    const unsub = subscribeToStore(refresh);
    return () => unsub();
  }, []);

  const handleUpdateSlideSettings = (
    mode: 'auto' | 'manual',
    intervalSec: number
  ) => {
    const updated: SiteSettings = {
      ...siteSettings,
      banner_slide_mode: mode,
      banner_slide_interval: intervalSec,
    };
    setSiteSettings(updated);
    Store.updateSiteSettings(updated);
  };

  const handleSendNotification = (e: React.FormEvent) => {
    e.preventDefault();
    if (!notifTitle.trim() || !notifMessage.trim()) return;

    Store.sendCustomNotification({
      title: notifTitle.trim(),
      title_bn: notifTitle.trim(),
      message: notifMessage.trim(),
      message_bn: notifMessage.trim(),
      type: notifType,
      target_phone: notifTargetPhone.trim() || undefined,
      target_route: notifTargetRoute || '/',
    });

    setNotifTitle('');
    setNotifMessage('');
    setNotifTargetPhone('');
    setCustomNotifications(Store.getCustomNotifications());
    setNotifSentSuccess(true);
    setTimeout(() => setNotifSentSuccess(false), 3000);
  };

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

  // Campaign Slide Banner Handlers
  const openAddCampaign = () => {
    setEditingCamp(null);
    setCampTitle('');
    setCampTitleBn('');
    setCampSub('');
    setCampSubBn('');
    setCampPromoCode('SPECIAL OFFER');
    setCampImage('');
    setCampActive(true);
    setCampLinkType('menu');
    setCampTargetFoodId(foods[0]?.id || '');
    setCampTargetRestId(restaurants[0]?.id || '');
    setCampTargetUrl('/menu');
    setCampShowButton(true);
    setCampBtnTextBn('অর্ডার করুন');
    setCampBtnTextEn('Order Now');
    setCampBtnColor('#FF6B1A');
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
    setCampLinkType(c.link_type || 'menu');
    setCampTargetFoodId(c.target_food_id || foods[0]?.id || '');
    setCampTargetRestId(c.target_restaurant_id || restaurants[0]?.id || '');
    setCampTargetUrl(c.target_url || '/menu');
    setCampShowButton(c.show_button !== false);
    setCampBtnTextBn(c.button_text_bn || 'অর্ডার করুন');
    setCampBtnTextEn(c.button_text || 'Order Now');
    setCampBtnColor(c.button_color || '#FF6B1A');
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
      promo_code: campPromoCode.trim() || undefined,
      image_url:
        campImage.trim() ||
        'https://images.unsplash.com/photo-1504674900247-0877df9cc836?w=1200&auto=format&fit=crop&q=80',
      is_active: campActive,
      link_type: campLinkType,
      target_food_id: campLinkType === 'food' ? campTargetFoodId : undefined,
      target_restaurant_id: campLinkType === 'restaurant' ? campTargetRestId : undefined,
      target_url: campLinkType === 'custom' ? campTargetUrl.trim() : undefined,
      show_button: campShowButton,
      button_text_bn: campBtnTextBn.trim() || 'অর্ডার করুন',
      button_text: campBtnTextEn.trim() || campBtnTextBn.trim() || 'Order Now',
      button_color: campBtnColor || '#FF6B1A',
      created_at: editingCamp ? editingCamp.created_at : new Date().toISOString(),
    };
    Store.saveCampaign(saved);
    setIsCampModalOpen(false);
  };

  // Live Preview Banner Object inside Modal
  const livePreviewBanner: CampaignBanner = {
    id: editingCamp?.id || 'preview-banner',
    title: campTitle.trim() || campTitleBn.trim() || 'আপনার ব্যানার হেডলাইন এখানে দেখা যাবে',
    title_bn: campTitleBn.trim() || campTitle.trim() || 'আপনার ব্যানার হেডলাইন এখানে দেখা যাবে',
    subtitle:
      campSub.trim() ||
      campSubBn.trim() ||
      'ব্যানারের সাব-টাইটেল বা অফারের বিস্তারিত বিবরণ এখানে লাইভ দেখা যাবে',
    subtitle_bn:
      campSubBn.trim() ||
      campSub.trim() ||
      'ব্যানারের সাব-টাইটেল বা অফারের বিস্তারিত বিবরণ এখানে লাইভ দেখা যাবে',
    promo_code: campPromoCode.trim() || undefined,
    image_url:
      campImage.trim() ||
      'https://images.unsplash.com/photo-1504674900247-0877df9cc836?w=1200&auto=format&fit=crop&q=80',
    is_active: true,
    link_type: campLinkType,
    target_food_id: campLinkType === 'food' ? campTargetFoodId : undefined,
    target_restaurant_id: campLinkType === 'restaurant' ? campTargetRestId : undefined,
    target_url: campLinkType === 'custom' ? campTargetUrl : undefined,
    show_button: campShowButton,
    button_text_bn: campBtnTextBn.trim() || 'অর্ডার করুন',
    button_text: campBtnTextEn.trim() || campBtnTextBn.trim() || 'Order Now',
    button_color: campBtnColor || '#FF6B1A',
    created_at: new Date().toISOString(),
  };

  return (
    <div className="bg-[#F6F7FB] min-h-full p-4 sm:p-6 lg:p-8 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-[26px] font-extrabold text-[#1E2026] tracking-tight">
            {lang === 'bn' ? 'প্রমোশন, ব্যানার ও নোটিফিকেশন' : 'Promotions & Banners'}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            {lang === 'bn'
              ? 'হোমপেজ স্লাইড ব্যানার, প্রোমো কুপন এবং কাস্টমার ব্রডকাস্ট ম্যানেজ করুন'
              : 'Manage homepage promo banners, discount codes, and push announcements'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={openAddCampaign}
            className="px-4 py-2.5 rounded-xl bg-[#FF6B1A] hover:bg-[#E85B0D] text-white text-xs font-bold transition-all shadow-2xs flex items-center gap-2 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{lang === 'bn' ? '+ Create Promo' : '+ Create Promo'}</span>
          </button>
          <button
            onClick={openAddPromo}
            className="px-4 py-2.5 rounded-xl bg-[#1E2026] hover:bg-slate-800 text-white text-xs font-bold transition-all shadow-2xs flex items-center gap-2 cursor-pointer"
          >
            <Tag className="w-4 h-4 text-[#FF6B1A]" />
            <span>{lang === 'bn' ? '+ প্রোমো কোড' : '+ Promo Code'}</span>
          </button>
        </div>
      </div>

      {/* Section 1: Homepage Top Slide Banner Studio & Live Preview */}
      <div className="bg-white p-5 sm:p-6 rounded-2xl border border-slate-100 shadow-2xs space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-100 pb-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-orange-100 text-[#FF6B1A] flex items-center justify-center shrink-0">
              <Megaphone className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-extrabold text-slate-900">
                হোমপেজ স্লাইড ব্যানার
              </h2>
            </div>
          </div>

          {/* Global Auto vs Manual Slide Mode Controls */}
          <div className="flex flex-wrap items-center gap-3 bg-slate-50 p-2.5 rounded-xl border border-slate-200/80">
            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700">
              <Sliders className="w-3.5 h-3.5 text-[#FF6B1A]" />
              <span>স্লাইড মোড:</span>
            </div>

            <div className="inline-flex p-0.5 rounded-lg bg-white border border-slate-200 text-xs font-bold">
              <button
                type="button"
                onClick={() =>
                  handleUpdateSlideSettings('auto', siteSettings.banner_slide_interval || 4)
                }
                className={`px-3 py-1.5 rounded-md flex items-center gap-1 transition-colors cursor-pointer ${
                  (siteSettings.banner_slide_mode || 'auto') === 'auto'
                    ? 'bg-[#FF6B1A] text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Play className="w-3 h-3" />
                <span>অটো স্লাইড</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  handleUpdateSlideSettings('manual', siteSettings.banner_slide_interval || 4)
                }
                className={`px-3 py-1.5 rounded-md transition-colors cursor-pointer ${
                  siteSettings.banner_slide_mode === 'manual'
                    ? 'bg-[#FF6B1A] text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <span>ম্যানুয়াল</span>
              </button>
            </div>

            {(siteSettings.banner_slide_mode || 'auto') === 'auto' && (
              <div className="flex items-center gap-1.5 text-xs">
                <span className="font-bold text-slate-600">সময়:</span>
                <select
                  value={siteSettings.banner_slide_interval || 4}
                  onChange={(e) =>
                    handleUpdateSlideSettings('auto', Number(e.target.value) || 4)
                  }
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white font-bold text-slate-800"
                >
                  <option value={3}>৩ সেকেন্ড</option>
                  <option value={4}>৪ সেকেন্ড</option>
                  <option value={5}>৫ সেকেন্ড</option>
                  <option value={7}>৭ সেকেন্ড</option>
                </select>
              </div>
            )}
          </div>
        </div>

        {/* Live Homepage Slider Preview inside Admin */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-extrabold uppercase tracking-wider text-[#FF6B1A] flex items-center gap-1.5">
              <Eye className="w-3.5 h-3.5" />
              <span>হোমপেজ স্লাইডার লাইভ প্রিভিউ (সক্রিয় ব্যানার: {campaigns.filter((c) => c.is_active).length}টি)</span>
            </span>
            <button
              type="button"
              onClick={openAddCampaign}
              className="text-xs font-extrabold text-[#FF6B1A] hover:underline flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>নতুন ব্যানার যোগ করুন</span>
            </button>
          </div>

          <HeroBannerSlider
            banners={campaigns.filter((c) => c.is_active)}
            slideMode={siteSettings.banner_slide_mode || 'auto'}
            slideIntervalSeconds={siteSettings.banner_slide_interval || 4}
            navigate={() => {}}
          />
        </div>

        {/* Screen 11 Horizontal Banner Cards List */}
        {campaigns.length > 0 ? (
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-5 pt-2">
            {campaigns.map((camp, index) => {
              const linkedFood =
                camp.link_type === 'food' && camp.target_food_id
                  ? Store.getFoodById(camp.target_food_id)
                  : undefined;
              const linkedRest =
                camp.link_type === 'restaurant' && camp.target_restaurant_id
                  ? Store.getRestaurantById(camp.target_restaurant_id)
                  : undefined;

              const targetSummary =
                camp.link_type === 'food' && linkedFood
                  ? `${linkedFood.name_bn} (${formatPrice(linkedFood.price)})`
                  : camp.link_type === 'restaurant' && linkedRest
                  ? linkedRest.name_bn
                  : camp.link_type === 'custom'
                  ? camp.target_url || '/menu'
                  : 'All Menu Items';

              return (
                <div
                  key={camp.id}
                  className={`bg-white rounded-2xl border p-4 shadow-2xs flex flex-col sm:flex-row gap-4 transition-all ${
                    camp.is_active ? 'border-slate-200/90' : 'border-slate-200/50 opacity-65'
                  }`}
                >
                  {/* Left Visual Banner Card */}
                  <div className="relative sm:w-3/5 h-44 rounded-xl bg-slate-900 overflow-hidden shrink-0">
                    <img
                      src={camp.image_url}
                      alt={camp.title_bn}
                      className="w-full h-full object-cover opacity-75"
                    />
                    <div className="absolute inset-0 bg-gradient-to-r from-black/85 via-black/55 to-transparent p-4 flex flex-col justify-between text-white">
                      <div className="flex items-center gap-1.5">
                        <span className="px-2 py-0.5 rounded bg-white/20 text-white text-[10px] font-bold font-mono">
                          #{index + 1}
                        </span>
                        {camp.promo_code && (
                          <span
                            style={{ backgroundColor: camp.button_color || '#FF6B1A' }}
                            className="px-2 py-0.5 rounded text-white text-[10px] font-extrabold uppercase tracking-wider"
                          >
                            {camp.promo_code}
                          </span>
                        )}
                      </div>

                      <div>
                        <h3 className="text-base font-extrabold leading-snug line-clamp-1">
                          {camp.title_bn}
                        </h3>
                        <p className="text-xs text-slate-200 mt-0.5 line-clamp-1">
                          {camp.subtitle_bn}
                        </p>
                        {camp.show_button !== false && (
                          <span
                            style={{ backgroundColor: camp.button_color || '#FF6B1A' }}
                            className="inline-block mt-2 px-3 py-1 rounded-lg text-white text-[11px] font-bold"
                          >
                            {camp.button_text_bn || 'অর্ডার করুন'} →
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Right Controls: Active Toggle Switch, Link Target Box & Edit/Delete */}
                  <div className="flex-1 flex flex-col justify-between gap-3 py-1">
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-bold text-[#1E2026]">
                          {camp.is_active ? 'Active' : 'Paused'}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            Store.saveCampaign({ ...camp, is_active: !camp.is_active })
                          }
                          aria-label={camp.is_active ? 'Disable banner' : 'Enable banner'}
                          className={`relative w-11 h-6 rounded-full transition-colors cursor-pointer ${
                            camp.is_active ? 'bg-emerald-500' : 'bg-slate-300'
                          }`}
                        >
                          <span
                            className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow-xs transition-transform ${
                              camp.is_active ? 'translate-x-5' : 'translate-x-0'
                            }`}
                          />
                        </button>
                      </div>

                      <div>
                        <span className="text-[11px] font-semibold text-slate-400 block mb-1">
                          Link Target
                        </span>
                        <div className="rounded-xl border border-slate-200 bg-[#F6F7FB] px-3 py-2 text-xs font-bold text-[#1E2026] flex items-center gap-1.5 truncate">
                          <Link2 className="w-3.5 h-3.5 text-[#FF6B1A] shrink-0" />
                          <span className="truncate">{targetSummary}</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                      <button
                        type="button"
                        onClick={() => openEditCampaign(camp)}
                        className="p-2 rounded-lg bg-slate-100 hover:bg-orange-50 text-slate-700 hover:text-[#FF6B1A] transition-colors cursor-pointer"
                        title="Edit Banner"
                      >
                        <Edit2 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          Store.deleteCampaign(camp.id);
                          setCampaigns(Store.getCampaigns());
                        }}
                        className="p-2 rounded-lg bg-red-50 hover:bg-red-100 text-red-600 transition-colors cursor-pointer"
                        title="Delete Banner"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="p-6 rounded-xl bg-slate-50 border border-dashed border-slate-300 text-center space-y-2">
            <p className="text-xs sm:text-sm font-bold text-slate-700">
              এখনো কোনো কাস্টম স্লাইড ব্যানার যোগ করা হয়নি (ডিফল্ট ব্যানার প্রদর্শিত হচ্ছে)
            </p>
            <button
              type="button"
              onClick={openAddCampaign}
              className="px-4 py-2 rounded-xl bg-[#FF6B1A] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>প্রথম স্লাইড ব্যানার তৈরি করুন</span>
            </button>
          </div>
        )}
      </div>

      {/* Section 2: Admin In-App Notification Broadcast Center */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200/90 shadow-2xs space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-orange-100 text-[#FF6B1A] flex items-center justify-center">
              <Bell className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-extrabold text-slate-900">
                কাস্টমারদের ইন-অ্যাপ নোটিফিকেশন পাঠান
              </h2>
            </div>
          </div>

          {notifSentSuccess && (
            <div className="px-3.5 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              <span>নোটিফিকেশন সফলভাবে পাঠানো হয়েছে!</span>
            </div>
          )}
        </div>

        <form onSubmit={handleSendNotification} className="grid grid-cols-1 md:grid-cols-12 gap-4">
          <div className="md:col-span-5 space-y-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                নোটিফিকেশন শিরোনাম *
              </label>
              <input
                type="text"
                required
                value={notifTitle}
                onChange={(e) => setNotifTitle(e.target.value)}
                placeholder="যেমন: আজ কাচ্চি বিরিয়ানিতে ৩০% বিশেষ ছাড়!"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs focus:bg-white focus:outline-hidden focus:border-[#FF6B1A]"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  নোটিফিকেশন ধরন
                </label>
                <select
                  value={notifType}
                  onChange={(e) =>
                    setNotifType(
                      e.target.value as 'offer' | 'announcement' | 'alert' | 'order_update'
                    )
                  }
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-slate-800"
                >
                  <option value="offer">স্পেশাল অফার</option>
                  <option value="announcement">ঘোষণা / আপডেট</option>
                  <option value="order_update">অর্ডার বার্তা</option>
                  <option value="alert">জরুরি অ্যালার্ট</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  ক্লিক করলে কোথায় যাবে?
                </label>
                <select
                  value={notifTargetRoute}
                  onChange={(e) => setNotifTargetRoute(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-slate-800"
                >
                  <option value="/">হোম পেজ</option>
                  <option value="/menu">সকল খাবার</option>
                  <option value="/orders">অর্ডার পেজ</option>
                  <option value="/cart">কার্ট</option>
                </select>
              </div>
            </div>
          </div>

          <div className="md:col-span-7 flex flex-col justify-between space-y-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                বিস্তারিত বার্তা *
              </label>
              <textarea
                rows={2}
                required
                value={notifMessage}
                onChange={(e) => setNotifMessage(e.target.value)}
                placeholder="আপনার অফার বা ঘোষণার বিস্তারিত লিখুন..."
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs focus:bg-white focus:outline-hidden focus:border-[#FF6B1A]"
              />
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-end justify-between gap-3">
              <div className="flex-1">
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  টার্গেট কাস্টমার নম্বর (খালি রাখলে সবার কাছে যাবে)
                </label>
                <input
                  type="tel"
                  value={notifTargetPhone}
                  onChange={(e) => setNotifTargetPhone(e.target.value)}
                  placeholder="সবার জন্য খালি রাখুন অথবা নির্দিষ্ট নম্বর দিন (01XXXXXXXXX)"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-mono focus:bg-white focus:outline-hidden focus:border-[#FF6B1A]"
                />
              </div>

              <button
                type="submit"
                className="px-5 py-2.5 rounded-xl bg-[#FF6B1A] hover:bg-[#E85B0D] text-white text-xs font-bold shadow-sm flex items-center justify-center gap-2 transition-all cursor-pointer shrink-0"
              >
                <Send className="w-4 h-4" />
                <span>নোটিফিকেশন পাঠান</span>
              </button>
            </div>
          </div>
        </form>

        {/* Sent Notifications History */}
        {customNotifications.length > 0 && (
          <div className="pt-4 border-t border-slate-100 space-y-2.5">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold text-slate-600 uppercase tracking-wider">
                পাঠানো নোটিফিকেশন তালিকা ({customNotifications.length})
              </h4>
              <button
                type="button"
                onClick={() => {
                  Store.clearAllCustomNotifications();
                  setCustomNotifications([]);
                }}
                className="text-[11px] font-bold text-red-600 hover:text-red-700 hover:bg-red-50 px-2.5 py-1 rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer border border-red-200/80"
                title="সকল পাঠানো নোটিফিকেশন মুছে ফেলুন"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>সব মুছুন</span>
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-h-60 overflow-y-auto pr-1">
              {customNotifications.map((item) => (
                <div
                  key={item.id}
                  className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 flex items-start justify-between gap-3 text-xs"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-slate-900 truncate">{item.title_bn}</span>
                      <span className="px-2 py-0.5 rounded-full bg-orange-100 text-[#FF6B1A] text-[10px] font-bold">
                        {item.target_phone ? item.target_phone : 'সকল কাস্টমার'}
                      </span>
                    </div>
                    <p className="text-slate-600 text-[11px] mt-0.5 line-clamp-2">
                      {item.message_bn}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      Store.deleteCustomNotification(item.id);
                      setCustomNotifications(Store.getCustomNotifications());
                    }}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer shrink-0"
                    title="Delete notification"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Section 3: Promo Codes & Free Delivery Offers */}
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
                        ? 'ফ্রি ডেলিভারি'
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
                <span className="text-[11px] text-slate-400">চেকআউট কুপন</span>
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
                    onClick={() => {
                      Store.deletePromotion(promo.id);
                      setPromotions(Store.getPromotions());
                    }}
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
                  প্রোমো কোড *
                </label>
                <input
                  type="text"
                  required
                  value={code}
                  onChange={(e) => setCode(e.target.value.toUpperCase())}
                  placeholder="যেমন: SPECIAL20 বা FREEDEL"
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
                  placeholder="যেমন: স্পেশাল ২০% ডিসকাউন্ট"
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
                    <option value="free_delivery">ফ্রি ডেলিভারি</option>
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
                <span>কুপনটি সচল রাখুন</span>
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

      {/* Add/Edit Slide Banner Modal with LIVE PREVIEW */}
      {isCampModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/65 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-5 sm:p-6 shadow-2xl border border-slate-200 max-h-[92vh] overflow-y-auto space-y-5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-lg font-extrabold text-slate-900">
                  {editingCamp ? 'স্লাইড ব্যানার এডিট' : 'নতুন স্লাইড ব্যানার'}
                </h3>
              </div>
              <button
                onClick={() => setIsCampModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* LIVE INTERACTIVE BANNER PREVIEW */}
            <div className="space-y-1.5 bg-slate-950/5 p-3 rounded-2xl border border-orange-200/80">
              <div className="flex items-center justify-between text-[11px] font-extrabold text-[#FF6B1A] uppercase tracking-wider px-1">
                <span className="flex items-center gap-1.5">
                  <Eye className="w-3.5 h-3.5" />
                  <span>লাইভ ব্যানার প্রিভিউ</span>
                </span>
                <span className="text-slate-500 font-semibold">
                  {campLinkType === 'food'
                    ? 'খাবারে লিংকড'
                    : campLinkType === 'restaurant'
                    ? 'রেস্তোরাঁয় লিংকড'
                    : campLinkType === 'custom'
                    ? 'কাস্টম লিংক'
                    : 'মেন্যু পেজ'}
                </span>
              </div>
              <HeroBannerSlider
                banners={[livePreviewBanner]}
                slideMode="manual"
                navigate={() => {}}
              />
            </div>

            <form onSubmit={handleSaveCampaign} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    ব্যানার হেডলাইন *
                  </label>
                  <input
                    type="text"
                    required
                    value={campTitleBn}
                    onChange={(e) => {
                      setCampTitleBn(e.target.value);
                      setCampTitle(e.target.value);
                    }}
                    placeholder="যেমন: কাচ্চি বিরিয়ানিতে আজ ২০% ছাড়!"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs focus:bg-white focus:outline-hidden focus:border-[#FF6B1A]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    উপরের ব্যাজ / প্রোমো কোড (ঐচ্ছিক)
                  </label>
                  <input
                    type="text"
                    value={campPromoCode}
                    onChange={(e) => setCampPromoCode(e.target.value)}
                    placeholder="যেমন: SPECIAL OFFER বা CODE: OFF20"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold focus:bg-white focus:outline-hidden focus:border-[#FF6B1A]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  সাব-টাইটেল / সংক্ষিপ্ত বিবরণ
                </label>
                <input
                  type="text"
                  value={campSubBn}
                  onChange={(e) => {
                    setCampSubBn(e.target.value);
                    setCampSub(e.target.value);
                  }}
                  placeholder="যেমন: গরম গরম খাবার দ্রুত ডেলিভারি পেতে এখনই অর্ডার করুন"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs focus:bg-white focus:outline-hidden focus:border-[#FF6B1A]"
                />
              </div>

              {/* Target Link Selection: Food Item, Restaurant, Menu, or Custom URL */}
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/90 space-y-3">
                <label className="block text-xs font-extrabold text-slate-800">
                  ব্যানারে ক্লিক করলে কোথায় নিয়ে যাবে?
                </label>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-bold">
                  <button
                    type="button"
                    onClick={() => {
                      setCampLinkType('food');
                      if (campBtnTextBn === 'অর্ডার করুন') setCampBtnTextBn('খাবারটি অর্ডার করুন');
                    }}
                    className={`p-2.5 rounded-xl border flex flex-col items-center gap-1 transition-all cursor-pointer ${
                      campLinkType === 'food'
                        ? 'border-[#FF6B1A] bg-orange-50 text-[#FF6B1A]'
                        : 'border-slate-200 bg-white text-slate-700'
                    }`}
                  >
                    <Utensils className="w-4 h-4" />
                    <span>নির্দিষ্ট খাবার</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setCampLinkType('restaurant');
                      if (campBtnTextBn === 'অর্ডার করুন' || campBtnTextBn === 'খাবারটি অর্ডার করুন') {
                        setCampBtnTextBn('রেস্তোরাঁয় যান');
                      }
                    }}
                    className={`p-2.5 rounded-xl border flex flex-col items-center gap-1 transition-all cursor-pointer ${
                      campLinkType === 'restaurant'
                        ? 'border-[#FF6B1A] bg-orange-50 text-[#FF6B1A]'
                        : 'border-slate-200 bg-white text-slate-700'
                    }`}
                  >
                    <StoreIcon className="w-4 h-4" />
                    <span>নির্দিষ্ট রেস্তোরাঁ</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setCampLinkType('menu');
                      setCampBtnTextBn('অর্ডার করুন');
                    }}
                    className={`p-2.5 rounded-xl border flex flex-col items-center gap-1 transition-all cursor-pointer ${
                      campLinkType === 'menu'
                        ? 'border-[#FF6B1A] bg-orange-50 text-[#FF6B1A]'
                        : 'border-slate-200 bg-white text-slate-700'
                    }`}
                  >
                    <ImageIcon className="w-4 h-4" />
                    <span>সকল খাবার মেন্যু</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setCampLinkType('custom')}
                    className={`p-2.5 rounded-xl border flex flex-col items-center gap-1 transition-all cursor-pointer ${
                      campLinkType === 'custom'
                        ? 'border-[#FF6B1A] bg-orange-50 text-[#FF6B1A]'
                        : 'border-slate-200 bg-white text-slate-700'
                    }`}
                  >
                    <Link2 className="w-4 h-4" />
                    <span>কাস্টম লিংক</span>
                  </button>
                </div>

                {campLinkType === 'food' && (
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      কোন খাবারটি লিংক করতে চান নির্বাচন করুন *
                    </label>
                    {foods.length > 0 ? (
                      <select
                        value={campTargetFoodId}
                        onChange={(e) => setCampTargetFoodId(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-800"
                      >
                        {foods.map((f) => {
                          const r = Store.getRestaurantById(f.restaurant_id);
                          return (
                            <option key={f.id} value={f.id}>
                              {f.name_bn} — {formatPrice(f.price)}
                              {r ? ` (${r.name_bn})` : ''}
                            </option>
                          );
                        })}
                      </select>
                    ) : (
                      <p className="text-xs text-red-600 font-semibold">
                        এখনো কোনো খাবার যোগ করা হয়নি। আগে খাবার যোগ করুন।
                      </p>
                    )}
                  </div>
                )}

                {campLinkType === 'restaurant' && (
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      কোন রেস্তোরাঁটি লিংক করতে চান নির্বাচন করুন *
                    </label>
                    {restaurants.length > 0 ? (
                      <select
                        value={campTargetRestId}
                        onChange={(e) => setCampTargetRestId(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-800"
                      >
                        {restaurants.map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.name_bn} ({r.name})
                          </option>
                        ))}
                      </select>
                    ) : (
                      <p className="text-xs text-red-600 font-semibold">
                        এখনো কোনো রেস্তোরাঁ যোগ করা হয়নি। আগে রেস্তোরাঁ যোগ করুন।
                      </p>
                    )}
                  </div>
                )}

                {campLinkType === 'custom' && (
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      কাস্টম পেজ পাথ বা ওয়েবসাইট লিংক (যেমন: /orders বা https://...)
                    </label>
                    <input
                      type="text"
                      value={campTargetUrl}
                      onChange={(e) => setCampTargetUrl(e.target.value)}
                      placeholder="/menu অথবা https://..."
                      className="w-full px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-xs font-mono"
                    />
                  </div>
                )}
              </div>

              {/* Clickable CTA Button Customizer */}
              <div className="p-4 rounded-xl bg-orange-50/50 border border-orange-200/80 space-y-3">
                <div className="flex items-center justify-between">
                  <label className="flex items-center gap-2 cursor-pointer text-xs font-extrabold text-slate-800">
                    <input
                      type="checkbox"
                      checked={campShowButton}
                      onChange={(e) => setCampShowButton(e.target.checked)}
                      className="w-4 h-4 text-[#FF6B1A] rounded"
                    />
                    <span>ব্যানারে বাটন দেখান</span>
                  </label>
                </div>

                {campShowButton && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        বাটনের লেখা
                      </label>
                      <input
                        type="text"
                        value={campBtnTextBn}
                        onChange={(e) => {
                          setCampBtnTextBn(e.target.value);
                          setCampBtnTextEn(e.target.value);
                        }}
                        placeholder="যেমন: অর্ডার করুন / রেস্তোরাঁ দেখুন"
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        বাটনের রঙ
                      </label>
                      <div className="flex items-center gap-2">
                        {BUTTON_COLOR_PRESETS.map((preset) => (
                          <button
                            key={preset.color}
                            type="button"
                            onClick={() => setCampBtnColor(preset.color)}
                            style={{ backgroundColor: preset.color }}
                            title={preset.label}
                            className={`w-7 h-7 rounded-full border-2 transition-transform cursor-pointer ${
                              campBtnColor === preset.color
                                ? 'border-slate-900 scale-110 shadow-sm'
                                : 'border-white opacity-80 hover:opacity-100'
                            }`}
                          />
                        ))}
                        <input
                          type="color"
                          value={campBtnColor}
                          onChange={(e) => setCampBtnColor(e.target.value)}
                          className="w-8 h-7 rounded cursor-pointer border border-slate-200 bg-white p-0.5"
                          title="Custom Color"
                        />
                      </div>
                    </div>
                  </div>
                )}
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
                <span>হোমপেজ স্লাইডারে দেখান</span>
              </label>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setIsCampModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 cursor-pointer"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  className="px-6 py-2.5 rounded-xl bg-[#FF6B1A] hover:bg-[#E85B0D] text-white text-xs font-bold shadow-sm cursor-pointer"
                >
                  ব্যানার সেভ করুন
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
