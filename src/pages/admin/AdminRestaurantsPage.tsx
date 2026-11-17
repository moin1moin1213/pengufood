import {
  AlertCircle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  Edit2,
  ExternalLink,
  LayoutGrid,
  List,
  MapPin,
  Navigation,
  Palette,
  Percent,
  QrCode,
  Search,
  ShieldCheck,
  Smartphone,
  Star,
  Store as StoreIcon,
  Trash2,
  Utensils,
  X,
} from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AdminQrGeneratorUtility } from '../../components/admin/AdminQrGeneratorUtility';
import { DirectImageUpload } from '../../components/admin/DirectImageUpload';
import {
  CARD_THEME_PRESETS,
  getDefaultCardDesign,
  RestaurantSliderCard,
} from '../../components/customer/RestaurantSliderCard';
import { useLanguage } from '../../context/LanguageContext';
import { requestDeviceLocation } from '../../services/geo';
import { Store, subscribeToStore } from '../../services/store';
import { QrPremiumClient } from '../../services/qrPremiumClient';
import {
  Restaurant,
  RestaurantApprovalStatus,
  RestaurantCardBorder,
  RestaurantCardDesign,
  RestaurantCardLayout,
  QrSubscription,
} from '../../types';

interface AdminRestaurantsPageProps {
  navigate?: (route: string) => void;
}

export const AdminRestaurantsPage: React.FC<AdminRestaurantsPageProps> = ({ navigate }) => {
  const { lang, t, formatPrice } = useLanguage();
  const [restaurants, setRestaurants] = useState<Restaurant[]>(() => Store.getRestaurants());
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingRestaurant, setEditingRestaurant] = useState<Restaurant | null>(null);
  const [expandedRestId, setExpandedRestId] = useState<string | null>(null);
  const [filterTab, setFilterTab] = useState<'all' | 'pending' | 'approved' | 'rejected'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState<'list' | 'grid'>('list');
  const [showSliderPreview, setShowSliderPreview] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [deleteConfirmRest, setDeleteConfirmRest] = useState<{ id: string; name: string } | null>(
    null
  );
  const [customRestDiscounts, setCustomRestDiscounts] = useState<Record<string, string>>({});
  const [editingCommissionRest, setEditingCommissionRest] = useState<Restaurant | null>(null);
  const [restCommissionInput, setRestCommissionInput] = useState<string>('12');
  const [isBulkCommissionOpen, setIsBulkCommissionOpen] = useState(false);
  const [bulkCommissionInput, setBulkCommissionInput] = useState<string>('12');
  const [qrModalRestaurantId, setQrModalRestaurantId] = useState<string | null>(null);
  const [subscriptions, setSubscriptions] = useState<QrSubscription[]>([]);
  const mobilePreviewSliderRef = useRef<HTMLDivElement | null>(null);

  const loadSubscriptions = async () => {
    const ov = await QrPremiumClient.fetchAdminOverview();
    if (ov && ov.success && ov.subscriptions) {
      setSubscriptions(ov.subscriptions);
    }
  };

  useEffect(() => {
    loadSubscriptions();
    const handler = () => loadSubscriptions();
    window.addEventListener('pengufood:qr-updated', handler);
    return () => window.removeEventListener('pengufood:qr-updated', handler);
  }, []);

  const handleToggleRestaurantPremium = async (rest: Restaurant, isCurrentlyActive: boolean) => {
    const action = isCurrentlyActive ? 'deactivate' : 'activate_1m';
    const res = await QrPremiumClient.adminManageSubscription({
      restaurantId: rest.id,
      restaurantName: rest.name_bn || rest.name,
      action,
      adminActor: 'Admin Restaurants Page',
    });
    if (res.success) {
      showToast(
        `"${rest.name_bn || rest.name}" রেস্তোরাঁর প্রিমিয়াম স্ট্যাটাস সফলভাবে ${
          isCurrentlyActive ? 'নিষ্ক্রিয়' : 'সক্রিয় (Override)'
        } করা হয়েছে!`
      );
      loadSubscriptions();
    } else {
      showToast(res.messageBn || res.messageEn || 'স্ট্যাটাস পরিবর্তন করা যায়নি।');
    }
  };

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 4000);
  };

  const handleOpenEditRestaurantCommission = (rest: Restaurant) => {
    setEditingCommissionRest(rest);
    setRestCommissionInput(String(rest.commission_rate ?? 12));
  };

  const handleSaveRestaurantCommission = () => {
    if (!editingCommissionRest) return;
    const rate = Number(restCommissionInput);
    if (isNaN(rate) || rate < 0 || rate > 90) {
      showToast('দয়া করে সঠিক কমিশন রেট দিন (০ থেকে ৯০%)।');
      return;
    }
    Store.setRestaurantCommission(editingCommissionRest.id, rate);
    setRestaurants(Store.getRestaurants());
    showToast(`"${editingCommissionRest.name_bn || editingCommissionRest.name}" রেস্তোরাঁর কমিশন হার ${rate}% এ সেট করা হয়েছে!`);
    setEditingCommissionRest(null);
  };

  const handleSaveBulkCommission = () => {
    const rate = Number(bulkCommissionInput);
    if (isNaN(rate) || rate < 0 || rate > 90) {
      showToast('দয়া করে সঠিক কমিশন রেট দিন (০ থেকে ৯০%)।');
      return;
    }
    const count = Store.setAllRestaurantsCommission(rate);
    setRestaurants(Store.getRestaurants());
    setIsBulkCommissionOpen(false);
    showToast(`সকল ${count} টি রেস্তোরাঁর কমিশন হার একযোগে ${rate}% এ আপডেট করা হয়েছে!`);
  };

  const handleApplyRestaurantDiscount = (rest: Restaurant, pct: number) => {
    const count = Store.setRestaurantDiscount(rest.id, pct);
    setRestaurants(Store.getRestaurants());
    if (pct > 0) {
      showToast(
        `"${rest.name_bn || rest.name}" রেস্তোরাঁর ${count} টি খাবারে ${pct}% ডিসকাউন্ট চালু করা হয়েছে!`
      );
    } else {
      showToast(
        `"${rest.name_bn || rest.name}" রেস্তোরাঁর সকল খাবারের ডিসকাউন্ট বন্ধ করা হয়েছে!`
      );
    }
  };

  // Basic Info Form
  const [cityId, setCityId] = useState('city-mathbaria');
  const [name, setName] = useState('');
  const [nameBn, setNameBn] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [approvalStatus, setApprovalStatus] = useState<RestaurantApprovalStatus>('approved');
  const [latitude, setLatitude] = useState('22.2876');
  const [longitude, setLongitude] = useState('89.9610');
  const [isLocating, setIsLocating] = useState(false);
  const [address, setAddress] = useState('');
  const [addressBn, setAddressBn] = useState('');
  const [deliveryTime, setDeliveryTime] = useState('২৫-৩৫ মিনিট');
  const [minOrder, setMinOrder] = useState(100);
  const [rating, setRating] = useState(4.8);
  const [commissionRate, setCommissionRate] = useState(12);
  const [accountPhone, setAccountPhone] = useState('');
  const [accountPassword, setAccountPassword] = useState('123456');
  const [imageUrl, setImageUrl] = useState('');
  const [bannerUrl, setBannerUrl] = useState('');
  const [isActive, setIsActive] = useState(true);

  const cities = Store.getCities();

  // Custom Card Design State
  const [cardDesign, setCardDesign] = useState<RestaurantCardDesign>(() =>
    getDefaultCardDesign(0)
  );

  const foods = Store.getFoods();
  const orders = Store.getOrders();

  useEffect(() => {
    setRestaurants(Store.getRestaurants());
    const unsub = subscribeToStore(() => {
      setRestaurants(Store.getRestaurants());
    });
    return () => unsub();
  }, []);

  const handleOpenAdd = () => {
    const nextIndex = restaurants.length;
    setEditingRestaurant(null);
    setCityId(cities[0]?.id || 'city-mathbaria');
    setName('');
    setNameBn('');
    setOwnerName('');
    setApprovalStatus('approved');
    setLatitude('22.2876');
    setLongitude('89.9610');
    setAddress('');
    setAddressBn('');
    setDeliveryTime('২৫-৩৫ মিনিট');
    setMinOrder(100);
    setRating(4.8);
    setCommissionRate(12);
    setAccountPhone('');
    setAccountPassword('123456');
    setImageUrl('');
    setBannerUrl('');
    setIsActive(true);
    setCardDesign(getDefaultCardDesign(nextIndex));
    setIsModalOpen(true);
  };

  const handleOpenEdit = (rest: Restaurant, index = 0) => {
    setEditingRestaurant(rest);
    setCityId(rest.city_id || 'city-mathbaria');
    setName(rest.name);
    setNameBn(rest.name_bn);
    setOwnerName(rest.owner_name || '');
    setApprovalStatus(rest.approval_status || 'approved');
    setLatitude(rest.latitude ? rest.latitude.toString() : '22.2876');
    setLongitude(rest.longitude ? rest.longitude.toString() : '89.9610');
    setAddress(rest.address);
    setAddressBn(rest.address_bn);
    setDeliveryTime(rest.delivery_time);
    setMinOrder(rest.min_order);
    setRating(rest.rating || 4.8);
    setCommissionRate(rest.commission_rate ?? 12);
    setAccountPhone(rest.account_phone || '');
    setAccountPassword(rest.account_password || '123456');
    setImageUrl(rest.image_url);
    setBannerUrl(rest.banner_url || '');
    setIsActive(rest.is_active);
    setCardDesign(rest.card_design || getDefaultCardDesign(index));
    setIsModalOpen(true);
  };

  const handleApproveRestaurant = (id: string) => {
    Store.approveRestaurant(id);
  };

  const handleRejectRestaurant = (id: string) => {
    Store.rejectRestaurant(id);
  };

  const handleDetectGPS = async () => {
    setIsLocating(true);
    try {
      const res = await requestDeviceLocation();
      if (res.success && res.coords) {
        setLatitude(res.coords.latitude.toFixed(6));
        setLongitude(res.coords.longitude.toFixed(6));
        if (res.closestCityId) {
          setCityId(res.closestCityId);
        }
      } else {
        showToast(res.error || 'জিপিএস লোকেশন পাওয়া যায়নি।');
      }
    } finally {
      setIsLocating(false);
    }
  };

  const handleSelectThemePreset = (presetId: RestaurantCardDesign['themePreset']) => {
    const preset = CARD_THEME_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setCardDesign((prev) => ({
      ...prev,
      themePreset: preset.id,
      bgColor: preset.bgColor,
      bgGradientEnd: preset.bgGradientEnd,
      textColor: preset.textColor,
      badgeColor: preset.badgeColor,
      badgeText: prev.badgeText || preset.defaultBadge,
    }));
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRestaurant) return;
    const data: Restaurant = {
      ...editingRestaurant,
      approval_status: approvalStatus,
      is_active: isActive,
      commission_rate: Number(commissionRate) || 12,
      card_design: cardDesign,
    };
    Store.saveRestaurant(data);
    setIsModalOpen(false);
    showToast(
      `"${editingRestaurant.name_bn || editingRestaurant.name}" রেস্তোরাঁর কার্ড ডিজাইন সফলভাবে সংরক্ষিত হয়েছে!`
    );
  };

  const handleToggleActive = (rest: Restaurant) => {
    Store.saveRestaurant({ ...rest, is_active: !rest.is_active });
  };

  const handleDelete = (id: string, rName: string) => {
    setDeleteConfirmRest({ id, name: rName });
  };

  const confirmDeleteRestaurant = () => {
    if (!deleteConfirmRest) return;
    const { id, name: rName } = deleteConfirmRest;
    Store.deleteRestaurant(id);
    setRestaurants(Store.getRestaurants());
    setDeleteConfirmRest(null);
    if (editingRestaurant?.id === id) {
      setIsModalOpen(false);
      setEditingRestaurant(null);
    }
    showToast(`"${rName}" রেস্তোরাঁ এবং এর খাবারগুলো সফলভাবে ডিলিট করা হয়েছে!`);
  };

  const slidePreview = (dir: 'left' | 'right') => {
    const el = mobilePreviewSliderRef.current;
    if (!el) return;
    el.scrollBy({
      left: dir === 'left' ? -el.clientWidth * 0.8 : el.clientWidth * 0.8,
      behavior: 'smooth',
    });
  };

  // Live preview restaurant object for the modal
  const livePreviewRestaurant: Restaurant = {
    id: editingRestaurant?.id || 'live-preview',
    name: name.trim() || 'Pengu Kitchen',
    name_bn: nameBn.trim() || name.trim() || 'পেঙ্গু কিচেন',
    image_url:
      imageUrl.trim() ||
      'https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?w=500&auto=format&fit=crop&q=80',
    banner_url: bannerUrl.trim() || undefined,
    rating: Number(rating) || 4.9,
    review_count: 25,
    delivery_time: deliveryTime.trim() || '২৫-৩৫ মিনিট',
    min_order: Number(minOrder) || 100,
    address: address.trim() || 'Town Center / Sadar',
    address_bn: addressBn.trim() || 'সদর বাজার এলাকা',
    is_active: true,
    tags: [],
    card_design: cardDesign,
    created_at: '',
  };

  // Sample companion cards for the 3-card mobile screen preview inside the designer
  const companionPreviewCards: Restaurant[] = [
    livePreviewRestaurant,
    restaurants[0] && restaurants[0].id !== editingRestaurant?.id
      ? restaurants[0]
      : {
          id: 'sample-2',
          name: 'Burger Lab',
          name_bn: 'বার্গার ল্যাব',
          image_url:
            'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=500&auto=format&fit=crop&q=80',
          rating: 4.8,
          review_count: 19,
          delivery_time: '২০-৩০ মিনিট',
          min_order: 100,
          address: 'Bandar Bazar',
          address_bn: 'বন্দর বাজার',
          is_active: true,
          tags: [],
          card_design: {
            ...getDefaultCardDesign(1),
            layoutStyle: 'overlay',
            badgeText: 'ফাস্টফুড',
          },
          created_at: '',
        },
    restaurants[1] && restaurants[1].id !== editingRestaurant?.id
      ? restaurants[1]
      : {
          id: 'sample-3',
          name: 'Mishti Ghar',
          name_bn: 'মিষ্টি ঘর',
          image_url:
            'https://images.unsplash.com/photo-1551024709-8f23befc6f87?w=500&auto=format&fit=crop&q=80',
          rating: 4.9,
          review_count: 34,
          delivery_time: '১৫-২৫ মিনিট',
          min_order: 100,
          address: 'Hospital Road',
          address_bn: 'হাসপাতাল রোড',
          is_active: true,
          tags: [],
          card_design: {
            ...getDefaultCardDesign(2),
            layoutStyle: 'circle',
            badgeText: 'স্পেশাল',
          },
          created_at: '',
        },
  ];

  const pendingCount = useMemo(
    () => restaurants.filter((r) => r.approval_status === 'pending').length,
    [restaurants]
  );
  const approvedCount = useMemo(
    () => restaurants.filter((r) => !r.approval_status || r.approval_status === 'approved').length,
    [restaurants]
  );
  const rejectedCount = useMemo(
    () => restaurants.filter((r) => r.approval_status === 'rejected').length,
    [restaurants]
  );

  const filteredRestaurants = useMemo(() => {
    return restaurants.filter((r) => {
      if (filterTab === 'pending' && r.approval_status !== 'pending') return false;
      if (filterTab === 'approved' && r.approval_status && r.approval_status !== 'approved')
        return false;
      if (filterTab === 'rejected' && r.approval_status !== 'rejected') return false;

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchName =
          r.name.toLowerCase().includes(q) ||
          (r.name_bn && r.name_bn.toLowerCase().includes(q));
        const matchOwner = (r.owner_name || '').toLowerCase().includes(q);
        const matchPhone = (r.account_phone || '').toLowerCase().includes(q);
        const matchAddr =
          (r.address || '').toLowerCase().includes(q) ||
          (r.address_bn || '').toLowerCase().includes(q);
        return matchName || matchOwner || matchPhone || matchAddr;
      }

      return true;
    });
  }, [restaurants, filterTab, searchQuery]);

  return (
    <div className="bg-[#F6F7FB] min-h-full p-4 sm:p-6 lg:p-8 space-y-5">
      {toastMsg && (
        <div className="fixed top-5 right-5 z-50 max-w-md bg-[#1E2026] text-white px-4 py-3 rounded-xl shadow-xl border border-slate-700 flex items-center gap-3 animate-in fade-in slide-in-from-top-2 duration-200">
          <Check className="w-5 h-5 text-emerald-400 shrink-0" />
          <span className="text-xs font-semibold leading-relaxed">{toastMsg}</span>
          <button
            onClick={() => setToastMsg(null)}
            className="text-slate-400 hover:text-white ml-auto"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Header (Screen 5 Style) */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl sm:text-[26px] font-extrabold text-[#1E2026] tracking-tight">
              {lang === 'bn' ? 'রেস্তোরাঁ' : 'Restaurants'}
            </h1>
            <span className="px-2.5 py-0.5 rounded-full bg-white border border-slate-200 text-xs font-bold font-mono text-slate-600 tabular-nums">
              {restaurants.length}
            </span>
          </div>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            {lang === 'bn'
              ? 'রেস্তোরাঁ অনুমোদন, কমিশন, ডিসকাউন্ট ও কার্ড ডিজাইন পরিচালনা করুন'
              : 'Approve restaurant partners, edit details, and control status'}
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {restaurants.length > 0 && (
            <button
              type="button"
              onClick={() => setQrModalRestaurantId(restaurants[0]?.id || null)}
              className="px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 bg-[#1E2026] text-white hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <QrCode className="w-3.5 h-3.5 text-[#FF6B1A]" />
              <span>{lang === 'bn' ? 'QR জেনারেটর' : 'Table QR Studio'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              setBulkCommissionInput('12');
              setIsBulkCommissionOpen(true);
            }}
            className="px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 bg-white text-slate-700 border border-slate-200 hover:bg-slate-50 transition-colors cursor-pointer"
          >
            <Percent className="w-3.5 h-3.5 text-[#FF6B1A]" />
            <span>কমিশন নিয়ন্ত্রণ</span>
          </button>

          {restaurants.length > 0 && (
            <button
              type="button"
              onClick={() => setShowSliderPreview((p) => !p)}
              className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 border transition-colors cursor-pointer ${
                showSliderPreview
                  ? 'bg-[#1E2026] text-white border-[#1E2026]'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              <Smartphone className="w-3.5 h-3.5 text-[#FF6B1A]" />
              <span>{showSliderPreview ? 'প্রিভিউ লুকান' : 'কার্ড প্রিভিউ'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleOpenAdd}
            className="px-4 py-2 rounded-xl bg-[#FF6B1A] hover:bg-[#E85B0D] text-white text-xs sm:text-sm font-bold flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
          >
            <StoreIcon className="w-4 h-4" />
            <span>+ Add Restaurant</span>
          </button>
        </div>
      </div>

      {/* Collapsible Live 3-Card Mobile Slider Preview Strip */}
      {showSliderPreview && restaurants.length > 0 && (
        <div className="bg-white p-3.5 rounded-xl border border-orange-200/80 shadow-2xs space-y-2.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Smartphone className="w-4 h-4 text-[#FF6B1A]" />
              <span className="text-xs font-extrabold text-slate-900">
                মোবাইল হোমপেজ স্লাইডার প্রিভিউ (যেকোনো কার্ডে ক্লিক করে ডিজাইন করুন)
              </span>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => slidePreview('left')}
                className="w-6 h-6 rounded-full border border-slate-200 flex items-center justify-center text-slate-600 hover:border-[#FF6B1A] hover:text-[#FF6B1A] cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => slidePreview('right')}
                className="w-6 h-6 rounded-full border border-slate-200 flex items-center justify-center text-slate-600 hover:border-[#FF6B1A] hover:text-[#FF6B1A] cursor-pointer"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="max-w-md mx-auto bg-slate-50 p-2 rounded-xl border border-slate-200/80">
            <div
              ref={mobilePreviewSliderRef}
              className="flex items-stretch gap-2 overflow-x-auto snap-x snap-mandatory scroll-smooth pb-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            >
              {restaurants.map((rest, idx) => (
                <div
                  key={rest.id}
                  className="w-[calc((100%-16px)/3)] min-w-[calc((100%-16px)/3)] max-w-[calc((100%-16px)/3)] shrink-0 snap-start"
                >
                  <RestaurantSliderCard
                    restaurant={rest}
                    index={idx}
                    lang={lang}
                    onClick={() => handleOpenEdit(rest, idx)}
                  />
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Search, Filter Tabs & View Mode Bar */}
      <div className="bg-white p-3 rounded-xl border border-slate-200/90 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0">
          <button
            type="button"
            onClick={() => setFilterTab('all')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
              filterTab === 'all'
                ? 'bg-slate-900 text-white'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            সকল ({restaurants.length})
          </button>

          <button
            type="button"
            onClick={() => setFilterTab('pending')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
              filterTab === 'pending'
                ? 'bg-amber-500 text-white'
                : 'bg-amber-50 text-amber-800 hover:bg-amber-100'
            }`}
          >
            <span>অপেক্ষমান ({pendingCount})</span>
          </button>

          <button
            type="button"
            onClick={() => setFilterTab('approved')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
              filterTab === 'approved'
                ? 'bg-emerald-600 text-white'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            অনুমোদিত ({approvedCount})
          </button>

          <button
            type="button"
            onClick={() => setFilterTab('rejected')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
              filterTab === 'rejected'
                ? 'bg-rose-600 text-white'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            স্থগিত ({rejectedCount})
          </button>
        </div>

        <div className="flex items-center gap-2">
          <div className="relative flex-1 sm:w-64">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="রেস্তোরাঁ, মালিক বা ফোন খুঁজুন..."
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

      {restaurants.length === 0 ? (
        <div className="bg-white p-10 rounded-xl border border-dashed border-slate-300 text-center space-y-3">
          <div className="w-12 h-12 rounded-xl bg-orange-50 border border-orange-100 flex items-center justify-center mx-auto text-[#FF6B1A]">
            <StoreIcon className="w-6 h-6" />
          </div>
          <div className="max-w-md mx-auto">
            <h3 className="text-sm sm:text-base font-bold text-slate-800">
              কোনো রেস্তোরাঁ এখনো নিবন্ধিত হয়নি
            </h3>
            <p className="text-xs text-slate-500 mt-1">
              রেস্তোরাঁ মালিকরা পার্টনার পোর্টাল থেকে রেজিস্ট্রেশন করলে এখানে তালিকাভুক্ত হবে।
            </p>
          </div>
        </div>
      ) : viewMode === 'list' ? (
        /* VIEW MODE 1: SLEEK HIGH-DENSITY TABLE LIST (Default) */
        <div className="bg-white rounded-xl border border-slate-200/90 shadow-2xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200/80 text-[11px] font-bold text-slate-500">
                  <th className="py-2.5 px-4">রেস্তোরাঁ ও মালিক</th>
                  <th className="py-2.5 px-3 text-center">অনুমোদন ও স্ট্যাটাস</th>
                  <th className="py-2.5 px-3 text-right">অর্ডার ও বিক্রি</th>
                  <th className="py-2.5 px-3 text-right">কমিশন</th>
                  <th className="py-2.5 px-3">ডিসকাউন্ট (সব খাবারে)</th>
                  <th className="py-2.5 px-4 text-right">অ্যাকশন</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filteredRestaurants.length > 0 ? (
                  filteredRestaurants.map((rest, idx) => {
                    const restFoods = foods.filter((f) => f.restaurant_id === rest.id);
                    const isExpanded = expandedRestId === rest.id;
                    const isRestPending = rest.approval_status === 'pending';
                    const isRestRejected = rest.approval_status === 'rejected';

                    // Sales calculation
                    const validOrders = orders.filter((o) => o.status !== 'cancelled');
                    let restOrdersCount = 0;
                    let restSales = 0;
                    validOrders.forEach((o) => {
                      const matched = o.items.filter(
                        (it) =>
                          it.restaurant_id === rest.id ||
                          it.restaurant_name === rest.name ||
                          it.restaurant_name === rest.name_bn
                      );
                      if (matched.length > 0) {
                        restOrdersCount += 1;
                        restSales += matched.reduce((s, it) => s + it.total_price, 0);
                      }
                    });
                    const restComm = Math.round(
                      (restSales * (rest.commission_rate ?? 12)) / 100
                    );

                    const discountedItemsCount = restFoods.filter(
                      (f) => f.discount_percent && f.discount_percent > 0
                    ).length;
                    const activeRestDiscount =
                      rest.discount_percent ||
                      (discountedItemsCount > 0
                        ? restFoods.find((f) => f.discount_percent)?.discount_percent
                        : 0) ||
                      0;

                    return (
                      <React.Fragment key={rest.id}>
                        <tr
                          className={`hover:bg-slate-50/80 transition-colors ${
                            !rest.is_active ? 'opacity-65' : ''
                          }`}
                        >
                          {/* Restaurant & Owner Info */}
                          <td className="py-2.5 px-4">
                            <div className="flex items-center gap-2.5">
                              <div
                                onClick={() => handleOpenEdit(rest, idx)}
                                className="w-10 h-10 rounded-xl overflow-hidden border border-slate-200 shrink-0 cursor-pointer relative group"
                                title="কার্ড ডিজাইন পরিবর্তন করুন"
                              >
                                <img
                                  src={rest.image_url}
                                  alt={rest.name}
                                  referrerPolicy="no-referrer"
                                  className="w-full h-full object-cover"
                                />
                                <span
                                  className="absolute bottom-0 inset-x-0 h-1.5"
                                  style={{
                                    backgroundColor:
                                      rest.card_design?.bgColor || '#FF6B1A',
                                  }}
                                />
                              </div>

                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <span className="font-bold text-slate-900 truncate">
                                    {rest.name_bn || rest.name}
                                  </span>
                                  <span className="text-[11px] text-slate-500 flex items-center gap-0.5 font-mono">
                                    <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                                    {rest.rating}
                                  </span>
                                </div>
                                <div className="text-[11px] text-slate-500 truncate">
                                  {rest.owner_name ? `${rest.owner_name} · ` : ''}
                                  <span className="font-mono">
                                    {rest.account_phone || rest.address_bn || rest.address}
                                  </span>
                                </div>
                              </div>
                            </div>
                          </td>

                          {/* Approval & Active Status */}
                          <td className="py-2.5 px-3 text-center">
                            {isRestPending ? (
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => handleApproveRestaurant(rest.id)}
                                  className="px-2 py-1 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-bold cursor-pointer"
                                >
                                  অনুমোদন
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleRejectRestaurant(rest.id)}
                                  className="px-2 py-1 rounded-md bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 text-[10px] font-bold cursor-pointer"
                                >
                                  বাতিল
                                </button>
                              </div>
                            ) : (
                              <div className="flex flex-col items-center gap-1">
                                <div className="inline-flex items-center gap-1.5">
                                  <span
                                    className={`text-[11px] font-bold ${
                                      isRestRejected ? 'text-rose-600' : 'text-emerald-700'
                                    }`}
                                  >
                                    {isRestRejected ? 'স্থগিত' : 'অনুমোদিত'}
                                  </span>
                                  <span>·</span>
                                  <button
                                    type="button"
                                    onClick={() => handleToggleActive(rest)}
                                    className={`px-2 py-0.5 rounded text-[10px] font-bold border cursor-pointer ${
                                      rest.is_active
                                        ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                        : 'bg-slate-100 text-slate-600 border-slate-200'
                                    }`}
                                  >
                                    {rest.is_active ? 'সচল' : 'বন্ধ'}
                                  </button>
                                </div>

                                {(() => {
                                  const sub = subscriptions.find(
                                    (s) =>
                                      s.restaurant_id === rest.id &&
                                      s.status === 'active' &&
                                      (!s.expires_at || new Date(s.expires_at).getTime() > Date.now())
                                  );
                                  return (
                                    <div className="flex items-center gap-1 bg-amber-50/80 border border-amber-200/90 px-2 py-0.5 rounded-full">
                                      <span className={`text-[10px] font-extrabold ${sub ? 'text-amber-800' : 'text-slate-400'}`}>
                                        {sub ? '★ Premium' : 'Free'}
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() => handleToggleRestaurantPremium(rest, Boolean(sub))}
                                        className={`w-7 h-4 flex items-center rounded-full p-0.5 transition-colors cursor-pointer ${
                                          sub ? 'bg-amber-500 justify-end' : 'bg-slate-300 justify-start'
                                        }`}
                                        title={sub ? 'Click to disable Premium' : 'Click to enable Premium (override)'}
                                      >
                                        <span className="bg-white w-3 h-3 rounded-full shadow-xs" />
                                      </button>
                                    </div>
                                  );
                                })()}
                              </div>
                            )}
                          </td>

                          {/* Orders & Total Sales */}
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                            <span className="font-bold text-slate-900">
                              {formatPrice(restSales)}
                            </span>
                            <span className="block text-[10px] text-slate-400">
                              {restOrdersCount} অর্ডার · {restFoods.length} আইটেম
                            </span>
                          </td>

                          {/* Commission */}
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                            <div className="flex items-center justify-end gap-1.5">
                              <div>
                                <span className="font-bold text-[#FF6B1A]">
                                  {formatPrice(restComm)}
                                </span>
                                <span className="block text-[10px] text-slate-400">
                                  রেট: {rest.commission_rate ?? 12}%
                                </span>
                              </div>
                              <button
                                type="button"
                                onClick={() => handleOpenEditRestaurantCommission(rest)}
                                title="কমিশন পরিবর্তন করুন"
                                className="p-1 rounded-md bg-orange-50 text-[#FF6B1A] hover:bg-orange-100 border border-orange-200 cursor-pointer"
                              >
                                <Edit2 className="w-3 h-3" />
                              </button>
                            </div>
                          </td>

                          {/* Compact Inline Discount Controls */}
                          <td className="py-2.5 px-3">
                            <div className="flex items-center gap-1 flex-wrap">
                              {[5, 10, 15, 20].map((pct) => (
                                <button
                                  key={pct}
                                  type="button"
                                  onClick={() => handleApplyRestaurantDiscount(rest, pct)}
                                  className={`px-1.5 py-0.5 rounded text-[10px] font-bold transition-colors cursor-pointer font-mono ${
                                    activeRestDiscount === pct
                                      ? 'bg-[#FF6B1A] text-white'
                                      : 'bg-slate-100 text-slate-700 hover:bg-orange-50'
                                  }`}
                                >
                                  {pct}%
                                </button>
                              ))}

                              <div className="inline-flex items-center gap-0.5">
                                <input
                                  type="number"
                                  min={1}
                                  max={90}
                                  placeholder="%"
                                  value={customRestDiscounts[rest.id] || ''}
                                  onChange={(e) =>
                                    setCustomRestDiscounts((prev) => ({
                                      ...prev,
                                      [rest.id]: e.target.value,
                                    }))
                                  }
                                  className="w-10 px-1 py-0.5 rounded border border-slate-200 bg-white text-[10px] font-mono text-center"
                                />
                                <button
                                  type="button"
                                  onClick={() => {
                                    const val = Number(customRestDiscounts[rest.id]);
                                    if (val > 0) handleApplyRestaurantDiscount(rest, val);
                                  }}
                                  className="px-1.5 py-0.5 rounded bg-slate-900 hover:bg-slate-800 text-white text-[10px] font-bold cursor-pointer"
                                >
                                  দিন
                                </button>
                              </div>

                              {(activeRestDiscount > 0 || discountedItemsCount > 0) && (
                                <button
                                  type="button"
                                  onClick={() => handleApplyRestaurantDiscount(rest, 0)}
                                  className="px-1.5 py-0.5 rounded bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 text-[10px] font-bold cursor-pointer"
                                  title="সকল ডিসকাউন্ট বন্ধ করুন"
                                >
                                  Off
                                </button>
                              )}
                            </div>
                          </td>

                          {/* Actions */}
                          <td className="py-2.5 px-4 text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => setQrModalRestaurantId(rest.id)}
                                className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                                title="টেবিল QR কোড জেনারেট ও প্রিন্ট করুন"
                              >
                                <QrCode className="w-3.5 h-3.5 text-[#FF6B1A]" />
                                <span>QR</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => handleOpenEdit(rest, idx)}
                                className="px-2.5 py-1 rounded-lg bg-orange-50 hover:bg-orange-100 text-[#FF6B1A] border border-orange-200/80 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                                title="কার্ড ডিজাইন ও কমিশন সেটিং"
                              >
                                <Palette className="w-3.5 h-3.5" />
                                <span>কার্ড ডিজাইন</span>
                              </button>

                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedRestId(isExpanded ? null : rest.id)
                                }
                                className={`px-2 py-1 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                                  isExpanded
                                    ? 'bg-slate-900 text-white'
                                    : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                                }`}
                                title="খাবার মেন্যু ও আইটেম ডিসকাউন্ট"
                              >
                                <Utensils className="w-3 h-3" />
                                <span>মেন্যু ({restFoods.length})</span>
                                {isExpanded ? (
                                  <ChevronUp className="w-3 h-3" />
                                ) : (
                                  <ChevronDown className="w-3 h-3" />
                                )}
                              </button>

                              <button
                                type="button"
                                onClick={() => handleDelete(rest.id, rest.name)}
                                className="p-1.5 rounded-lg bg-red-50 hover:bg-red-100 text-red-600 cursor-pointer"
                                title="রেস্তোরাঁ ডিলিট করুন"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>

                        {/* Expandable Menu & Dish-Level Discount Row */}
                        {isExpanded && (
                          <tr className="bg-slate-50/90">
                            <td colSpan={6} className="p-3.5 border-t border-slate-100">
                              <div className="flex items-center justify-between mb-2">
                                <span className="text-[11px] font-extrabold text-slate-700">
                                  {rest.name_bn || rest.name} — খাবারের তালিকা ও ইন্ডিভিজুয়াল ডিসকাউন্ট ({restFoods.length} টি আইটেম)
                                </span>
                                {navigate && (
                                  <button
                                    type="button"
                                    onClick={() => navigate(`/admin/foods?restaurant=${rest.id}`)}
                                    className="text-[#FF6B1A] font-bold text-[11px] hover:underline flex items-center gap-1 cursor-pointer"
                                  >
                                    <span>সব খাবার পেজে দেখুন</span>
                                    <ExternalLink className="w-3 h-3" />
                                  </button>
                                )}
                              </div>

                              {restFoods.length > 0 ? (
                                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-60 overflow-y-auto pr-1">
                                  {restFoods.map((f) => (
                                    <div
                                      key={f.id}
                                      className="bg-white px-2.5 py-2 rounded-lg border border-slate-200/80 flex items-center justify-between gap-2 text-xs"
                                    >
                                      <div className="flex items-center gap-2 min-w-0">
                                        <img
                                          src={f.image_url}
                                          alt={f.name}
                                          referrerPolicy="no-referrer"
                                          className="w-7 h-7 rounded-md object-cover shrink-0"
                                        />
                                        <div className="min-w-0">
                                          <span className="font-bold text-slate-800 truncate block text-[11px]">
                                            {f.name_bn || f.name}
                                          </span>
                                          <div className="flex items-center gap-1 text-[10px] font-mono tabular-nums">
                                            <span className="font-bold text-slate-900">
                                              {formatPrice(f.price)}
                                            </span>
                                            {Boolean(f.discount_percent && f.discount_percent > 0) && (
                                              <span className="text-emerald-700 font-bold">
                                                (-{f.discount_percent}%)
                                              </span>
                                            )}
                                          </div>
                                        </div>
                                      </div>

                                      <div className="flex items-center gap-1 shrink-0">
                                        {[10, 15, 20].map((pct) => (
                                          <button
                                            key={pct}
                                            type="button"
                                            onClick={() => {
                                              Store.setFoodDiscount(f.id, pct);
                                              setRestaurants(Store.getRestaurants());
                                              showToast(
                                                `"${f.name_bn}" খাবারে ${pct}% ছাড় দেওয়া হয়েছে!`
                                              );
                                            }}
                                            className={`px-1.5 py-0.5 rounded text-[10px] font-bold cursor-pointer font-mono ${
                                              f.discount_percent === pct
                                                ? 'bg-[#FF6B1A] text-white'
                                                : 'bg-slate-100 hover:bg-orange-50 text-slate-700'
                                            }`}
                                          >
                                            {pct}%
                                          </button>
                                        ))}
                                        {Boolean(f.discount_percent && f.discount_percent > 0) && (
                                          <button
                                            type="button"
                                            onClick={() => {
                                              Store.setFoodDiscount(f.id, 0);
                                              setRestaurants(Store.getRestaurants());
                                              showToast(
                                                `"${f.name_bn}" খাবারের ডিসকাউন্ট বন্ধ করা হয়েছে!`
                                              );
                                            }}
                                            className="px-1.5 py-0.5 rounded bg-rose-50 text-rose-600 border border-rose-200 text-[10px] font-bold cursor-pointer"
                                          >
                                            Off
                                          </button>
                                        )}
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              ) : (
                                <div className="p-3 text-center text-xs text-slate-400 bg-white rounded-lg border border-slate-200/60">
                                  রেস্তোরাঁটি এখনো কোনো খাবার যুক্ত করেনি।
                                </div>
                              )}
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })
                ) : (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-slate-400 text-xs">
                      কোনো রেস্তোরাঁ পাওয়া যায়নি।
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
          {filteredRestaurants.map((rest, idx) => {
            const restFoods = foods.filter((f) => f.restaurant_id === rest.id);
            const isRestPending = rest.approval_status === 'pending';
            const discountedItemsCount = restFoods.filter(
              (f) => f.discount_percent && f.discount_percent > 0
            ).length;
            const activeRestDiscount =
              rest.discount_percent ||
              (discountedItemsCount > 0
                ? restFoods.find((f) => f.discount_percent)?.discount_percent
                : 0) ||
              0;

            return (
              <div
                key={rest.id}
                className="bg-white rounded-xl border border-slate-200/90 p-3.5 flex flex-col justify-between gap-3 hover:border-slate-300 transition-colors"
              >
                <div className="flex items-start justify-between gap-2.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <img
                      src={rest.image_url}
                      alt={rest.name}
                      referrerPolicy="no-referrer"
                      className="w-11 h-11 rounded-xl object-cover border border-slate-200 shrink-0"
                    />
                    <div className="min-w-0">
                      <h3 className="text-sm font-extrabold text-slate-900 truncate">
                        {rest.name_bn || rest.name}
                      </h3>
                      <p className="text-[11px] text-slate-500 truncate">
                        {rest.address_bn || rest.address} · ★ {rest.rating}
                      </p>
                      <p className="text-[10px] text-slate-400 font-mono">
                        কমিশন: {rest.commission_rate ?? 12}% · {restFoods.length} আইটেম
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-col items-end gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleToggleActive(rest)}
                      className={`px-2 py-0.5 rounded text-[10px] font-bold border cursor-pointer ${
                        rest.is_active
                          ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                          : 'bg-slate-100 text-slate-600 border-slate-200'
                      }`}
                    >
                      {rest.is_active ? 'Active' : 'Off'}
                    </button>

                    {(() => {
                      const sub = subscriptions.find(
                        (s) =>
                          s.restaurant_id === rest.id &&
                          s.status === 'active' &&
                          (!s.expires_at || new Date(s.expires_at).getTime() > Date.now())
                      );
                      return (
                        <div className="flex items-center gap-1 bg-amber-50/80 border border-amber-200/90 px-2 py-0.5 rounded-full">
                          <span className={`text-[9px] font-extrabold ${sub ? 'text-amber-800' : 'text-slate-400'}`}>
                            {sub ? '★ Premium' : 'Free'}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleToggleRestaurantPremium(rest, Boolean(sub))}
                            className={`w-6 h-3.5 flex items-center rounded-full p-0.5 transition-colors cursor-pointer ${
                              sub ? 'bg-amber-500 justify-end' : 'bg-slate-300 justify-start'
                            }`}
                            title={sub ? 'Click to disable Premium' : 'Click to enable Premium (override)'}
                          >
                            <span className="bg-white w-2.5 h-2.5 rounded-full shadow-xs" />
                          </button>
                        </div>
                      );
                    })()}
                  </div>
                </div>

                {isRestPending && (
                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-amber-200">
                    <span className="text-[11px] font-bold text-amber-800">অনুমোদন বাকি:</span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleApproveRestaurant(rest.id)}
                        className="px-2 py-1 rounded bg-emerald-600 text-white text-[10px] font-bold cursor-pointer"
                      >
                        অনুমোদন
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRejectRestaurant(rest.id)}
                        className="px-2 py-1 rounded bg-rose-50 text-rose-600 border border-rose-200 text-[10px] font-bold cursor-pointer"
                      >
                        বাতিল
                      </button>
                    </div>
                  </div>
                )}

                {/* Compact Inline Discount Strip */}
                <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-1">
                  <span className="text-[10px] font-bold text-slate-500">ছাড়:</span>
                  <div className="flex items-center gap-1">
                    {[5, 10, 15, 20].map((pct) => (
                      <button
                        key={pct}
                        type="button"
                        onClick={() => handleApplyRestaurantDiscount(rest, pct)}
                        className={`px-1.5 py-0.5 rounded text-[10px] font-bold font-mono cursor-pointer ${
                          activeRestDiscount === pct
                            ? 'bg-[#FF6B1A] text-white'
                            : 'bg-slate-100 text-slate-700 hover:bg-orange-50'
                        }`}
                      >
                        {pct}%
                      </button>
                    ))}
                    {(activeRestDiscount > 0 || discountedItemsCount > 0) && (
                      <button
                        type="button"
                        onClick={() => handleApplyRestaurantDiscount(rest, 0)}
                        className="px-1.5 py-0.5 rounded bg-rose-50 text-rose-600 text-[10px] font-bold cursor-pointer"
                      >
                        Off
                      </button>
                    )}
                  </div>
                </div>

                {/* Compact Footer Actions */}
                <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setQrModalRestaurantId(rest.id)}
                      className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <QrCode className="w-3.5 h-3.5 text-[#FF6B1A]" />
                      <span>QR</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleOpenEdit(rest, idx)}
                      className="px-2.5 py-1 rounded-lg bg-orange-50 hover:bg-orange-100 text-[#FF6B1A] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Palette className="w-3.5 h-3.5" />
                      <span>ডিজাইন</span>
                    </button>
                  </div>

                  <div className="flex items-center gap-1">
                    {navigate && (
                      <button
                        type="button"
                        onClick={() => navigate(`/admin/foods?restaurant=${rest.id}`)}
                        className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[10px] font-bold cursor-pointer"
                      >
                        মেন্যু ({restFoods.length})
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleDelete(rest.id, rest.name)}
                      className="p-1.5 rounded-lg bg-red-50 hover:bg-red-100 text-red-600 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal: Admin Card Design Studio (Restaurant manages its own Logo & Cover) */}
      {isModalOpen && editingRestaurant && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-5 sm:p-6 shadow-2xl border border-slate-200 max-h-[92vh] overflow-y-auto space-y-5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-orange-50 text-[#FF6B1A] flex items-center justify-center">
                  <Palette className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-base sm:text-lg font-extrabold text-slate-900">
                    কার্ড ডিজাইন — {editingRestaurant.name_bn || editingRestaurant.name}
                  </h3>
                </div>
              </div>
              <button
                onClick={() => setIsModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-5">
              {/* Read-Only Preview of Restaurant's Uploaded Logo & Cover Photo */}
              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <img
                    src={editingRestaurant.image_url}
                    alt={editingRestaurant.name}
                    className="w-14 h-14 rounded-xl object-cover border border-slate-200 shrink-0"
                  />
                  <div>
                    <div className="text-sm font-extrabold text-slate-900">
                      {editingRestaurant.name_bn} ({editingRestaurant.name})
                    </div>
                    <div className="text-[11px] text-slate-500">
                      মালিক: {editingRestaurant.owner_name || 'N/A'} • {editingRestaurant.address_bn || editingRestaurant.address}
                    </div>
                  </div>
                </div>
                {editingRestaurant.banner_url && (
                  <div className="text-right shrink-0">
                    <span className="text-[10px] font-bold text-slate-400 block mb-1">
                      রেস্তোরাঁ কভার ফটো:
                    </span>
                    <img
                      src={editingRestaurant.banner_url}
                      alt="Cover"
                      className="w-28 h-12 rounded-lg object-cover border border-slate-200"
                    />
                  </div>
                )}
              </div>

              {/* LIVE 3-CARD MOBILE VIEW PREVIEW */}
              <div className="bg-slate-900 text-white p-3.5 sm:p-4 rounded-2xl space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-orange-400 flex items-center gap-1.5">
                    <Smartphone className="w-3.5 h-3.5" />
                    <span>মোবাইল স্ক্রিন প্রিভিউ (১ স্ক্রিনে ৩টি কার্ড):</span>
                  </span>
                  <span className="text-[10px] text-slate-400">
                    বাম পাশের ১ম কার্ডটি বর্তমান ডিজাইন
                  </span>
                </div>

                <div className="bg-slate-50 p-2.5 rounded-xl">
                  <div className="grid grid-cols-3 gap-2">
                    {companionPreviewCards.map((item, i) => (
                      <div
                        key={item.id}
                        className={
                          i === 0 ? 'ring-2 ring-[#FF6B1A] rounded-2xl relative' : 'opacity-75'
                        }
                      >
                        <RestaurantSliderCard restaurant={item} index={i} lang={lang} />
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* CUSTOM CARD DESIGN STUDIO */}
              <div className="bg-orange-50/50 border border-orange-200/80 rounded-2xl p-4 space-y-4">
                <div className="flex items-center gap-2 text-xs font-extrabold text-[#202124] uppercase tracking-wider">
                  <Palette className="w-4 h-4 text-[#FF6B1A]" />
                  <span>কার্ড কাস্টমাইজেশন</span>
                </div>

                {/* 1. Card Layout Style */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-2">
                    ১. কার্ডের লেআউট স্টাইল
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                    {(
                      [
                        { id: 'split', label: 'Split Card', sub: 'উপরে ছবি, নিচে রঙ' },
                        { id: 'overlay', label: 'Full Poster', sub: 'ছবির উপর নাম' },
                        { id: 'offer', label: 'Offer Card', sub: '১০০% ফুল ব্যানার (নাম ছাড়া)' },
                        { id: 'circle', label: 'Circle Frame', sub: 'গোল ফ্রেমে ছবি' },
                        { id: 'compact', label: 'Glass Box', sub: 'ইনসেট ফ্রেম কার্ড' },
                      ] as { id: RestaurantCardLayout; label: string; sub: string }[]
                    ).map((layout) => {
                      const active = cardDesign.layoutStyle === layout.id;
                      return (
                        <button
                          key={layout.id}
                          type="button"
                          onClick={() =>
                            setCardDesign((prev) => ({
                              ...prev,
                              layoutStyle: layout.id,
                              show_full_offer_card: layout.id === 'offer',
                            }))
                          }
                          className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                            active
                              ? 'border-[#FF6B1A] bg-white shadow-xs ring-2 ring-[#FF6B1A]/20'
                              : 'border-slate-200 bg-white/70 hover:bg-white'
                          }`}
                        >
                          <div className="text-xs font-extrabold text-slate-900">
                            {layout.label}
                          </div>
                          <div className="text-[10px] text-slate-500 mt-0.5">{layout.sub}</div>
                        </button>
                      );
                    })}
                  </div>

                  {/* Offer Mode Info & Custom Offer Banner Upload */}
                  {cardDesign.layoutStyle === 'offer' && (
                    <div className="mt-3 p-3 rounded-xl bg-orange-100/70 border border-orange-200 space-y-3">
                      <div className="text-xs text-orange-900 flex items-start gap-2">
                        <AlertCircle className="w-4 h-4 text-orange-600 shrink-0 mt-0.5" />
                        <div>
                          <strong>অফার কার্ড মোড সক্রিয়:</strong> এই কার্ডটিতে সম্পূর্ণ কার্ড জুড়ে অফার ব্যানার শো করবে। নিচে চাইলে একটি বিশেষ অফার কার্ড ইমেজ দিতে পারেন (অথবা খালি রাখলে রেস্তোরাঁর কভার/লোগো ব্যবহৃত হবে)।
                        </div>
                      </div>
                      <DirectImageUpload
                        value={cardDesign.offer_banner_url || ''}
                        onChange={(val) =>
                          setCardDesign((prev) => ({
                            ...prev,
                            offer_banner_url: val || undefined,
                          }))
                        }
                        label="স্পেশাল অফার কার্ড ব্যানার (ঐচ্ছিক)"
                      />
                    </div>
                  )}
                </div>

                {/* 2. Theme Presets */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-2">
                    ২. রেডিমেড কালার থিম (অথবা নিচে নিজের রঙ দিন)
                  </label>
                  <div className="grid grid-cols-4 sm:grid-cols-8 gap-2">
                    {CARD_THEME_PRESETS.map((preset) => {
                      const isSelected = cardDesign.themePreset === preset.id;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => handleSelectThemePreset(preset.id)}
                          className={`p-1.5 rounded-xl border text-center transition-all cursor-pointer flex flex-col items-center gap-1 ${
                            isSelected
                              ? 'border-[#202124] bg-white shadow-xs ring-2 ring-[#FF6B1A]'
                              : 'border-slate-200 bg-white hover:border-slate-300'
                          }`}
                        >
                          <span
                            className="w-6 h-6 rounded-full border border-black/10 shadow-2xs"
                            style={{
                              background: `linear-gradient(135deg, ${preset.bgColor}, ${preset.bgGradientEnd})`,
                            }}
                          />
                          <span className="text-[10px] font-bold text-slate-700 line-clamp-1">
                            {preset.labelBn}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 3. Custom Colors & Badge Text */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      কার্ডের রঙ ১
                    </label>
                    <div className="flex items-center gap-2 bg-white px-2.5 py-1.5 rounded-xl border border-slate-200">
                      <input
                        type="color"
                        value={cardDesign.bgColor}
                        onChange={(e) =>
                          setCardDesign((prev) => ({
                            ...prev,
                            themePreset: 'custom',
                            bgColor: e.target.value,
                          }))
                        }
                        className="w-6 h-6 rounded cursor-pointer border-0 bg-transparent"
                      />
                      <span className="text-xs font-mono text-slate-600">{cardDesign.bgColor}</span>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      গ্রেডিয়েন্ট রঙ ২
                    </label>
                    <div className="flex items-center gap-2 bg-white px-2.5 py-1.5 rounded-xl border border-slate-200">
                      <input
                        type="color"
                        value={cardDesign.bgGradientEnd}
                        onChange={(e) =>
                          setCardDesign((prev) => ({
                            ...prev,
                            themePreset: 'custom',
                            bgGradientEnd: e.target.value,
                          }))
                        }
                        className="w-6 h-6 rounded cursor-pointer border-0 bg-transparent"
                      />
                      <span className="text-xs font-mono text-slate-600">
                        {cardDesign.bgGradientEnd}
                      </span>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      লেখার রঙ
                    </label>
                    <div className="flex items-center gap-2 bg-white px-2.5 py-1.5 rounded-xl border border-slate-200">
                      <input
                        type="color"
                        value={cardDesign.textColor}
                        onChange={(e) =>
                          setCardDesign((prev) => ({
                            ...prev,
                            themePreset: 'custom',
                            textColor: e.target.value,
                          }))
                        }
                        className="w-6 h-6 rounded cursor-pointer border-0 bg-transparent"
                      />
                      <span className="text-xs font-mono text-slate-600">
                        {cardDesign.textColor}
                      </span>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      ব্যাজের রঙ
                    </label>
                    <div className="flex items-center gap-2 bg-white px-2.5 py-1.5 rounded-xl border border-slate-200">
                      <input
                        type="color"
                        value={cardDesign.badgeColor}
                        onChange={(e) =>
                          setCardDesign((prev) => ({
                            ...prev,
                            badgeColor: e.target.value,
                          }))
                        }
                        className="w-6 h-6 rounded cursor-pointer border-0 bg-transparent"
                      />
                      <span className="text-xs font-mono text-slate-600">
                        {cardDesign.badgeColor}
                      </span>
                    </div>
                  </div>
                </div>

                {/* 4. Badge Text & Border Style */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      কার্ডের উপরের ছোট ব্যাজ / অফার ট্যাগ (ঐচ্ছিক)
                    </label>
                    <input
                      type="text"
                      value={cardDesign.badgeText}
                      onChange={(e) =>
                        setCardDesign((prev) => ({ ...prev, badgeText: e.target.value }))
                      }
                      placeholder="যেমন: সেরা কাচ্চি, ১০% ছাড়"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs focus:outline-hidden focus:border-[#FF6B1A]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      বর্ডার ফ্রেম স্টাইল
                    </label>
                    <div className="grid grid-cols-3 gap-2">
                      {(
                        [
                          { id: 'solid', label: 'সাধারণ বর্ডার' },
                          { id: 'glow', label: 'গ্লো বর্ডার' },
                          { id: 'none', label: 'বর্ডার ছাড়া' },
                        ] as { id: RestaurantCardBorder; label: string }[]
                      ).map((b) => (
                        <button
                          key={b.id}
                          type="button"
                          onClick={() =>
                            setCardDesign((prev) => ({ ...prev, borderStyle: b.id }))
                          }
                          className={`py-2 px-2 rounded-xl border text-[11px] font-bold cursor-pointer ${
                            cardDesign.borderStyle === b.id
                              ? 'border-[#FF6B1A] bg-white text-[#FF6B1A]'
                              : 'border-slate-200 bg-white/60 text-slate-600'
                          }`}
                        >
                          {b.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* ADMIN GOVERNANCE CONTROLS (Approval, Commission & Active Toggle) */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 p-4 rounded-2xl bg-slate-50 border border-slate-200/80">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    অনুমোদন অবস্থা
                  </label>
                  <select
                    value={approvalStatus}
                    onChange={(e) => setApprovalStatus(e.target.value as RestaurantApprovalStatus)}
                    className={`w-full px-3 py-2 rounded-xl border text-xs font-bold focus:outline-hidden ${
                      approvalStatus === 'approved'
                        ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                        : approvalStatus === 'pending'
                        ? 'border-amber-300 bg-amber-50 text-amber-800'
                        : 'border-rose-300 bg-rose-50 text-rose-800'
                    }`}
                  >
                    <option value="approved">অনুমোদিত</option>
                    <option value="pending">অপেক্ষমান</option>
                    <option value="rejected">স্থগিত</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    প্ল্যাটফর্ম কমিশন হার (%)
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="50"
                    value={commissionRate}
                    onChange={(e) => setCommissionRate(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-mono font-bold text-[#FF6B1A] focus:outline-hidden focus:border-[#FF6B1A]"
                  />
                </div>

                <div className="flex items-end pb-1.5">
                  <label className="flex items-center gap-2 cursor-pointer text-xs font-bold text-slate-700">
                    <input
                      type="checkbox"
                      checked={isActive}
                      onChange={(e) => setIsActive(e.target.checked)}
                      className="w-4 h-4 text-[#FF6B1A] rounded"
                    />
                    <span>হোমপেজ স্লাইডারে সক্রিয়</span>
                  </label>
                </div>
              </div>

              <div className="pt-4 border-t border-slate-100 flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() =>
                    handleDelete(
                      editingRestaurant.id,
                      editingRestaurant.name_bn || editingRestaurant.name
                    )
                  }
                  className="px-3.5 py-2 rounded-xl bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>রেস্তোরাঁ ডিলিট করুন</span>
                </button>

                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
                  >
                    বাতিল
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2.5 rounded-xl bg-[#FF6B1A] hover:bg-[#E85B0D] text-white text-xs font-bold transition-all shadow-xs cursor-pointer"
                  >
                    কার্ড ডিজাইন সেভ করুন
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* In-App Delete Restaurant Confirmation Modal */}
      {deleteConfirmRest && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-sm w-full p-5 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-red-50 border border-red-100 text-red-600 flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-extrabold text-slate-900">
                  রেস্তোরাঁ ডিলিট নিশ্চিত করুন
                </h3>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  আপনি কি নিশ্চিতভাবে{' '}
                  <span className="font-bold text-slate-900">"{deleteConfirmRest.name}"</span>{' '}
                  রেস্তোরাঁটি স্থায়ীভাবে ডিলিট করতে চান?
                </p>
              </div>
            </div>

            <div className="pt-2 border-t border-slate-100 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteConfirmRest(null)}
                className="px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                বাতিল
              </button>
              <button
                type="button"
                onClick={confirmDeleteRestaurant}
                className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>হ্যাঁ, ডিলিট করুন</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Individual Restaurant Commission Edit Modal */}
      {editingCommissionRest && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-sm w-full p-5 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-orange-50 text-[#FF6B1A] border border-orange-200 flex items-center justify-center">
                  <Percent className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-extrabold text-slate-900">
                    কমিশন রেট নির্ধারণ
                  </h3>
                  <p className="text-[11px] text-slate-500 truncate max-w-[200px]">
                    {editingCommissionRest.name_bn || editingCommissionRest.name}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEditingCommissionRest(null)}
                className="w-7 h-7 rounded-lg bg-slate-100 text-slate-500 hover:bg-slate-200 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  কমিশন শতাংশ (%)
                </label>
                <input
                  type="number"
                  min={0}
                  max={90}
                  autoFocus
                  value={restCommissionInput}
                  onChange={(e) => setRestCommissionInput(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm font-mono font-bold focus:bg-white focus:outline-hidden focus:border-[#FF6B1A]"
                />
              </div>

              <div className="flex items-center gap-1.5 flex-wrap">
                {[5, 8, 10, 12, 15, 20].map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setRestCommissionInput(String(p))}
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold font-mono border cursor-pointer ${
                      Number(restCommissionInput) === p
                        ? 'bg-[#FF6B1A] text-white border-[#FF6B1A]'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-orange-50'
                    }`}
                  >
                    {p}%
                  </button>
                ))}
              </div>
            </div>

            <div className="pt-2 border-t border-slate-100 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingCommissionRest(null)}
                className="px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                বাতিল
              </button>
              <button
                type="button"
                onClick={handleSaveRestaurantCommission}
                className="px-4 py-2 rounded-xl bg-[#FF6B1A] hover:bg-[#E85B0D] text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer shadow-xs"
              >
                <Check className="w-3.5 h-3.5" />
                <span>সংরক্ষণ করুন</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Bulk Commission Control Modal */}
      {isBulkCommissionOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-sm w-full p-5 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-orange-50 text-[#FF6B1A] border border-orange-200 flex items-center justify-center">
                  <Percent className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-extrabold text-slate-900">
                    সকল রেস্তোরাঁর জন্য কমিশন নির্ধারণ
                  </h3>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsBulkCommissionOpen(false)}
                className="w-7 h-7 rounded-lg bg-slate-100 text-slate-500 hover:bg-slate-200 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  নতুন ডিফল্ট কমিশন (%)
                </label>
                <input
                  type="number"
                  min={0}
                  max={90}
                  autoFocus
                  value={bulkCommissionInput}
                  onChange={(e) => setBulkCommissionInput(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm font-mono font-bold focus:bg-white focus:outline-hidden focus:border-[#FF6B1A]"
                />
              </div>

              <div className="flex items-center gap-1.5 flex-wrap">
                {[5, 8, 10, 12, 15, 20].map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setBulkCommissionInput(String(p))}
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold font-mono border cursor-pointer ${
                      Number(bulkCommissionInput) === p
                        ? 'bg-[#FF6B1A] text-white border-[#FF6B1A]'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-orange-50'
                    }`}
                  >
                    {p}%
                  </button>
                ))}
              </div>
            </div>

            <div className="pt-2 border-t border-slate-100 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsBulkCommissionOpen(false)}
                className="px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                বাতিল
              </button>
              <button
                type="button"
                onClick={handleSaveBulkCommission}
                className="px-4 py-2 rounded-xl bg-[#FF6B1A] hover:bg-[#E85B0D] text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer shadow-xs"
              >
                <Check className="w-3.5 h-3.5" />
                <span>সকল রেস্তোরাঁয় প্রয়োগ করুন</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Admin Table QR Code Generator & Physical Print Studio */}
      {qrModalRestaurantId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-900/65 backdrop-blur-xs">
          <div className="bg-[#F6F7FB] rounded-2xl max-w-5xl w-full max-h-[92vh] overflow-y-auto shadow-2xl border border-slate-200">
            <div className="sticky top-0 z-10 bg-white px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-slate-900 text-white flex items-center justify-center">
                  <QrCode className="w-4 h-4 text-[#FF6B1A]" />
                </div>
                <div>
                  <h3 className="text-sm sm:text-base font-black text-[#202124]">
                    {lang === 'bn'
                      ? 'রেস্তোরাঁ টেবিল QR কোড জেনারেটর ও প্রিন্ট স্টুডিও'
                      : 'Restaurant Table QR Generator & Print Utility'}
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    {lang === 'bn'
                      ? 'রেস্তোরাঁর ID অনুযায়ী ইউনিক মেন্যু লিংক তৈরি করে ফিজিক্যাল টেবিলের জন্য প্রিন্ট করুন।'
                      : 'Generate unique menu URLs by restaurant ID and print physical table tents.'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setQrModalRestaurantId(null)}
                className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 sm:p-5">
              <AdminQrGeneratorUtility
                restaurants={restaurants}
                initialRestaurantId={qrModalRestaurantId}
                compact
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
