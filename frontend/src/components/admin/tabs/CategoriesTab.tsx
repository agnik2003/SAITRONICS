import React, { useState } from 'react';
import {
  Plus, Edit3, Trash2, Layers, X
} from 'lucide-react';
import { useTaxonomyStore } from '@/store/taxonomyStore';
import { useProductStore } from '@/store/productStore';
import { Category } from '@/types';
import toast from 'react-hot-toast';

export default function CategoriesTab() {
  const categories = useTaxonomyStore((state) => state.categories);
  const addCategory = useTaxonomyStore((state) => state.addCategory);
  const updateCategory = useTaxonomyStore((state) => state.updateCategory);
  const deleteCategory = useTaxonomyStore((state) => state.deleteCategory);
  const products = useProductStore((state) => state.products);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<Category | null>(null);

  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [description, setDescription] = useState('');
  const [icon, setIcon] = useState('Smartphone');
  const [active, setActive] = useState(true);

  const handleOpenAdd = () => {
    setEditingCategory(null);
    setName('');
    setSlug('');
    setDescription('');
    setIcon('Smartphone');
    setActive(true);
    setModalOpen(true);
  };

  const handleOpenEdit = (c: Category) => {
    setEditingCategory(c);
    setName(c.name);
    setSlug(c.slug);
    setDescription(c.description || '');
    setIcon(c.icon || 'Smartphone');
    setActive(c.isVisible !== false);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !slug.trim()) {
      toast.error('Category Name and Slug are required.');
      return;
    }

    try {
      if (editingCategory) {
        await updateCategory(editingCategory.id, {
          name: name.trim(),
          slug: slug.trim(),
          description: description.trim(),
          icon: icon.trim(),
          isVisible: active,
        });
        toast.success(`Category "${name}" updated.`);
      } else {
        await addCategory({
          name: name.trim(),
          slug: slug.trim(),
          description: description.trim(),
          icon: icon.trim(),
          order: categories.length + 1,
          isVisible: active,
        });
        toast.success(`Category "${name}" created.`);
      }
      setModalOpen(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save category');
    }
  };

  const handleDelete = async (c: Category) => {
    const assignedCount = products.filter(
      (p) => p.category.toLowerCase() === c.slug.toLowerCase() || p.category.toLowerCase() === c.name.toLowerCase()
    ).length;

    if (assignedCount > 0) {
      toast.error(
        `Action blocked: ${assignedCount} active products are assigned to "${c.name}". Reassign or delete products first.`
      );
      return;
    }

    if (confirm(`Are you sure you want to delete category "${c.name}"?`)) {
      const res = await deleteCategory(c.id);
      if (res.success) {
        toast.success(`Category "${c.name}" removed.`);
      } else {
        toast.error(res.message || 'Could not delete category');
      }
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 rounded-[10px] bg-white border border-[#E9E9E9] shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
        <div>
          <h2 className="text-base font-bold text-[#252525] tracking-tight">
            Storefront Taxonomy & Categories
          </h2>
          <p className="text-xs text-[#666666]">
            Organize catalog hierarchy and navigation bars across user storefront
          </p>
        </div>

        <button
          type="button"
          onClick={handleOpenAdd}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-[6px] bg-[#B5122A] hover:bg-[#8F1024] text-white text-xs font-semibold tracking-wide transition-all shadow-sm self-start sm:self-auto cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Add New Category</span>
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {categories.map((c) => {
          const assignedCount = products.filter(
            (p) => p.category.toLowerCase() === c.slug.toLowerCase() || p.category.toLowerCase() === c.name.toLowerCase()
          ).length;

          return (
            <div
              key={c.id}
              className="p-5 rounded-[10px] bg-white border border-[#E9E9E9] flex flex-col justify-between group hover:border-[#B5122A]/40 transition-all shadow-[0_1px_2px_rgba(0,0,0,0.03)]"
            >
              <div>
                <div className="flex items-start justify-between mb-3">
                  <div className="flex items-center gap-3">
                    <div className="p-2.5 rounded-[8px] bg-[#FFF1F2] border border-[#B5122A]/20 text-[#B5122A]">
                      <Layers className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-[#252525] tracking-wide">{c.name}</h3>
                      <span className="text-[11px] text-[#666666] font-mono">/{c.slug}</span>
                    </div>
                  </div>

                  <span
                    className={`px-2 py-0.5 rounded-[5px] text-[10px] font-bold uppercase border ${
                      c.isVisible !== false
                        ? 'bg-[#E8F5EC] text-[#198754] border-[#198754]/20'
                        : 'bg-[#F1F1F1] text-[#666666] border-[#E9E9E9]'
                    }`}
                  >
                    {c.isVisible !== false ? 'Active' : 'Hidden'}
                  </span>
                </div>

                <p className="text-xs text-[#666666] line-clamp-2 mb-4">
                  {c.description || 'Curated premium electronics selection.'}
                </p>
              </div>

              <div className="pt-3 border-t border-[#EEEEEE] flex items-center justify-between">
                <span className="text-xs text-[#666666] font-medium">
                  <strong className="text-[#252525] font-bold tabular-nums">{assignedCount}</strong> products linked
                </span>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => handleOpenEdit(c)}
                    className="p-1.5 rounded-[6px] text-[#666666] hover:text-[#B5122A] hover:bg-[#FFF1F2] transition-colors cursor-pointer"
                    title="Edit category"
                  >
                    <Edit3 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(c)}
                    className="p-1.5 rounded-[6px] text-[#666666] hover:text-[#C62828] hover:bg-[#FDECEC] transition-colors cursor-pointer"
                    title="Delete category"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Add / Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            onClick={() => setModalOpen(false)}
            className="fixed inset-0 bg-[#252525]/40 backdrop-blur-sm"
          />
          <div className="relative w-full max-w-md bg-white border border-[#E9E9E9] rounded-[10px] p-6 shadow-2xl z-10 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-4 border-b border-[#E9E9E9] mb-4">
              <h3 className="text-sm font-bold text-[#252525] tracking-wide uppercase">
                {editingCategory ? 'Edit Category' : 'Create Category'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="text-[#858585] hover:text-[#252525] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#666666] uppercase mb-1.5">
                  Category Name *
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    if (!editingCategory) {
                      setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, ''));
                    }
                  }}
                  placeholder="e.g. Smart Living"
                  required
                  className="w-full bg-[#FAFAFA] border border-[#E9E9E9] rounded-[6px] px-3 py-2 text-xs text-[#252525] focus:bg-white focus:outline-none focus:border-[#B5122A]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#666666] uppercase mb-1.5">
                  URL Slug *
                </label>
                <input
                  type="text"
                  value={slug}
                  onChange={(e) => setSlug(e.target.value)}
                  placeholder="e.g. smart-living"
                  required
                  className="w-full bg-[#FAFAFA] border border-[#E9E9E9] rounded-[6px] px-3 py-2 text-xs text-[#252525] font-mono focus:bg-white focus:outline-none focus:border-[#B5122A]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#666666] uppercase mb-1.5">
                  Description
                </label>
                <textarea
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Brief description for category banner..."
                  className="w-full bg-[#FAFAFA] border border-[#E9E9E9] rounded-[6px] p-3 text-xs text-[#252525] focus:bg-white focus:outline-none focus:border-[#B5122A]"
                />
              </div>

              <div className="flex items-center justify-between p-3 rounded-[8px] bg-[#F7F7F7] border border-[#E9E9E9]">
                <div>
                  <span className="text-xs font-semibold text-[#252525] block">Active on Storefront</span>
                  <span className="text-[11px] text-[#666666]">Show in navigation headers & footer</span>
                </div>
                <input
                  type="checkbox"
                  checked={active}
                  onChange={(e) => setActive(e.target.checked)}
                  className="w-4 h-4 accent-[#B5122A]"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-[6px] bg-[#F7F7F7] border border-[#E9E9E9] text-xs font-semibold text-[#666666] hover:text-[#252525] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-[6px] bg-[#B5122A] hover:bg-[#8F1024] text-xs font-semibold text-white cursor-pointer"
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
}
