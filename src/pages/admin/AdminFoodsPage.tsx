import {
  Check,
  Edit2,
  Filter,
  Layers,
  Percent,
  Search,
  Star,
  Store as StoreIcon,
  Trash2,
  UtensilsCrossed,
  X,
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
}) => {
  const { lang, t, formatPrice } = useLanguage();
  const [foods, setFoods] = useState<Food[]>(() => Store.getFoods());
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [restaurantFilter, setRestaurantFilter] = useState(initialRestaurantId || 'all');
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Bulk Discount Controls State
  const [bulkRestaurantId, setBulkRestaurantId] = useState<string>('');
  const [bulkRestaurantDiscount, setBulkRestaurantDiscount] = useState<string>('10');
  const [bulkCategoryId, setBulkCategoryId] = useState<string>('');
  const [bulkCategoryDiscount, setBulkCategoryDiscount] = useState<string>('10');
  const [customItemDiscounts, setCustomItemDiscounts] = useState<Record<string, string>>({});

  // Edit Modal State (Admin edits existing food items or discounts; Admin does NOT add new foods)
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
  const [prepTime, setPrepTime] = useState('20 mins');

  const categories = Store.getCategories();
  const restaurants = Store.getRestaurants();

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
    setPrepTime(food.preparation_time || '20 mins');
    setIsModalOpen(true);
  };

  const handleSaveFood = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingFood) return;

    const basePrice = Math.max(1, Number(price) || 0);
    const cleanDiscount = Math.max(0, Math.min(90, Math.round(Number(discountPercent) || 0)));
    const finalPrice =
      cleanDiscount > 0
        ? Math.max(1, Math.round((basePrice * (100 - cleanDiscount)) / 100))
        : basePrice;

    const foodData: Food = {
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
      is_popular: isPopular,
      preparation_time: prepTime.trim(),
    };

    Store.saveFood(foodData);
    setIsModalOpen(false);
    showToast(
      lang === 'bn'
        ? `✅ "${foodData.name_bn}" খাবারের তথ্য ও ডিসকাউন্ট সফলভাবে আপডেট হয়েছে!`
        : `✅ "${foodData.name}" updated successfully!`
    );
  };

  const handleApplyFoodDiscount = (food: Food, pct: number) => {
    const updated = Store.setFoodDiscount(food.id, pct);
    if (!updated) return;
    if (pct > 0) {
      showToast(
        lang === 'bn'
          ? `✅ "${food.name_bn}" খাবারে ${pct}% ডিসকাউন্ট দেওয়া হয়েছে (নতুন মূল্য: ${formatPrice(updated.price)})!`
          : `✅ Applied ${pct}% discount to "${food.name}"!`
      );
    } else {
      showToast(
        lang === 'bn'
          ? `✂️ "${food.name_bn}" খাবারের ডিসকাউন্ট কেটে দেওয়া হয়েছে (মূল্য: ${formatPrice(updated.price)})!`
          : `✂️ Removed discount from "${food.name}"!`
      );
    }
  };

  const handleApplyRestaurantBulkDiscount = (pct: number) => {
    const targetRestId = bulkRestaurantId || (restaurantFilter !== 'all' ? restaurantFilter : '');
    if (!targetRestId) {
      showToast('⚠️ অনুগ্রহ করে প্রথমে একটি রেস্তোরাঁ নির্বাচন করুন।');
      return;
    }
    const rest = restaurants.find((r) => r.id === targetRestId);
    const count = Store.setRestaurantDiscount(targetRestId, pct);
    if (pct > 0) {
      showToast(
        `✅ "${rest?.name_bn || rest?.name}" রেস্তোরাঁর মোট ${count} টি খাবারে ${pct}% ডিসকাউন্ট চালু করা হয়েছে!`
      );
    } else {
      showToast(
        `✂️ "${rest?.name_bn || rest?.name}" রেস্তোরাঁর সকল খাবারের ডিসকাউন্ট কেটে দেওয়া (বন্ধ করা) হয়েছে!`
      );
    }
  };

  const handleApplyCategoryBulkDiscount = (pct: number) => {
    const targetCatId = bulkCategoryId || (categoryFilter !== 'all' ? categoryFilter : '');
    if (!targetCatId) {
      showToast('⚠️ অনুগ্রহ করে প্রথমে একটি ক্যাটাগরি নির্বাচন করুন।');
      return;
    }
    const cat = categories.find((c) => c.id === targetCatId);
    const count = Store.setCategoryDiscount(targetCatId, pct);
    if (pct > 0) {
      showToast(
        `✅ "${cat?.name_bn || cat?.name}" ক্যাটাগরির মোট ${count} টি খাবারে ${pct}% ডিসকাউন্ট চালু করা হয়েছে!`
      );
    } else {
      showToast(
        `✂️ "${cat?.name_bn || cat?.name}" ক্যাটাগরির সকল খাবারের ডিসকাউন্ট কেটে দেওয়া (বন্ধ করা) হয়েছে!`
      );
    }
  };

  const handleDelete = (id: string, foodName: string) => {
    if (confirm(`Are you sure you want to delete "${foodName}"?`)) {
      Store.deleteFood(id);
    }
  };

  const handleToggleAvailability = (id: string) => {
    Store.toggleFoodAvailability(id);
  };

  return (
    <div className="p-4 sm:p-8 space-y-6">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed top-5 right-5 z-50 max-w-md bg-slate-900 text-white px-4 py-3 rounded-xl shadow-xl border border-slate-700 flex items-center gap-3 animate-in fade-in slide-in-from-top-2 duration-200">
          <Check className="w-5 h-5 text-emerald-400 shrink-0" />
          <span className="text-xs font-semibold leading-relaxed">{toastMessage}</span>
          <button
            onClick={() => setToastMessage(null)}
            className="text-slate-400 hover:text-white ml-auto"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Top Header (No Add Food Button — Restaurants add their own foods) */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#202124]">
            খাবার ও ডিসকাউন্ট নিয়ন্ত্রণ ({t('admin.foods')})
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            রেস্তোরাঁ মালিকরা নিজেদের প্যানেল থেকে খাবার যুক্ত করবেন। অ্যাডমিন এখান থেকে যেকোনো খাবার, রেস্তোরাঁ বা ক্যাটাগরিতে ডিসকাউন্ট দিতে বা কাটতে পারবেন।
          </p>
        </div>

        <div className="px-3.5 py-2 rounded-xl bg-orange-50 border border-orange-200 text-xs font-bold text-[#FF6B1A] flex items-center gap-2 self-start sm:self-auto">
          <Percent className="w-4 h-4 shrink-0" />
          <span>ডিসকাউন্ট কন্ট্রোল মোড সক্রিয়</span>
        </div>
      </div>

      {/* Admin Bulk Discount Control Panel (Restaurant-wide & Category-wide) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* 1. Restaurant-wide Discount Control */}
        <div className="bg-white p-4 rounded-2xl border border-orange-200 shadow-2xs space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-orange-50 text-[#FF6B1A] flex items-center justify-center">
                <StoreIcon className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-xs sm:text-sm font-extrabold text-slate-900">
                  রেস্তোরাঁ অনুযায়ী ডিসকাউন্ট দিন বা কাটুন
                </h3>
                <p className="text-[11px] text-slate-500">
                  নির্বাচিত রেস্তোরাঁর সব খাবারে একসাথে ছাড় চালু বা বন্ধ করুন
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <select
              value={bulkRestaurantId}
              onChange={(e) => setBulkRestaurantId(e.target.value)}
              className="flex-1 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-slate-800 focus:bg-white focus:outline-hidden focus:border-[#FF6B1A]"
            >
              <option value="">-- রেস্তোরাঁ নির্বাচন করুন --</option>
              {restaurants.map((r) => {
                const count = foods.filter((f) => f.restaurant_id === r.id).length;
                return (
                  <option key={r.id} value={r.id}>
                    {r.name_bn} ({r.name}) — {count} টি খাবার
                  </option>
                );
              })}
            </select>

            <div className="flex items-center gap-1.5">
              <input
                type="number"
                min={1}
                max={90}
                value={bulkRestaurantDiscount}
                onChange={(e) => setBulkRestaurantDiscount(e.target.value)}
                className="w-16 px-2.5 py-2 rounded-xl border border-slate-200 bg-white text-xs font-mono font-bold text-center focus:outline-hidden focus:border-[#FF6B1A]"
                placeholder="%"
              />
              <button
                type="button"
                onClick={() =>
                  handleApplyRestaurantBulkDiscount(Number(bulkRestaurantDiscount) || 0)
                }
                className="px-3 py-2 rounded-xl bg-[#FF6B1A] hover:bg-[#E85B0D] text-white text-xs font-extrabold cursor-pointer whitespace-nowrap"
              >
                % ছাড় দিন
              </button>
              <button
                type="button"
                onClick={() => handleApplyRestaurantBulkDiscount(0)}
                className="px-3 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 text-xs font-extrabold cursor-pointer whitespace-nowrap"
              >
                ✂️ ডিসকাউন্ট কাটুন
              </button>
            </div>
          </div>
        </div>

        {/* 2. Category-wide Discount Control */}
        <div className="bg-white p-4 rounded-2xl border border-emerald-200 shadow-2xs space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
                <Layers className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-xs sm:text-sm font-extrabold text-slate-900">
                  ক্যাটাগরি অনুযায়ী ডিসকাউন্ট দিন বা কাটুন
                </h3>
                <p className="text-[11px] text-slate-500">
                  নির্বাচিত ক্যাটাগরির সব খাবারে একসাথে ছাড় চালু বা বন্ধ করুন
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <select
              value={bulkCategoryId}
              onChange={(e) => setBulkCategoryId(e.target.value)}
              className="flex-1 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-slate-800 focus:bg-white focus:outline-hidden focus:border-[#FF6B1A]"
            >
              <option value="">-- ক্যাটাগরি নির্বাচন করুন --</option>
              {categories.map((c) => {
                const count = foods.filter((f) => f.category_id === c.id).length;
                return (
                  <option key={c.id} value={c.id}>
                    {c.name_bn} ({c.name}) — {count} টি খাবার
                  </option>
                );
              })}
            </select>

            <div className="flex items-center gap-1.5">
              <input
                type="number"
                min={1}
                max={90}
                value={bulkCategoryDiscount}
                onChange={(e) => setBulkCategoryDiscount(e.target.value)}
                className="w-16 px-2.5 py-2 rounded-xl border border-slate-200 bg-white text-xs font-mono font-bold text-center focus:outline-hidden focus:border-[#FF6B1A]"
                placeholder="%"
              />
              <button
                type="button"
                onClick={() => handleApplyCategoryBulkDiscount(Number(bulkCategoryDiscount) || 0)}
                className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold cursor-pointer whitespace-nowrap"
              >
                % ছাড় দিন
              </button>
              <button
                type="button"
                onClick={() => handleApplyCategoryBulkDiscount(0)}
                className="px-3 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 text-xs font-extrabold cursor-pointer whitespace-nowrap"
              >
                ✂️ ডিসকাউন্ট কাটুন
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Quick Restaurant Tabs Bar */}
      <div className="bg-white p-3.5 rounded-2xl border border-slate-200/90 shadow-2xs space-y-2">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700">
            <StoreIcon className="w-4 h-4 text-[#FF6B1A]" />
            <span>রেস্তোরাঁ অনুযায়ী ফিল্টার / Filter by Restaurant:</span>
          </div>
          <span className="text-[11px] text-slate-400 font-medium">
            দেখাচ্ছে: {filteredFoods.length} / মোট {foods.length} টি
          </span>
        </div>

        <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
          <button
            onClick={() => setRestaurantFilter('all')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition-colors flex items-center gap-1.5 cursor-pointer ${
              restaurantFilter === 'all'
                ? 'bg-[#202124] text-white shadow-2xs'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <span>সকল রেস্তোরাঁ</span>
            <span className="font-mono text-[10px] opacity-80">({foods.length})</span>
          </button>

          {restaurants.map((r) => {
            const count = foods.filter((f) => f.restaurant_id === r.id).length;
            const isSelected = restaurantFilter === r.id;
            return (
              <button
                key={r.id}
                onClick={() => {
                  setRestaurantFilter(r.id);
                  setBulkRestaurantId(r.id);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition-colors flex items-center gap-1.5 cursor-pointer ${
                  isSelected
                    ? 'bg-[#FF6B1A] text-white shadow-2xs'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                <span>{r.name_bn}</span>
                <span className="font-mono text-[10px] opacity-80">({count})</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Search & Category Filter Row */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-2xs space-y-3">
        <div className="flex flex-col sm:flex-row items-center gap-3">
          <div className="relative flex-1 w-full">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="খাবারের নাম দিয়ে খুঁজুন (বাংলা বা ইংরেজি)..."
              className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs sm:text-sm focus:bg-white focus:outline-hidden focus:border-[#FF6B1A]"
            />
          </div>

          {search && (
            <button
              onClick={() => setSearch('')}
              className="text-xs text-slate-500 hover:text-slate-800"
            >
              Clear
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100">
          {/* Restaurant Filter Dropdown */}
          <div className="flex items-center gap-2">
            <StoreIcon className="w-4 h-4 text-[#FF6B1A] shrink-0" />
            <span className="text-xs font-bold text-slate-700 whitespace-nowrap">রেস্তোরাঁ:</span>
            <select
              value={restaurantFilter}
              onChange={(e) => {
                setRestaurantFilter(e.target.value);
                if (e.target.value !== 'all') setBulkRestaurantId(e.target.value);
              }}
              className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 text-xs font-medium text-slate-800 focus:outline-hidden focus:border-[#FF6B1A]"
            >
              <option value="all">সকল রেস্তোরাঁ / All Restaurants ({foods.length})</option>
              {restaurants.map((r) => {
                const count = foods.filter((f) => f.restaurant_id === r.id).length;
                return (
                  <option key={r.id} value={r.id}>
                    {r.name_bn} ({r.name}) — {count} items
                  </option>
                );
              })}
            </select>
          </div>

          {/* Category Filter */}
          <div className="flex items-center gap-2">
            <Filter className="w-4 h-4 text-slate-400 shrink-0" />
            <span className="text-xs font-bold text-slate-700 whitespace-nowrap">ক্যাটাগরি:</span>
            <select
              value={categoryFilter}
              onChange={(e) => {
                setCategoryFilter(e.target.value);
                if (e.target.value !== 'all') setBulkCategoryId(e.target.value);
              }}
              className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 text-xs font-medium text-slate-800 focus:outline-hidden focus:border-[#FF6B1A]"
            >
              <option value="all">সকল ক্যাটাগরি / All Categories ({foods.length})</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name_bn} ({c.name})
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Foods Table */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden">
        {filteredFoods.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50/80 text-slate-500 uppercase tracking-wider text-[11px] border-b border-slate-100">
                <tr>
                  <th className="py-3 px-4 font-bold">Item & Photo</th>
                  <th className="py-3 px-4 font-bold">Category & Restaurant</th>
                  <th className="py-3 px-4 font-bold">মূল্য (Price)</th>
                  <th className="py-3 px-4 font-bold">ডিসকাউন্ট নিয়ন্ত্রণ (Give / Cut Discount)</th>
                  <th className="py-3 px-4 font-bold">Availability</th>
                  <th className="py-3 px-4 font-bold">Popular</th>
                  <th className="py-3 px-4 font-bold text-right">Actions</th>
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
                            className="w-12 h-12 rounded-lg object-cover bg-slate-100 shrink-0"
                          />
                          <div className="min-w-0">
                            <div className="font-bold text-slate-800 line-clamp-1">
                              {food.name_bn || food.name}
                            </div>
                            <div className="text-[11px] text-slate-400 line-clamp-1">
                              {food.name} • {food.preparation_time}
                            </div>
                            {hasDiscount && (
                              <span className="inline-block mt-0.5 px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-extrabold">
                                {food.discount_percent}% ছাড় চলছে
                              </span>
                            )}
                          </div>
                        </div>
                      </td>

                      <td className="py-3.5 px-4">
                        <div className="font-bold text-slate-800">
                          {rest ? rest.name_bn : 'Unknown Restaurant'}
                        </div>
                        <div className="text-[11px] text-slate-500">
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

                      {/* Interactive Per-Food Discount Control */}
                      <td className="py-3.5 px-4 min-w-[270px]">
                        <div className="flex flex-wrap items-center gap-1">
                          {[5, 10, 15, 20, 25].map((pct) => (
                            <button
                              key={pct}
                              type="button"
                              onClick={() => handleApplyFoodDiscount(food, pct)}
                              className={`px-2 py-1 rounded-md text-[11px] font-extrabold transition-colors cursor-pointer ${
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
                              className="px-2 py-1 rounded-md bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 text-[10px] font-extrabold cursor-pointer"
                              title="ডিসকাউন্ট কেটে দিন"
                            >
                              ✂️ কাটুন (Off)
                            </button>
                          )}
                        </div>
                      </td>

                      {/* Availability Toggle */}
                      <td className="py-3.5 px-4">
                        <button
                          onClick={() => handleToggleAvailability(food.id)}
                          className={`px-2.5 py-1 rounded-full text-[11px] font-bold border transition-colors cursor-pointer ${
                            food.is_available
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
                              : 'bg-red-50 text-red-700 border-red-200 hover:bg-red-100'
                          }`}
                        >
                          {food.is_available ? 'In Stock' : 'Sold Out'}
                        </button>
                      </td>

                      {/* Popular Toggle */}
                      <td className="py-3.5 px-4">
                        <button
                          onClick={() => {
                            Store.saveFood({ ...food, is_popular: !food.is_popular });
                          }}
                          className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
                            food.is_popular
                              ? 'bg-amber-50 text-amber-600 border-amber-200'
                              : 'bg-slate-50 text-slate-300 border-slate-200'
                          }`}
                          title="Toggle Popular Badge"
                        >
                          <Star className={`w-3.5 h-3.5 ${food.is_popular ? 'fill-amber-500' : ''}`} />
                        </button>
                      </td>

                      <td className="py-3.5 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => handleOpenEdit(food)}
                            className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 transition-colors cursor-pointer"
                            title="Edit Food & Discount"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => handleDelete(food.id, food.name)}
                            className="p-1.5 rounded-lg bg-red-50 hover:bg-red-100 text-red-600 transition-colors cursor-pointer"
                            title="Delete Food"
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
        ) : (
          <div className="p-12 text-center text-slate-500 space-y-3">
            <div className="w-12 h-12 rounded-xl bg-orange-50 border border-orange-100 flex items-center justify-center mx-auto text-[#FF6B1A]">
              <UtensilsCrossed className="w-6 h-6" />
            </div>
            <h4 className="text-sm font-bold text-slate-800">
              কোনো খাবার এখনো যুক্ত করা হয়নি / No Foods Added Yet
            </h4>
            <p className="text-xs text-slate-400 max-w-md mx-auto">
              খাবার যোগ করার দায়িত্ব রেস্তোরাঁর। রেস্তোরাঁ মালিকরা তাদের পার্টনার পোর্টাল থেকে খাবার যোগ করলে সেগুলো এখানে দেখা যাবে এবং আপনি ডিসকাউন্ট নিয়ন্ত্রণ করতে পারবেন।
            </p>
          </div>
        )}
      </div>

      {/* Edit Existing Food & Discount Modal */}
      {isModalOpen && editingFood && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-xl w-full p-6 shadow-2xl border border-slate-200 max-h-[90vh] overflow-y-auto space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-lg font-bold text-slate-900">
                খাবার ও ডিসকাউন্ট সম্পাদনা করুন / Edit Food & Discount
              </h3>
              <button
                onClick={() => setIsModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveFood} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Food Name (English) *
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
                    আসল মূল্য / Base Price (৳) *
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
                    ডিসকাউন্ট (Discount %)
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
                        className="px-2.5 py-2 rounded-xl bg-rose-50 text-rose-600 border border-rose-200 text-[11px] font-bold whitespace-nowrap cursor-pointer"
                      >
                        Off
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
                        {c.name_bn} ({c.name})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {discountPercent > 0 && (
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-900 flex items-center justify-between">
                  <span>
                    🎉 {discountPercent}% ডিসকাউন্ট পর গ্রাহকের মূল্য হবে:{' '}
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
                label="খাবারের ছবি পরিবর্তন করুন / Food Photo *"
                required
              />

              <div className="flex items-center gap-6 pt-2">
                <label className="flex items-center gap-2 cursor-pointer text-xs font-bold text-slate-700">
                  <input
                    type="checkbox"
                    checked={isAvailable}
                    onChange={(e) => setIsAvailable(e.target.checked)}
                    className="w-4 h-4 text-[#FF6B1A] rounded"
                  />
                  <span>Currently Available (In Stock)</span>
                </label>

                <label className="flex items-center gap-2 cursor-pointer text-xs font-bold text-slate-700">
                  <input
                    type="checkbox"
                    checked={isPopular}
                    onChange={(e) => setIsPopular(e.target.checked)}
                    className="w-4 h-4 text-[#FF6B1A] rounded"
                  />
                  <span>Mark as Popular Food</span>
                </label>
              </div>

              <div className="pt-4 border-t border-slate-100 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-[#FF6B1A] hover:bg-[#E85B0D] text-white text-xs font-bold transition-all shadow-xs cursor-pointer"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
