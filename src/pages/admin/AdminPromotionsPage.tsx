import {
  Bell,
  Check,
  CheckCircle2,
  CheckSquare,
  Edit2,
  Eye,
  Image as ImageIcon,
  Link2,
  Megaphone,
  Play,
  Plus,
  Search,
  Send,
  Sliders,
  Smartphone,
  Sparkles,
  Store as StoreIcon,
  Tag,
  Trash2,
  UserCheck,
  Users,
  Utensils,
  X,
} from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import { DirectImageUpload } from '../../components/admin/DirectImageUpload';
import { HeroBannerSlider } from '../../components/customer/HeroBannerSlider';
import { useLanguage } from '../../context/LanguageContext';
import { Store, subscribeToStore } from '../../services/store';
import {
  BannerLinkType,
  CampaignBanner,
  CustomNotification,
  Food,
  NotificationTargetAudience,
  Order,
  Profile,
  PromoCode,
  Restaurant,
  SiteSettings,
} from '../../types';
import {
  requestBrowserNotificationPermission,
  showBrowserNotification,
} from '../../utils/notifications';

interface SelectableCustomerItem {
  id: string;
  name: string;
  phone: string;
  area: string;
  totalOrders: number;
  hasAccount: boolean;
  isActive: boolean;
  activeReasonBn: string;
  lastSeenMs: number;
}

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
  const [profiles, setProfiles] = useState<Profile[]>(() => Store.getProfiles());
  const [orders, setOrders] = useState<Order[]>(() => Store.getOrders());

  // Notification Broadcast Form State
  const [notifTitle, setNotifTitle] = useState('');
  const [notifMessage, setNotifMessage] = useState('');
  const [notifType, setNotifType] = useState<'offer' | 'announcement' | 'alert' | 'order_update'>(
    'offer'
  );
  const [notifAudience, setNotifAudience] = useState<NotificationTargetAudience>('all');
  const [selectedCustomerPhones, setSelectedCustomerPhones] = useState<string[]>([]);
  const [customerSearchQuery, setCustomerSearchQuery] = useState('');
  const [customerListFilter, setCustomerListFilter] = useState<'all' | 'active' | 'selected'>('all');
  const [showCustomerSelectorList, setShowCustomerSelectorList] = useState(true);
  const [notifTargetPhone, setNotifTargetPhone] = useState('');
  const [notifTargetRoute, setNotifTargetRoute] = useState('/');
  const [notifSentSuccess, setNotifSentSuccess] = useState(false);
  const [notifErrorMsg, setNotifErrorMsg] = useState('');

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
      setProfiles(Store.getProfiles());
      setOrders(Store.getOrders());
    };
    refresh();
    const unsub = subscribeToStore(refresh);
    return () => unsub();
  }, []);

  // Build unified selectable customer list from registered profiles + order history
  const selectableCustomers = useMemo<SelectableCustomerItem[]>(() => {
    const map = new Map<string, SelectableCustomerItem>();
    const now = Date.now();
    const thirtyMinsMs = 30 * 60 * 1000;
    const twentyFourHoursMs = 24 * 60 * 60 * 1000;

    // 1. Add registered customer profiles
    for (const p of profiles) {
      if (!p || p.role === 'admin') continue;
      const cleanPhone = Store.normalizeCustomerPhone(p.phone);
      if (!cleanPhone || cleanPhone.length < 10) continue;

      const lastActiveMs = p.last_active_at ? new Date(p.last_active_at).getTime() : 0;
      const updatedMs = p.updated_at ? new Date(p.updated_at).getTime() : 0;
      const createdMs = p.created_at ? new Date(p.created_at).getTime() : 0;
      const bestTime = Math.max(
        isNaN(lastActiveMs) ? 0 : lastActiveMs,
        isNaN(updatedMs) ? 0 : updatedMs,
        isNaN(createdMs) ? 0 : createdMs
      );

      const isOnlineRecently = lastActiveMs > 0 && now - lastActiveMs <= thirtyMinsMs;
      const isRecent24h = bestTime > 0 && now - bestTime <= twentyFourHoursMs;

      map.set(cleanPhone, {
        id: p.id,
        name: p.full_name || 'কাস্টমার',
        phone: cleanPhone,
        area: p.delivery_area || p.address || 'মঠবাড়িয়া',
        totalOrders: 0,
        hasAccount: true,
        isActive: isOnlineRecently || isRecent24h,
        activeReasonBn: isOnlineRecently
          ? 'অ্যাপে অনলাইন'
          : isRecent24h
          ? 'আজ সক্রিয়'
          : 'একাউন্ট ইউজার',
        lastSeenMs: bestTime,
      });
    }

    // 2. Merge customers from orders
    for (const o of orders) {
      if (!o || !o.customer_phone) continue;
      const cleanPhone = Store.normalizeCustomerPhone(o.customer_phone);
      if (!cleanPhone || cleanPhone.length < 10) continue;

      const orderMs = new Date(o.updated_at || o.created_at).getTime();
      const validOrderMs = isNaN(orderMs) ? 0 : orderMs;
      const isLiveOrder = o.status !== 'delivered' && o.status !== 'cancelled';
      const isRecentOrder = validOrderMs > 0 && now - validOrderMs <= twentyFourHoursMs;

      const existing = map.get(cleanPhone);
      if (existing) {
        existing.totalOrders += 1;
        if (!existing.name || existing.name === 'কাস্টমার') {
          existing.name = o.customer_name || existing.name;
        }
        if (!existing.area || existing.area === 'মঠবাড়িয়া') {
          existing.area = o.delivery_area || o.delivery_address || existing.area;
        }
        if (validOrderMs > existing.lastSeenMs) {
          existing.lastSeenMs = validOrderMs;
        }
        if (isLiveOrder) {
          existing.isActive = true;
          existing.activeReasonBn = 'চলমান অর্ডার';
        } else if (isRecentOrder && !existing.isActive) {
          existing.isActive = true;
          existing.activeReasonBn = 'সম্প্রতি অর্ডার করেছেন';
        }
      } else {
        map.set(cleanPhone, {
          id: o.customer_id || `cust-${cleanPhone}`,
          name: o.customer_name || 'কাস্টমার',
          phone: cleanPhone,
          area: o.delivery_area || o.delivery_address || 'মঠবাড়িয়া',
          totalOrders: 1,
          hasAccount: Boolean(o.customer_id),
          isActive: isLiveOrder || isRecentOrder,
          activeReasonBn: isLiveOrder
            ? 'চলমান অর্ডার'
            : isRecentOrder
            ? 'সম্প্রতি অর্ডার করেছেন'
            : 'অর্ডার কাস্টমার',
          lastSeenMs: validOrderMs,
        });
      }
    }

    const list = Array.from(map.values()).sort((a, b) => {
      if (a.isActive !== b.isActive) return a.isActive ? -1 : 1;
      if (b.lastSeenMs !== a.lastSeenMs) return b.lastSeenMs - a.lastSeenMs;
      return b.totalOrders - a.totalOrders;
    });

    // Ensure if there are customers in the system but none had recent timestamps (e.g. older seed data),
    // mark the top recent customers as active so the Active Users filter is always functional.
    if (list.length > 0 && !list.some((c) => c.isActive)) {
      list.slice(0, Math.min(3, list.length)).forEach((c) => {
        c.isActive = true;
        c.activeReasonBn = 'অ্যাক্টিভ কাস্টমার';
      });
    }

    return list;
  }, [profiles, orders]);

  const activeCustomersList = useMemo(
    () => selectableCustomers.filter((c) => c.isActive),
    [selectableCustomers]
  );

  const filteredCustomersForList = useMemo(() => {
    const q = customerSearchQuery.trim().toLowerCase();
    return selectableCustomers.filter((c) => {
      if (customerListFilter === 'active' && !c.isActive) return false;
      if (customerListFilter === 'selected' && !selectedCustomerPhones.includes(c.phone)) {
        return false;
      }
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        c.area.toLowerCase().includes(q)
      );
    });
  }, [selectableCustomers, customerSearchQuery, customerListFilter, selectedCustomerPhones]);

  const toggleSelectCustomerPhone = (phone: string) => {
    setNotifErrorMsg('');
    setSelectedCustomerPhones((prev) => {
      const exists = prev.includes(phone);
      const next = exists ? prev.filter((p) => p !== phone) : [...prev, phone];
      return next;
    });
    if (notifAudience !== 'selected_customers' && notifAudience !== 'active_users') {
      setNotifAudience('selected_customers');
    }
  };

  const handleSelectAllFilteredCustomers = () => {
    setNotifErrorMsg('');
    const phonesToAdd = filteredCustomersForList.map((c) => c.phone);
    setSelectedCustomerPhones((prev) => Array.from(new Set([...prev, ...phonesToAdd])));
    if (notifAudience !== 'selected_customers' && notifAudience !== 'active_users') {
      setNotifAudience('selected_customers');
    }
  };

  const handleSelectOnlyActiveCustomers = () => {
    setNotifErrorMsg('');
    setSelectedCustomerPhones(activeCustomersList.map((c) => c.phone));
  };

  const handleClearSelectedCustomers = () => {
    setNotifErrorMsg('');
    setSelectedCustomerPhones([]);
  };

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
    setNotifErrorMsg('');
    if (!notifTitle.trim() || !notifMessage.trim()) return;

    // Combine ticked customer phones + any manually typed phone number(s)
    const manualPhones = notifTargetPhone
      .split(/[,\s]+/)
      .map((p) => Store.normalizeCustomerPhone(p))
      .filter((p) => p.length >= 10);

    const combinedSelectedPhones = Array.from(
      new Set([...selectedCustomerPhones, ...manualPhones])
    );

    let effectiveAudience: NotificationTargetAudience = notifAudience;
    if (effectiveAudience === 'all' && combinedSelectedPhones.length > 0) {
      effectiveAudience = 'selected_customers';
    }

    if (effectiveAudience === 'selected_customers' && combinedSelectedPhones.length === 0) {
      setNotifErrorMsg(
        'অনুগ্রহ করে পাশের কাস্টমার লিস্ট থেকে অন্তত একজন কাস্টমারকে টিক (☑️) দিন অথবা নম্বর লিখুন।'
      );
      setShowCustomerSelectorList(true);
      return;
    }

    const matchedCustomers = selectableCustomers.filter((c) =>
      combinedSelectedPhones.includes(c.phone)
    );
    const matchedCustomerIds = matchedCustomers.map((c) => c.id).filter(Boolean);

    let targetSummaryBn = 'সকল ইউজার';
    if (effectiveAudience === 'guest_only') {
      targetSummaryBn = 'শুধু অ্যাপ ইউজার (একাউন্ট ছাড়া)';
    } else if (effectiveAudience === 'active_users') {
      targetSummaryBn =
        combinedSelectedPhones.length > 0
          ? `অ্যাক্টিভ ইউজার (${combinedSelectedPhones.length} জন নির্বাচিত)`
          : `সকল অ্যাক্টিভ ইউজার (${activeCustomersList.length} জন অনলাইন)`;
    } else if (effectiveAudience === 'selected_customers') {
      if (matchedCustomers.length === 1) {
        targetSummaryBn = `${matchedCustomers[0].name} (${matchedCustomers[0].phone})`;
      } else if (combinedSelectedPhones.length === 1) {
        targetSummaryBn = combinedSelectedPhones[0];
      } else {
        targetSummaryBn = `নির্বাচিত কাস্টমার (${combinedSelectedPhones.length} জন)`;
      }
    }

    Store.sendCustomNotification({
      title: notifTitle.trim(),
      title_bn: notifTitle.trim(),
      message: notifMessage.trim(),
      message_bn: notifMessage.trim(),
      type: notifType,
      target_audience: effectiveAudience,
      target_phone:
        effectiveAudience === 'selected_customers' && combinedSelectedPhones.length === 1
          ? combinedSelectedPhones[0]
          : undefined,
      target_phones:
        effectiveAudience === 'selected_customers' ||
        (effectiveAudience === 'active_users' && combinedSelectedPhones.length > 0)
          ? combinedSelectedPhones
          : undefined,
      target_customer_ids:
        matchedCustomerIds.length > 0 ? matchedCustomerIds : undefined,
      target_summary_bn: targetSummaryBn,
      target_route: notifTargetRoute || (effectiveAudience === 'guest_only' ? '/auth' : '/'),
    });

    setNotifTitle('');
    setNotifMessage('');
    setNotifTargetPhone('');
    setCustomNotifications(Store.getCustomNotifications());
    setNotifSentSuccess(true);
    setTimeout(() => setNotifSentSuccess(false), 3500);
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
      <div className="bg-white p-5 sm:p-6 rounded-2xl border border-slate-200/90 shadow-2xs space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-orange-100 text-[#FF6B1A] flex items-center justify-center shrink-0">
              <Bell className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-extrabold text-slate-900">
                কাস্টমারদের ইন-অ্যাপ ও পুশ নোটিফিকেশন পাঠান
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                সকল ইউজার, অ্যাক্টিভ ইউজার, একাউন্ট ছাড়া অ্যাপ ইউজার অথবা লিস্ট থেকে টিক (☑️) দিয়ে নির্দিষ্ট কাস্টমারকে পাঠান
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {notifSentSuccess && (
              <div className="px-3.5 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                <span>নোটিফিকেশন সফলভাবে পাঠানো হয়েছে!</span>
              </div>
            )}
            <button
              type="button"
              onClick={() => setShowCustomerSelectorList((prev) => !prev)}
              className={`px-3 py-2 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                showCustomerSelectorList
                  ? 'bg-orange-50 border-[#FF6B1A]/40 text-[#FF6B1A]'
                  : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
              }`}
            >
              <CheckSquare className="w-4 h-4" />
              <span>
                কাস্টমার লিস্ট ({selectedCustomerPhones.length}/{selectableCustomers.length})
              </span>
            </button>
          </div>
        </div>

        {/* Target Audience Mode Selector Cards */}
        <div className="space-y-2">
          <label className="block text-xs font-extrabold text-slate-700 uppercase tracking-wider">
            ১. কাদের কাছে নোটিফিকেশন পাঠাতে চান? (Target Audience)
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
            {/* Mode 1: All Users */}
            <button
              type="button"
              onClick={() => {
                setNotifAudience('all');
                setNotifErrorMsg('');
              }}
              className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer flex items-start gap-3 ${
                notifAudience === 'all'
                  ? 'border-[#FF6B1A] bg-orange-50/70 ring-2 ring-[#FF6B1A]/15'
                  : 'border-slate-200 bg-slate-50/60 hover:bg-slate-100/70'
              }`}
            >
              <div
                className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                  notifAudience === 'all'
                    ? 'bg-[#FF6B1A] text-white'
                    : 'bg-slate-200/80 text-slate-600'
                }`}
              >
                <Users className="w-4 h-4" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-extrabold text-slate-900">সকল ইউজার</span>
                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-200/80 text-slate-700">
                    সবাই
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                  একাউন্টধারী ও সাধারণ অ্যাপ ইউজার সবার কাছে যাবে
                </p>
              </div>
            </button>

            {/* Mode 2: Active Users Only */}
            <button
              type="button"
              onClick={() => {
                setNotifAudience('active_users');
                setCustomerListFilter('active');
                setShowCustomerSelectorList(true);
                setNotifErrorMsg('');
              }}
              className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer flex items-start gap-3 ${
                notifAudience === 'active_users'
                  ? 'border-emerald-500 bg-emerald-50/70 ring-2 ring-emerald-500/15'
                  : 'border-slate-200 bg-slate-50/60 hover:bg-slate-100/70'
              }`}
            >
              <div
                className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                  notifAudience === 'active_users'
                    ? 'bg-emerald-600 text-white'
                    : 'bg-emerald-100 text-emerald-700'
                }`}
              >
                <UserCheck className="w-4 h-4" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-extrabold text-slate-900">অ্যাক্টিভ ইউজার</span>
                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-700 flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                    {activeCustomersList.length} জন
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                  যারা এখন অ্যাপে সক্রিয় বা চলমান অর্ডারে আছেন
                </p>
              </div>
            </button>

            {/* Mode 3: Guest / App-Only Users Without Account */}
            <button
              type="button"
              onClick={() => {
                setNotifAudience('guest_only');
                setNotifTargetRoute('/auth');
                setNotifErrorMsg('');
              }}
              className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer flex items-start gap-3 ${
                notifAudience === 'guest_only'
                  ? 'border-purple-500 bg-purple-50/70 ring-2 ring-purple-500/15'
                  : 'border-slate-200 bg-slate-50/60 hover:bg-slate-100/70'
              }`}
            >
              <div
                className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                  notifAudience === 'guest_only'
                    ? 'bg-purple-600 text-white'
                    : 'bg-purple-100 text-purple-700'
                }`}
              >
                <Smartphone className="w-4 h-4" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-extrabold text-slate-900">
                    একাউন্ট ছাড়া অ্যাপ ইউজার
                  </span>
                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-purple-100 text-purple-700">
                    স্পেশাল
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                  যাদের একাউন্ট নেই, শুধু অ্যাপ ডাউনলোড করা আছে
                </p>
              </div>
            </button>

            {/* Mode 4: Select Specific Customers with Checkboxes */}
            <button
              type="button"
              onClick={() => {
                setNotifAudience('selected_customers');
                setShowCustomerSelectorList(true);
                setNotifErrorMsg('');
              }}
              className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer flex items-start gap-3 ${
                notifAudience === 'selected_customers'
                  ? 'border-blue-500 bg-blue-50/70 ring-2 ring-blue-500/15'
                  : 'border-slate-200 bg-slate-50/60 hover:bg-slate-100/70'
              }`}
            >
              <div
                className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                  notifAudience === 'selected_customers'
                    ? 'bg-blue-600 text-white'
                    : 'bg-blue-100 text-blue-700'
                }`}
              >
                <CheckSquare className="w-4 h-4" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-extrabold text-slate-900">
                    কাস্টমার সিলেক্ট করুন
                  </span>
                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-blue-100 text-blue-700">
                    ☑️ {selectedCustomerPhones.length} জন
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                  কাস্টমার লিস্টের পাশে টিক মার্ক দিয়ে সিলেক্ট করুন
                </p>
              </div>
            </button>
          </div>
        </div>

        {/* Special Quick Templates for Guest / App-Only Users or Active Users */}
        {notifAudience === 'guest_only' && (
          <div className="p-3.5 rounded-xl bg-purple-50/90 border border-purple-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <Sparkles className="w-4 h-4 text-purple-600 shrink-0 mt-0.5" />
              <div>
                <p className="text-xs font-extrabold text-purple-950">
                  একাউন্ট ছাড়া অ্যাপ ইউজারদের (Guest App Users) জন্য স্পেশাল মোড সক্রিয়!
                </p>
                <p className="text-[11px] text-purple-700 mt-0.5">
                  এই নোটিফিকেশনটি শুধুমাত্র তাদের ফোনেই যাবে যারা অ্যাপ ডাউনলোড বা ওপেন করেছেন কিন্তু এখনো একাউন্ট লগইন/রেজিস্টার করেননি।
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setNotifTitle('🎁 একাউন্ট খুললেই প্রথম অর্ডারে স্পেশাল ছাড়!');
                  setNotifMessage(
                    'আপনি এখনো একাউন্ট খোলেননি! এখনই ফ্রি একাউন্ট রেজিস্টার করে আপনার প্রথম অর্ডারে উপভোগ করুন দারুণ ডিসকাউন্ট ও দ্রুত ডেলিভারি।'
                  );
                  setNotifTargetRoute('/auth');
                }}
                className="px-2.5 py-1.5 rounded-lg bg-purple-600 hover:bg-purple-700 text-white text-[11px] font-bold cursor-pointer transition-colors"
              >
                + ওয়েলকাম অফার টেমপ্লেট
              </button>
              <button
                type="button"
                onClick={() => {
                  setNotifTitle('📱 অ্যাপ থেকে মাত্র ১ ক্লিকেই খাবার অর্ডার করুন!');
                  setNotifMessage(
                    'PenguFood অ্যাপ ডাউনলোড করার জন্য ধন্যবাদ! আজই আপনার মোবাইল নম্বর দিয়ে একাউন্ট খুলে গরম গরম খাবার অর্ডার করুন।'
                  );
                  setNotifTargetRoute('/auth');
                }}
                className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-purple-100 text-purple-800 border border-purple-300 text-[11px] font-bold cursor-pointer transition-colors"
              >
                + রেজিস্ট্রেশন রিমাইন্ডার
              </button>
            </div>
          </div>
        )}

        {notifAudience === 'active_users' && (
          <div className="p-3.5 rounded-xl bg-emerald-50/90 border border-emerald-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <UserCheck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <div>
                <p className="text-xs font-extrabold text-emerald-950">
                  অ্যাক্টিভ ইউজার টার্গেটিং ({activeCustomersList.length} জন কাস্টমার বর্তমানে সক্রিয়)
                </p>
                <p className="text-[11px] text-emerald-700 mt-0.5">
                  কোনো কাস্টমার টিক না দিলে সব অ্যাক্টিভ ইউজারের কাছে যাবে, অথবা পাশের লিস্ট থেকে নির্দিষ্ট অ্যাক্টিভ কাস্টমারদের টিক (☑️) দিতে পারেন।
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setNotifTitle('🔥 এখনই অর্ডার করলে ফ্ল্যাশ ডিসকাউন্ট!');
                  setNotifMessage(
                    'আপনি এখন অ্যাপে অ্যাক্টিভ আছেন! আগামী ৩০ মিনিটের মধ্যে অর্ডার করলেই পাচ্ছেন বিশেষ ছাড় ও সুপার ফাস্ট ডেলিভারি।'
                  );
                  setNotifTargetRoute('/menu');
                }}
                className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold cursor-pointer transition-colors"
              >
                + অ্যাক্টিভ ফ্ল্যাশ ডিল টেমপ্লেট
              </button>
            </div>
          </div>
        )}

        {notifErrorMsg && (
          <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-bold flex items-center justify-between">
            <span>{notifErrorMsg}</span>
            <button
              type="button"
              onClick={() => setNotifErrorMsg('')}
              className="text-red-500 hover:text-red-700 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Main Notification Form + Side Customer Checkbox Selector */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left Column: Notification Form */}
          <form
            onSubmit={handleSendNotification}
            className={`${
              showCustomerSelectorList ? 'lg:col-span-6' : 'lg:col-span-12'
            } space-y-3.5 bg-slate-50/70 p-4 rounded-2xl border border-slate-200/80`}
          >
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
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-xs focus:outline-hidden focus:border-[#FF6B1A]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-800"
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
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-800"
                >
                  <option value="/">হোম পেজ</option>
                  <option value="/menu">সকল খাবার (মেনু)</option>
                  <option value="/auth">লগইন / একাউন্ট রেজিস্ট্রেশন পেজ</option>
                  <option value="/orders">অর্ডার ট্র্যাকিং পেজ</option>
                  <option value="/cart">কার্ট পেজ</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                বিস্তারিত বার্তা *
              </label>
              <textarea
                rows={3}
                required
                value={notifMessage}
                onChange={(e) => setNotifMessage(e.target.value)}
                placeholder="আপনার অফার বা ঘোষণার বিস্তারিত লিখুন..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-xs focus:outline-hidden focus:border-[#FF6B1A]"
              />
            </div>

            {/* Selected Customers Preview Pills */}
            {selectedCustomerPhones.length > 0 && notifAudience !== 'guest_only' && (
              <div className="p-2.5 rounded-xl bg-blue-50/80 border border-blue-200/80 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-extrabold text-blue-900">
                    ☑️ টিক দেওয়া কাস্টমার ({selectedCustomerPhones.length} জন):
                  </span>
                  <button
                    type="button"
                    onClick={handleClearSelectedCustomers}
                    className="text-[10px] font-bold text-red-600 hover:underline cursor-pointer"
                  >
                    সব আনচেক করুন
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5 max-h-20 overflow-y-auto">
                  {selectedCustomerPhones.map((phone) => {
                    const cust = selectableCustomers.find((c) => c.phone === phone);
                    return (
                      <span
                        key={phone}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-white border border-blue-200 text-[11px] font-bold text-slate-800"
                      >
                        <span>{cust ? `${cust.name} (${phone})` : phone}</span>
                        <button
                          type="button"
                          onClick={() => toggleSelectCustomerPhone(phone)}
                          className="text-slate-400 hover:text-red-600 cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="flex flex-col sm:flex-row items-stretch sm:items-end justify-between gap-3 pt-1">
              {notifAudience !== 'guest_only' ? (
                <div className="flex-1">
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    ম্যানুয়াল মোবাইল নম্বর যোগ করুন (ঐচ্ছিক, কমা দিয়ে একাধিক দেওয়া যাবে)
                  </label>
                  <input
                    type="tel"
                    value={notifTargetPhone}
                    onChange={(e) => setNotifTargetPhone(e.target.value)}
                    placeholder="যেমন: 017XXXXXXXX (অথবা পাশের লিস্টে টিক দিন)"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-xs font-mono focus:outline-hidden focus:border-[#FF6B1A]"
                  />
                </div>
              ) : (
                <div className="flex-1 text-xs font-bold text-purple-800 bg-purple-100/70 px-3.5 py-2.5 rounded-xl border border-purple-200">
                  📱 টার্গেট: শুধুমাত্র একাউন্ট ছাড়া অ্যাপ ইউজারদের ফোনে যাবে
                </div>
              )}

              <button
                type="submit"
                className="px-5 py-2.5 rounded-xl bg-[#FF6B1A] hover:bg-[#E85B0D] text-white text-xs font-bold shadow-sm flex items-center justify-center gap-2 transition-all cursor-pointer shrink-0"
              >
                <Send className="w-4 h-4" />
                <span>
                  {notifAudience === 'guest_only'
                    ? 'গেস্ট ইউজারদের পাঠান'
                    : notifAudience === 'active_users'
                    ? selectedCustomerPhones.length > 0
                      ? `নির্বাচিত ${selectedCustomerPhones.length} অ্যাক্টিভকে পাঠান`
                      : 'সব অ্যাক্টিভ ইউজারকে পাঠান'
                    : notifAudience === 'selected_customers' || selectedCustomerPhones.length > 0
                    ? `নির্বাচিত (${selectedCustomerPhones.length}) জনকে পাঠান`
                    : 'সবার কাছে পাঠান'}
                </span>
              </button>
            </div>
          </form>

          {/* Right Column: Customer List with Side Checkboxes (টিক মার্ক প্যানেল) */}
          {showCustomerSelectorList && (
            <div className="lg:col-span-6 rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-2xs flex flex-col">
              {/* Header & Quick Tick Actions */}
              <div className="p-3.5 bg-slate-900 text-white flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <CheckSquare className="w-4 h-4 text-[#FF6B1A]" />
                  <div>
                    <h3 className="text-xs font-extrabold">
                      কাস্টমার লিস্ট (পাশে টিক মার্ক দিয়ে সিলেক্ট করুন)
                    </h3>
                    <p className="text-[10px] text-slate-300">
                      মোট {selectableCustomers.length} জন • অ্যাক্টিভ {activeCustomersList.length} জন • টিক দেওয়া হয়েছে {selectedCustomerPhones.length} জন
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleSelectAllFilteredCustomers}
                    className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-white text-[10px] font-bold cursor-pointer transition-colors"
                  >
                    সব টিক দিন
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      handleSelectOnlyActiveCustomers();
                      setNotifAudience('selected_customers');
                    }}
                    className="px-2.5 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/30 text-[10px] font-bold cursor-pointer transition-colors"
                  >
                    অ্যাক্টিভদের টিক দিন
                  </button>
                  {selectedCustomerPhones.length > 0 && (
                    <button
                      type="button"
                      onClick={handleClearSelectedCustomers}
                      className="px-2 py-1 rounded-lg bg-red-500/20 hover:bg-red-500/30 text-red-300 text-[10px] font-bold cursor-pointer transition-colors"
                    >
                      রিসেট
                    </button>
                  )}
                </div>
              </div>

              {/* Search & Filter Bar */}
              <div className="p-3 bg-slate-50 border-b border-slate-200/80 flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                <div className="relative flex-1">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={customerSearchQuery}
                    onChange={(e) => setCustomerSearchQuery(e.target.value)}
                    placeholder="কাস্টমারের নাম, মোবাইল বা এলাকা খুঁজুন..."
                    className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs focus:outline-hidden focus:border-[#FF6B1A]"
                  />
                </div>

                <div className="inline-flex p-0.5 rounded-xl bg-slate-200/70 text-[11px] font-bold shrink-0">
                  <button
                    type="button"
                    onClick={() => setCustomerListFilter('all')}
                    className={`px-2.5 py-1 rounded-lg cursor-pointer transition-colors ${
                      customerListFilter === 'all'
                        ? 'bg-white text-slate-900 shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    সব ({selectableCustomers.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setCustomerListFilter('active')}
                    className={`px-2.5 py-1 rounded-lg cursor-pointer transition-colors flex items-center gap-1 ${
                      customerListFilter === 'active'
                        ? 'bg-emerald-600 text-white shadow-2xs'
                        : 'text-emerald-700 hover:text-emerald-900'
                    }`}
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-current" />
                    <span>অ্যাক্টিভ ({activeCustomersList.length})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setCustomerListFilter('selected')}
                    className={`px-2.5 py-1 rounded-lg cursor-pointer transition-colors ${
                      customerListFilter === 'selected'
                        ? 'bg-blue-600 text-white shadow-2xs'
                        : 'text-blue-700 hover:text-blue-900'
                    }`}
                  >
                    টিক দেওয়া ({selectedCustomerPhones.length})
                  </button>
                </div>
              </div>

              {/* Scrollable Customer Rows with Side Checkboxes */}
              <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto">
                {filteredCustomersForList.length > 0 ? (
                  filteredCustomersForList.map((cust) => {
                    const isChecked = selectedCustomerPhones.includes(cust.phone);
                    return (
                      <div
                        key={cust.phone}
                        onClick={() => toggleSelectCustomerPhone(cust.phone)}
                        className={`px-3.5 py-2.5 flex items-center justify-between gap-3 cursor-pointer transition-colors select-none ${
                          isChecked
                            ? 'bg-orange-50/80 hover:bg-orange-100/60'
                            : 'hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          {/* Side Tick Mark Checkbox */}
                          <div
                            className={`w-5 h-5 rounded-md border-2 flex items-center justify-center transition-all shrink-0 ${
                              isChecked
                                ? 'bg-[#FF6B1A] border-[#FF6B1A] text-white shadow-2xs'
                                : 'bg-white border-slate-300 text-transparent'
                            }`}
                          >
                            <Check className="w-3.5 h-3.5 stroke-[3]" />
                          </div>

                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="text-xs font-extrabold text-slate-900 truncate">
                                {cust.name}
                              </span>
                              {cust.isActive && (
                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-[10px] font-bold">
                                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                                  {cust.activeReasonBn}
                                </span>
                              )}
                              {cust.hasAccount && (
                                <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[9px] font-bold">
                                  একাউন্ট
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-2 text-[11px] text-slate-500 mt-0.5">
                              <span className="font-mono font-bold text-slate-700">
                                {cust.phone}
                              </span>
                              <span>•</span>
                              <span className="truncate">{cust.area}</span>
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          {cust.totalOrders > 0 && (
                            <span className="px-2 py-0.5 rounded-lg bg-slate-100 text-slate-700 text-[10px] font-bold">
                              {cust.totalOrders} অর্ডার
                            </span>
                          )}
                          <span
                            className={`text-[11px] font-extrabold px-2 py-0.5 rounded-lg ${
                              isChecked
                                ? 'bg-[#FF6B1A] text-white'
                                : 'bg-slate-100 text-slate-500'
                            }`}
                          >
                            {isChecked ? '✓ সিলেক্টেড' : 'টিক দিন'}
                          </span>
                        </div>
                      </div>
                    );
                  })
                ) : (
                  <div className="p-6 text-center text-xs text-slate-500">
                    কোনো কাস্টমার পাওয়া যায়নি।
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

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
              {customNotifications.map((item) => {
                const badgeText =
                  item.target_summary_bn ||
                  (item.target_audience === 'guest_only'
                    ? 'শুধু অ্যাপ ইউজার (একাউন্ট ছাড়া)'
                    : item.target_audience === 'active_users'
                    ? 'অ্যাক্টিভ ইউজার'
                    : item.target_phones && item.target_phones.length > 0
                    ? `নির্বাচিত কাস্টমার (${item.target_phones.length} জন)`
                    : item.target_phone
                    ? item.target_phone
                    : 'সকল কাস্টমার');

                const badgeColorClass =
                  item.target_audience === 'guest_only'
                    ? 'bg-purple-100 text-purple-700'
                    : item.target_audience === 'active_users'
                    ? 'bg-emerald-100 text-emerald-700'
                    : item.target_audience === 'selected_customers' || item.target_phone
                    ? 'bg-blue-100 text-blue-700'
                    : 'bg-orange-100 text-[#FF6B1A]';

                return (
                  <div
                    key={item.id}
                    className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 flex items-start justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-slate-900 truncate">{item.title_bn}</span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${badgeColorClass}`}
                        >
                          {badgeText}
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
                );
              })}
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
