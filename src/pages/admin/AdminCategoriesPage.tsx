import { Edit2, Eye, EyeOff, Layers, Plus, Trash2, X } from 'lucide-react';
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

  // Form Fields
  const [name, setName] = useState('');
  const [nameBn, setNameBn] = useState('');
  const [icon, setIcon] = useState('🍲');
  const [imageUrl, setImageUrl] = useState('');
  const [sortOrder, setSortOrder] = useState(1);
  const [isActive, setIsActive] = useState(true);

  useEffect(() => {
    setCategories(Store.getCategories());
    const unsub = subscribeToStore(() => {
      setCategories(Store.getCategories());
    });
    return () => unsub();
  }, []);

  const handleOpenAdd = () => {
    setEditingCategory(null);
    setName('');
    setNameBn('');
    setIcon('🍲');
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
      icon: icon.trim() || '🍴',
      image_url: imageUrl.trim() || '/assets/aistudio/20261025_154748_5f8d8822.png',
      sort_order: Number(sortOrder) || 1,
      is_active: isActive,
    };
    Store.saveCategory(data);
    setIsModalOpen(false);
  };

  const handleDelete = (id: string, catName: string) => {
    if (confirm(`Delete category "${catName}"?`)) {
      Store.deleteCategory(id);
    }
  };

  const handleToggleActive = (cat: Category) => {
    Store.saveCategory({ ...cat, is_active: !cat.is_active });
  };

  return (
    <div className="p-4 sm:p-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#202124]">
            {t('admin.categories')}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            Organize food menu groups and manage storefront category icons
          </p>
        </div>

        <button
          onClick={handleOpenAdd}
          className="px-4 py-2.5 rounded-xl bg-[#FF6B1A] hover:bg-[#E85B0D] text-white text-xs sm:text-sm font-bold transition-all shadow-xs flex items-center gap-2 self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>Add New Category</span>
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
        {categories.map((cat) => (
          <div
            key={cat.id}
            className={`bg-white p-5 rounded-2xl border transition-all shadow-2xs space-y-3 ${
              cat.is_active ? 'border-slate-200/90' : 'border-slate-200/60 opacity-60'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-3xl p-2 bg-slate-50 rounded-xl border border-slate-100 select-none">
                {cat.icon}
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => handleToggleActive(cat)}
                  className={`p-1.5 rounded-lg border text-xs font-semibold flex items-center gap-1 transition-colors ${
                    cat.is_active
                      ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                      : 'bg-slate-100 text-slate-600 border-slate-200'
                  }`}
                  title="Toggle Visibility"
                >
                  {cat.is_active ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                  <span>{cat.is_active ? 'Active' : 'Hidden'}</span>
                </button>
                <button
                  onClick={() => handleOpenEdit(cat)}
                  className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700"
                  title="Edit"
                >
                  <Edit2 className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => handleDelete(cat.id, cat.name)}
                  className="p-1.5 rounded-lg bg-red-50 hover:bg-red-100 text-red-600"
                  title="Delete"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div>
              <h3 className="text-base font-bold text-[#202124]">{cat.name}</h3>
              <p className="text-xs font-medium text-slate-500 mt-0.5">{cat.name_bn}</p>
            </div>

            <div className="text-[11px] text-slate-400 font-mono pt-2 border-t border-slate-100 flex items-center justify-between">
              <span>Sort Index: {cat.sort_order}</span>
              <span>ID: {cat.id}</span>
            </div>
          </div>
        ))}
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
                    Emoji Icon
                  </label>
                  <input
                    type="text"
                    required
                    value={icon}
                    onChange={(e) => setIcon(e.target.value)}
                    placeholder="🍲"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-lg text-center focus:bg-white focus:outline-hidden focus:border-[#FF6B1A]"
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
