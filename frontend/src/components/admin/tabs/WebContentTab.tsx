import React, { useEffect, useState } from 'react';
import {
  Globe,
  Megaphone,
  Layers,
  Eye,
  EyeOff,
  Plus,
  Edit3,
  Trash2,
  ArrowUp,
  ArrowDown,
  RotateCcw,
  Sparkles,
  Upload,
  Save,
  Grid,
  X,
  Navigation,
  Search,
  CheckCircle2,
  Image as ImageIcon,
} from 'lucide-react';
import { useSiteContentStore } from '@/store/siteContentStore';
import { useProductStore } from '@/store/productStore';
import { useTaxonomyStore } from '@/store/taxonomyStore';
import { FeaturedCollection, HeroSlide, NavbarItem, SiteContent } from '@/types';
import MediaPickerModal from '../MediaPickerModal';
import toast from 'react-hot-toast';

const SECTION_LABELS: Array<{
  key: keyof SiteContent['sectionsVisibility'];
  label: string;
  desc: string;
}> = [
  { key: 'topBanner', label: 'Top Campaign Banner', desc: 'Uploadable banner above Hero with linked products' },
  { key: 'announcementBar', label: 'Top Announcement Strip', desc: 'Cherry-red ribbon banner above main navigation' },
  { key: 'hero', label: 'Showroom Hero Carousel', desc: 'Primary featured device stage & showcase' },
  { key: 'trustServices', label: 'Trust & Service Pillars', desc: 'Warranty, express delivery, and authentic dealer badges' },
  { key: 'categories', label: 'Shop By Category Grid', desc: 'Department cards linking to Smartphones, Laptops & Audio' },
  { key: 'newLaunches', label: 'New Launches Section', desc: 'Latest flagship launches spotlight & highlights' },
  { key: 'featured', label: 'Featured Devices Section', desc: 'Curated flagship devices showcase & brand tabs' },
  { key: 'collections', label: 'Featured Collections', desc: 'Editorial collection cards (Flagship, Audio, Accessories)' },
  { key: 'bestsellers', label: 'Best Sellers Showcase', desc: 'Top-performing customer favourites' },
  { key: 'audioBanner', label: 'Signature Audio Spotlight', desc: 'Hi-Fi acoustics and flagship headphones feature banner' },
  { key: 'showroom', label: 'Showroom Experience Block', desc: 'Showroom hours, address & directions block' },
];

interface WebContentTabProps {
  onOpenBanners?: () => void;
}

export default function WebContentTab({ onOpenBanners }: WebContentTabProps = {}) {
  const {
    content,
    updateNavbar,
    updateAnnouncementBar,
    addHeroSlide,
    updateHeroSlide,
    deleteHeroSlide,
    reorderHeroSlides,
    toggleSectionVisibility,
    updateNewLaunches,
    updateFeaturedHeading,
    updateBestsellersHeading,
    updateFeaturedCollection,
    resetSection,
  } = useSiteContentStore();

  const products = useProductStore((state) => state.products);
  const uploadImage = useProductStore((state) => state.uploadImage);
  const categories = useTaxonomyStore((state) => state.categories);

  const [navbarItems, setNavbarItems] = useState<NavbarItem[]>(content.navbar || []);
  const [selectedNavCatSlug, setSelectedNavCatSlug] = useState('');
  const [isSavingNavbar, setIsSavingNavbar] = useState(false);
  const [navbarDirty, setNavbarDirty] = useState(false);

  const [announcementText, setAnnouncementText] = useState(content.announcementBar.text);
  const [announcementLink, setAnnouncementLink] = useState(content.announcementBar.link || '');

  // Curated section state (New Launches / Featured / Best Sellers)
  const [newLaunchTitle, setNewLaunchTitle] = useState(content.newLaunchesHeading.title);
  const [newLaunchIds, setNewLaunchIds] = useState<string[]>(content.newLaunchesHeading.productIds || []);
  const [featuredTitle, setFeaturedTitle] = useState(content.featuredHeading?.title || 'Flagship Devices');
  const [featuredIds, setFeaturedIds] = useState<string[]>(content.featuredHeading?.productIds || []);
  const [bestsellerTitle, setBestsellerTitle] = useState(content.bestsellersHeading.title);
  const [bestsellerIds, setBestsellerIds] = useState<string[]>(content.bestsellersHeading.productIds || []);

  // Hero Slide Modal
  const [slideModalOpen, setSlideModalOpen] = useState(false);
  const [editingSlide, setEditingSlide] = useState<HeroSlide | null>(null);
  const [selectedHeroProductId, setSelectedHeroProductId] = useState<string>('');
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

  // Featured Collection Edit Modal
  const [editingCollection, setEditingCollection] = useState<FeaturedCollection | null>(null);
  const [colTitle, setColTitle] = useState('');
  const [colDesc, setColDesc] = useState('');
  const [colImage, setColImage] = useState('');
  const [colVisible, setColVisible] = useState(true);
  const [isUploadingColImg, setIsUploadingColImg] = useState(false);
  const [colMediaPickerOpen, setColMediaPickerOpen] = useState(false);

  useEffect(() => {
    setNavbarItems(content.navbar || []);
    setNavbarDirty(false);
    setAnnouncementText(content.announcementBar.text || '');
    setAnnouncementLink(content.announcementBar.link || '');
    setNewLaunchTitle(content.newLaunchesHeading.title || '');
    setNewLaunchIds(content.newLaunchesHeading.productIds || []);
    setFeaturedTitle(content.featuredHeading?.title || 'Flagship Devices');
    setFeaturedIds(content.featuredHeading?.productIds || []);
    setBestsellerTitle(content.bestsellersHeading.title || '');
    setBestsellerIds(content.bestsellersHeading.productIds || []);
  }, [content]);

  const persistNavbarItems = async (nextItems: NavbarItem[], successMessage: string) => {
    const cleaned = nextItems
      .filter((item) => item.label.trim() && item.href.trim())
      .map((item, idx) => ({
        ...item,
        label: item.label.trim(),
        href: item.href.trim(),
        categorySlug: item.kind === 'category' ? item.categorySlug || undefined : undefined,
        isVisible: item.isVisible !== false,
        order: idx + 1,
        children: (item.children || []).map((c) => ({
          id: c.id,
          label: c.label,
          href: c.href,
          ...(c.desc ? { desc: c.desc } : {}),
          ...(c.categorySlug ? { categorySlug: c.categorySlug } : {}),
        })),
      }));

    setNavbarItems(cleaned);
    setIsSavingNavbar(true);
    try {
      await updateNavbar(cleaned);
      setNavbarDirty(false);
      toast.success(successMessage);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save navbar');
    } finally {
      setIsSavingNavbar(false);
    }
  };

  const handleSaveNavbar = async () => {
    await persistNavbarItems(navbarItems, 'Header navigation updated live');
  };

  const handleAddCategoryNavItem = async () => {
    const visibleCats = categories.filter((c) => c.isVisible !== false);
    const chosen =
      visibleCats.find((c) => c.slug === selectedNavCatSlug) || visibleCats[0];
    if (!chosen) {
      toast.error('No active categories available to add');
      return;
    }
    const newItem: NavbarItem = {
      id: `nav-cat-${chosen.slug}-${Date.now()}`,
      label: chosen.name,
      href: `/category/${chosen.slug}`,
      kind: 'category',
      categorySlug: chosen.slug,
      isVisible: true,
      order: navbarItems.length + 1,
      children: [],
    };
    await persistNavbarItems([...navbarItems, newItem], `Added "${chosen.name}" to navbar`);
  };

  const handleAddCustomNavItem = async () => {
    const newItem: NavbarItem = {
      id: `nav-link-${Date.now()}`,
      label: 'New Link',
      href: '/products',
      kind: 'link',
      isVisible: true,
      order: navbarItems.length + 1,
      children: [],
    };
    await persistNavbarItems([...navbarItems, newItem], 'Added new link to navbar');
  };

  const moveNavbarItem = async (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= navbarItems.length) return;
    const next = [...navbarItems];
    const [removed] = next.splice(index, 1);
    next.splice(target, 0, removed);
    await persistNavbarItems(next, 'Navbar order updated live');
  };

  const toggleNavbarItemVisibility = async (index: number) => {
    const target = navbarItems[index];
    if (!target) return;
    const nextVisible = target.isVisible === false;
    const next = navbarItems.map((it, i) =>
      i === index ? { ...it, isVisible: nextVisible } : it
    );
    await persistNavbarItems(
      next,
      nextVisible
        ? `"${target.label}" is now visible in the header`
        : `"${target.label}" is now hidden from the header`
    );
  };

  const deleteNavbarItem = async (index: number) => {
    const target = navbarItems[index];
    if (!target) return;
    const next = navbarItems.filter((_, i) => i !== index);
    await persistNavbarItems(next, `Removed "${target.label}" from navbar`);
  };

  const handleSaveAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await updateAnnouncementBar({
        text: announcementText.trim(),
        link: announcementLink.trim(),
      });
      toast.success('Announcement bar updated live');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to update announcement');
    }
  };

  const inStockCatalog = products.filter(
    (p) => p.status !== 'archived' && p.status !== 'draft' && (p.stockCount ?? 0) > 0
  );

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
      const displayVal =
        specMap.Display ||
        specMap.display ||
        specMap.Screen ||
        prod.highlights?.[0] ||
        '';
      const cameraVal =
        specMap.Camera ||
        specMap.camera ||
        specMap.Processor ||
        prod.highlights?.[1] ||
        '';
      setBadgeDisplay(displayVal);
      setBadgeCamera(cameraVal);
      setButtonText('Shop Now');
    }
  };

  const openNewSlideModal = () => {
    setEditingSlide(null);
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

  const handleCollectionImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsUploadingColImg(true);
    try {
      const uploaded = await uploadImage(file, 'collections');
      setColImage(uploaded.url);
      toast.success('Collection image saved to uploads/collections');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Collection image upload failed');
    } finally {
      setIsUploadingColImg(false);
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

  const toggleProductInList = (list: string[], slugOrId: string, setList: (next: string[]) => void) => {
    if (list.includes(slugOrId)) {
      setList(list.filter((item) => item !== slugOrId));
    } else {
      setList([...list, slugOrId]);
    }
  };

  const handleSaveCuratedSections = async () => {
    try {
      await updateNewLaunches({ title: newLaunchTitle.trim(), productIds: newLaunchIds });
      await updateFeaturedHeading({ title: featuredTitle.trim(), productIds: featuredIds });
      await updateBestsellersHeading({ title: bestsellerTitle.trim(), productIds: bestsellerIds });
      toast.success('New Launch, Featured & Best Seller sections saved');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save curated sections');
    }
  };

  const openCollectionModal = (col: FeaturedCollection) => {
    setEditingCollection(col);
    setColTitle(col.title);
    setColDesc(col.description);
    setColImage(col.image);
    setColVisible(col.isVisible);
  };

  const handleSaveCollection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCollection) return;
    try {
      await updateFeaturedCollection(editingCollection.id, {
        title: colTitle.trim(),
        description: colDesc.trim(),
        image: colImage.trim(),
        isVisible: colVisible,
      });
      toast.success(`Collection "${colTitle}" updated`);
      setEditingCollection(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to update collection');
    }
  };

  const publishedProducts = products.filter((p) => p.status !== 'archived');

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-display font-bold text-[#252525] flex items-center gap-2.5">
            <Globe className="w-6 h-6 text-[#B5122A]" />
            Storefront Content &amp; Hero CMS
          </h1>
          <p className="text-xs text-[#666666] mt-0.5">
            Manage announcement banners, homepage hero slides, curated sections, and collections.
          </p>
        </div>

        <button
          type="button"
          onClick={async () => {
            try {
              await resetSection('all');
              toast.success('Storefront CMS restored to factory defaults');
            } catch (err) {
              toast.error(err instanceof Error ? err.message : 'Reset failed');
            }
          }}
          className="px-3.5 py-2 rounded-[8px] border border-[#E9E9E9] bg-white hover:bg-[#F7F7F7] text-xs font-semibold text-[#666666] hover:text-[#252525] flex items-center gap-1.5 transition-colors self-start sm:self-auto cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Reset All CMS Defaults
        </button>
      </div>

      {/* 1. Announcement Ribbon */}
      <div className="p-5 rounded-[10px] bg-white border border-[#E9E9E9] space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-[8px] bg-[#FFF1F2] text-[#B5122A] flex items-center justify-center">
              <Megaphone className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-[#252525]">Top Announcement Bar</h2>
              <p className="text-[11px] text-[#666666]">Promotional strip shown at the very top of every storefront page</p>
            </div>
          </div>

          <button
            type="button"
            onClick={async () => {
              try {
                await updateAnnouncementBar({ isVisible: !content.announcementBar.isVisible });
                toast.success(content.announcementBar.isVisible ? 'Announcement bar hidden' : 'Announcement bar shown');
              } catch (err) {
                toast.error(err instanceof Error ? err.message : 'Failed to toggle announcement');
              }
            }}
            className={`px-3 py-1.5 rounded-[6px] text-xs font-semibold flex items-center gap-1.5 border transition-colors cursor-pointer ${
              content.announcementBar.isVisible
                ? 'bg-[#E8F5EC] text-[#198754] border-[#198754]/20'
                : 'bg-[#F7F7F7] text-[#666666] border-[#E9E9E9]'
            }`}
          >
            {content.announcementBar.isVisible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
            {content.announcementBar.isVisible ? 'Visible' : 'Hidden'}
          </button>
        </div>

        <form onSubmit={handleSaveAnnouncement} className="grid grid-cols-1 lg:grid-cols-3 gap-3 items-end">
          <div className="lg:col-span-2">
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#666666] mb-1">
              Banner Copy
            </label>
            <input
              type="text"
              value={announcementText}
              onChange={(e) => setAnnouncementText(e.target.value)}
              className="w-full px-3.5 py-2.5 bg-[#F7F7F7] border border-[#E9E9E9] rounded-[8px] text-sm text-[#252525] focus:outline-none focus:border-[#B5122A] focus:bg-white transition-colors"
            />
          </div>
          <div className="flex gap-2">
            <div className="flex-1">
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#666666] mb-1">
                Optional Link
              </label>
              <input
                type="text"
                value={announcementLink}
                onChange={(e) => setAnnouncementLink(e.target.value)}
                placeholder="/products"
                className="w-full px-3.5 py-2.5 bg-[#F7F7F7] border border-[#E9E9E9] rounded-[8px] text-sm text-[#252525] focus:outline-none focus:border-[#B5122A] focus:bg-white transition-colors"
              />
            </div>
            <button
              type="submit"
              className="self-end px-4 py-2.5 rounded-[8px] bg-[#B5122A] hover:bg-[#8F1024] text-white text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer"
            >
              Save Bar
            </button>
          </div>
        </form>
      </div>

      {/* 1A. Quick Jump to Dedicated Banners Workspace */}
      {onOpenBanners && (
        <div className="p-5 rounded-[10px] bg-[#FFF8F8] border border-[#B5122A]/25 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-[8px] bg-[#B5122A] text-white flex items-center justify-center shrink-0">
              <ImageIcon className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-[#252525]">
                Top Campaign Banner &amp; Hero Slides
              </h2>
              <p className="text-[11px] text-[#666666]">
                Manage the top banner above Hero, upload artwork, toggle live visibility, and link category-specific products inside the dedicated <strong>Banners</strong> tab.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenBanners}
            className="px-4 py-2 rounded-[8px] bg-[#B5122A] hover:bg-[#8F1024] text-white text-xs font-bold shrink-0 self-start sm:self-auto cursor-pointer"
          >
            Open Banners Studio &rarr;
          </button>
        </div>
      )}

      {/* 1B. Header & Navbar Menu Editor */}
      <div className="p-5 rounded-[10px] bg-white border border-[#E9E9E9] space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-[8px] bg-[#FFF1F2] text-[#B5122A] flex items-center justify-center">
              <Navigation className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-[#252525]">Header Navbar Menu</h2>
              <p className="text-[11px] text-[#666666]">
                Edit navigation labels, reorder links, or add/remove category tabs. Deleted categories are removed automatically.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={async () => {
                try {
                  await resetSection('navbar');
                  toast.success('Navbar restored to defaults');
                } catch (err) {
                  toast.error(err instanceof Error ? err.message : 'Reset failed');
                }
              }}
              className="px-3 py-1.5 rounded-[8px] border border-[#E9E9E9] bg-[#F7F7F7] hover:bg-[#EFEFEF] text-xs font-semibold text-[#666666] cursor-pointer"
            >
              Reset Navbar
            </button>
            <button
              type="button"
              onClick={handleSaveNavbar}
              disabled={isSavingNavbar}
              className="px-4 py-1.5 rounded-[8px] bg-[#B5122A] hover:bg-[#8F1024] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <Save className="w-3.5 h-3.5" />
              {isSavingNavbar ? 'Saving...' : 'Save Navbar'}
            </button>
          </div>
        </div>

        <div className="space-y-2">
          {navbarItems.map((item, idx) => (
            <div
              key={item.id}
              className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-center p-3 rounded-[8px] bg-[#FAFAFA] border border-[#E9E9E9]"
            >
              <div className="md:col-span-3">
                <label className="block text-[10px] font-semibold uppercase text-[#858585] mb-1">
                  Label
                </label>
                <input
                  type="text"
                  value={item.label}
                  onChange={(e) => {
                    const val = e.target.value;
                    setNavbarDirty(true);
                    setNavbarItems((prev) =>
                      prev.map((it, i) => (i === idx ? { ...it, label: val } : it))
                    );
                  }}
                  className="w-full px-3 py-1.5 bg-white border border-[#E9E9E9] rounded-[6px] text-xs font-semibold text-[#252525] focus:outline-none focus:border-[#B5122A]"
                />
              </div>

              <div className="md:col-span-2">
                <label className="block text-[10px] font-semibold uppercase text-[#858585] mb-1">
                  Type
                </label>
                <select
                  value={item.kind}
                  onChange={(e) => {
                    const kind = e.target.value as 'link' | 'category';
                    const firstCat = categories.find((c) => c.isVisible !== false) || categories[0];
                    setNavbarDirty(true);
                    setNavbarItems((prev) =>
                      prev.map((it, i) =>
                        i === idx
                          ? {
                              ...it,
                              kind,
                              ...(kind === 'category' && firstCat
                                ? {
                                    categorySlug: it.categorySlug || firstCat.slug,
                                    href: `/category/${it.categorySlug || firstCat.slug}`,
                                  }
                                : {}),
                            }
                          : it
                      )
                    );
                  }}
                  className="w-full px-2.5 py-1.5 bg-white border border-[#E9E9E9] rounded-[6px] text-xs text-[#252525] focus:outline-none focus:border-[#B5122A]"
                >
                  <option value="category">Category</option>
                  <option value="link">Page / Link</option>
                </select>
              </div>

              <div className="md:col-span-4">
                <label className="block text-[10px] font-semibold uppercase text-[#858585] mb-1">
                  {item.kind === 'category' ? 'Linked Category' : 'URL Path'}
                </label>
                {item.kind === 'category' ? (
                  <select
                    value={item.categorySlug || ''}
                    onChange={(e) => {
                      const slug = e.target.value;
                      setNavbarDirty(true);
                      setNavbarItems((prev) =>
                        prev.map((it, i) =>
                          i === idx
                            ? { ...it, categorySlug: slug, href: `/category/${slug}` }
                            : it
                        )
                      );
                    }}
                    className="w-full px-2.5 py-1.5 bg-white border border-[#E9E9E9] rounded-[6px] text-xs text-[#252525] focus:outline-none focus:border-[#B5122A]"
                  >
                    {categories.map((cat) => (
                      <option key={cat.id} value={cat.slug}>
                        {cat.name} (/{cat.slug})
                      </option>
                    ))}
                    {item.categorySlug &&
                      !categories.some(
                        (cat) => cat.slug.toLowerCase() === item.categorySlug?.toLowerCase()
                      ) && (
                        <option value={item.categorySlug}>
                          {item.categorySlug} (missing)
                        </option>
                      )}
                  </select>
                ) : (
                  <input
                    type="text"
                    value={item.href}
                    onChange={(e) => {
                      const val = e.target.value;
                      setNavbarDirty(true);
                      setNavbarItems((prev) =>
                        prev.map((it, i) => (i === idx ? { ...it, href: val } : it))
                      );
                    }}
                    className="w-full px-3 py-1.5 bg-white border border-[#E9E9E9] rounded-[6px] text-xs font-mono text-[#252525] focus:outline-none focus:border-[#B5122A]"
                  />
                )}
              </div>

              <div className="md:col-span-3 flex items-center justify-end gap-1 pt-3 md:pt-4">
                <button
                  type="button"
                  onClick={() => void moveNavbarItem(idx, -1)}
                  disabled={idx === 0 || isSavingNavbar}
                  className="p-1.5 rounded-[6px] border border-[#E9E9E9] bg-white text-[#666666] hover:text-[#252525] disabled:opacity-30 cursor-pointer"
                  title="Move left / up"
                >
                  <ArrowUp className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => void moveNavbarItem(idx, 1)}
                  disabled={idx === navbarItems.length - 1 || isSavingNavbar}
                  className="p-1.5 rounded-[6px] border border-[#E9E9E9] bg-white text-[#666666] hover:text-[#252525] disabled:opacity-30 cursor-pointer"
                  title="Move right / down"
                >
                  <ArrowDown className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  disabled={isSavingNavbar}
                  onClick={() => void toggleNavbarItemVisibility(idx)}
                  className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-[6px] border text-[11px] font-semibold cursor-pointer disabled:opacity-50 ${
                    item.isVisible !== false
                      ? 'bg-[#E8F5EC] text-[#198754] border-[#198754]/20'
                      : 'bg-white text-[#858585] border-[#E9E9E9]'
                  }`}
                  title={
                    item.isVisible !== false
                      ? 'Visible in header — click to hide'
                      : 'Hidden from header — click to show'
                  }
                >
                  {item.isVisible !== false ? (
                    <>
                      <Eye className="w-3.5 h-3.5" />
                      <span>Shown</span>
                    </>
                  ) : (
                    <>
                      <EyeOff className="w-3.5 h-3.5" />
                      <span>Hidden</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  disabled={isSavingNavbar}
                  onClick={() => void deleteNavbarItem(idx)}
                  className="p-1.5 rounded-[6px] border border-[#E9E9E9] bg-white text-[#C62828] hover:bg-[#FDECEC] cursor-pointer disabled:opacity-50"
                  title="Delete from navbar"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>

        <div className="pt-2 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <select
              value={selectedNavCatSlug}
              onChange={(e) => setSelectedNavCatSlug(e.target.value)}
              className="px-3 py-2 bg-[#F7F7F7] border border-[#E9E9E9] rounded-[8px] text-xs text-[#252525] focus:outline-none focus:border-[#B5122A]"
            >
              <option value="">Choose category to add...</option>
              {categories
                .filter((c) => c.isVisible !== false)
                .map((c) => (
                  <option key={c.id} value={c.slug}>
                    {c.name} (/{c.slug})
                  </option>
                ))}
            </select>
            <button
              type="button"
              disabled={isSavingNavbar}
              onClick={() => void handleAddCategoryNavItem()}
              className="px-3.5 py-2 rounded-[8px] bg-[#FFF1F2] hover:bg-[#B5122A] text-[#B5122A] hover:text-white border border-[#B5122A]/25 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Category Tab
            </button>
            <button
              type="button"
              disabled={isSavingNavbar}
              onClick={() => void handleAddCustomNavItem()}
              className="px-3.5 py-2 rounded-[8px] bg-[#F7F7F7] hover:bg-[#EFEFEF] border border-[#E9E9E9] text-xs font-semibold text-[#252525] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Custom Link
            </button>
          </div>

          {navbarDirty && (
            <button
              type="button"
              onClick={handleSaveNavbar}
              disabled={isSavingNavbar}
              className="px-4 py-2 rounded-[8px] bg-[#B5122A] hover:bg-[#8F1024] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <Save className="w-3.5 h-3.5" />
              {isSavingNavbar ? 'Saving...' : 'Save Label / URL Changes'}
            </button>
          )}
        </div>
      </div>

      {/* 2. Hero Carousel Manager */}
      <div className="p-5 rounded-[10px] bg-white border border-[#E9E9E9] space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-[8px] bg-[#FFF1F2] text-[#B5122A] flex items-center justify-center">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-[#252525]">Homepage Hero Slides ({content.heroSlides.length})</h2>
              <p className="text-[11px] text-[#666666]">Order, edit copy, or toggle slides featured in the main storefront showcase</p>
            </div>
          </div>

          <button
            type="button"
            onClick={openNewSlideModal}
            className="px-4 py-2 rounded-[8px] bg-[#B5122A] hover:bg-[#8F1024] text-white text-xs font-semibold flex items-center gap-1.5 transition-colors self-start sm:self-auto cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Hero Slide
          </button>
        </div>

        <div className="space-y-3">
          {content.heroSlides.map((slide, idx) => (
            <div
              key={slide.id}
              className="p-4 rounded-[8px] bg-[#FAFAFA] border border-[#E9E9E9] flex flex-col md:flex-row md:items-center justify-between gap-4"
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
                    {slide.price} {slide.originalPrice ? `• Was ${slide.originalPrice}` : ''} — {slide.subtitle}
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

      {/* 3. Homepage Sections Visibility */}
      <div className="p-5 rounded-[10px] bg-white border border-[#E9E9E9] space-y-4">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-[8px] bg-[#FFF1F2] text-[#B5122A] flex items-center justify-center">
            <Layers className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-[#252525]">Homepage Layout Sections</h2>
            <p className="text-[11px] text-[#666666]">Enable or temporarily hide sections across the storefront homepage</p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {SECTION_LABELS.map((sec) => {
            const visible = content.sectionsVisibility[sec.key];
            return (
              <div
                key={sec.key}
                className="p-3.5 rounded-[8px] bg-[#FAFAFA] border border-[#E9E9E9] flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="text-xs font-bold text-[#252525] truncate">{sec.label}</p>
                  <p className="text-[11px] text-[#666666] truncate">{sec.desc}</p>
                </div>

                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await toggleSectionVisibility(sec.key);
                      toast.success(`${sec.label} ${visible ? 'hidden' : 'shown'}`);
                    } catch (err) {
                      toast.error(err instanceof Error ? err.message : 'Failed to update visibility');
                    }
                  }}
                  className={`px-2.5 py-1 rounded-[6px] text-[11px] font-semibold shrink-0 border transition-colors cursor-pointer ${
                    visible
                      ? 'bg-[#E8F5EC] text-[#198754] border-[#198754]/20'
                      : 'bg-white text-[#666666] border-[#E9E9E9]'
                  }`}
                >
                  {visible ? 'Visible' : 'Hidden'}
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* 4. New Launch, Featured & Best Seller Section Curation */}
      <div className="p-5 rounded-[10px] bg-white border border-[#E9E9E9] space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-[#252525]">New Launch, Featured &amp; Best Seller Sections</h2>
            <p className="text-[11px] text-[#666666]">Customize section headings and curated product picks shown on the homepage</p>
          </div>
          <button
            type="button"
            onClick={() => void handleSaveCuratedSections()}
            className="px-4 py-2 rounded-[8px] bg-[#B5122A] hover:bg-[#8F1024] text-white text-xs font-semibold flex items-center gap-1.5 transition-colors self-start sm:self-auto cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" /> Save Sections
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {[
            { label: 'New Launch Section', title: newLaunchTitle, setTitle: setNewLaunchTitle, selected: newLaunchIds, setSelected: setNewLaunchIds },
            { label: 'Featured Devices Section', title: featuredTitle, setTitle: setFeaturedTitle, selected: featuredIds, setSelected: setFeaturedIds },
            { label: 'Best Sellers Section', title: bestsellerTitle, setTitle: setBestsellerTitle, selected: bestsellerIds, setSelected: setBestsellerIds },
          ].map((block) => (
            <div key={block.label} className="p-4 rounded-[8px] bg-[#FAFAFA] border border-[#E9E9E9] space-y-3">
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-[#B5122A] mb-1">
                  {block.label}
                </label>
                <input
                  type="text"
                  value={block.title}
                  onChange={(e) => block.setTitle(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-[#E9E9E9] rounded-[8px] text-xs font-semibold text-[#252525] focus:outline-none focus:border-[#B5122A]"
                />
              </div>
              <div>
                <p className="text-[11px] font-semibold text-[#666666] mb-1.5">
                  Selected Models ({block.selected.length})
                </p>
                <div className="max-h-36 overflow-y-auto space-y-1 pr-1">
                  {publishedProducts.slice(0, 20).map((p) => {
                    const checked = block.selected.includes(p.slug) || block.selected.includes(p.id);
                    return (
                      <label
                        key={p.id}
                        className="flex items-center gap-2 text-xs text-[#252525] cursor-pointer py-0.5"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleProductInList(block.selected, p.slug, block.setSelected)}
                          className="w-3.5 h-3.5 accent-[#B5122A]"
                        />
                        <span className="truncate">{p.name}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* 5. Featured Collections Manager */}
      <div className="p-5 rounded-[10px] bg-white border border-[#E9E9E9] space-y-4">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-[8px] bg-[#FFF1F2] text-[#B5122A] flex items-center justify-center">
            <Grid className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-[#252525]">Featured Collections ({content.featuredCollections.length})</h2>
            <p className="text-[11px] text-[#666666]">Toggle or edit curated storefront collection cards</p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {content.featuredCollections.map((col) => (
            <div key={col.id} className="p-3.5 rounded-[8px] bg-[#FAFAFA] border border-[#E9E9E9] flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-bold text-[#252525] truncate">{col.title}</p>
                <p className="text-[11px] text-[#666666] truncate">{col.description}</p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await updateFeaturedCollection(col.id, { isVisible: !col.isVisible });
                      toast.success(`${col.title} ${col.isVisible ? 'hidden' : 'shown'}`);
                    } catch (err) {
                      toast.error(err instanceof Error ? err.message : 'Failed to update collection');
                    }
                  }}
                  className="p-1.5 rounded-[6px] bg-white border border-[#E9E9E9] text-[#666666] hover:text-[#B5122A] cursor-pointer"
                >
                  {col.isVisible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                </button>
                <button
                  type="button"
                  onClick={() => openCollectionModal(col)}
                  className="p-1.5 rounded-[6px] bg-white border border-[#E9E9E9] text-[#252525] hover:border-[#B5122A] cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Hero Slide Add/Edit Modal */}
      {slideModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-4xl max-h-[92vh] overflow-y-auto rounded-[14px] bg-white border border-[#E9E9E9] shadow-2xl">
            <div className="px-6 py-4 border-b border-[#E9E9E9] bg-[#F7F7F7] flex items-center justify-between sticky top-0 z-10">
              <div>
                <h2 className="text-base font-extrabold text-[#252525]">
                  {editingSlide ? `Edit Hero Slide — ${editingSlide.title}` : 'Add Product to Homepage Hero'}
                </h2>
                <p className="text-xs text-[#666666]">
                  1. Pick a model from stock &bull; 2. Pick any image of that model &bull; 3. Customize your hero text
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
              {/* STEP 1: Pick Product from In-Stock Catalog */}
              <div className="p-4 rounded-[12px] bg-[#FAFAFA] border border-[#E9E9E9] space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <span className="text-xs font-extrabold uppercase tracking-wider text-[#B5122A]">
                      Step 1 • Choose Product From Your Stock
                    </span>
                    <p className="text-xs text-[#666666]">
                      Click any in-stock model below to load its photos, price, and link. You can edit any text afterwards.
                    </p>
                  </div>
                  <div className="relative w-full sm:w-64">
                    <Search className="w-4 h-4 text-[#858585] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={heroProductSearch}
                      onChange={(e) => setHeroProductSearch(e.target.value)}
                      placeholder="Filter stock models..."
                      className="w-full pl-9 pr-3 py-2 bg-white border border-[#E9E9E9] rounded-[8px] text-xs text-[#252525] focus:outline-none focus:border-[#B5122A]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5 max-h-48 overflow-y-auto pr-1">
                  {inStockCatalog
                    .filter((p) => {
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

              {/* STEP 2: Show ALL Photos of the Chosen Product */}
              <div className="p-4 rounded-[12px] bg-[#FAFAFA] border border-[#E9E9E9] space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <span className="text-xs font-extrabold uppercase tracking-wider text-[#B5122A] flex items-center gap-1.5">
                      <ImageIcon className="w-4 h-4" />
                      Step 2 • Pick Which Image to Display
                    </span>
                    <p className="text-xs text-[#666666]">
                      {selectedHeroProduct
                        ? `All ${selectedProductGallery.length} saved photos for ${selectedHeroProduct.name} — click one to use it in the Hero, or upload a custom banner.`
                        : 'Select a model above to browse all its angles, or paste/upload a custom image below.'}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0 self-start sm:self-auto">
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

              {/* STEP 3: Write Custom Hero Copy */}
              <div className="space-y-4">
                <div>
                  <span className="text-xs font-extrabold uppercase tracking-wider text-[#B5122A]">
                    Step 3 • Write Your Custom Hero Text &amp; Price
                  </span>
                  <p className="text-xs text-[#666666]">
                    Edit every headline, highlight word, description, and offer price in your own words.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-[#555555] mb-1">Small Top Tag</label>
                    <input type="text" value={eyebrow} onChange={(e) => setEyebrow(e.target.value)} placeholder="e.g. FLAGSHIP LAUNCH" className="w-full px-3 py-2 bg-white border border-[#E9E9E9] rounded-[8px] text-sm text-[#252525] focus:outline-none focus:border-[#B5122A]" />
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
                    <input type="text" value={title} onChange={(e) => setTitle(e.target.value)} required placeholder="e.g. POWER MEETS" className="w-full px-3 py-2 bg-white border border-[#E9E9E9] rounded-[8px] text-sm font-bold text-[#252525] focus:outline-none focus:border-[#B5122A]" />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[#555555] mb-1">Red Highlight Word</label>
                    <input type="text" value={highlight} onChange={(e) => setHighlight(e.target.value)} placeholder="e.g. PERFECTION." className="w-full px-3 py-2 bg-white border border-[#E9E9E9] rounded-[8px] text-sm font-bold text-[#B5122A] focus:outline-none focus:border-[#B5122A]" />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#555555] mb-1">Model Name / Subtitle</label>
                  <input type="text" value={subtitle} onChange={(e) => setSubtitle(e.target.value)} className="w-full px-3 py-2 bg-white border border-[#E9E9E9] rounded-[8px] text-sm text-[#252525] focus:outline-none focus:border-[#B5122A]" />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#555555] mb-1">Custom Description Text</label>
                  <textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Write your own hero text for customers..." className="w-full px-3 py-2 bg-white border border-[#E9E9E9] rounded-[8px] text-sm text-[#252525] focus:outline-none focus:border-[#B5122A]" />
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

      {/* Featured Collection Edit Modal */}
      {editingCollection && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-[12px] bg-white border border-[#E9E9E9] shadow-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E9E9E9] bg-[#F7F7F7] flex items-center justify-between">
              <h2 className="text-sm font-bold text-[#252525]">Edit Collection</h2>
              <button
                type="button"
                onClick={() => setEditingCollection(null)}
                className="p-1 text-[#666666] hover:text-[#252525] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveCollection} className="p-5 space-y-4">
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#666666] mb-1">Title</label>
                <input type="text" required value={colTitle} onChange={(e) => setColTitle(e.target.value)} className="w-full px-3 py-2 bg-white border border-[#E9E9E9] rounded-[8px] text-xs text-[#252525] focus:outline-none focus:border-[#B5122A]" />
              </div>
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#666666] mb-1">Description</label>
                <textarea rows={2} value={colDesc} onChange={(e) => setColDesc(e.target.value)} className="w-full px-3 py-2 bg-white border border-[#E9E9E9] rounded-[8px] text-xs text-[#252525] focus:outline-none focus:border-[#B5122A]" />
              </div>
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#666666] mb-1">
                  Collection Cover Image
                </label>
                {colImage && (
                  <div className="mb-2 h-24 rounded-[8px] border border-[#E9E9E9] bg-[#F7F7F7] flex items-center justify-center overflow-hidden">
                    <img src={colImage} alt={colTitle || 'Collection preview'} className="max-h-full object-contain" />
                  </div>
                )}
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={colImage}
                    onChange={(e) => setColImage(e.target.value)}
                    placeholder="Paste URL or upload photo..."
                    className="flex-1 px-3 py-2 bg-white border border-[#E9E9E9] rounded-[8px] text-xs text-[#252525] focus:outline-none focus:border-[#B5122A]"
                  />
                  <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-[8px] border border-[#E9E9E9] bg-[#F7F7F7] hover:bg-white text-xs font-bold text-[#252525] cursor-pointer shrink-0">
                    <Upload className="w-3.5 h-3.5 text-[#B5122A]" />
                    <span>{isUploadingColImg ? 'Uploading...' : 'Upload'}</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={handleCollectionImageUpload}
                      className="hidden"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => setColMediaPickerOpen(true)}
                    className="inline-flex items-center gap-1 px-3 py-2 rounded-[8px] border border-[#E9E9E9] bg-white hover:border-[#B5122A] text-xs font-bold text-[#252525] hover:text-[#B5122A] cursor-pointer shrink-0"
                  >
                    <ImageIcon className="w-3.5 h-3.5" />
                    Library
                  </button>
                </div>
              </div>
              <label className="flex items-center gap-2 text-xs font-medium text-[#252525] cursor-pointer">
                <input type="checkbox" checked={colVisible} onChange={(e) => setColVisible(e.target.checked)} className="w-4 h-4 accent-[#B5122A]" />
                Visible on Homepage
              </label>
              <div className="pt-2 flex justify-end gap-2">
                <button type="button" onClick={() => setEditingCollection(null)} className="px-4 py-2 rounded-[8px] border border-[#E9E9E9] text-xs font-semibold text-[#666666]">Cancel</button>
                <button type="submit" className="px-4 py-2 rounded-[8px] bg-[#B5122A] text-white text-xs font-semibold cursor-pointer">Save</button>
              </div>
            </form>
          </div>
        </div>
      )}

      <MediaPickerModal
        isOpen={heroMediaPickerOpen}
        onClose={() => setHeroMediaPickerOpen(false)}
        defaultFolder="hero"
        onSelect={(url) => {
          setImage(url);
          toast.success('Selected hero image from uploads');
        }}
      />

      <MediaPickerModal
        isOpen={colMediaPickerOpen}
        onClose={() => setColMediaPickerOpen(false)}
        defaultFolder="collections"
        onSelect={(url) => {
          setColImage(url);
          toast.success('Selected collection image from uploads');
        }}
      />
    </div>
  );
}
