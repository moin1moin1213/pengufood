import {
  AlertCircle,
  Check,
  ChevronDown,
  ChevronUp,
  Edit2,
  Filter,
  Layers,
  Percent,
  RotateCcw,
  Search,
  Star,
  Store as StoreIcon,
  Trash2,
  UtensilsCrossed,
  X,
  Plus,
} from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import { DirectImageUpload } from '../../components/admin/DirectImageUpload';
import { useLanguage } from '../../context/LanguageContext';
import { Store, subscribeToStore } from '../../services/store';
import { Food } from '../../types';

interface AdminFoodsPageProps {
  initialRestaurantId?: string;
  autoOpenAdd?: boolean;
}

export const AdminFoodsPage: React.FC<AdminFoodsPageProps> = ({
  initialRestaurantId,
  autoOpenAdd,
}) => {
  const { lang, formatPrice } = useLanguage();
  const [foods, setFoods] = useState<Food[]>(() => Store.getFoods());
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [restaurantFilter, setRestaurantFilter] = useState(initialRestaurantId || 'all');
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Bulk Discount Panel Accordion State
  const [isBulkOpen, setIsBulkOpen] = useState(false);
  const [bulkMode, setBulkMode] = useState<'restaurant' | 'category'>('restaurant');

  // Bulk Discount Controls State
  const [bulkRestaurantId, setBulkRestaurantId] = useState<string>('');
  const [bulkRestaurantDiscount, setBulkRestaurantDiscount] = useState<string>('10');
  const [bulkCategoryId, setBulkCategoryId] = useState<string>('');
  const [bulkCategoryDiscount, setBulkCategoryDiscount] = useState<string>('10');
  const [customItemDiscounts, setCustomItemDiscounts] = useState<Record<string, string>>({});

  // Edit Modal State (Admin edits existing food items or discounts)
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingFood, setEditingFood] = useState<Food | null>(null);

  // Form Fields for Editing Existing Food
  const [name, setName] = useState('');
  const [nameBn, setNameBn] = useState('');
  const [desc, setDesc] = useState('');
  const [descBn, setDescBn] = useState('');
  const [price, setPrice] = useState(150);
  const [discountPercent, setDiscountPercent] = useState(0);
  const [imageUrl, setImageUrl] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [restaurantId, setRestaurantId] = useState('');
  const [isAvailable, setIsAvailable] = useState(true);
  const [isPopular, setIsPopular] = useState(false);
  const [popularMode, setPopularMode] = useState<'auto' | 'admin_on' | 'admin_off'>('auto');
  const [prepTime, setPrepTime] = useState('20 mins');

  const categories = Store.getCategories();
  const restaurants = Store.getRestaurants();
  const foodOrderCounts = Store.getFoodOrderCounts();

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage(null);
    }, 4500);
  };

  useEffect(() => {
    setFoods(Store.getFoods());
    const unsub = subscribeToStore(() => {
      setFoods(Store.getFoods());
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    if (initialRestaurantId) {
      setRestaurantFilter(initialRestaurantId);
      setBulkRestaurantId(initialRestaurantId);
    }
  }, [initialRestaurantId]);

  const filteredFoods = useMemo(() => {
    return foods.filter((f) => {
      const q = search.trim().toLowerCase();
      const matchesSearch =
        !q ||
        f.name.toLowerCase().includes(q) ||
        f.name_bn.toLowerCase().includes(q) ||
        f.description.toLowerCase().includes(q);

      const matchesCat = categoryFilter === 'all' || f.category_id === categoryFilter;
      const matchesRest = restaurantFilter === 'all' || f.restaurant_id === restaurantFilter;

      return matchesSearch && matchesCat && matchesRest;
    });
  }, [foods, search, categoryFilter, restaurantFilter]);

  const handleOpenAdd = () => {
    setEditingFood(null);
    setName('');
    setNameBn('');
    setDesc('');
    setDescBn('');
    setPrice(180);
    setDiscountPercent(0);
    setImageUrl('');
    setCategoryId(categories[0]?.id || 'cat-1');
    setRestaurantId(
      restaurantFilter !== 'all' ? restaurantFilter : restaurants[0]?.id || 'rest-1'
    );
    setIsAvailable(true);
    setIsPopular(false);
    setPopularMode('auto');
    setPrepTime('20 mins');
    setIsModalOpen(true);
  };

  useEffect(() => {
    if (autoOpenAdd) {
      handleOpenAdd();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoOpenAdd]);

  const handleOpenEdit = (food: Food) => {
    setEditingFood(food);
    setName(food.name);
    setNameBn(food.name_bn);
    setDesc(food.description);
    setDescBn(food.description_bn);
    setPrice(food.original_price && food.original_price > 0 ? food.original_price : food.price);
    setDiscountPercent(food.discount_percent || 0);
    setImageUrl(food.image_url);
    setCategoryId(food.category_id);
    setRestaurantId(food.restaurant_id);
    setIsAvailable(food.is_available);
    setIsPopular(food.is_popular);
    setPopularMode(food.popular_mode || 'auto');
    setPrepTime(food.preparation_time || '20 mins');
    setIsModalOpen(true);
  };

  const handleSaveFood = (e: React.FormEvent) => {
    e.preventDefault();

    const basePrice = Math.max(1, Number(price) || 0);
    const cleanDiscount = Math.max(0, Math.min(90, Math.round(Number(discountPercent) || 0)));
    const finalPrice =
      cleanDiscount > 0
        ? Math.max(1, Math.round((basePrice * (100 - cleanDiscount)) / 100))
        : basePrice;

    const foodData: Food = editingFood
      ? {
          ...editingFood,
          restaurant_id: restaurantId || editingFood.restaurant_id,
          category_id: categoryId || editingFood.category_id,
          name: name.trim() || editingFood.name,
          name_bn: nameBn.trim() || name.trim() || editingFood.name_bn,
          description: desc.trim(),
          description_bn: descBn.trim(),
          price: finalPrice,
          original_price: cleanDiscount > 0 ? basePrice : undefined,
          discount_percent: cleanDiscount > 0 ? cleanDiscount : 0,
          image_url: imageUrl.trim() || editingFood.image_url,
          is_available: isAvailable,
          is_popular:
            popularMode === 'admin_on'
              ? true
              : popularMode === 'admin_off'
              ? false
              : isPopular,
          popular_mode: popularMode,
          preparation_time: prepTime.trim(),
        }
      : {
          id: `food-${Date.now()}`,
          restaurant_id: restaurantId || restaurants[0]?.id || 'rest-1',
          category_id: categoryId || categories[0]?.id || 'cat-1',
          name: name.trim() || 'New Food',
          name_bn: nameBn.trim() || name.trim() || 'নতুন খাবার',
          description: desc.trim() || 'Freshly prepared delicious dish',
          description_bn: descBn.trim() || 'তাজা ও সুস্বাদু খাবার',
          price: finalPrice,
          original_price: cleanDiscount > 0 ? basePrice : undefined,
          discount_percent: cleanDiscount > 0 ? cleanDiscount : 0,
          image_url:
            imageUrl.trim() ||
            'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=500',
          is_available: isAvailable,
          is_popular: popularMode === 'admin_on' ? true : false,
          popular_mode: popularMode,
          preparation_time: prepTime.trim() || '20 mins',
          created_at: new Date().toISOString(),
        };

    Store.saveFood(foodData, { actor: 'admin' });
    setIsModalOpen(false);
    showToast(
      lang === 'bn'
        ? `"${foodData.name_bn}" খাবারের তথ্য সফলভাবে সংরক্ষণ হয়েছে!`
        : `"${foodData.name}" saved successfully!`
    );
  };

  const handleApplyFoodDiscount = (food: Food, pct: number) => {
    const updated = Store.setFoodDiscount(food.id, pct);
    if (!updated) return;
    if (pct > 0) {
      showToast(
        lang === 'bn'
          ? `"${food.name_bn}" খাবারে ${pct}% ছাড় কার্যকর হয়েছে (মূল্য: ${formatPrice(updated.price)})`
          : `Applied ${pct}% discount to "${food.name}"`
      );
    } else {
      showToast(
        lang === 'bn'
          ? `"${food.name_bn}" খাবারের ছাড় প্রত্যাহার করা হয়েছে (মূল্য: ${formatPrice(updated.price)})`
          : `Removed discount from "${food.name}"`
      );
    }
  };

  const handleApplyRestaurantBulkDiscount = (pct: number) => {
    const targetRestId = bulkRestaurantId || (restaurantFilter !== 'all' ? restaurantFilter : '');
    if (!targetRestId) {
      showToast('অনুগ্রহ করে প্রথমে একটি রেস্তোরাঁ নির্বাচন করুন।');
      return;
    }
    const rest = restaurants.find((r) => r.id === targetRestId);
    const count = Store.setRestaurantDiscount(targetRestId, pct);
    if (pct > 0) {
      showToast(
        `"${rest?.name_bn || rest?.name}" রেস্তোরাঁর ${count} টি খাবারে ${pct}% ছাড় চালু হয়েছে!`
      );
    } else {
      showToast(
        `"${rest?.name_bn || rest?.name}" রেস্তোরাঁর সকল খাবারের ছাড় প্রত্যাহার করা হয়েছে!`
      );
    }
  };

  const handleApplyCategoryBulkDiscount = (pct: number) => {
    const targetCatId = bulkCategoryId || (categoryFilter !== 'all' ? categoryFilter : '');
    if (!targetCatId) {
      showToast('অনুগ্রহ করে প্রথমে একটি ক্যাটাগরি নির্বাচন করুন।');
      return;
    }
    const cat = categories.find((c) => c.id === targetCatId);
    const count = Store.setCategoryDiscount(targetCatId, pct);
    if (pct > 0) {
      showToast(
        `"${cat?.name_bn || cat?.name}" ক্যাটাগরির ${count} টি খাবারে ${pct}% ছাড় চালু হয়েছে!`
      );
    } else {
      showToast(
        `"${cat?.name_bn || cat?.name}" ক্যাটাগরির সকল খাবারের ছাড় প্রত্যাহার করা হয়েছে!`
      );
    }
  };

  const handleDelete = (id: string, foodName: string) => {
    Store.deleteFood(id);
    setFoods(Store.getFoods());
    showToast(`"${foodName}" খাবারটি মুছে ফেলা হয়েছে।`);
  };

  const handleToggleAvailability = (id: string) => {
    Store.toggleFoodAvailability(id);
  };

  return (
    <div className="bg-[#F6F7FB] min-h-full p-4 sm:p-6 lg:p-8 space-y-5">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed top-5 right-5 z-50 max-w-md bg-[#1E2026] text-white px-4 py-3 rounded-xl shadow-xl border border-slate-700 flex items-center gap-3 animate-in fade-in slide-in-from-top-2 duration-200">
          <Check className="w-4 h-4 text-emerald-400 shrink-0" />
          <span className="text-xs font-semibold leading-relaxed">{toastMessage}</span>
          <button
            onClick={() => setToastMessage(null)}
            className="text-slate-400 hover:text-white ml-auto"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Top Header (Screen 4 Style) */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl sm:text-[26px] font-extrabold tracking-tight text-[#1E2026]">
              {lang === 'bn' ? 'খাবার ম্যানেজমেন্ট' : 'Foods Management'}
            </h1>
            <span className="px-2.5 py-0.5 rounded-full bg-white border border-slate-200 text-slate-600 font-mono text-xs font-bold tabular-nums">
              {foods.length}
            </span>
          </div>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            {lang === 'bn'
              ? 'সকল রেস্তোরাঁর খাবার যোগ, এডিট ও ডিসকাউন্ট নিয়ন্ত্রণ করুন'
              : 'Add, edit, toggle status & control discounts across menus'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setIsBulkOpen((prev) => !prev)}
            className={`px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer border ${
              isBulkOpen
                ? 'bg-[#1E2026] text-white border-[#1E2026]'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
            }`}
          >
            <Percent className="w-3.5 h-3.5 text-[#FF6B1A]" />
            <span>Bulk Discount</span>
            {isBulkOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>

          <button
            type="button"
            onClick={handleOpenAdd}
            className="px-4 py-2.5 rounded-xl bg-[#FF6B1A] hover:bg-[#E85B0D] text-white text-xs sm:text-sm font-bold transition-all shadow-xs flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add Food</span>
          </button>
        </div>
      </div>

      {/* Bulk Discount Panel (Collapsible & Clean) */}
      {isBulkOpen && (
        <div className="bg-white p-4 sm:p-5 rounded-2xl border border-orange-200/80 shadow-xs space-y-4 animate-in fade-in slide-in-from-top-2 duration-200">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                <Percent className="w-4 h-4 text-[#FF6B1A]" />
                <span>একসাথে ছাড় প্রয়োগ বা বাতিল করুন</span>
              </h3>
              <p className="text-[11px] text-slate-500">
                এক ক্লিকে সম্পূর্ণ রেস্তোরাঁ বা ক্যাটাগরির খাবারে ছাড় চালু বা বন্ধ করুন
              </p>
            </div>

            {/* Segmented Mode Selector */}
            <div className="inline-flex rounded-xl bg-slate-100 p-0.5 self-start sm:self-auto">
              <button
                type="button"
                onClick={() => setBulkMode('restaurant')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${
                  bulkMode === 'restaurant'
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <StoreIcon className="w-3.5 h-3.5 text-[#FF6B1A]" />
                <span>রেস্তোরাঁ ভিত্তিক</span>
              </button>
              <button
                type="button"
                onClick={() => setBulkMode('category')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${
                  bulkMode === 'category'
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Layers className="w-3.5 h-3.5 text-emerald-600" />
                <span>ক্যাটাগরি ভিত্তিক</span>
              </button>
            </div>
          </div>

          {bulkMode === 'restaurant' ? (
            <div className="flex flex-col md:flex-row items-stretch md:items-center gap-3">
              <div className="flex-1">
                <select
                  value={bulkRestaurantId}
                  onChange={(e) => setBulkRestaurantId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-800 focus:bg-white focus:outline-hidden focus:border-[#FF6B1A]"
                >
                  <option value="">রেস্তোরাঁ নির্বাচন করুন</option>
                  {restaurants.map((r) => {
                    const count = foods.filter((f) => f.restaurant_id === r.id).length;
                    return (
                      <option key={r.id} value={r.id}>
                        {r.name_bn} ({count} টি খাবার)
                      </option>
                    );
                  })}
                </select>
              </div>

              <div className="flex items-center gap-2">
                <div className="relative">
                  <input
                    type="number"
                    min={1}
                    max={90}
                    value={bulkRestaurantDiscount}
                    onChange={(e) => setBulkRestaurantDiscount(e.target.value)}
                    className="w-20 px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-mono font-bold text-center focus:outline-hidden focus:border-[#FF6B1A]"
                    placeholder="10"
                  />
                  <span className="absolute right-2 top-1/2 -translate-y-1/2 text-xs text-slate-400 font-bold">
                    %
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    handleApplyRestaurantBulkDiscount(Number(bulkRestaurantDiscount) || 0)
                  }
                  className="px-4 py-2 rounded-xl bg-[#FF6B1A] hover:bg-[#E85B0D] text-white text-xs font-bold transition-all cursor-pointer whitespace-nowrap"
                >
                  ছাড় চালু করুন
                </button>

                <button
                  type="button"
                  onClick={() => handleApplyRestaurantBulkDiscount(0)}
                  className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition-all cursor-pointer whitespace-nowrap flex items-center gap-1.5"
                >
                  <RotateCcw className="w-3.5 h-3.5 text-slate-500" />
                  <span>ছাড় বন্ধ</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-col md:flex-row items-stretch md:items-center gap-3">
              <div className="flex-1">
                <select
                  value={bulkCategoryId}
                  onChange={(e) => setBulkCategoryId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-800 focus:bg-white focus:outline-hidden focus:border-[#FF6B1A]"
                >
                  <option value="">ক্যাটাগরি নির্বাচন করুন</option>
                  {categories.map((c) => {
                    const count = foods.filter((f) => f.category_id === c.id).length;
                    return (
                      <option key={c.id} value={c.id}>
                        {c.name_bn} ({count} টি খাবার)
                      </option>
                    );
                  })}
                </select>
              </div>

              <div className="flex items-center gap-2">
                <div className="relative">
                  <input
                    type="number"
                    min={1}
                    max={90}
                    value={bulkCategoryDiscount}
                    onChange={(e) => setBulkCategoryDiscount(e.target.value)}
                    className="w-20 px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-mono font-bold text-center focus:outline-hidden focus:border-[#FF6B1A]"
                    placeholder="10"
                  />
                  <span className="absolute right-2 top-1/2 -translate-y-1/2 text-xs text-slate-400 font-bold">
                    %
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    handleApplyCategoryBulkDiscount(Number(bulkCategoryDiscount) || 0)
                  }
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-all cursor-pointer whitespace-nowrap"
                >
                  ছাড় চালু করুন
                </button>

                <button
                  type="button"
                  onClick={() => handleApplyCategoryBulkDiscount(0)}
                  className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition-all cursor-pointer whitespace-nowrap flex items-center gap-1.5"
                >
                  <RotateCcw className="w-3.5 h-3.5 text-slate-500" />
                  <span>ছাড় বন্ধ</span>
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Unified Filter & Search Bar */}
      <div className="bg-white p-3.5 sm:p-4 rounded-2xl border border-slate-200/90 shadow-2xs space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5">
          {/* Search box */}
          <div className="sm:col-span-2 lg:col-span-6 relative">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="খাবারের নাম দিয়ে খুঁজুন..."
              className="w-full pl-10 pr-8 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs sm:text-sm text-slate-900 focus:bg-white focus:outline-hidden focus:border-[#FF6B1A]"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Restaurant Filter */}
          <div className="lg:col-span-3">
            <select
              value={restaurantFilter}
              onChange={(e) => setRestaurantFilter(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-800 focus:bg-white focus:outline-hidden focus:border-[#FF6B1A]"
            >
              <option value="all">সকল রেস্তোরাঁ ({foods.length})</option>
              {restaurants.map((r) => {
                const count = foods.filter((f) => f.restaurant_id === r.id).length;
                return (
                  <option key={r.id} value={r.id}>
                    {r.name_bn} ({count})
                  </option>
                );
              })}
            </select>
          </div>

          {/* Category Filter */}
          <div className="lg:col-span-3">
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-800 focus:bg-white focus:outline-hidden focus:border-[#FF6B1A]"
            >
              <option value="all">সকল ক্যাটাগরি</option>
              {categories.map((c) => {
                const count = foods.filter((f) => f.category_id === c.id).length;
                return (
                  <option key={c.id} value={c.id}>
                    {c.name_bn} ({count})
                  </option>
                );
              })}
            </select>
          </div>
        </div>

        {/* Filter status row */}
        <div className="flex items-center justify-between pt-1 border-t border-slate-100 text-xs text-slate-500">
          <span>
            প্রদর্শিত হচ্ছে: <strong className="text-slate-800 font-bold">{filteredFoods.length}</strong> / মোট {foods.length} টি খাবার
          </span>
          {(search || restaurantFilter !== 'all' || categoryFilter !== 'all') && (
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setRestaurantFilter('all');
                setCategoryFilter('all');
              }}
              className="text-[#FF6B1A] hover:underline font-bold text-xs"
            >
              ফিল্টার মুছুন
            </button>
          )}
        </div>
      </div>

      {/* Foods Listing */}
      {filteredFoods.length > 0 ? (
        <>
          {/* Mobile Cards View (clean, touch-friendly, eliminates horizontal scroll) */}
          <div className="md:hidden space-y-3">
            {filteredFoods.map((food) => {
              const cat = categories.find((c) => c.id === food.category_id);
              const rest = restaurants.find((r) => r.id === food.restaurant_id);
              const hasDiscount = Boolean(food.discount_percent && food.discount_percent > 0);

              return (
                <div
                  key={food.id}
                  className="bg-white p-3.5 rounded-2xl border border-slate-200/90 shadow-2xs space-y-3"
                >
                  <div className="flex items-start gap-3">
                    <img
                      src={food.image_url}
                      alt={food.name}
                      className="w-16 h-16 rounded-xl object-cover bg-slate-100 shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h4 className="font-bold text-slate-900 text-sm leading-snug line-clamp-1">
                            {food.name_bn || food.name}
                          </h4>
                          <p className="text-[11px] text-slate-400 line-clamp-1">
                            {food.name} • {food.preparation_time}
                          </p>
                        </div>
                        <div className="flex flex-col items-end gap-1 shrink-0">
                          <button
                            onClick={() => {
                              Store.setFoodPopularByAdmin(food.id, !food.is_popular);
                            }}
                            className={`p-1.5 rounded-lg border transition-colors ${
                              food.is_popular
                                ? 'bg-amber-50 text-amber-600 border-amber-200'
                                : 'bg-slate-50 text-slate-300 border-slate-200'
                            }`}
                            title={
                              food.popular_mode === 'admin_on'
                                ? 'অ্যাডমিন পিন করা (জনপ্রিয়)'
                                : food.popular_mode === 'admin_off'
                                ? 'অ্যাডমিন বন্ধ করেছে'
                                : 'অটো জনপ্রিয়তা (অর্ডারের ভিত্তিতে)'
                            }
                          >
                            <Star className={`w-3.5 h-3.5 ${food.is_popular ? 'fill-amber-500' : ''}`} />
                          </button>
                          <span className="text-[9px] font-bold text-slate-400">
                            {food.popular_mode === 'admin_on' || food.popular_mode === 'admin_off'
                              ? 'অ্যাডমিন'
                              : `অটো (${foodOrderCounts[food.id] || 0})`}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 mt-1 text-[11px] text-slate-500">
                        <StoreIcon className="w-3 h-3 text-[#FF6B1A] shrink-0" />
                        <span className="truncate">{rest?.name_bn || 'Unknown'}</span>
                        <span>•</span>
                        <span className="truncate text-slate-400">{cat?.name_bn || 'General'}</span>
                      </div>

                      <div className="flex items-baseline gap-2 mt-1.5">
                        <span className="font-extrabold text-slate-900 text-sm font-mono">
                          {formatPrice(food.price)}
                        </span>
                        {Boolean(food.original_price && food.original_price > food.price) && (
                          <span className="text-[11px] text-slate-400 line-through font-mono">
                            {formatPrice(food.original_price!)}
                          </span>
                        )}
                        {hasDiscount && (
                          <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-extrabold">
                            {food.discount_percent}% ছাড়
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Stock Status & Quick Actions */}
                  <div className="flex items-center justify-between pt-2 border-t border-slate-100 gap-2">
                    <button
                      onClick={() => handleToggleAvailability(food.id)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors ${
                        food.is_available
                          ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                          : 'bg-rose-50 text-rose-700 border-rose-200'
                      }`}
                    >
                      {food.is_available ? 'In Stock' : 'Sold Out'}
                    </button>

                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => handleOpenEdit(food)}
                        className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 transition-colors"
                        title="সম্পাদনা করুন"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => handleDelete(food.id, food.name)}
                        className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 transition-colors"
                        title="মুছুন"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Discount Quick Row */}
                  <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center gap-1.5 text-xs">
                    <span className="text-[11px] font-semibold text-slate-500 mr-1">ছাড়:</span>
                    {[5, 10, 15, 20].map((pct) => (
                      <button
                        key={pct}
                        type="button"
                        onClick={() => handleApplyFoodDiscount(food, pct)}
                        className={`px-2 py-1 rounded-md text-[11px] font-bold transition-all ${
                          food.discount_percent === pct
                            ? 'bg-[#FF6B1A] text-white'
                            : 'bg-slate-100 text-slate-700 hover:bg-orange-50'
                        }`}
                      >
                        {pct}%
                      </button>
                    ))}

                    <div className="flex items-center gap-1 ml-auto">
                      <input
                        type="number"
                        min={1}
                        max={90}
                        placeholder="%"
                        value={customItemDiscounts[food.id] || ''}
                        onChange={(e) =>
                          setCustomItemDiscounts((prev) => ({
                            ...prev,
                            [food.id]: e.target.value,
                          }))
                        }
                        className="w-11 px-1.5 py-1 rounded-md border border-slate-200 bg-white text-[11px] font-mono text-center"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const val = Number(customItemDiscounts[food.id]);
                          if (val > 0) handleApplyFoodDiscount(food, val);
                        }}
                        className="px-2 py-1 rounded-md bg-slate-900 text-white text-[11px] font-bold"
                      >
                        দিন
                      </button>

                      {hasDiscount && (
                        <button
                          type="button"
                          onClick={() => handleApplyFoodDiscount(food, 0)}
                          className="px-2 py-1 rounded-md bg-rose-50 text-rose-600 border border-rose-200 text-[11px] font-bold flex items-center gap-1"
                          title="ছাড় বন্ধ করুন"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>বন্ধ</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Desktop Table View */}
          <div className="hidden md:block bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50/80 text-slate-500 uppercase tracking-wider text-[11px] border-b border-slate-100">
                  <tr>
                    <th className="py-3 px-4 font-bold">খাবার ও ছবি</th>
                    <th className="py-3 px-4 font-bold">রেস্তোরাঁ ও ক্যাটাগরি</th>
                    <th className="py-3 px-4 font-bold">মূল্য</th>
                    <th className="py-3 px-4 font-bold">ডিসকাউন্ট নিয়ন্ত্রণ</th>
                    <th className="py-3 px-4 font-bold">স্টক</th>
                    <th className="py-3 px-4 font-bold">জনপ্রিয়</th>
                    <th className="py-3 px-4 font-bold text-right">অ্যাকশন</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredFoods.map((food) => {
                    const cat = categories.find((c) => c.id === food.category_id);
                    const rest = restaurants.find((r) => r.id === food.restaurant_id);
                    const hasDiscount = Boolean(food.discount_percent && food.discount_percent > 0);

                    return (
                      <tr key={food.id} className="hover:bg-slate-50/80 transition-colors">
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-3">
                            <img
                              src={food.image_url}
                              alt={food.name}
                              className="w-11 h-11 rounded-lg object-cover bg-slate-100 shrink-0"
                            />
                            <div className="min-w-0">
                              <div className="font-bold text-slate-800 line-clamp-1">
                                {food.name_bn || food.name}
                              </div>
                              <div className="text-[11px] text-slate-400 line-clamp-1">
                                {food.name} • {food.preparation_time}
                              </div>
                              {hasDiscount && (
                                <span className="inline-block mt-0.5 px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-extrabold">
                                  {food.discount_percent}% ছাড় চলছে
                                </span>
                              )}
                            </div>
                          </div>
                        </td>

                        <td className="py-3.5 px-4">
                          <div className="font-bold text-slate-800 flex items-center gap-1.5">
                            <StoreIcon className="w-3.5 h-3.5 text-[#FF6B1A] shrink-0" />
                            <span>{rest ? rest.name_bn : 'Unknown'}</span>
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            ক্যাটাগরি: {cat?.name_bn || cat?.name || 'General'}
                          </div>
                        </td>

                        <td className="py-3.5 px-4 font-mono tabular-nums">
                          <div className="font-extrabold text-slate-900 text-sm">
                            {formatPrice(food.price)}
                          </div>
                          {Boolean(food.original_price && food.original_price > food.price) && (
                            <div className="text-[11px] text-slate-400 line-through">
                              আসল: {formatPrice(food.original_price!)}
                            </div>
                          )}
                        </td>

                        {/* Interactive Discount Control */}
                        <td className="py-3.5 px-4 min-w-[260px]">
                          <div className="flex flex-wrap items-center gap-1">
                            {[5, 10, 15, 20].map((pct) => (
                              <button
                                key={pct}
                                type="button"
                                onClick={() => handleApplyFoodDiscount(food, pct)}
                                className={`px-2 py-1 rounded-md text-[11px] font-bold transition-colors cursor-pointer ${
                                  food.discount_percent === pct
                                    ? 'bg-[#FF6B1A] text-white'
                                    : 'bg-slate-100 hover:bg-orange-50 text-slate-700 hover:text-[#FF6B1A]'
                                }`}
                              >
                                {pct}%
                              </button>
                            ))}

                            <div className="flex items-center gap-1">
                              <input
                                type="number"
                                min={1}
                                max={90}
                                placeholder="%"
                                value={customItemDiscounts[food.id] || ''}
                                onChange={(e) =>
                                  setCustomItemDiscounts((prev) => ({
                                    ...prev,
                                    [food.id]: e.target.value,
                                  }))
                                }
                                className="w-12 px-1.5 py-1 rounded-md border border-slate-200 bg-white text-[11px] font-mono text-center"
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  const val = Number(customItemDiscounts[food.id]);
                                  if (val > 0) handleApplyFoodDiscount(food, val);
                                }}
                                className="px-2 py-1 rounded-md bg-slate-900 hover:bg-slate-800 text-white text-[10px] font-bold cursor-pointer"
                              >
                                দিন
                              </button>
                            </div>

                            {hasDiscount && (
                              <button
                                type="button"
                                onClick={() => handleApplyFoodDiscount(food, 0)}
                                className="px-2 py-1 rounded-md bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 text-[10px] font-bold cursor-pointer flex items-center gap-1"
                                title="ছাড় প্রত্যাহার করুন"
                              >
                                <RotateCcw className="w-3 h-3" />
                                <span>বন্ধ</span>
                              </button>
                            )}
                          </div>
                        </td>

                        {/* Stock toggle */}
                        <td className="py-3.5 px-4">
                          <button
                            onClick={() => handleToggleAvailability(food.id)}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                              food.is_available
                                ? 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
                                : 'bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100'
                            }`}
                          >
                            {food.is_available ? 'In Stock' : 'Sold Out'}
                          </button>
                        </td>

                        {/* Popular star toggle + Auto reset */}
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-1.5">
                            <button
                              onClick={() => {
                                Store.setFoodPopularByAdmin(food.id, !food.is_popular);
                              }}
                              className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
                                food.is_popular
                                  ? 'bg-amber-50 text-amber-600 border-amber-200'
                                  : 'bg-slate-50 text-slate-300 border-slate-200'
                              }`}
                              title="জনপ্রিয় খাবার হিসেবে সেট/অফ করুন"
                            >
                              <Star className={`w-3.5 h-3.5 ${food.is_popular ? 'fill-amber-500' : ''}`} />
                            </button>
                            <div className="flex flex-col items-start">
                              <span className="text-[10px] font-bold text-slate-500">
                                {food.popular_mode === 'admin_on'
                                  ? 'অ্যাডমিন (চালু)'
                                  : food.popular_mode === 'admin_off'
                                  ? 'অ্যাডমিন (বন্ধ)'
                                  : `অটো (${foodOrderCounts[food.id] || 0} অর্ডার)`}
                              </span>
                              {(food.popular_mode === 'admin_on' || food.popular_mode === 'admin_off') && (
                                <button
                                  type="button"
                                  onClick={() => Store.setFoodPopularByAdmin(food.id, 'auto')}
                                  className="text-[9px] font-bold text-[#FF6B1A] hover:underline cursor-pointer"
                                >
                                  অটো মোড করুন
                                </button>
                              )}
                            </div>
                          </div>
                        </td>

                        {/* Actions */}
                        <td className="py-3.5 px-4 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              onClick={() => handleOpenEdit(food)}
                              className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 transition-colors cursor-pointer"
                              title="সম্পাদনা করুন"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => handleDelete(food.id, food.name)}
                              className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 transition-colors cursor-pointer"
                              title="মুছুন"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200/90 p-12 text-center text-slate-500 space-y-3">
          <div className="w-12 h-12 rounded-xl bg-orange-50 border border-orange-100 flex items-center justify-center mx-auto text-[#FF6B1A]">
            <UtensilsCrossed className="w-6 h-6" />
          </div>
          <h4 className="text-sm font-bold text-slate-800">
            কোনো খাবার পাওয়া যায়নি
          </h4>
          <p className="text-xs text-slate-400 max-w-md mx-auto">
            অনুসন্ধান ফিল্টার পরিবর্তন করুন অথবা রেস্তোরাঁ মালিকদের পোর্টাল থেকে নতুন খাবার যোগ করতে বলুন।
          </p>
        </div>
      )}

      {/* Add / Edit Food Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-xl w-full p-6 shadow-2xl border border-slate-200 max-h-[90vh] overflow-y-auto space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-[#1E2026]">
                {editingFood ? 'খাবার ও ডিসকাউন্ট সম্পাদনা করুন' : 'নতুন খাবার যোগ করুন'}
              </h3>
              <button
                onClick={() => setIsModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveFood} className="space-y-4">
              {!editingFood && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    রেস্তোরাঁ নির্বাচন করুন *
                  </label>
                  <select
                    value={restaurantId}
                    onChange={(e) => setRestaurantId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-medium focus:bg-white focus:outline-hidden focus:border-[#FF6B1A]"
                  >
                    {restaurants.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name_bn || r.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    খাবারের নাম (English) *
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs focus:bg-white focus:outline-hidden focus:border-[#FF6B1A]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    খাবারের নাম (বাংলা) *
                  </label>
                  <input
                    type="text"
                    required
                    value={nameBn}
                    onChange={(e) => setNameBn(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs focus:bg-white focus:outline-hidden focus:border-[#FF6B1A]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    মূল্য (৳) *
                  </label>
                  <input
                    type="number"
                    required
                    min={1}
                    value={price}
                    onChange={(e) => setPrice(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-mono font-bold focus:bg-white focus:outline-hidden focus:border-[#FF6B1A]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#FF6B1A] mb-1">
                    ডিসকাউন্ট (%)
                  </label>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      min={0}
                      max={90}
                      value={discountPercent}
                      onChange={(e) => setDiscountPercent(Number(e.target.value))}
                      className="w-full px-3 py-2 rounded-xl border border-orange-300 bg-orange-50/40 text-xs font-mono font-bold focus:bg-white focus:outline-hidden focus:border-[#FF6B1A]"
                    />
                    {discountPercent > 0 && (
                      <button
                        type="button"
                        onClick={() => setDiscountPercent(0)}
                        className="px-2.5 py-2 rounded-xl bg-slate-100 text-slate-600 border border-slate-200 text-[11px] font-bold whitespace-nowrap cursor-pointer hover:bg-slate-200"
                      >
                        বন্ধ
                      </button>
                    )}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    ক্যাটাগরি *
                  </label>
                  <select
                    value={categoryId}
                    onChange={(e) => setCategoryId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-medium focus:bg-white focus:outline-hidden focus:border-[#FF6B1A]"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name_bn}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {discountPercent > 0 && (
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-900 flex items-center justify-between">
                  <span>
                    {discountPercent}% ছাড়ের পর গ্রাহক মূল্য:{' '}
                    <strong className="text-sm font-mono">
                      {formatPrice(Math.max(1, Math.round((price * (100 - discountPercent)) / 100)))}
                    </strong>{' '}
                    <span className="line-through text-slate-400 ml-1">{formatPrice(price)}</span>
                  </span>
                </div>
              )}

              <DirectImageUpload
                value={imageUrl}
                onChange={setImageUrl}
                label="খাবারের ছবি *"
                required
              />

              <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
                <label className="flex items-center gap-2 cursor-pointer text-xs font-bold text-slate-700">
                  <input
                    type="checkbox"
                    checked={isAvailable}
                    onChange={(e) => setIsAvailable(e.target.checked)}
                    className="w-4 h-4 text-[#FF6B1A] rounded"
                  />
                  <span>স্টকে আছে</span>
                </label>

                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-slate-700">জনপ্রিয় স্ট্যাটাস:</span>
                  <select
                    value={popularMode}
                    onChange={(e) => {
                      const nextMode = e.target.value as 'auto' | 'admin_on' | 'admin_off';
                      setPopularMode(nextMode);
                      if (nextMode === 'admin_on') setIsPopular(true);
                      if (nextMode === 'admin_off') setIsPopular(false);
                    }}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-xs font-bold text-slate-800 focus:outline-hidden focus:border-[#FF6B1A]"
                  >
                    <option value="auto">অটো (অর্ডারের ভিত্তিতে)</option>
                    <option value="admin_on">অ্যাডমিন — জনপ্রিয় চালু</option>
                    <option value="admin_off">অ্যাডমিন — জনপ্রিয় বন্ধ</option>
                  </select>
                </div>
              </div>

              <div className="pt-4 border-t border-slate-100 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-[#FF6B1A] hover:bg-[#E85B0D] text-white text-xs font-bold transition-all shadow-xs cursor-pointer"
                >
                  সংরক্ষণ করুন
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
