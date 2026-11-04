import {
  Check,
  Edit2,
  Filter,
  Image as ImageIcon,
  Plus,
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
  autoOpenAdd,
}) => {
  const { lang, t, formatPrice } = useLanguage();
  const [foods, setFoods] = useState<Food[]>(() => Store.getFoods());
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [restaurantFilter, setRestaurantFilter] = useState(initialRestaurantId || 'all');
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingFood, setEditingFood] = useState<Food | null>(null);

  // Form Fields
  const [name, setName] = useState('');
  const [nameBn, setNameBn] = useState('');
  const [desc, setDesc] = useState('');
  const [descBn, setDescBn] = useState('');
  const [price, setPrice] = useState(150);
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
    }
    if (autoOpenAdd) {
      handleOpenAdd(initialRestaurantId);
    }
  }, [initialRestaurantId, autoOpenAdd]);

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

  const handleOpenAdd = (defaultRestId?: string) => {
    setEditingFood(null);
    setName('');
    setNameBn('');
    setDesc('');
    setDescBn('');
    setPrice(150);
    setImageUrl('');
    setCategoryId(categories[0]?.id || '');
    const chosenRestId = defaultRestId || (restaurantFilter !== 'all' ? restaurantFilter : restaurants[0]?.id || '');
    setRestaurantId(chosenRestId);
    setIsAvailable(true);
    setIsPopular(false);
    setPrepTime('20 mins');
    setIsModalOpen(true);
  };

  const handleOpenEdit = (food: Food) => {
    setEditingFood(food);
    setName(food.name);
    setNameBn(food.name_bn);
    setDesc(food.description);
    setDescBn(food.description_bn);
    setPrice(food.price);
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

    if (!restaurantId) {
      showToast('⚠️ অনুগ্রহ করে রেস্তোরাঁ নির্বাচন করুন / Please select a restaurant.');
      return;
    }

    if (!imageUrl.trim()) {
      showToast('⚠️ অনুগ্রহ করে খাবারের একটি ছবি আপলোড করুন / Please upload a food photo.');
      return;
    }

    const foodData: Food = {
      id: editingFood ? editingFood.id : `real-food-${Date.now()}`,
      restaurant_id: restaurantId,
      category_id: categoryId || categories[0]?.id || '',
      name: name.trim() || 'Food Item',
      name_bn: nameBn.trim() || name.trim() || 'খাবারের নাম',
      description: desc.trim(),
      description_bn: descBn.trim(),
      price: Number(price) || 0,
      image_url: imageUrl.trim(),
      is_available: isAvailable,
      is_popular: isPopular,
      preparation_time: prepTime.trim(),
      created_at: editingFood ? editingFood.created_at : new Date().toISOString(),
    };

    Store.saveFood(foodData);
    setIsModalOpen(false);

    const targetRest = restaurants.find((r) => r.id === restaurantId);
    const targetRestName = targetRest ? (lang === 'bn' ? targetRest.name_bn : targetRest.name) : 'Selected Restaurant';
    const savedName = lang === 'bn' ? foodData.name_bn : foodData.name;
    showToast(
      lang === 'bn'
        ? `✅ "${savedName}" খাবারটি সফলভাবে সংরক্ষিত হয়েছে এবং "${targetRestName}" রেস্তোরাঁয় যুক্ত করা হয়েছে!`
        : `✅ "${savedName}" saved and assigned to "${targetRestName}" successfully!`
    );
  };

  const handleQuickChangeRestaurant = (food: Food, newRestId: string) => {
    const targetRest = restaurants.find((r) => r.id === newRestId);
    const targetRestName = targetRest ? (lang === 'bn' ? targetRest.name_bn : targetRest.name) : 'Selected Restaurant';
    const foodName = lang === 'bn' ? food.name_bn : food.name;
    Store.saveFood({ ...food, restaurant_id: newRestId });
    showToast(
      lang === 'bn'
        ? `🔄 "${foodName}" খাবারটি "${targetRestName}" রেস্তোরাঁয় স্থানান্তর করা হয়েছে!`
        : `🔄 Reassigned "${foodName}" to "${targetRestName}"!`
    );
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

      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#202124]">
            {t('admin.foods')}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            খাবারের তালিকা, রেস্তোরাঁ নির্বাচন ও মূল্য নির্ধারণ (Mathbaria Menu Management)
          </p>
        </div>

        <button
          onClick={() => handleOpenAdd()}
          className="px-4 py-2.5 rounded-xl bg-[#FF6B1A] hover:bg-[#E85B0D] text-white text-xs sm:text-sm font-bold transition-all shadow-xs flex items-center gap-2 self-start sm:self-auto cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>নতুন খাবার যোগ করুন / Add New Food</span>
        </button>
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
            className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition-colors flex items-center gap-1.5 ${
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
                onClick={() => setRestaurantFilter(r.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition-colors flex items-center gap-1.5 ${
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
              placeholder="Search foods by English or Bangla name..."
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
              onChange={(e) => setRestaurantFilter(e.target.value)}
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
              onChange={(e) => setCategoryFilter(e.target.value)}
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
                  <th className="py-3 px-4 font-bold">Bangla Title</th>
                  <th className="py-3 px-4 font-bold">Category</th>
                  <th className="py-3 px-4 font-bold">রেস্তোরাঁ / Assigned Restaurant</th>
                  <th className="py-3 px-4 font-bold">Price</th>
                  <th className="py-3 px-4 font-bold">Availability</th>
                  <th className="py-3 px-4 font-bold">Popular</th>
                  <th className="py-3 px-4 font-bold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredFoods.map((food) => {
                  const cat = categories.find((c) => c.id === food.category_id);
                  const rest = restaurants.find((r) => r.id === food.restaurant_id);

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
                            <div className="font-bold text-slate-800 line-clamp-1">{food.name}</div>
                            <div className="text-[11px] text-slate-400 line-clamp-1">
                              {food.preparation_time}
                            </div>
                            <div className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#FF6B1A] bg-orange-50 px-1.5 py-0.5 rounded mt-0.5 max-w-full truncate">
                              <StoreIcon className="w-2.5 h-2.5 shrink-0" />
                              <span className="truncate">{rest ? rest.name_bn : 'Unknown'}</span>
                            </div>
                          </div>
                        </div>
                      </td>

                      <td className="py-3.5 px-4 font-medium text-slate-800 line-clamp-1">
                        {food.name_bn}
                      </td>

                      <td className="py-3.5 px-4 text-slate-600 font-medium">
                        {cat?.name_bn || cat?.name || 'General'}
                      </td>

                      {/* Interactive inline restaurant selector */}
                      <td className="py-3.5 px-4 min-w-[200px]">
                        <div className="space-y-1">
                          <select
                            value={food.restaurant_id}
                            onChange={(e) => handleQuickChangeRestaurant(food, e.target.value)}
                            className="w-full px-2.5 py-1.5 rounded-lg border border-orange-200 bg-orange-50/60 hover:bg-white text-xs font-bold text-slate-800 focus:outline-hidden focus:ring-2 focus:ring-[#FF6B1A]/40 transition-all cursor-pointer shadow-2xs"
                            title="খাবারের রেস্তোরাঁ পরিবর্তন করুন"
                          >
                            {restaurants.map((r) => (
                              <option key={r.id} value={r.id}>
                                {r.name_bn} ({r.name})
                              </option>
                            ))}
                          </select>
                          <span className="text-[10px] text-slate-400 block font-medium">
                            {lang === 'bn' ? 'ড্রপডাউন থেকে পরিবর্তন করুন' : 'Change restaurant'}
                          </span>
                        </div>
                      </td>

                      <td className="py-3.5 px-4 font-mono font-bold text-slate-900 tabular-nums">
                        {formatPrice(food.price)}
                      </td>

                      {/* Availability Toggle */}
                      <td className="py-3.5 px-4">
                        <button
                          onClick={() => handleToggleAvailability(food.id)}
                          className={`px-2.5 py-1 rounded-full text-[11px] font-bold border transition-colors ${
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
                          className={`p-1.5 rounded-lg border transition-colors ${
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
                            title="Edit Food & Restaurant"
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
            <p className="text-xs text-slate-400 max-w-sm mx-auto">
              সব ডামি খাবার পরিষ্কার করা হয়েছে। আপনার রেস্তোরাঁর আসল মেন্যু যোগ করতে নিচের বাটনে ক্লিক করুন।
            </p>
            <button
              onClick={() => handleOpenAdd()}
              className="px-4 py-2 rounded-xl bg-[#FF6B1A] hover:bg-[#E85B0D] text-white text-xs font-bold transition-all shadow-xs inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>+ প্রথম আসল খাবার যোগ করুন / Add First Food</span>
            </button>
          </div>
        )}
      </div>

      {/* Add / Edit Food Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-xl w-full p-6 shadow-2xl border border-slate-200 max-h-[90vh] overflow-y-auto space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-lg font-bold text-slate-900">
                {editingFood ? 'খাবার সম্পাদনা করুন / Edit Food' : 'নতুন খাবার যোগ করুন / Add New Food'}
              </h3>
              <button
                onClick={() => setIsModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveFood} className="space-y-4">
              {/* Highlighted Restaurant Selection Box */}
              <div className="p-4 rounded-xl bg-orange-50/90 border-2 border-orange-300 space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-black text-[#FF6B1A] uppercase tracking-wider flex items-center gap-1.5">
                    <StoreIcon className="w-4 h-4" />
                    <span>রেস্তোরাঁ নির্বাচন করুন / Select Restaurant (Required) *</span>
                  </label>
                  <span className="text-[11px] font-bold text-orange-700 bg-orange-100 px-2.5 py-0.5 rounded-full">
                    বাধ্যতামূলক / Required
                  </span>
                </div>

                <select
                  required
                  value={restaurantId}
                  onChange={(e) => setRestaurantId(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-orange-300 bg-white text-xs sm:text-sm font-bold text-slate-900 shadow-2xs focus:outline-hidden focus:ring-2 focus:ring-[#FF6B1A]/40"
                >
                  <option value="" disabled>-- রেস্তোরাঁ বেছে নিন / Select Restaurant --</option>
                  {restaurants.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name_bn} ({r.name}) — {r.address}
                    </option>
                  ))}
                </select>

                {/* Real-time Visual Confirmation of chosen restaurant */}
                {(() => {
                  const chosen = restaurants.find((r) => r.id === restaurantId);
                  if (!chosen) {
                    return (
                      <p className="text-[11px] text-orange-800">
                        ⚠️ খাবারটি কোন রেস্তোরাঁর তা নিশ্চিত করতে তালিকা থেকে রেস্তোরাঁটি নির্বাচন করুন।
                      </p>
                    );
                  }
                  return (
                    <div className="p-2.5 bg-white rounded-lg border border-orange-200 flex items-center gap-3 shadow-2xs">
                      <img
                        src={chosen.image_url}
                        alt={chosen.name}
                        className="w-10 h-10 rounded-lg object-cover bg-slate-100 shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="font-bold text-xs text-slate-900 truncate flex items-center gap-1.5">
                          <span>{chosen.name_bn}</span>
                          <span className="text-slate-400 font-normal">({chosen.name})</span>
                        </div>
                        <div className="text-[11px] text-slate-500 truncate flex items-center gap-1.5 mt-0.5">
                          <span>📍 {chosen.address}</span>
                          <span>·</span>
                          <span>⏱️ {chosen.delivery_time}</span>
                        </div>
                      </div>
                    </div>
                  );
                })()}
              </div>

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
                    placeholder="e.g. Mutton Kacchi Biryani"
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
                    placeholder="যেমন: স্পেশাল খাসির কাচ্চি বিরিয়ানি"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs focus:bg-white focus:outline-hidden focus:border-[#FF6B1A]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Price (BDT ৳) *
                  </label>
                  <input
                    type="number"
                    required
                    min={0}
                    value={price}
                    onChange={(e) => setPrice(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-mono font-bold focus:bg-white focus:outline-hidden focus:border-[#FF6B1A]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Category *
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

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    প্রস্তুতির সময় (Prep Time)
                  </label>
                  <input
                    type="text"
                    value={prepTime}
                    onChange={(e) => setPrepTime(e.target.value)}
                    placeholder="20 mins"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs focus:bg-white focus:outline-hidden focus:border-[#FF6B1A]"
                  />
                </div>
              </div>

              <DirectImageUpload
                value={imageUrl}
                onChange={setImageUrl}
                label="খাবারের ছবি সরাসরি আপলোড করুন / Upload Food Photo *"
                required
              />

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Description (English)
                </label>
                <textarea
                  rows={2}
                  value={desc}
                  onChange={(e) => setDesc(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs focus:bg-white focus:outline-hidden focus:border-[#FF6B1A]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  বিবরণ (বাংলা)
                </label>
                <textarea
                  rows={2}
                  value={descBn}
                  onChange={(e) => setDescBn(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs focus:bg-white focus:outline-hidden focus:border-[#FF6B1A]"
                />
              </div>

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
                  className="px-5 py-2 rounded-xl bg-[#FF6B1A] hover:bg-[#E85B0D] text-white text-xs font-bold transition-all shadow-xs"
                >
                  Save Food Item
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
