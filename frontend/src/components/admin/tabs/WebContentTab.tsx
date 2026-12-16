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
  X
} from 'lucide-react';
import { useSiteContentStore } from '@/store/siteContentStore';
import { useProductStore } from '@/store/productStore';
import { FeaturedCollection, HeroSlide, SiteContent } from '@/types';
import toast from 'react-hot-toast';

const SECTION_LABELS: Array<{
  key: keyof SiteContent['sectionsVisibility'];
  label: string;
  desc: string;
}> = [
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

export default function WebContentTab() {
  const {
    content,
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
  const [buttonText, setButtonText] = useState('Explore Flagship');
  const [buttonLink, setButtonLink] = useState('/products');
  const [isActive, setIsActive] = useState(true);
  const [isUploadingSlideImg, setIsUploadingSlideImg] = useState(false);

  // Featured Collection Edit Modal
  const [editingCollection, setEditingCollection] = useState<FeaturedCollection | null>(null);
  const [colTitle, setColTitle] = useState('');
  const [colDesc, setColDesc] = useState('');
  const [colImage, setColImage] = useState('');
  const [colVisible, setColVisible] = useState(true);

  useEffect(() => {
    setAnnouncementText(content.announcementBar.text || '');
    setAnnouncementLink(content.announcementBar.link || '');
    setNewLaunchTitle(content.newLaunchesHeading.title || '');
    setNewLaunchIds(content.newLaunchesHeading.productIds || []);
    setFeaturedTitle(content.featuredHeading?.title || 'Flagship Devices');
    setFeaturedIds(content.featuredHeading?.productIds || []);
    setBestsellerTitle(content.bestsellersHeading.title || '');
    setBestsellerIds(content.bestsellersHeading.productIds || []);
  }, [content]);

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

  const openNewSlideModal = () => {
    setEditingSlide(null);
    setEyebrow('FLAGSHIP LAUNCH');
    setBrand('APPLE');
    setTitle('iPhone 16 Pro Max');
    setHighlight('Titanium');
    setSubtitle('A18 Pro chip with 4K 120fps Dolby Vision');
    setDescription('Available with 0% EMI and assured trade-in bonus at Saitronics.');
    setPrice('₹1,44,900');
    setOriginalPrice('₹1,54,900');
    setDiscount('SAVE ₹10,000');
    setSlug('iphone-16-pro-max');
    setImage('/products/apple/iphone-15-pro-max/front.webp');
    setBadgeDisplay('6.9" Super Retina XDR');
    setBadgeCamera('48MP Fusion Triple');
    setButtonText('Shop Now');
    setButtonLink('/products/iphone-16-pro-max');
    setIsActive(true);
    setSlideModalOpen(true);
  };

  const openEditSlideModal = (slide: HeroSlide) => {
    setEditingSlide(slide);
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
      const uploaded = await uploadImage(file);
      setImage(uploaded.url);
      toast.success('Hero image uploaded');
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
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-[12px] bg-white border border-[#E9E9E9] shadow-xl">
            <div className="px-5 py-4 border-b border-[#E9E9E9] bg-[#F7F7F7] flex items-center justify-between sticky top-0 z-10">
              <h2 className="text-sm font-bold text-[#252525]">
                {editingSlide ? `Edit Hero Slide — ${editingSlide.title}` : 'Create New Hero Slide'}
              </h2>
              <button
                type="button"
                onClick={() => setSlideModalOpen(false)}
                className="p-1.5 rounded-[6px] text-[#666666] hover:text-[#252525] hover:bg-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveSlide} className="p-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#666666] mb-1">Eyebrow</label>
                  <input type="text" value={eyebrow} onChange={(e) => setEyebrow(e.target.value)} className="w-full px-3 py-2 bg-white border border-[#E9E9E9] rounded-[8px] text-xs text-[#252525] focus:outline-none focus:border-[#B5122A]" />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#666666] mb-1">Brand</label>
                  <input type="text" value={brand} onChange={(e) => setBrand(e.target.value)} required className="w-full px-3 py-2 bg-white border border-[#E9E9E9] rounded-[8px] text-xs text-[#252525] focus:outline-none focus:border-[#B5122A]" />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#666666] mb-1">Product Slug</label>
                  <input type="text" value={slug} onChange={(e) => setSlug(e.target.value)} className="w-full px-3 py-2 bg-white border border-[#E9E9E9] rounded-[8px] text-xs text-[#252525] focus:outline-none focus:border-[#B5122A]" />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#666666] mb-1">Main Title</label>
                  <input type="text" value={title} onChange={(e) => setTitle(e.target.value)} required className="w-full px-3 py-2 bg-white border border-[#E9E9E9] rounded-[8px] text-xs text-[#252525] focus:outline-none focus:border-[#B5122A]" />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#666666] mb-1">Cherry Highlight Word</label>
                  <input type="text" value={highlight} onChange={(e) => setHighlight(e.target.value)} className="w-full px-3 py-2 bg-white border border-[#E9E9E9] rounded-[8px] text-xs text-[#252525] focus:outline-none focus:border-[#B5122A]" />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#666666] mb-1">Subtitle</label>
                <input type="text" value={subtitle} onChange={(e) => setSubtitle(e.target.value)} className="w-full px-3 py-2 bg-white border border-[#E9E9E9] rounded-[8px] text-xs text-[#252525] focus:outline-none focus:border-[#B5122A]" />
              </div>

              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#666666] mb-1">Description</label>
                <textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} className="w-full px-3 py-2 bg-white border border-[#E9E9E9] rounded-[8px] text-xs text-[#252525] focus:outline-none focus:border-[#B5122A]" />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#666666] mb-1">Display Price (INR)</label>
                  <input type="text" value={price} onChange={(e) => setPrice(e.target.value)} required className="w-full px-3 py-2 bg-white border border-[#E9E9E9] rounded-[8px] text-xs text-[#252525] focus:outline-none focus:border-[#B5122A]" />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#666666] mb-1">MRP / Original</label>
                  <input type="text" value={originalPrice} onChange={(e) => setOriginalPrice(e.target.value)} className="w-full px-3 py-2 bg-white border border-[#E9E9E9] rounded-[8px] text-xs text-[#252525] focus:outline-none focus:border-[#B5122A]" />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#666666] mb-1">Discount Badge</label>
                  <input type="text" value={discount} onChange={(e) => setDiscount(e.target.value)} className="w-full px-3 py-2 bg-white border border-[#E9E9E9] rounded-[8px] text-xs text-[#252525] focus:outline-none focus:border-[#B5122A]" />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#666666] mb-1">Product Image URL / Upload</label>
                  <div className="flex gap-2">
                    <input type="text" value={image} onChange={(e) => setImage(e.target.value)} required className="flex-1 px-3 py-2 bg-white border border-[#E9E9E9] rounded-[8px] text-xs text-[#252525] focus:outline-none focus:border-[#B5122A]" />
                    <label className="px-3 py-2 rounded-[8px] bg-[#F7F7F7] hover:bg-[#FFF1F2] border border-[#E9E9E9] text-xs font-semibold text-[#252525] hover:text-[#B5122A] cursor-pointer inline-flex items-center gap-1 shrink-0">
                      <Upload className="w-3.5 h-3.5" />
                      {isUploadingSlideImg ? '...' : 'Upload'}
                      <input type="file" accept="image/jpeg,image/png,image/webp" onChange={handleSlideImageUpload} className="hidden" />
                    </label>
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#666666] mb-1">CTA Link</label>
                  <input type="text" value={buttonLink} onChange={(e) => setButtonLink(e.target.value)} className="w-full px-3 py-2 bg-white border border-[#E9E9E9] rounded-[8px] text-xs text-[#252525] focus:outline-none focus:border-[#B5122A]" />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#666666] mb-1">Display Spec Badge</label>
                  <input type="text" value={badgeDisplay} onChange={(e) => setBadgeDisplay(e.target.value)} className="w-full px-3 py-2 bg-white border border-[#E9E9E9] rounded-[8px] text-xs text-[#252525] focus:outline-none focus:border-[#B5122A]" />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#666666] mb-1">Camera Spec Badge</label>
                  <input type="text" value={badgeCamera} onChange={(e) => setBadgeCamera(e.target.value)} className="w-full px-3 py-2 bg-white border border-[#E9E9E9] rounded-[8px] text-xs text-[#252525] focus:outline-none focus:border-[#B5122A]" />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#666666] mb-1">CTA Label</label>
                  <input type="text" value={buttonText} onChange={(e) => setButtonText(e.target.value)} className="w-full px-3 py-2 bg-white border border-[#E9E9E9] rounded-[8px] text-xs text-[#252525] focus:outline-none focus:border-[#B5122A]" />
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs font-medium text-[#252525] cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="w-4 h-4 accent-[#B5122A] rounded"
                />
                Slide Active on Storefront
              </label>

              <div className="pt-3 border-t border-[#E9E9E9] flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setSlideModalOpen(false)}
                  className="px-4 py-2 rounded-[8px] border border-[#E9E9E9] text-xs font-semibold text-[#666666] hover:bg-[#F7F7F7] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-[8px] bg-[#B5122A] hover:bg-[#8F1024] text-white text-xs font-semibold transition-colors cursor-pointer"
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
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#666666] mb-1">Image URL</label>
                <input type="text" value={colImage} onChange={(e) => setColImage(e.target.value)} className="w-full px-3 py-2 bg-white border border-[#E9E9E9] rounded-[8px] text-xs text-[#252525] focus:outline-none focus:border-[#B5122A]" />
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
    </div>
  );
}
