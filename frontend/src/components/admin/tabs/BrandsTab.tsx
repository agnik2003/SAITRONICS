import React, { useState } from 'react';
import {
  Plus, Edit3, Trash2, Bookmark, X, Upload
} from 'lucide-react';
import { useTaxonomyStore } from '@/store/taxonomyStore';
import { useProductStore } from '@/store/productStore';
import { Brand } from '@/types';
import MediaPickerModal from '../MediaPickerModal';
import toast from 'react-hot-toast';

export default function BrandsTab() {
  const brands = useTaxonomyStore((state) => state.brands);
  const addBrand = useTaxonomyStore((state) => state.addBrand);
  const updateBrand = useTaxonomyStore((state) => state.updateBrand);
  const deleteBrand = useTaxonomyStore((state) => state.deleteBrand);
  const products = useProductStore((state) => state.products);
  const uploadImage = useProductStore((state) => state.uploadImage);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingBrand, setEditingBrand] = useState<Brand | null>(null);

  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [logo, setLogo] = useState('');
  const [isUploadingLogo, setIsUploadingLogo] = useState(false);
  const [mediaPickerOpen, setMediaPickerOpen] = useState(false);
  const [description, setDescription] = useState('');
  const [country, setCountry] = useState('United States');
  const [founded, setFounded] = useState<number>(1976);
  const [active, setActive] = useState(true);

  const handleOpenAdd = () => {
    setEditingBrand(null);
    setName('');
    setSlug('');
    setLogo('');
    setDescription('');
    setCountry('United States');
    setFounded(2000);
    setActive(true);
    setModalOpen(true);
  };

  const handleOpenEdit = (b: Brand) => {
    setEditingBrand(b);
    setName(b.name);
    setSlug(b.slug);
    setLogo(b.logo || '');
    setDescription(b.description || '');
    setCountry(b.country || 'Global');
    setFounded(b.founded || 2000);
    setActive(b.isActive !== false);
    setModalOpen(true);
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsUploadingLogo(true);
    try {
      const uploaded = await uploadImage(file, 'brands');
      setLogo(uploaded.url);
      toast.success('Brand logo saved to uploads/brands');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Logo upload failed');
    } finally {
      setIsUploadingLogo(false);
      e.target.value = '';
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !slug.trim()) {
      toast.error('Brand Name and Slug are required.');
      return;
    }

    try {
      if (editingBrand) {
        await updateBrand(editingBrand.id, {
          name: name.trim(),
          slug: slug.trim(),
          logo: logo.trim() || undefined,
          description: description.trim(),
          country: country.trim(),
          founded,
          isActive: active,
        });
        toast.success(`Brand "${name}" updated.`);
      } else {
        await addBrand({
          name: name.trim(),
          slug: slug.trim(),
          logo: logo.trim() || undefined,
          description: description.trim(),
          country: country.trim(),
          founded,
          isActive: active,
          order: brands.length + 1,
        });
        toast.success(`Brand "${name}" added.`);
      }
      setModalOpen(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save brand');
    }
  };

  const handleDelete = async (b: Brand) => {
    const linkedCount = products.filter(
      (p) => p.brand.toLowerCase() === b.name.toLowerCase() || p.brand.toLowerCase() === b.slug.toLowerCase()
    ).length;

    if (linkedCount > 0) {
      toast.error(
        `Action blocked: ${linkedCount} active showroom devices belong to "${b.name}". Reassign or delete products first.`
      );
      return;
    }

    if (confirm(`Are you sure you want to remove brand "${b.name}"?`)) {
      const res = await deleteBrand(b.id);
      if (res.success) {
        toast.success(`Brand "${b.name}" removed.`);
      } else {
        toast.error(res.message || 'Could not delete brand');
      }
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 rounded-[10px] bg-white border border-[#E9E9E9] shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
        <div>
          <h2 className="text-lg font-extrabold text-[#252525] tracking-tight">
            Brands List
          </h2>
          <p className="text-sm text-[#666666] mt-0.5">
            Add or edit phone and laptop brands (Apple, Samsung, OnePlus, etc.).
          </p>
        </div>

        <button
          type="button"
          onClick={handleOpenAdd}
          className="inline-flex items-center gap-2 px-5 py-3 rounded-[8px] bg-[#B5122A] hover:bg-[#8F1024] text-white text-sm font-extrabold transition-all shadow-sm self-start sm:self-auto cursor-pointer"
        >
          <Plus className="w-5 h-5" />
          <span>+ Add New Brand</span>
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {brands.map((b) => {
          const linkedCount = products.filter(
            (p) => p.brand.toLowerCase() === b.name.toLowerCase() || p.brand.toLowerCase() === b.slug.toLowerCase()
          ).length;

          return (
            <div
              key={b.id}
              className="p-5 rounded-[10px] bg-white border border-[#E9E9E9] flex flex-col justify-between group hover:border-[#B5122A]/40 transition-all shadow-[0_1px_2px_rgba(0,0,0,0.03)]"
            >
              <div>
                <div className="flex items-start justify-between mb-3">
                  <div className="flex items-center gap-3">
                    {b.logo ? (
                      <img
                        src={b.logo}
                        alt={b.name}
                        className="w-10 h-10 rounded-[8px] object-contain p-1 border border-[#E9E9E9] bg-white"
                      />
                    ) : (
                      <div className="p-2.5 rounded-[8px] bg-[#FFF1F2] border border-[#B5122A]/20 text-[#B5122A]">
                        <Bookmark className="w-5 h-5" />
                      </div>
                    )}
                    <div>
                      <h3 className="text-sm font-bold text-[#252525] tracking-wide">{b.name}</h3>
                      <span className="text-[11px] text-[#666666] font-mono">
                        {b.country} • Est. {b.founded}
                      </span>
                    </div>
                  </div>

                  <span
                    className={`px-2 py-0.5 rounded-[5px] text-[10px] font-bold uppercase border ${
                      b.isActive !== false
                        ? 'bg-[#E8F5EC] text-[#198754] border-[#198754]/20'
                        : 'bg-[#F1F1F1] text-[#666666] border-[#E9E9E9]'
                    }`}
                  >
                    {b.isActive !== false ? 'Active' : 'Archived'}
                  </span>
                </div>

                <p className="text-xs text-[#666666] line-clamp-2 mb-4">
                  {b.description || 'Precision engineering and authentic manufacture.'}
                </p>
              </div>

              <div className="pt-3 border-t border-[#EEEEEE] flex items-center justify-between">
                <span className="text-xs text-[#666666] font-medium">
                  <strong className="text-[#252525] font-bold tabular-nums">{linkedCount}</strong> devices in showroom
                </span>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleOpenEdit(b)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-[8px] bg-[#F7F7F7] hover:bg-[#FFF1F2] text-[#252525] hover:text-[#B5122A] border border-[#E9E9E9] text-xs font-bold transition-colors cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Edit</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(b)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-[8px] bg-[#FDECEC] hover:bg-[#C62828] text-[#C62828] hover:text-white border border-[#C62828]/25 text-xs font-bold transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete</span>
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
                {editingBrand ? 'Edit Brand' : 'Register Brand'}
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
                  Brand Name *
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    if (!editingBrand) {
                      setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, ''));
                    }
                  }}
                  placeholder="e.g. Bang & Olufsen"
                  required
                  className="w-full bg-[#FAFAFA] border border-[#E9E9E9] rounded-[6px] px-3 py-2 text-xs text-[#252525] focus:bg-white focus:outline-none focus:border-[#B5122A]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#666666] uppercase mb-1.5">
                  Brand Slug *
                </label>
                <input
                  type="text"
                  value={slug}
                  onChange={(e) => setSlug(e.target.value)}
                  placeholder="e.g. bang-olufsen"
                  required
                  className="w-full bg-[#FAFAFA] border border-[#E9E9E9] rounded-[6px] px-3 py-2 text-xs text-[#252525] font-mono focus:bg-white focus:outline-none focus:border-[#B5122A]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#666666] uppercase mb-1.5">
                    Country of Origin
                  </label>
                  <input
                    type="text"
                    value={country}
                    onChange={(e) => setCountry(e.target.value)}
                    placeholder="e.g. Denmark"
                    className="w-full bg-[#FAFAFA] border border-[#E9E9E9] rounded-[6px] px-3 py-2 text-xs text-[#252525] focus:bg-white focus:outline-none focus:border-[#B5122A]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#666666] uppercase mb-1.5">
                    Founded Year
                  </label>
                  <input
                    type="number"
                    value={founded || ''}
                    onChange={(e) => setFounded(Number(e.target.value))}
                    placeholder="1925"
                    className="w-full bg-[#FAFAFA] border border-[#E9E9E9] rounded-[6px] px-3 py-2 text-xs text-[#252525] font-mono focus:bg-white focus:outline-none focus:border-[#B5122A]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#666666] uppercase mb-1.5">
                  Brand Logo
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={logo}
                    onChange={(e) => setLogo(e.target.value)}
                    placeholder="Paste URL or upload logo..."
                    className="flex-1 bg-[#FAFAFA] border border-[#E9E9E9] rounded-[6px] px-3 py-2 text-xs text-[#252525] focus:bg-white focus:outline-none focus:border-[#B5122A]"
                  />
                  <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-[6px] border border-[#E9E9E9] bg-[#F7F7F7] hover:bg-white text-xs font-bold text-[#252525] cursor-pointer shrink-0">
                    <Upload className="w-3.5 h-3.5 text-[#B5122A]" />
                    <span>{isUploadingLogo ? 'Uploading...' : 'Upload'}</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={handleLogoUpload}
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
                  Brand Heritage Note
                </label>
                <textarea
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Brand positioning statement..."
                  className="w-full bg-[#FAFAFA] border border-[#E9E9E9] rounded-[6px] p-3 text-xs text-[#252525] focus:bg-white focus:outline-none focus:border-[#B5122A]"
                />
              </div>

              <div className="flex items-center justify-between p-3 rounded-[8px] bg-[#F7F7F7] border border-[#E9E9E9]">
                <div>
                  <span className="text-xs font-semibold text-[#252525] block">Active Partner</span>
                  <span className="text-[11px] text-[#666666]">Showcase in brand filters</span>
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
                  Save Brand
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <MediaPickerModal
        isOpen={mediaPickerOpen}
        onClose={() => setMediaPickerOpen(false)}
        defaultFolder="brands"
        onSelect={(url) => {
          setLogo(url);
          toast.success('Selected brand logo from uploads');
        }}
      />
    </div>
  );
}
