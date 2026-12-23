import React, { useState } from 'react';
import {
  Plus, Edit3, Trash2, Layers, X, Navigation, Upload
} from 'lucide-react';
import { useTaxonomyStore } from '@/store/taxonomyStore';
import { useProductStore } from '@/store/productStore';
import { useSiteContentStore } from '@/store/siteContentStore';
import { expandCategoryAliases } from '@/utils/category';
import { Category, NavbarItem } from '@/types';
import MediaPickerModal from '../MediaPickerModal';
import toast from 'react-hot-toast';

interface CategoriesTabProps {
  onAddProductForCategory?: (categorySlug: string) => void;
}

export default function CategoriesTab({ onAddProductForCategory }: CategoriesTabProps) {
  const categories = useTaxonomyStore((state) => state.categories);
  const addCategory = useTaxonomyStore((state) => state.addCategory);
  const updateCategory = useTaxonomyStore((state) => state.updateCategory);
  const deleteCategory = useTaxonomyStore((state) => state.deleteCategory);
  const products = useProductStore((state) => state.products);
  const fetchAdminProducts = useProductStore((state) => state.fetchAdminProducts);
  const uploadImage = useProductStore((state) => state.uploadImage);
  const navbarItems = useSiteContentStore((state) => state.content.navbar || []);
  const updateNavbar = useSiteContentStore((state) => state.updateNavbar);
  const fetchSiteContent = useSiteContentStore((state) => state.fetchSiteContent);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<Category | null>(null);

  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [description, setDescription] = useState('');
  const [image, setImage] = useState('');
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const [mediaPickerOpen, setMediaPickerOpen] = useState(false);
  const [icon, setIcon] = useState('Smartphone');
  const [active, setActive] = useState(true);
  const [showInNavbar, setShowInNavbar] = useState(false);
  const [togglingNavbarId, setTogglingNavbarId] = useState<string | null>(null);

  const isCategoryInNavbar = (cat: Category) => {
    const aliases = new Set(expandCategoryAliases(cat.slug));
    return navbarItems.some((item) => {
      const baseHref = item.href.split('?')[0].replace('/category/', '').toLowerCase();
      return (
        item.kind === 'category' &&
        item.isVisible !== false &&
        (aliases.has((item.categorySlug || '').toLowerCase()) || aliases.has(baseHref))
      );
    });
  };

  const syncCategoryInNavbar = async (catSlug: string, catLabel: string, shouldInclude: boolean) => {
    if (!useSiteContentStore.getState().hasLoaded) {
      await fetchSiteContent(true);
    }
    const currentNavbar = useSiteContentStore.getState().content.navbar || [];
    const aliases = new Set(expandCategoryAliases(catSlug));
    const existsIndex = currentNavbar.findIndex((item) => {
      const baseHref = item.href.split('?')[0].replace('/category/', '').toLowerCase();
      return (
        item.kind === 'category' &&
        (aliases.has((item.categorySlug || '').toLowerCase()) || aliases.has(baseHref))
      );
    });

    let nextNavbar: NavbarItem[] = [...currentNavbar];
    if (shouldInclude) {
      if (existsIndex >= 0) {
        nextNavbar[existsIndex] = {
          ...nextNavbar[existsIndex],
          categorySlug: catSlug,
          href: `/category/${catSlug}`,
          isVisible: true,
        };
      } else {
        const newItem: NavbarItem = {
          id: `nav-cat-${catSlug}-${Date.now()}`,
          label: catLabel,
          href: `/category/${catSlug}`,
          kind: 'category',
          categorySlug: catSlug,
          isVisible: true,
          order: 1,
          children: [],
        };
        const productsIdx = nextNavbar.findIndex((i) => i.href === '/products');
        if (productsIdx >= 0) {
          nextNavbar.splice(productsIdx, 0, newItem);
        } else {
          nextNavbar.push(newItem);
        }
      }
    } else if (existsIndex >= 0) {
      const existingItem = nextNavbar[existsIndex];
      if (existingItem.children && existingItem.children.length > 0) {
        nextNavbar[existsIndex] = { ...existingItem, isVisible: false };
      } else {
        nextNavbar = nextNavbar.filter((_, idx) => idx !== existsIndex);
      }
    } else {
      return;
    }

    const sanitized = nextNavbar.map((item, idx) => ({
      id: item.id,
      label: item.label,
      href: item.href,
      kind: item.kind,
      ...(item.kind === 'category' && item.categorySlug ? { categorySlug: item.categorySlug } : {}),
      isVisible: item.isVisible !== false,
      order: idx + 1,
      children: (item.children || []).map((child) => ({
        id: child.id,
        label: child.label,
        href: child.href,
        ...(child.desc ? { desc: child.desc } : {}),
        ...(child.categorySlug ? { categorySlug: child.categorySlug } : {}),
      })),
    }));

    await updateNavbar(sanitized);
  };

  const handleOpenAdd = () => {
    setEditingCategory(null);
    setName('');
    setSlug('');
    setDescription('');
    setImage('');
    setIcon('Smartphone');
    setActive(true);
    setShowInNavbar(false);
    setModalOpen(true);
  };

  const handleOpenEdit = (c: Category) => {
    setEditingCategory(c);
    setName(c.name);
    setSlug(c.slug);
    setDescription(c.description || '');
    setImage(c.image || '');
    setIcon(c.icon || 'Smartphone');
    setActive(c.isVisible !== false);
    setShowInNavbar(isCategoryInNavbar(c));
    setModalOpen(true);
  };

  const handleCategoryImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsUploadingImage(true);
    try {
      const uploaded = await uploadImage(file, 'categories');
      setImage(uploaded.url);
      toast.success('Category image saved to uploads/categories');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Category image upload failed');
    } finally {
      setIsUploadingImage(false);
      e.target.value = '';
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !slug.trim()) {
      toast.error('Category Name and Slug are required.');
      return;
    }

    try {
      if (editingCategory) {
        const nextSlug = slug.trim().toLowerCase();
        const slugChanged = nextSlug !== editingCategory.slug.toLowerCase();
        const updated = await updateCategory(editingCategory.id, {
          name: name.trim(),
          slug: nextSlug,
          description: description.trim(),
          image: image.trim() || undefined,
          icon: icon.trim(),
          isVisible: active,
        });
        await syncCategoryInNavbar(updated.slug, updated.name, showInNavbar && active);
        if (slugChanged) {
          await fetchAdminProducts();
        }
        toast.success(`Category "${name}" updated.`);
      } else {
        const created = await addCategory({
          name: name.trim(),
          slug: slug.trim(),
          description: description.trim(),
          image: image.trim() || undefined,
          icon: icon.trim(),
          order: categories.length + 1,
          isVisible: active,
        });
        if (showInNavbar && active) {
          await syncCategoryInNavbar(created.slug, created.name, true);
        }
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
        await fetchSiteContent(true).catch(() => {});
        toast.success(`Category "${c.name}" removed from catalog & navbar.`);
      } else {
        toast.error(res.message || 'Could not delete category');
      }
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-6 rounded-[12px] bg-white border border-[#E9E9E9] shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
        <div>
          <h2 className="text-lg font-extrabold text-[#252525] tracking-tight">
            Product Categories
          </h2>
          <p className="text-sm text-[#666666] mt-0.5">
            Click any category box to add a product inside it, or use the buttons to show/hide it in the top menu bar.
          </p>
        </div>

        <button
          type="button"
          onClick={handleOpenAdd}
          className="inline-flex items-center gap-2 px-5 py-3 rounded-[8px] bg-[#B5122A] hover:bg-[#8F1024] text-white text-sm font-extrabold transition-all shadow-sm self-start sm:self-auto cursor-pointer"
        >
          <Plus className="w-5 h-5" />
          <span>+ Add New Category</span>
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
              onClick={() => onAddProductForCategory?.(c.slug)}
              title={`Click to add a new product under ${c.name}`}
              className="p-5 rounded-[10px] bg-white border border-[#E9E9E9] flex flex-col justify-between group hover:border-[#B5122A]/40 hover:shadow-[0_4px_16px_rgba(181,18,42,0.06)] transition-all shadow-[0_1px_2px_rgba(0,0,0,0.03)] cursor-pointer"
            >
              <div>
                <div className="flex items-start justify-between mb-3">
                  <div className="flex items-center gap-3">
                    {c.image ? (
                      <img
                        src={c.image}
                        alt={c.name}
                        className="w-10 h-10 rounded-[8px] object-cover border border-[#E9E9E9] bg-[#F7F7F7]"
                      />
                    ) : (
                      <div className="p-2.5 rounded-[8px] bg-[#FFF1F2] border border-[#B5122A]/20 text-[#B5122A]">
                        <Layers className="w-5 h-5" />
                      </div>
                    )}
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

              <div className="pt-3 border-t border-[#EEEEEE] flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs text-[#666666] font-medium">
                  <strong className="text-[#252525] font-bold tabular-nums">{assignedCount}</strong> products linked
                </span>

                <div className="flex flex-wrap items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                  {onAddProductForCategory && (
                    <button
                      type="button"
                      onClick={() => onAddProductForCategory(c.slug)}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-[5px] text-[10px] font-bold bg-[#252525] hover:bg-[#B5122A] text-white transition-colors cursor-pointer mr-1"
                      title={`Add a new product in ${c.name}`}
                    >
                      <Plus className="w-3 h-3" />
                      Product
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={togglingNavbarId === c.id}
                    onClick={async () => {
                      const inNav = isCategoryInNavbar(c);
                      setTogglingNavbarId(c.id);
                      try {
                        if (!inNav && c.isVisible === false) {
                          await updateCategory(c.id, { isVisible: true });
                        }
                        await syncCategoryInNavbar(c.slug, c.name, !inNav);
                        toast.success(
                          inNav
                            ? `"${c.name}" removed from top navbar`
                            : `"${c.name}" added to top navbar`
                        );
                      } catch (err) {
                        toast.error(err instanceof Error ? err.message : 'Navbar sync failed');
                      } finally {
                        setTogglingNavbarId(null);
                      }
                    }}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-[5px] text-[10px] font-bold border transition-colors cursor-pointer mr-1 disabled:opacity-50 ${
                      isCategoryInNavbar(c)
                        ? 'bg-[#FFF1F2] text-[#B5122A] border-[#B5122A]/25 hover:bg-[#B5122A] hover:text-white'
                        : 'bg-[#F7F7F7] text-[#666666] border-[#E9E9E9] hover:text-[#B5122A] hover:border-[#B5122A]/30'
                    }`}
                    title={
                      isCategoryInNavbar(c)
                        ? 'Shown in top navbar — click to remove'
                        : 'Click to add this category to the top navbar'
                    }
                  >
                    <Navigation className="w-3 h-3" />
                    {togglingNavbarId === c.id
                      ? 'Updating...'
                      : isCategoryInNavbar(c)
                      ? 'In Navbar'
                      : '+ Add Navbar'}
                  </button>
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
                  Category Photo
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={image}
                    onChange={(e) => setImage(e.target.value)}
                    placeholder="Paste URL or upload photo..."
                    className="flex-1 bg-[#FAFAFA] border border-[#E9E9E9] rounded-[6px] px-3 py-2 text-xs text-[#252525] focus:bg-white focus:outline-none focus:border-[#B5122A]"
                  />
                  <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-[6px] border border-[#E9E9E9] bg-[#F7F7F7] hover:bg-white text-xs font-bold text-[#252525] cursor-pointer shrink-0">
                    <Upload className="w-3.5 h-3.5 text-[#B5122A]" />
                    <span>{isUploadingImage ? 'Uploading...' : 'Upload'}</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={handleCategoryImageUpload}
                      className="hidden"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => setMediaPickerOpen(true)}
                    className="inline-flex items-center gap-1 px-2.5 py-2 rounded-[6px] border border-[#E9E9E9] bg-white hover:border-[#B5122A] text-xs font-bold text-[#252525] hover:text-[#B5122A] cursor-pointer shrink-0"
                  >
                    Library
                  </button>
                </div>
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
                  <span className="text-[11px] text-[#666666]">Show in categories grid &amp; footer</span>
                </div>
                <input
                  type="checkbox"
                  checked={active}
                  onChange={(e) => setActive(e.target.checked)}
                  className="w-4 h-4 accent-[#B5122A]"
                />
              </div>

              <div className="flex items-center justify-between p-3 rounded-[8px] bg-[#F7F7F7] border border-[#E9E9E9]">
                <div>
                  <span className="text-xs font-semibold text-[#252525] block">Show in Top Navbar</span>
                  <span className="text-[11px] text-[#666666]">Display directly in storefront header menu</span>
                </div>
                <input
                  type="checkbox"
                  checked={showInNavbar}
                  onChange={(e) => setShowInNavbar(e.target.checked)}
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

      <MediaPickerModal
        isOpen={mediaPickerOpen}
        onClose={() => setMediaPickerOpen(false)}
        defaultFolder="categories"
        onSelect={(url) => {
          setImage(url);
          toast.success('Selected category image from uploads');
        }}
      />
    </div>
  );
}
