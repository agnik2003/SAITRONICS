import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  FolderInput,
  FolderOpen,
  Image as ImageIcon,
  Plus,
  RefreshCw,
  Save,
  Search,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import toast from 'react-hot-toast';
import {
  cleanupMediaFolder,
  deleteMediaFile,
  formatMediaBytes,
  listMediaFiles,
  moveMediaFile,
  UploadedMediaItem,
} from '@/lib/mediaApi';
import { useSiteContentStore } from '@/store/siteContentStore';
import { useProductStore } from '@/store/productStore';
import { useTaxonomyStore } from '@/store/taxonomyStore';
import { expandCategoryAliases } from '@/utils/category';
import { HeroSlide } from '@/types';
import MediaPickerModal from '../MediaPickerModal';

const ALLOWED_BANNER_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_BANNER_FILE_BYTES = 10 * 1024 * 1024;

export default function BannersTab() {
  const {
    content,
    fetchSiteContent,
    updateTopBanner,
    addHeroSlide,
    updateHeroSlide,
    deleteHeroSlide,
    reorderHeroSlides,
  } = useSiteContentStore();

  const products = useProductStore((state) => state.products);
  const uploadImage = useProductStore((state) => state.uploadImage);
  const categories = useTaxonomyStore((state) => state.categories);
  const brands = useTaxonomyStore((state) => state.brands);

  // ---------------- TOP CAMPAIGN BANNER STATE ----------------
  const [bannerEnabled, setBannerEnabled] = useState(Boolean(content.topBanner?.isEnabled));
  const [bannerImage, setBannerImage] = useState(content.topBanner?.image || '');
  const [bannerBadge, setBannerBadge] = useState(content.topBanner?.badgeText ?? 'FEATURED CAMPAIGN');
  const [bannerTitle, setBannerTitle] = useState(content.topBanner?.title || '');
  const [bannerSubtitle, setBannerSubtitle] = useState(content.topBanner?.subtitle || '');
  const [bannerCta, setBannerCta] = useState(content.topBanner?.ctaText ?? 'Explore Linked Devices');
  const [bannerProductIds, setBannerProductIds] = useState<string[]>(
    content.topBanner?.productIds || []
  );

  // Category-specific + Brand + Search controls for adding products under banner
  const [pickerCategory, setPickerCategory] = useState<string>('all');
  const [pickerBrand, setPickerBrand] = useState<string>('all');
  const [pickerSearch, setPickerSearch] = useState<string>('');
  const [pickerInStockOnly, setPickerInStockOnly] = useState<boolean>(false);

  const [isUploadingBannerImg, setIsUploadingBannerImg] = useState(false);
  const [isSavingBanner, setIsSavingBanner] = useState(false);
  const [bannerMediaPickerOpen, setBannerMediaPickerOpen] = useState(false);
  const [bannerDragging, setBannerDragging] = useState(false);
  const [bannerDimensions, setBannerDimensions] = useState<{ w: number; h: number } | null>(null);
  const [bannerFiles, setBannerFiles] = useState<UploadedMediaItem[]>([]);
  const [rootFiles, setRootFiles] = useState<UploadedMediaItem[]>([]);
  const [loadingBannerFiles, setLoadingBannerFiles] = useState(false);
  const [busyFileId, setBusyFileId] = useState<string | null>(null);
  const [cleaningUnused, setCleaningUnused] = useState(false);

  // ---------------- HERO SLIDE MODAL STATE ----------------
  const [slideModalOpen, setSlideModalOpen] = useState(false);
  const [editingSlide, setEditingSlide] = useState<HeroSlide | null>(null);
  const [selectedHeroProductId, setSelectedHeroProductId] = useState<string>('');
  const [heroProductCategory, setHeroProductCategory] = useState<string>('all');
  const [heroProductSearch, setHeroProductSearch] = useState('');
  const [eyebrow, setEyebrow] = useState('');
  const [brand, setBrand] = useState('');
  const [title, setTitle] = useState('');
  const [highlight, setHighlight] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [description, setDescription] = useState('');
  const [price, setPrice] = useState('');
  const [originalPrice, setOriginalPrice] = useState('');
  const [discount, setDiscount] = useState('');
  const [slug, setSlug] = useState('');
  const [image, setImage] = useState('');
  const [badgeDisplay, setBadgeDisplay] = useState('');
  const [badgeCamera, setBadgeCamera] = useState('');
  const [buttonText, setButtonText] = useState('Shop Now');
  const [buttonLink, setButtonLink] = useState('/products');
  const [isActive, setIsActive] = useState(true);
  const [isUploadingSlideImg, setIsUploadingSlideImg] = useState(false);
  const [heroMediaPickerOpen, setHeroMediaPickerOpen] = useState(false);

  // Sync from store only when saved server content updates
  useEffect(() => {
    setBannerEnabled(Boolean(content.topBanner?.isEnabled));
    setBannerImage(content.topBanner?.image || '');
    setBannerBadge(content.topBanner?.badgeText ?? 'FEATURED CAMPAIGN');
    setBannerTitle(content.topBanner?.title || '');
    setBannerSubtitle(content.topBanner?.subtitle || '');
    setBannerCta(content.topBanner?.ctaText ?? 'Explore Linked Devices');
    setBannerProductIds(content.topBanner?.productIds || []);
  }, [content.topBanner]);

  const loadBannerMedia = useCallback(async () => {
    setLoadingBannerFiles(true);
    try {
      const [bannersList, rootList] = await Promise.all([
        listMediaFiles('banners'),
        listMediaFiles('root'),
      ]);
      setBannerFiles(bannersList);
      setRootFiles(rootList);
    } catch {
      // Leave current lists intact if offline
    } finally {
      setLoadingBannerFiles(false);
    }
  }, []);

  useEffect(() => {
    void loadBannerMedia();
  }, [loadBannerMedia]);

  const activeCatalog = useMemo(
    () => products.filter((p) => p.status !== 'archived' && p.status !== 'draft'),
    [products]
  );

  // Dynamic category tabs with live product counts
  const categoryOptions = useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of activeCatalog) {
      const c = (p.category || '').toLowerCase();
      counts.set(c, (counts.get(c) || 0) + 1);
    }
    const base = categories.map((cat) => {
      const aliases = expandCategoryAliases(cat.slug);
      const count = activeCatalog.filter((p) =>
        aliases.includes((p.category || '').toLowerCase()) ||
        (p.subCategory && aliases.includes(p.subCategory.toLowerCase()))
      ).length;
      return { slug: cat.slug, name: cat.name, count };
    });
    return base;
  }, [categories, activeCatalog]);

  const filteredPickerProducts = useMemo(() => {
    const q = pickerSearch.trim().toLowerCase();
    const catAliases =
      pickerCategory !== 'all' ? new Set(expandCategoryAliases(pickerCategory)) : null;

    return activeCatalog.filter((p) => {
      if (pickerInStockOnly && (!p.inStock || p.stockCount <= 0)) return false;
      if (catAliases) {
        const catMatch =
          catAliases.has((p.category || '').toLowerCase()) ||
          (p.subCategory && catAliases.has(p.subCategory.toLowerCase())) ||
          (p.tags || []).some((t) => catAliases.has(t.toLowerCase()));
        if (!catMatch) return false;
      }
      if (pickerBrand !== 'all' && p.brand.toLowerCase() !== pickerBrand.toLowerCase()) {
        return false;
      }
      if (q) {
        const specText = Object.values(p.specifications || {}).join(' ').toLowerCase();
        const hay = `${p.name} ${p.brand} ${p.category} ${p.subCategory || ''} ${p.shortDescription || ''} ${specText}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [activeCatalog, pickerCategory, pickerBrand, pickerSearch, pickerInStockOnly]);

  const linkedProductsList = useMemo(() => {
    const set = new Set(bannerProductIds.map((id) => id.toLowerCase()));
    return activeCatalog.filter(
      (p) => set.has(p.slug.toLowerCase()) || set.has(p.id.toLowerCase())
    );
  }, [activeCatalog, bannerProductIds]);

  const toggleBannerProduct = (productSlug: string) => {
    setBannerProductIds((prev) =>
      prev.includes(productSlug)
        ? prev.filter((item) => item !== productSlug)
        : [...prev, productSlug]
    );
  };

  const selectAllFiltered = () => {
    setBannerProductIds((prev) => {
      const next = new Set(prev);
      filteredPickerProducts.forEach((p) => next.add(p.slug));
      return Array.from(next);
    });
  };

  const clearFilteredFromSelection = () => {
    const toRemove = new Set(filteredPickerProducts.map((p) => p.slug));
    setBannerProductIds((prev) => prev.filter((id) => !toRemove.has(id)));
  };

  const uploadBannerFile = async (file: File) => {
    if (!ALLOWED_BANNER_MIME_TYPES.has(file.type)) {
      toast.error('Only JPEG, PNG, and WebP images are supported for banners');
      return;
    }
    if (file.size > MAX_BANNER_FILE_BYTES) {
      toast.error('Banner image must be 10 MB or smaller');
      return;
    }

    setIsUploadingBannerImg(true);
    try {
      const uploaded = await uploadImage(file, 'banners');
      setBannerDimensions(null);
      setBannerImage(uploaded.url);
      await loadBannerMedia();
      toast.success('Banner saved to uploads/banners — click "Save Top Banner" to publish');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Banner image upload failed');
    } finally {
      setIsUploadingBannerImg(false);
    }
  };

  const handleBannerImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    await uploadBannerFile(file);
  };

  const handleBannerDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setBannerDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    await uploadBannerFile(file);
  };

  const handleClearBannerImage = () => {
    setBannerImage('');
    setBannerDimensions(null);
    if (bannerEnabled) {
      setBannerEnabled(false);
      toast('Banner image cleared — visibility unchecked until you select a new banner');
    }
  };

  const handleDeleteStoredBannerFile = async (file: UploadedMediaItem) => {
    const isCurrentlySelected = bannerImage === file.url;
    setBusyFileId(file.publicId);
    try {
      const result = await deleteMediaFile(file.publicId, isCurrentlySelected && Boolean(file.inUse));
      if (isCurrentlySelected) {
        setBannerImage('');
        setBannerDimensions(null);
        setBannerEnabled(false);
      }
      if (result.clearedActiveBanner) {
        await fetchSiteContent();
      }
      await loadBannerMedia();
      toast.success(`Deleted ${file.filename}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to delete banner file');
    } finally {
      setBusyFileId(null);
    }
  };

  const handleMoveRootFileToBanners = async (file: UploadedMediaItem) => {
    setBusyFileId(file.publicId);
    try {
      const moved = await moveMediaFile(file.publicId, 'banners');
      if (bannerImage === moved.oldUrl) {
        setBannerImage(moved.newUrl);
      }
      if (moved.updatedReferences) {
        await fetchSiteContent();
      }
      await loadBannerMedia();
      toast.success(`Moved "${file.filename}" into uploads/banners/`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to move file to banners folder');
    } finally {
      setBusyFileId(null);
    }
  };

  const handleCleanupUnusedBannerFiles = async () => {
    setCleaningUnused(true);
    try {
      const res = await cleanupMediaFolder('banners');
      await loadBannerMedia();
      if (res.deletedCount > 0) {
        toast.success(
          `Removed ${res.deletedCount} unused banner file(s) (${formatMediaBytes(res.freedBytes)} freed)`
        );
      } else {
        toast('All banner files are currently active');
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to clean up unused files');
    } finally {
      setCleaningUnused(false);
    }
  };

  const handleToggleBannerEnabled = async () => {
    const nextEnabled = !bannerEnabled;
    if (nextEnabled && !bannerImage.trim()) {
      toast.error('Upload or select a banner image before enabling it on the storefront');
      return;
    }
    setBannerEnabled(nextEnabled);
    try {
      await updateTopBanner({
        isEnabled: nextEnabled,
        image: bannerImage.trim(),
        badgeText: bannerBadge.trim(),
        title: bannerTitle.trim(),
        subtitle: bannerSubtitle.trim(),
        ctaText: bannerCta.trim() || 'Explore Linked Devices',
        productIds: bannerProductIds,
      });
      toast.success(
        nextEnabled
          ? 'Top Campaign Banner is now LIVE above the Hero section!'
          : 'Top Campaign Banner disabled — hidden from customer website'
      );
      void loadBannerMedia();
    } catch (err) {
      setBannerEnabled(!nextEnabled);
      toast.error(err instanceof Error ? err.message : 'Failed to toggle banner visibility');
    }
  };

  const handleSaveBanner = async (e: React.FormEvent) => {
    e.preventDefault();
    if (bannerEnabled && !bannerImage.trim()) {
      toast.error('Please upload or paste a banner image URL first');
      return;
    }
    setIsSavingBanner(true);
    try {
      await updateTopBanner({
        isEnabled: bannerEnabled,
        image: bannerImage.trim(),
        badgeText: bannerBadge.trim(),
        title: bannerTitle.trim(),
        subtitle: bannerSubtitle.trim(),
        ctaText: bannerCta.trim() || 'Explore Linked Devices',
        productIds: bannerProductIds,
      });
      toast.success(
        bannerEnabled
          ? `Banner saved & live with ${bannerProductIds.length} linked product(s)`
          : `Banner saved (currently disabled) with ${bannerProductIds.length} linked product(s)`
      );
      void loadBannerMedia();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save top banner');
    } finally {
      setIsSavingBanner(false);
    }
  };

  // ---------------- HERO SLIDES HELPERS ----------------
  const inStockCatalog = activeCatalog.filter((p) => (p.stockCount ?? 0) > 0);

  const selectedHeroProduct =
    products.find((p) => p.id === selectedHeroProductId) ||
    products.find((p) => slug && p.slug.toLowerCase() === slug.toLowerCase()) ||
    null;

  const selectedProductGallery = (() => {
    if (!selectedHeroProduct) return [] as Array<{ url: string; label: string }>;
    const seen = new Set<string>();
    const list: Array<{ url: string; label: string }> = [];
    for (const img of selectedHeroProduct.images || []) {
      if (img?.url && !seen.has(img.url)) {
        seen.add(img.url);
        list.push({
          url: img.url,
          label: (img.angle || img.alt || 'Photo').toUpperCase(),
        });
      }
    }
    for (const cv of selectedHeroProduct.colorVariants || []) {
      for (const cImg of cv.images || []) {
        if (cImg?.url && !seen.has(cImg.url)) {
          seen.add(cImg.url);
          list.push({
            url: cImg.url,
            label: cv.name ? cv.name.toUpperCase() : 'COLOR',
          });
        }
      }
    }
    return list;
  })();

  const applyStockProductToHero = (prod: (typeof products)[number], overwriteCopy = true) => {
    setSelectedHeroProductId(prod.id);
    setBrand(prod.brand.toUpperCase());
    setSlug(prod.slug);
    setButtonLink(`/products/${prod.slug}`);
    setPrice(`₹${prod.price.toLocaleString('en-IN')}`);
    if (prod.originalPrice && prod.originalPrice > prod.price) {
      setOriginalPrice(`₹${prod.originalPrice.toLocaleString('en-IN')}`);
      setDiscount(`SAVE ₹${(prod.originalPrice - prod.price).toLocaleString('en-IN')}`);
    } else {
      setOriginalPrice('');
      setDiscount('');
    }
    if (prod.images?.[0]?.url) {
      setImage(prod.images[0].url);
    }

    if (overwriteCopy) {
      setEyebrow(
        prod.isNewLaunch
          ? 'NEW LAUNCH'
          : prod.isBestSeller
          ? 'MOST SELLING'
          : 'FEATURED IN STOCK'
      );
      const nameParts = prod.name.trim().split(/\s+/);
      const lastWord = nameParts.length > 1 ? nameParts.pop() || '' : '';
      setTitle(nameParts.join(' ') || prod.name);
      setHighlight(lastWord);
      setSubtitle(prod.name);
      setDescription(prod.shortDescription || prod.highlights?.[0] || '');
      const specMap = prod.specifications || {};
      setBadgeDisplay(
        specMap.Display || specMap.display || specMap.Screen || prod.highlights?.[0] || ''
      );
      setBadgeCamera(
        specMap['Rear Camera'] ||
          specMap.Camera ||
          specMap.camera ||
          specMap.Processor ||
          prod.highlights?.[1] ||
          ''
      );
      setButtonText('Shop Now');
    }
  };

  const openNewSlideModal = () => {
    setEditingSlide(null);
    setHeroProductCategory('all');
    setHeroProductSearch('');
    const firstProd = inStockCatalog[0] || products[0];
    if (firstProd) {
      applyStockProductToHero(firstProd, true);
    } else {
      setSelectedHeroProductId('');
      setEyebrow('FEATURED IN STOCK');
      setBrand('SAITRONICS');
      setTitle('Flagship Showcase');
      setHighlight('Now Live');
      setSubtitle('');
      setDescription('');
      setPrice('₹49,999');
      setOriginalPrice('');
      setDiscount('');
      setSlug('');
      setImage('');
      setBadgeDisplay('');
      setBadgeCamera('');
      setButtonText('Shop Now');
      setButtonLink('/products');
    }
    setIsActive(true);
    setSlideModalOpen(true);
  };

  const openEditSlideModal = (slide: HeroSlide) => {
    setEditingSlide(slide);
    setHeroProductCategory('all');
    setHeroProductSearch('');
    const matchedProd = products.find(
      (p) =>
        (slide.slug && p.slug.toLowerCase() === slide.slug.toLowerCase()) ||
        (slide.subtitle && p.name.toLowerCase() === slide.subtitle.toLowerCase())
    );
    setSelectedHeroProductId(matchedProd?.id || '');
    setEyebrow(slide.eyebrow);
    setBrand(slide.brand);
    setTitle(slide.title);
    setHighlight(slide.highlight);
    setSubtitle(slide.subtitle);
    setDescription(slide.description);
    setPrice(slide.price);
    setOriginalPrice(slide.originalPrice || '');
    setDiscount(slide.discount || '');
    setSlug(slide.slug);
    setImage(slide.image);
    setBadgeDisplay(slide.badgeDisplay);
    setBadgeCamera(slide.badgeCamera);
    setButtonText(slide.buttonText || 'Shop Now');
    setButtonLink(slide.buttonLink || `/products/${slide.slug}`);
    setIsActive(slide.isActive);
    setSlideModalOpen(true);
  };

  const handleSlideImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsUploadingSlideImg(true);
    try {
      const uploaded = await uploadImage(file, 'hero');
      setImage(uploaded.url);
      toast.success('Hero image saved to uploads/hero');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Hero image upload failed');
    } finally {
      setIsUploadingSlideImg(false);
      e.target.value = '';
    }
  };

  const handleSaveSlide = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !brand.trim() || !price.trim()) {
      toast.error('Brand, Title and Price are required');
      return;
    }

    try {
      if (editingSlide) {
        await updateHeroSlide(editingSlide.id, {
          eyebrow: eyebrow.trim(),
          brand: brand.trim(),
          title: title.trim(),
          highlight: highlight.trim(),
          subtitle: subtitle.trim(),
          description: description.trim(),
          price: price.trim(),
          originalPrice: originalPrice.trim() || undefined,
          discount: discount.trim() || undefined,
          slug: slug.trim(),
          image: image.trim(),
          badgeDisplay: badgeDisplay.trim(),
          badgeCamera: badgeCamera.trim(),
          buttonText: buttonText.trim(),
          buttonLink: buttonLink.trim(),
          isActive,
        });
        toast.success('Hero slide updated');
      } else {
        await addHeroSlide({
          eyebrow: eyebrow.trim(),
          brand: brand.trim(),
          title: title.trim(),
          highlight: highlight.trim(),
          subtitle: subtitle.trim(),
          description: description.trim(),
          price: price.trim(),
          originalPrice: originalPrice.trim() || undefined,
          discount: discount.trim() || undefined,
          slug: slug.trim() || 'flagship',
          image: image.trim() || '/products/apple/iphone-15-pro-max/front.webp',
          badgeDisplay: badgeDisplay.trim(),
          badgeCamera: badgeCamera.trim(),
          specs: [badgeDisplay.trim(), badgeCamera.trim()].filter(Boolean),
          buttonText: buttonText.trim(),
          buttonLink: buttonLink.trim(),
          glowColor: '#B5122A',
          isActive,
        });
        toast.success('Hero slide added to carousel');
      }
      setSlideModalOpen(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save hero slide');
    }
  };

  const moveSlide = async (index: number, direction: -1 | 1) => {
    const nextIdx = index + direction;
    if (nextIdx < 0 || nextIdx >= content.heroSlides.length) return;
    const copy = [...content.heroSlides];
    const [removed] = copy.splice(index, 1);
    copy.splice(nextIdx, 0, removed);
    const reordered = copy.map((s, i) => ({ ...s, order: i + 1 }));
    try {
      await reorderHeroSlides(reordered);
      toast.success('Hero slides reordered');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to reorder slides');
    }
  };

  return (
    <div className="space-y-6">
      {/* 1. TOP CAMPAIGN BANNER MANAGER (ABOVE HERO) */}
      <div className="p-5 sm:p-6 rounded-[12px] bg-white border border-[#E9E9E9] shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#EEEEEE]">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-[10px] bg-[#FFF1F2] text-[#B5122A] flex items-center justify-center shrink-0">
              <ImageIcon className="w-5 h-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-extrabold text-[#252525]">
                  Top Campaign Banner (Above Hero Section)
                </h2>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider border ${
                    bannerEnabled
                      ? 'bg-[#E8F5EC] text-[#198754] border-[#198754]/25'
                      : 'bg-[#F7F7F7] text-[#666666] border-[#E9E9E9]'
                  }`}
                >
                  {bannerEnabled ? 'Live Above Hero' : 'Disabled'}
                </span>
              </div>
              <p className="text-xs text-[#666666] mt-0.5">
                Upload a promotional banner image, link specific category products under it, and enable/disable visibility on the storefront.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {bannerEnabled && bannerImage && (
              <Link
                to="/products?banner=top"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[8px] bg-[#F7F7F7] hover:bg-[#FFF1F2] border border-[#E9E9E9] text-xs font-bold text-[#252525] hover:text-[#B5122A] transition-colors"
              >
                <span>Preview Banner Page</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </Link>
            )}

            <button
              type="button"
              onClick={() => void handleToggleBannerEnabled()}
              className={`px-4 py-2 rounded-[8px] text-xs font-extrabold flex items-center gap-1.5 border transition-colors cursor-pointer ${
                bannerEnabled
                  ? 'bg-[#E8F5EC] text-[#198754] border-[#198754]/30 hover:bg-[#d8f0df]'
                  : 'bg-[#FFF1F2] text-[#B5122A] border-[#B5122A]/30 hover:bg-[#B5122A] hover:text-white'
              }`}
            >
              {bannerEnabled ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
              {bannerEnabled ? 'Enabled (Click to Disable)' : 'Disabled (Click to Enable)'}
            </button>
          </div>
        </div>

        <form onSubmit={handleSaveBanner} className="space-y-6">
          {/* Row A: Image Upload & Banner Artwork Preview + Optional Overlay Text */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-7 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <label className="block text-xs font-extrabold uppercase tracking-wider text-[#252525]">
                  1. Banner Artwork Image
                </label>
                {bannerDimensions && bannerImage && (
                  <span className="text-[11px] font-mono text-[#666666] bg-[#F7F7F7] px-2 py-0.5 rounded border border-[#E9E9E9]">
                    {bannerDimensions.w} &times; {bannerDimensions.h} px
                  </span>
                )}
              </div>

              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setBannerDragging(true);
                }}
                onDragLeave={() => setBannerDragging(false)}
                onDrop={(e) => void handleBannerDrop(e)}
                className={`relative rounded-[12px] overflow-hidden border transition-colors min-h-[190px] flex items-center justify-center ${
                  bannerDragging
                    ? 'border-[#B5122A] bg-[#FFF1F2]'
                    : 'border-[#E9E9E9] bg-[#F7F7F8]'
                }`}
              >
                {bannerImage ? (
                  <>
                    <img
                      src={bannerImage}
                      alt={bannerTitle || 'Campaign Banner Preview'}
                      onLoad={(e) =>
                        setBannerDimensions({
                          w: e.currentTarget.naturalWidth,
                          h: e.currentTarget.naturalHeight,
                        })
                      }
                      className="w-full h-auto max-h-[280px] object-cover"
                    />
                    <button
                      type="button"
                      onClick={handleClearBannerImage}
                      title="Remove current banner image"
                      className="absolute top-3 right-3 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[7px] bg-white/95 hover:bg-[#FDECEC] border border-[#E9E9E9] hover:border-[#C62828]/40 text-[11px] font-bold text-[#252525] hover:text-[#C62828] shadow-sm cursor-pointer transition-colors"
                    >
                      <X className="w-3.5 h-3.5" />
                      Remove
                    </button>
                  </>
                ) : (
                  <div className="p-8 text-center space-y-2">
                    <ImageIcon className="w-9 h-9 text-[#B5122A]/50 mx-auto" />
                    <p className="text-sm font-bold text-[#252525]">
                      Drag &amp; drop or upload your Campaign Banner
                    </p>
                    <p className="text-xs text-[#666666]">
                      JPEG, PNG, or WebP up to 10 MB (saved cleanly in <code className="font-mono">uploads/banners/</code>).
                    </p>
                  </div>
                )}

                {!bannerEnabled && bannerImage && (
                  <span className="absolute top-3 left-3 px-2.5 py-1 rounded-[6px] bg-black/75 text-white text-[10px] font-bold uppercase tracking-wider">
                    Currently Disabled on Storefront
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={bannerImage}
                  onChange={(e) => {
                    setBannerDimensions(null);
                    setBannerImage(e.target.value);
                  }}
                  placeholder="Paste banner image URL or upload to uploads/banners/..."
                  className="flex-1 min-w-[200px] px-3.5 py-2.5 bg-[#F7F7F7] border border-[#E9E9E9] rounded-[8px] text-xs text-[#252525] focus:bg-white focus:outline-none focus:border-[#B5122A]"
                />
                <label className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-[8px] bg-[#B5122A] hover:bg-[#8F1024] text-white text-xs font-bold cursor-pointer transition-colors">
                  <Upload className="w-3.5 h-3.5" />
                  <span>{isUploadingBannerImg ? 'Uploading...' : 'Upload Banner'}</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleBannerImageUpload}
                    className="hidden"
                  />
                </label>
                <button
                  type="button"
                  onClick={() => setBannerMediaPickerOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-[8px] bg-white hover:border-[#B5122A] border border-[#E9E9E9] text-xs font-bold text-[#252525] hover:text-[#B5122A] cursor-pointer transition-colors"
                >
                  <FolderOpen className="w-3.5 h-3.5" />
                  <span>Library</span>
                </button>
              </div>
            </div>

            <div className="lg:col-span-5 space-y-3 bg-[#FAFAFA] p-4 rounded-[10px] border border-[#E9E9E9]">
              <span className="block text-xs font-extrabold uppercase tracking-wider text-[#252525]">
                2. Banner Text &amp; Button (Optional)
              </span>
              <p className="text-[11px] text-[#666666]">
                Leave Headline &amp; Subtitle empty if your uploaded banner image already contains text artwork.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-[#666666] mb-1">
                    Badge Tag
                  </label>
                  <input
                    type="text"
                    value={bannerBadge}
                    onChange={(e) => setBannerBadge(e.target.value)}
                    placeholder="FEATURED CAMPAIGN"
                    className="w-full px-3 py-2 bg-white border border-[#E9E9E9] rounded-[8px] text-xs text-[#252525] focus:outline-none focus:border-[#B5122A]"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-[#666666] mb-1">
                    Button Text
                  </label>
                  <input
                    type="text"
                    value={bannerCta}
                    onChange={(e) => setBannerCta(e.target.value)}
                    placeholder="Explore Linked Devices"
                    className="w-full px-3 py-2 bg-white border border-[#E9E9E9] rounded-[8px] text-xs text-[#252525] focus:outline-none focus:border-[#B5122A]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-[#666666] mb-1">
                  Headline Overlay
                </label>
                <input
                  type="text"
                  value={bannerTitle}
                  onChange={(e) => setBannerTitle(e.target.value)}
                  placeholder="Optional banner headline..."
                  className="w-full px-3 py-2 bg-white border border-[#E9E9E9] rounded-[8px] text-xs text-[#252525] focus:outline-none focus:border-[#B5122A]"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-[#666666] mb-1">
                  Subtitle Overlay
                </label>
                <textarea
                  rows={2}
                  value={bannerSubtitle}
                  onChange={(e) => setBannerSubtitle(e.target.value)}
                  placeholder="Optional short tagline..."
                  className="w-full px-3 py-2 bg-white border border-[#E9E9E9] rounded-[8px] text-xs text-[#252525] focus:outline-none focus:border-[#B5122A]"
                />
              </div>
            </div>
          </div>

          {/* Row A.5: Stored Banner Files Manager (uploads/banners/) + Unsorted Root Cleanup */}
          <div className="p-4 rounded-[12px] bg-[#FAFAFA] border border-[#E9E9E9] space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#252525]">
                  Banner Files Manager (<code className="font-mono text-[#B5122A]">uploads/banners/</code> • {bannerFiles.length})
                </h3>
                <p className="text-[11px] text-[#666666]">
                  All uploaded campaign banners are organized in <code className="font-mono">uploads/banners/</code>. Switch, preview, or delete unused banner files safely.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => void loadBannerMedia()}
                  disabled={loadingBannerFiles}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[7px] bg-white border border-[#E9E9E9] hover:border-[#B5122A] text-[11px] font-bold text-[#252525] hover:text-[#B5122A] cursor-pointer transition-colors"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingBannerFiles ? 'animate-spin' : ''}`} />
                  Refresh
                </button>
                {bannerFiles.some((f) => !f.inUse) && (
                  <button
                    type="button"
                    disabled={cleaningUnused}
                    onClick={() => void handleCleanupUnusedBannerFiles()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[7px] bg-[#FDECEC] border border-[#C62828]/20 text-[11px] font-bold text-[#C62828] hover:bg-[#FADADA] cursor-pointer transition-colors disabled:opacity-50"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    {cleaningUnused
                      ? 'Cleaning...'
                      : `Clean Up Unused (${bannerFiles.filter((f) => !f.inUse).length})`}
                  </button>
                )}
              </div>
            </div>

            {bannerFiles.length === 0 ? (
              <div className="py-4 px-3 rounded-[8px] bg-white border border-dashed border-[#E2E2E2] text-center text-xs text-[#777777]">
                No files saved in <code className="font-mono">uploads/banners/</code> yet — upload a banner above or move one from Library.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-56 overflow-y-auto pr-1 custom-scrollbar">
                {bannerFiles.map((file) => {
                  const isSelected = bannerImage === file.url;
                  const isBusy = busyFileId === file.publicId;
                  return (
                    <div
                      key={file.publicId}
                      className={`p-2.5 rounded-[10px] border bg-white flex items-center gap-3 transition-colors ${
                        isSelected
                          ? 'border-[#B5122A] bg-[#FFF1F2]/40'
                          : 'border-[#E9E9E9]'
                      }`}
                    >
                      <div className="w-16 h-11 rounded-[6px] bg-[#F7F7F7] border border-[#EEEEEE] overflow-hidden shrink-0 flex items-center justify-center">
                        <img
                          src={file.url}
                          alt={file.filename}
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-[11px] font-bold text-[#252525] truncate" title={file.filename}>
                          {file.filename}
                        </p>
                        <div className="flex flex-wrap items-center gap-1.5 mt-0.5 text-[10px]">
                          <span className="text-[#858585]">{formatMediaBytes(file.bytes)}</span>
                          {file.inUse ? (
                            <span className="px-1.5 py-0.2 rounded bg-[#E8F5EC] text-[#198754] font-bold">
                              Live
                            </span>
                          ) : isSelected ? (
                            <span className="px-1.5 py-0.2 rounded bg-[#FFF1F2] text-[#B5122A] font-bold">
                              Selected
                            </span>
                          ) : (
                            <span className="px-1.5 py-0.2 rounded bg-[#F5F5F5] text-[#666666] font-semibold">
                              Unused
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        {!isSelected && (
                          <button
                            type="button"
                            onClick={() => {
                              setBannerDimensions(null);
                              setBannerImage(file.url);
                              toast.success(`Selected ${file.filename}`);
                            }}
                            className="px-2 py-1 rounded bg-[#FFF1F2] hover:bg-[#B5122A] text-[#B5122A] hover:text-white text-[10px] font-bold cursor-pointer transition-colors"
                          >
                            Use
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={isBusy || (Boolean(file.inUse) && !isSelected)}
                          onClick={() => void handleDeleteStoredBannerFile(file)}
                          title={
                            file.inUse && !isSelected
                              ? `Currently used by: ${(file.usedBy || []).join(', ')}`
                              : 'Delete file from disk'
                          }
                          className="p-1.5 rounded bg-[#FDECEC]/60 hover:bg-[#FDECEC] text-[#C62828] disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {rootFiles.length > 0 && (
              <div className="p-3 rounded-[9px] bg-[#FFF6E5] border border-[#B7791F]/25 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-[11px] font-bold text-[#9A6315]">
                    Found {rootFiles.length} unsorted image file(s) directly inside <code className="font-mono">uploads/</code> root:
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {rootFiles.map((file) => {
                    const isBusy = busyFileId === file.publicId;
                    return (
                      <div
                        key={file.publicId}
                        className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-[8px] bg-white border border-[#B7791F]/25 text-[11px]"
                      >
                        <img
                          src={file.url}
                          alt={file.filename}
                          className="w-6 h-6 rounded object-cover border border-[#EEEEEE]"
                        />
                        <span className="font-mono font-semibold text-[#252525] max-w-[160px] truncate">
                          {file.filename}
                        </span>
                        <span className="text-[10px] text-[#858585]">
                          ({formatMediaBytes(file.bytes)})
                        </span>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleMoveRootFileToBanners(file)}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#FFF1F2] hover:bg-[#B5122A] text-[#B5122A] hover:text-white text-[10px] font-bold cursor-pointer transition-colors"
                        >
                          <FolderInput className="w-3 h-3" />
                          Move to banners/
                        </button>
                        <button
                          type="button"
                          disabled={isBusy || Boolean(file.inUse)}
                          onClick={() => void handleDeleteStoredBannerFile(file)}
                          title={file.inUse ? 'In use on site' : 'Delete unsorted file'}
                          className="p-1 rounded text-[#C62828] hover:bg-[#FDECEC] disabled:opacity-35 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Row B: Category-Specific + Searchable Product Linking Under This Banner */}
          <div className="p-4 sm:p-5 rounded-[12px] bg-[#FAFAFA] border border-[#E9E9E9] space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div>
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#B5122A]">
                  3. Link Products Under This Banner ({linkedProductsList.length} selected)
                </h3>
                <p className="text-xs text-[#666666] mt-0.5">
                  Filter by category, brand, or search to pick which products go with this banner. Customers clicking the banner see these items with full filters.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {filteredPickerProducts.length > 0 && (
                  <button
                    type="button"
                    onClick={selectAllFiltered}
                    className="px-3 py-1.5 rounded-[6px] bg-white border border-[#E9E9E9] hover:border-[#B5122A] text-[11px] font-bold text-[#252525] hover:text-[#B5122A] cursor-pointer"
                  >
                    + Select All Shown ({filteredPickerProducts.length})
                  </button>
                )}
                {filteredPickerProducts.some((p) => bannerProductIds.includes(p.slug)) && (
                  <button
                    type="button"
                    onClick={clearFilteredFromSelection}
                    className="px-3 py-1.5 rounded-[6px] bg-white border border-[#E9E9E9] text-[11px] font-bold text-[#666666] hover:text-[#C62828] cursor-pointer"
                  >
                    Remove Shown
                  </button>
                )}
                {bannerProductIds.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setBannerProductIds([])}
                    className="px-3 py-1.5 rounded-[6px] bg-[#FFF1F2] text-[#B5122A] text-[11px] font-bold hover:underline cursor-pointer"
                  >
                    Clear All ({bannerProductIds.length})
                  </button>
                )}
              </div>
            </div>

            {/* Selected Products Tray */}
            {linkedProductsList.length > 0 && (
              <div className="p-3 rounded-[10px] bg-white border border-[#B5122A]/25 space-y-2">
                <p className="text-[11px] font-bold text-[#B5122A] uppercase tracking-wider">
                  Products Linked to Banner:
                </p>
                <div className="flex flex-wrap gap-2">
                  {linkedProductsList.map((prod) => (
                    <span
                      key={prod.id}
                      className="inline-flex items-center gap-2 pl-2 pr-2.5 py-1 rounded-[8px] bg-[#FFF1F2] border border-[#B5122A]/20 text-xs font-bold text-[#252525]"
                    >
                      <img
                        src={prod.images?.[0]?.url || '/products/apple/iphone-15-pro-max/front.webp'}
                        alt={prod.name}
                        className="w-5 h-5 object-contain rounded"
                      />
                      <span>{prod.name}</span>
                      <span className="text-[10px] uppercase text-[#B5122A] font-extrabold">
                        {prod.category}
                      </span>
                      <button
                        type="button"
                        onClick={() => toggleBannerProduct(prod.slug)}
                        className="text-[#858585] hover:text-[#B5122A] cursor-pointer"
                        aria-label={`Remove ${prod.name}`}
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Category Pills */}
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setPickerCategory('all')}
                className={`px-3 py-1.5 rounded-full text-xs font-bold border transition-colors cursor-pointer ${
                  pickerCategory === 'all'
                    ? 'bg-[#B5122A] text-white border-[#B5122A]'
                    : 'bg-white text-[#252525] border-[#E9E9E9] hover:border-[#B5122A]'
                }`}
              >
                All Categories ({activeCatalog.length})
              </button>
              {categoryOptions.map((c) => {
                const active = pickerCategory === c.slug;
                return (
                  <button
                    key={c.slug}
                    type="button"
                    onClick={() => setPickerCategory(c.slug)}
                    className={`px-3 py-1.5 rounded-full text-xs font-bold border transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#B5122A] text-white border-[#B5122A]'
                        : 'bg-white text-[#252525] border-[#E9E9E9] hover:border-[#B5122A]'
                    }`}
                  >
                    {c.name} ({c.count})
                  </button>
                );
              })}
            </div>

            {/* Search + Brand + In Stock Filters */}
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center">
              <div className="relative sm:col-span-6">
                <Search className="w-4 h-4 text-[#858585] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={pickerSearch}
                  onChange={(e) => setPickerSearch(e.target.value)}
                  placeholder="Search model, brand, specs (e.g. iPhone, 200MP, 5000mAh, MacBook)..."
                  className="w-full pl-9 pr-3 py-2.5 bg-white border border-[#E9E9E9] rounded-[8px] text-xs text-[#252525] focus:outline-none focus:border-[#B5122A]"
                />
              </div>

              <div className="sm:col-span-3">
                <select
                  value={pickerBrand}
                  onChange={(e) => setPickerBrand(e.target.value)}
                  className="w-full px-3 py-2.5 bg-white border border-[#E9E9E9] rounded-[8px] text-xs font-bold text-[#252525] focus:outline-none focus:border-[#B5122A]"
                >
                  <option value="all">All Brands</option>
                  {brands
                    .filter((b) => b.isActive)
                    .map((b) => (
                      <option key={b.id} value={b.name}>
                        {b.name}
                      </option>
                    ))}
                </select>
              </div>

              <label className="sm:col-span-3 inline-flex items-center gap-2 text-xs font-bold text-[#252525] cursor-pointer px-2">
                <input
                  type="checkbox"
                  checked={pickerInStockOnly}
                  onChange={(e) => setPickerInStockOnly(e.target.checked)}
                  className="w-4 h-4 accent-[#B5122A] rounded"
                />
                In Stock Only
              </label>
            </div>

            {/* Category-Filtered & Searched Products Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-72 overflow-y-auto pr-1 custom-scrollbar">
              {filteredPickerProducts.length === 0 ? (
                <div className="col-span-full py-8 text-center text-xs text-[#666666] bg-white rounded-[10px] border border-[#E9E9E9]">
                  No products matched this category/brand search.
                </div>
              ) : (
                filteredPickerProducts.map((p) => {
                  const isLinked =
                    bannerProductIds.includes(p.slug) || bannerProductIds.includes(p.id);
                  return (
                    <label
                      key={p.id}
                      className={`flex items-center gap-3 p-2.5 rounded-[10px] border cursor-pointer transition-all ${
                        isLinked
                          ? 'bg-[#FFF1F2] border-[#B5122A] ring-1 ring-[#B5122A]/20'
                          : 'bg-white border-[#E9E9E9] hover:border-[#B5122A]/40'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={isLinked}
                        onChange={() => toggleBannerProduct(p.slug)}
                        className="w-4 h-4 accent-[#B5122A] rounded shrink-0"
                      />
                      <img
                        src={p.images?.[0]?.url || '/products/apple/iphone-15-pro-max/front.webp'}
                        alt={p.name}
                        className="w-11 h-11 rounded-[6px] object-contain bg-[#F7F7F7] border border-[#EEEEEE] shrink-0 p-1"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold text-[#252525] truncate">{p.name}</p>
                        <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-[#666666] mt-0.5">
                          <span className="font-bold text-[#252525]">{p.brand}</span>
                          <span>•</span>
                          <span className="uppercase">{p.category}</span>
                          <span>•</span>
                          <span className="font-mono font-bold text-[#B5122A]">
                            ₹{p.price.toLocaleString('en-IN')}
                          </span>
                        </div>
                      </div>
                    </label>
                  );
                })
              )}
            </div>

            <div className="pt-3 border-t border-[#E9E9E9] flex flex-wrap items-center justify-between gap-3">
              <label className="flex items-center gap-2 text-xs font-bold text-[#252525] cursor-pointer">
                <input
                  type="checkbox"
                  checked={bannerEnabled}
                  onChange={(e) => setBannerEnabled(e.target.checked)}
                  className="w-4 h-4 accent-[#B5122A] rounded"
                />
                Enable &amp; Show Top Banner on Storefront
              </label>

              <button
                type="submit"
                disabled={isSavingBanner}
                className="px-5 py-2.5 rounded-[8px] bg-[#B5122A] hover:bg-[#8F1024] text-white text-xs font-extrabold inline-flex items-center gap-2 cursor-pointer disabled:opacity-60 shadow-sm"
              >
                <Save className="w-4 h-4" />
                {isSavingBanner ? 'Saving Banner...' : 'Save Top Banner'}
              </button>
            </div>
          </div>
        </form>
      </div>

      {/* 2. HOMEPAGE HERO CAROUSEL BANNERS */}
      <div className="p-5 sm:p-6 rounded-[12px] bg-white border border-[#E9E9E9] shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-[8px] bg-[#FFF1F2] text-[#B5122A] flex items-center justify-center">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-extrabold text-[#252525]">
                Homepage Hero Showcase Slides ({content.heroSlides.length})
              </h2>
              <p className="text-xs text-[#666666]">
                Featured flagship banners inside the main Hero carousel below the Top Banner
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={openNewSlideModal}
            className="px-4 py-2 rounded-[8px] bg-[#B5122A] hover:bg-[#8F1024] text-white text-xs font-bold flex items-center gap-1.5 transition-colors self-start sm:self-auto cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Add Hero Slide
          </button>
        </div>

        <div className="space-y-3">
          {content.heroSlides.map((slide, idx) => (
            <div
              key={slide.id}
              className="p-4 rounded-[10px] bg-[#FAFAFA] border border-[#E9E9E9] flex flex-col md:flex-row md:items-center justify-between gap-4"
            >
              <div className="flex items-center gap-4 min-w-0">
                <div className="w-16 h-16 rounded-[8px] bg-white border border-[#E9E9E9] p-1.5 flex items-center justify-center shrink-0">
                  <img src={slide.image} alt={slide.title} className="w-full h-full object-contain" />
                </div>

                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-[4px] bg-[#FFF1F2] text-[#B5122A]">
                      {slide.brand}
                    </span>
                    <span
                      className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-[4px] border ${
                        slide.isActive
                          ? 'bg-[#E8F5EC] text-[#198754] border-[#198754]/20'
                          : 'bg-[#F1F1F1] text-[#666666] border-[#E9E9E9]'
                      }`}
                    >
                      {slide.isActive ? 'Live' : 'Hidden'}
                    </span>
                    <span className="text-[11px] text-[#858585]">Slide #{idx + 1}</span>
                  </div>

                  <h3 className="text-sm font-bold text-[#252525] truncate">
                    {slide.title} <span className="text-[#B5122A]">{slide.highlight}</span>
                  </h3>

                  <p className="text-xs text-[#666666] truncate">
                    {slide.price} {slide.originalPrice ? `• Was ${slide.originalPrice}` : ''} —{' '}
                    {slide.subtitle}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => void moveSlide(idx, -1)}
                  disabled={idx === 0}
                  className="p-2 rounded-[6px] bg-white border border-[#E9E9E9] text-[#666666] hover:text-[#252525] disabled:opacity-40 cursor-pointer"
                  title="Move up"
                >
                  <ArrowUp className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => void moveSlide(idx, 1)}
                  disabled={idx === content.heroSlides.length - 1}
                  className="p-2 rounded-[6px] bg-white border border-[#E9E9E9] text-[#666666] hover:text-[#252525] disabled:opacity-40 cursor-pointer"
                  title="Move down"
                >
                  <ArrowDown className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await updateHeroSlide(slide.id, { isActive: !slide.isActive });
                      toast.success(slide.isActive ? 'Slide hidden' : 'Slide activated');
                    } catch (err) {
                      toast.error(err instanceof Error ? err.message : 'Failed to toggle slide');
                    }
                  }}
                  className="p-2 rounded-[6px] bg-white border border-[#E9E9E9] text-[#666666] hover:text-[#B5122A] cursor-pointer"
                  title={slide.isActive ? 'Hide slide' : 'Show slide'}
                >
                  {slide.isActive ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                </button>
                <button
                  type="button"
                  onClick={() => openEditSlideModal(slide)}
                  className="px-3 py-1.5 rounded-[6px] bg-white border border-[#E9E9E9] text-xs font-semibold text-[#252525] hover:border-[#B5122A]/40 flex items-center gap-1 cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  Edit
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await deleteHeroSlide(slide.id);
                      toast.success('Hero slide removed');
                    } catch (err) {
                      toast.error(err instanceof Error ? err.message : 'Failed to delete slide');
                    }
                  }}
                  className="p-2 rounded-[6px] bg-[#FDECEC] border border-[#C62828]/15 text-[#C62828] hover:bg-[#FADADA] cursor-pointer"
                  title="Delete slide"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Hero Slide Add/Edit Modal (with Category Filter + Search) */}
      {slideModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-4xl max-h-[92vh] overflow-y-auto rounded-[14px] bg-white border border-[#E9E9E9] shadow-2xl">
            <div className="px-6 py-4 border-b border-[#E9E9E9] bg-[#F7F7F7] flex items-center justify-between sticky top-0 z-10">
              <div>
                <h2 className="text-base font-extrabold text-[#252525]">
                  {editingSlide ? `Edit Hero Slide — ${editingSlide.title}` : 'Add Product to Homepage Hero'}
                </h2>
                <p className="text-xs text-[#666666]">
                  1. Filter by category &amp; pick a model &bull; 2. Pick image &bull; 3. Customize hero copy
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSlideModalOpen(false)}
                className="p-2 rounded-[8px] text-[#666666] hover:text-[#252525] hover:bg-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveSlide} className="p-6 space-y-6">
              <div className="p-4 rounded-[12px] bg-[#FAFAFA] border border-[#E9E9E9] space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <span className="text-xs font-extrabold uppercase tracking-wider text-[#B5122A]">
                      Step 1 • Choose Product From Your Stock
                    </span>
                    <p className="text-xs text-[#666666]">
                      Filter by category or search models below to load photos, price, and link.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={heroProductCategory}
                      onChange={(e) => setHeroProductCategory(e.target.value)}
                      className="px-3 py-2 bg-white border border-[#E9E9E9] rounded-[8px] text-xs font-bold text-[#252525] focus:outline-none focus:border-[#B5122A]"
                    >
                      <option value="all">All Categories</option>
                      {categories.map((c) => (
                        <option key={c.id} value={c.slug}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                    <div className="relative w-full sm:w-56">
                      <Search className="w-4 h-4 text-[#858585] absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={heroProductSearch}
                        onChange={(e) => setHeroProductSearch(e.target.value)}
                        placeholder="Search stock models..."
                        className="w-full pl-9 pr-3 py-2 bg-white border border-[#E9E9E9] rounded-[8px] text-xs text-[#252525] focus:outline-none focus:border-[#B5122A]"
                      />
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5 max-h-48 overflow-y-auto pr-1">
                  {inStockCatalog
                    .filter((p) => {
                      if (heroProductCategory !== 'all') {
                        const aliases = expandCategoryAliases(heroProductCategory);
                        const match =
                          aliases.includes((p.category || '').toLowerCase()) ||
                          (p.subCategory && aliases.includes(p.subCategory.toLowerCase()));
                        if (!match) return false;
                      }
                      const q = heroProductSearch.trim().toLowerCase();
                      if (!q) return true;
                      return (
                        p.name.toLowerCase().includes(q) ||
                        p.brand.toLowerCase().includes(q)
                      );
                    })
                    .map((p) => {
                      const isPicked = selectedHeroProduct?.id === p.id;
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => applyStockProductToHero(p, true)}
                          className={`p-2.5 rounded-[10px] border text-left transition-all flex items-center gap-3 cursor-pointer ${
                            isPicked
                              ? 'bg-[#FFF1F2] border-[#B5122A] ring-1 ring-[#B5122A]/25'
                              : 'bg-white border-[#E9E9E9] hover:border-[#B5122A]/50'
                          }`}
                        >
                          <img
                            src={p.images?.[0]?.url || '/products/apple/iphone-15-pro-max/front.webp'}
                            alt={p.name}
                            className="w-11 h-11 rounded-[6px] object-contain bg-[#F7F7F7] border border-[#EEEEEE] shrink-0"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-bold text-[#252525] truncate">{p.name}</p>
                            <p className="text-[11px] text-[#666666]">
                              ₹{p.price.toLocaleString('en-IN')} •{' '}
                              <span className="text-[#198754] font-semibold">{p.stockCount} in stock</span>
                            </p>
                          </div>
                          {isPicked && <CheckCircle2 className="w-4 h-4 text-[#B5122A] shrink-0" />}
                        </button>
                      );
                    })}
                </div>
              </div>

              {/* STEP 2: Pick Image */}
              <div className="p-4 rounded-[12px] bg-[#FAFAFA] border border-[#E9E9E9] space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <span className="text-xs font-extrabold uppercase tracking-wider text-[#B5122A] flex items-center gap-1.5">
                      <ImageIcon className="w-4 h-4" />
                      Step 2 • Pick Image
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <label className="px-3.5 py-2 rounded-[8px] bg-white hover:bg-[#FFF1F2] border border-[#E9E9E9] hover:border-[#B5122A] text-xs font-bold text-[#252525] hover:text-[#B5122A] cursor-pointer inline-flex items-center gap-1.5">
                      <Upload className="w-3.5 h-3.5" />
                      {isUploadingSlideImg ? 'Uploading...' : 'Upload Custom Photo'}
                      <input type="file" accept="image/jpeg,image/png,image/webp" onChange={handleSlideImageUpload} className="hidden" />
                    </label>
                    <button
                      type="button"
                      onClick={() => setHeroMediaPickerOpen(true)}
                      className="px-3.5 py-2 rounded-[8px] bg-white hover:bg-[#FFF1F2] border border-[#E9E9E9] hover:border-[#B5122A] text-xs font-bold text-[#252525] hover:text-[#B5122A] cursor-pointer inline-flex items-center gap-1.5"
                    >
                      <ImageIcon className="w-3.5 h-3.5" />
                      Browse uploads/
                    </button>
                  </div>
                </div>

                {selectedProductGallery.length > 0 && (
                  <div className="grid grid-cols-3 sm:grid-cols-5 md:grid-cols-6 gap-2.5">
                    {selectedProductGallery.map((g, idx) => {
                      const activeImg = image === g.url;
                      return (
                        <button
                          key={`${g.url}-${idx}`}
                          type="button"
                          onClick={() => setImage(g.url)}
                          className={`group rounded-[10px] border p-1.5 bg-white text-center transition-all cursor-pointer ${
                            activeImg
                              ? 'border-[#B5122A] ring-2 ring-[#B5122A]/25'
                              : 'border-[#E9E9E9] hover:border-[#B5122A]/60'
                          }`}
                        >
                          <div className="aspect-square rounded-[6px] overflow-hidden bg-[#F7F7F7] flex items-center justify-center">
                            <img src={g.url} alt={g.label} className="w-full h-full object-contain" />
                          </div>
                          <span
                            className={`block mt-1 text-[10px] font-bold truncate ${
                              activeImg ? 'text-[#B5122A]' : 'text-[#666666]'
                            }`}
                          >
                            {activeImg ? '✓ Selected' : g.label}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div>
                    <label className="block text-xs font-bold text-[#555555] mb-1">Selected Image URL</label>
                    <input
                      type="text"
                      value={image}
                      onChange={(e) => setImage(e.target.value)}
                      required
                      className="w-full px-3 py-2 bg-white border border-[#E9E9E9] rounded-[8px] text-xs text-[#252525] focus:outline-none focus:border-[#B5122A]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[#555555] mb-1">Click Action Link</label>
                    <input
                      type="text"
                      value={buttonLink}
                      onChange={(e) => setButtonLink(e.target.value)}
                      className="w-full px-3 py-2 bg-white border border-[#E9E9E9] rounded-[8px] text-xs text-[#252525] focus:outline-none focus:border-[#B5122A]"
                    />
                  </div>
                </div>
              </div>

              {/* STEP 3: Copy */}
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-[#555555] mb-1">Small Top Tag</label>
                    <input type="text" value={eyebrow} onChange={(e) => setEyebrow(e.target.value)} className="w-full px-3 py-2 bg-white border border-[#E9E9E9] rounded-[8px] text-sm text-[#252525] focus:outline-none focus:border-[#B5122A]" />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[#555555] mb-1">Brand Name *</label>
                    <input type="text" value={brand} onChange={(e) => setBrand(e.target.value)} required className="w-full px-3 py-2 bg-white border border-[#E9E9E9] rounded-[8px] text-sm text-[#252525] focus:outline-none focus:border-[#B5122A]" />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[#555555] mb-1">Product Link Slug</label>
                    <input type="text" value={slug} onChange={(e) => setSlug(e.target.value)} className="w-full px-3 py-2 bg-white border border-[#E9E9E9] rounded-[8px] text-sm text-[#252525] font-mono focus:outline-none focus:border-[#B5122A]" />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-[#555555] mb-1">Big Headline *</label>
                    <input type="text" value={title} onChange={(e) => setTitle(e.target.value)} required className="w-full px-3 py-2 bg-white border border-[#E9E9E9] rounded-[8px] text-sm font-bold text-[#252525] focus:outline-none focus:border-[#B5122A]" />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[#555555] mb-1">Red Highlight Word</label>
                    <input type="text" value={highlight} onChange={(e) => setHighlight(e.target.value)} className="w-full px-3 py-2 bg-white border border-[#E9E9E9] rounded-[8px] text-sm font-bold text-[#B5122A] focus:outline-none focus:border-[#B5122A]" />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#555555] mb-1">Model Name / Subtitle</label>
                  <input type="text" value={subtitle} onChange={(e) => setSubtitle(e.target.value)} className="w-full px-3 py-2 bg-white border border-[#E9E9E9] rounded-[8px] text-sm text-[#252525] focus:outline-none focus:border-[#B5122A]" />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#555555] mb-1">Custom Description Text</label>
                  <textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} className="w-full px-3 py-2 bg-white border border-[#E9E9E9] rounded-[8px] text-sm text-[#252525] focus:outline-none focus:border-[#B5122A]" />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-[#555555] mb-1">Display Price *</label>
                    <input type="text" value={price} onChange={(e) => setPrice(e.target.value)} required className="w-full px-3 py-2 bg-white border border-[#E9E9E9] rounded-[8px] text-sm font-bold text-[#252525] focus:outline-none focus:border-[#B5122A]" />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[#555555] mb-1">Original MRP</label>
                    <input type="text" value={originalPrice} onChange={(e) => setOriginalPrice(e.target.value)} className="w-full px-3 py-2 bg-white border border-[#E9E9E9] rounded-[8px] text-sm text-[#252525] focus:outline-none focus:border-[#B5122A]" />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[#555555] mb-1">Discount Badge</label>
                    <input type="text" value={discount} onChange={(e) => setDiscount(e.target.value)} className="w-full px-3 py-2 bg-white border border-[#E9E9E9] rounded-[8px] text-sm text-[#252525] focus:outline-none focus:border-[#B5122A]" />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-[#555555] mb-1">Spec Pill 1 (Display)</label>
                    <input type="text" value={badgeDisplay} onChange={(e) => setBadgeDisplay(e.target.value)} className="w-full px-3 py-2 bg-white border border-[#E9E9E9] rounded-[8px] text-sm text-[#252525] focus:outline-none focus:border-[#B5122A]" />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[#555555] mb-1">Spec Pill 2 (Camera / Chip)</label>
                    <input type="text" value={badgeCamera} onChange={(e) => setBadgeCamera(e.target.value)} className="w-full px-3 py-2 bg-white border border-[#E9E9E9] rounded-[8px] text-sm text-[#252525] focus:outline-none focus:border-[#B5122A]" />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[#555555] mb-1">Button Label</label>
                    <input type="text" value={buttonText} onChange={(e) => setButtonText(e.target.value)} className="w-full px-3 py-2 bg-white border border-[#E9E9E9] rounded-[8px] text-sm text-[#252525] focus:outline-none focus:border-[#B5122A]" />
                  </div>
                </div>
              </div>

              <label className="flex items-center gap-2.5 text-sm font-bold text-[#252525] cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="w-4 h-4 accent-[#B5122A] rounded"
                />
                Show this Hero Slide on the Homepage
              </label>

              <div className="pt-4 border-t border-[#E9E9E9] flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setSlideModalOpen(false)}
                  className="px-4 py-2.5 rounded-[8px] border border-[#E9E9E9] text-sm font-bold text-[#666666] hover:bg-[#F7F7F7] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-6 py-2.5 rounded-[8px] bg-[#B5122A] hover:bg-[#8F1024] text-white text-sm font-extrabold transition-colors cursor-pointer"
                >
                  Save Hero Slide
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <MediaPickerModal
        isOpen={bannerMediaPickerOpen}
        onClose={() => setBannerMediaPickerOpen(false)}
        defaultFolder="banners"
        onSelect={(url) => {
          setBannerDimensions(null);
          setBannerImage(url);
          void loadBannerMedia();
          toast.success('Selected banner image from uploads');
        }}
      />

      <MediaPickerModal
        isOpen={heroMediaPickerOpen}
        onClose={() => setHeroMediaPickerOpen(false)}
        defaultFolder="hero"
        onSelect={(url) => {
          setImage(url);
          toast.success('Selected hero image from uploads');
        }}
      />
    </div>
  );
}
