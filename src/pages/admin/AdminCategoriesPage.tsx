import { Check, Edit2, Eye, EyeOff, Percent, Plus, Trash2, X } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { DirectImageUpload } from '../../components/admin/DirectImageUpload';
import { useLanguage } from '../../context/LanguageContext';
import { Store, subscribeToStore } from '../../services/store';
import { Category } from '../../types';

export const AdminCategoriesPage: React.FC = () => {
  const { lang, t } = useLanguage();
  const [categories, setCategories] = useState<Category[]>(() => Store.getCategories());
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<Category | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [customDiscounts, setCustomDiscounts] = useState<Record<string, string>>({});

  // Form Fields
  const [name, setName] = useState('');
  const [nameBn, setNameBn] = useState('');
  const [icon, setIcon] = useState('utensils');
  const [imageUrl, setImageUrl] = useState('');
  const [sortOrder, setSortOrder] = useState(1);
  const [isActive, setIsActive] = useState(true);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 4000);
  };

  useEffect(() => {
    setCategories(Store.getCategories());
    const unsub = subscribeToStore(() => {
      setCategories(Store.getCategories());
    });
    return () => unsub();
  }, []);

  const handleApplyCategoryDiscount = (cat: Category, percent: number) => {
    const count = Store.setCategoryDiscount(cat.id, percent);
    setCategories(Store.getCategories());
    if (percent > 0) {
      showToast(
        lang === 'bn'
          ? `"${cat.name_bn}" ক্যাটাগরির ${count} টি খাবারে ${percent}% ডিসকাউন্ট চালু করা হয়েছে!`
          : `Applied ${percent}% discount to ${count} foods in "${cat.name}"!`
      );
    } else {
      showToast(
        lang === 'bn'
          ? `"${cat.name_bn}" ক্যাটাগরির সকল খাবারের ডিসকাউন্ট কেটে দেওয়া (বন্ধ করা) হয়েছে!`
          : `Removed discount from all foods in "${cat.name}"!`
      );
    }
  };

  const handleOpenAdd = () => {
    setEditingCategory(null);
    setName('');
    setNameBn('');
    setIcon('utensils');
    setImageUrl('');
    setSortOrder(categories.length + 1);
    setIsActive(true);
    setIsModalOpen(true);
  };

  const handleOpenEdit = (cat: Category) => {
    setEditingCategory(cat);
    setName(cat.name);
    setNameBn(cat.name_bn);
    setIcon(cat.icon);
    setImageUrl(cat.image_url);
    setSortOrder(cat.sort_order);
    setIsActive(cat.is_active);
    setIsModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const data: Category = {
      id: editingCategory ? editingCategory.id : `cat-${Date.now()}`,
      name: name.trim() || 'New Category',
      name_bn: nameBn.trim() || name.trim() || 'ক্যাটাগরি',
      icon: icon.trim() || 'utensils',
      image_url: imageUrl.trim() || '/assets/aistudio/20261025_154748_5f8d8822.png',
      sort_order: Number(sortOrder) || 1,
      is_active: isActive,
      discount_percent: editingCategory?.discount_percent,
    };
    Store.saveCategory(data);
    setIsModalOpen(false);
  };

  const handleDelete = (id: string, catName: string) => {
    Store.deleteCategory(id);
    setCategories(Store.getCategories());
    showToast(`"${catName}" ক্যাটাগরি মুছে ফেলা হয়েছে।`);
  };

  const handleToggleActive = (cat: Category) => {
    Store.saveCategory({ ...cat, is_active: !cat.is_active });
  };

  const foods = Store.getFoods();

  return (
    <div className="bg-[#F6F7FB] min-h-full p-4 sm:p-6 lg:p-8 space-y-6">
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

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-[26px] font-extrabold text-[#1E2026] tracking-tight">
            {lang === 'bn' ? 'ক্যাটাগরি' : 'Categories'}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            {lang === 'bn'
              ? 'খাবারের ক্যাটাগরি, ছবি এবং এক ক্লিকে ক্যাটাগরি ডিসকাউন্ট পরিচালনা করুন'
              : 'Manage food categories, visuals, and one-click category discounts'}
          </p>
        </div>

        <button
          onClick={handleOpenAdd}
          className="px-4 py-2.5 rounded-xl bg-[#FF6B1A] hover:bg-[#E85B0D] text-white text-xs sm:text-sm font-bold transition-all shadow-xs flex items-center gap-2 self-start sm:self-auto cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Add Category</span>
        </button>
      </div>

      {/* Category Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
        {categories.map((cat) => {
          const catFoods = foods.filter((f) => f.category_id === cat.id);
          const discountedCount = catFoods.filter(
            (f) => f.discount_percent && f.discount_percent > 0
          ).length;
          const activeDiscount =
            cat.discount_percent ||
            (discountedCount > 0 ? catFoods.find((f) => f.discount_percent)?.discount_percent : 0) ||
            0;

          return (
            <div
              key={cat.id}
              className={`bg-white p-4 rounded-2xl border transition-all shadow-2xs flex flex-col gap-3.5 ${
                cat.is_active ? 'border-slate-100 hover:border-slate-200' : 'border-slate-200/70 opacity-65'
              }`}
            >
              {/* Top Action Bar */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => handleToggleActive(cat)}
                    className={`px-2 py-1 rounded-full text-[10px] font-bold flex items-center gap-1 transition-colors cursor-pointer ${
                      cat.is_active
                        ? 'bg-emerald-50 text-emerald-700'
                        : 'bg-slate-100 text-slate-500'
                    }`}
                    title="Toggle Visibility"
                  >
                    {cat.is_active ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                    <span>{cat.is_active ? 'Active' : 'Hidden'}</span>
                  </button>
                  {activeDiscount > 0 && (
                    <span className="px-2 py-1 rounded-full bg-orange-50 text-[#FF6B1A] text-[10px] font-extrabold font-mono">
                      -{activeDiscount}% OFF
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1">
                  <button
                    onClick={() => handleOpenEdit(cat)}
                    className="p-1.5 rounded-lg bg-slate-50 hover:bg-slate-100 text-slate-600 cursor-pointer transition-colors"
                    title="Edit"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => handleDelete(cat.id, cat.name)}
                    className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 cursor-pointer transition-colors"
                    title="Delete"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Image Showcase Box (Matching Screen 6 Mockup) */}
              <div className="relative rounded-xl bg-[#F8F9FB] border border-slate-100 aspect-[4/3] overflow-hidden flex items-center justify-center">
                {cat.image_url ? (
                  <img
                    src={cat.image_url}
                    alt={cat.name}
                    className="w-full h-full object-cover transition-transform duration-300 hover:scale-105"
                  />
                ) : (
                  <span className="text-4xl">{cat.icon}</span>
                )}
              </div>

              {/* Centered Category Title & Count */}
              <div className="text-center space-y-0.5">
                <h3 className="text-base font-extrabold text-[#1E2026]">{cat.name}</h3>
                <p className="text-xs font-medium text-slate-500">
                  {cat.name_bn} • <span className="font-mono tabular-nums">{catFoods.length}</span> items
                </p>
              </div>

              {/* Compact Category Discount Control */}
              <div className="p-2.5 rounded-xl bg-[#F8F9FB] border border-slate-100 space-y-2 mt-auto">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-slate-700 flex items-center gap-1">
                    <Percent className="w-3 h-3 text-[#FF6B1A]" />
                    <span>Category Discount</span>
                  </span>
                  {(activeDiscount > 0 || discountedCount > 0) && (
                    <button
                      type="button"
                      onClick={() => handleApplyCategoryDiscount(cat, 0)}
                      className="px-2 py-0.5 rounded-md bg-rose-600 hover:bg-rose-700 text-white text-[10px] font-bold cursor-pointer transition-colors"
                    >
                      Off
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1">
                  {[5, 10, 15, 20].map((pct) => (
                    <button
                      key={pct}
                      type="button"
                      onClick={() => handleApplyCategoryDiscount(cat, pct)}
                      className={`px-2 py-1 rounded-lg text-[10px] font-extrabold font-mono transition-all cursor-pointer ${
                        activeDiscount === pct
                          ? 'bg-[#FF6B1A] text-white shadow-2xs'
                          : 'bg-white text-slate-700 border border-slate-200 hover:border-[#FF6B1A]'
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
                      value={customDiscounts[cat.id] || ''}
                      onChange={(e) =>
                        setCustomDiscounts((prev) => ({ ...prev, [cat.id]: e.target.value }))
                      }
                      className="w-11 px-1 py-1 rounded-lg border border-slate-200 bg-white text-[10px] font-mono text-center focus:outline-hidden focus:border-[#FF6B1A]"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const val = Number(customDiscounts[cat.id]);
                        if (val > 0) handleApplyCategoryDiscount(cat, val);
                      }}
                      className="px-2 py-1 rounded-lg bg-[#1E2026] hover:bg-slate-800 text-white text-[10px] font-bold cursor-pointer"
                    >
                      Apply
                    </button>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-lg font-bold text-slate-900">
                {editingCategory ? 'Edit Category' : 'Create Category'}
              </h3>
              <button
                onClick={() => setIsModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Category Name (English)
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Biryani & Polao"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs focus:bg-white focus:outline-hidden focus:border-[#FF6B1A]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  ক্যাটাগরির নাম (বাংলা)
                </label>
                <input
                  type="text"
                  required
                  value={nameBn}
                  onChange={(e) => setNameBn(e.target.value)}
                  placeholder="যেমন: বিরিয়ানি ও পোলাও"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs focus:bg-white focus:outline-hidden focus:border-[#FF6B1A]"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    আইকন কোড (Icon Tag)
                  </label>
                  <input
                    type="text"
                    required
                    value={icon}
                    onChange={(e) => setIcon(e.target.value)}
                    placeholder="utensils"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-mono text-center focus:bg-white focus:outline-hidden focus:border-[#FF6B1A]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Sort Index
                  </label>
                  <input
                    type="number"
                    value={sortOrder}
                    onChange={(e) => setSortOrder(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-mono focus:bg-white focus:outline-hidden focus:border-[#FF6B1A]"
                  />
                </div>
              </div>

              <DirectImageUpload
                value={imageUrl}
                onChange={setImageUrl}
                label="ক্যাটাগরি ছবি সরাসরি আপলোড করুন (ঐচ্ছিক) / Upload Category Image"
              />

              <label className="flex items-center gap-2 cursor-pointer text-xs font-bold text-slate-700 pt-1">
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="w-4 h-4 text-[#FF6B1A] rounded"
                />
                <span>Active and Visible to Customers</span>
              </label>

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
                  Save Category
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
