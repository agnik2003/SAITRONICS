'use client';

import React, { useState } from 'react';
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
  X
} from 'lucide-react';
import { useSiteContentStore } from '@/store/siteContentStore';
import { HeroSlide } from '@/types';
import toast from 'react-hot-toast';

const SECTION_LABELS: Array<{ key: keyof ReturnType<typeof useSiteContentStore.getState>['content']['sectionsVisibility']; label: string; desc: string }> = [
  { key: 'announcementBar', label: 'Top Announcement Strip', desc: 'Cherry-red ribbon banner above main navigation' },
  { key: 'hero', label: 'Showroom Hero Carousel', desc: 'Primary featured device stage & showcase' },
  { key: 'trustServices', label: 'Trust & Service Pillars', desc: 'Warranty, express delivery, and authentic dealer badges' },
  { key: 'categories', label: 'Shop By Category Grid', desc: 'Department cards linking to Smartphones, Laptops & Audio' },
  { key: 'newLaunches', label: 'New Arrivals Grid', desc: 'Latest flagship launches carousel & highlights' },
  { key: 'collections', label: 'Curated Collections', desc: 'Editorial flagship, everyday & studio device sets' },
  { key: 'bestsellers', label: 'Bestsellers Showcase', desc: 'Top-performing customer favourites' },
  { key: 'audioBanner', label: 'Signature Audio Spotlight', desc: 'Hi-Fi acoustics and flagship headphones feature banner' },
  { key: 'showroom', label: 'Kolkata Showroom & Contact', desc: 'Park Street retail flagship hours & directions' }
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
    resetSection
  } = useSiteContentStore();

  const [announcementText, setAnnouncementText] = useState(content.announcementBar.text);
  const [announcementLink, setAnnouncementLink] = useState(content.announcementBar.link || '');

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

  const handleSaveAnnouncement = (e: React.FormEvent) => {
    e.preventDefault();
    updateAnnouncementBar({
      text: announcementText.trim(),
      link: announcementLink.trim() || undefined
    });
    toast.success('Announcement bar updated live');
  };

  const openNewSlideModal = () => {
    setEditingSlide(null);
    setEyebrow('FLAGSHIP LAUNCH');
    setBrand('APPLE');
    setTitle('iPhone 16 Pro Max');
    setHighlight('Titanium');
    setSubtitle('A18 Pro chip with 4K 120fps Dolby Vision');
    setDescription('Available with 0% EMI and assured trade-in bonus at Saitronics Kolkata.');
    setPrice('1,44,900');
    setOriginalPrice('1,54,900');
    setDiscount('SAVE ₹10,000');
    setSlug('iphone-16-pro-max');
    setImage('/images/iphone-15-pro-max-front.png');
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

  const handleSaveSlide = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !brand.trim() || !price.trim()) {
      toast.error('Brand, Title and Price are required');
      return;
    }

    if (editingSlide) {
      updateHeroSlide(editingSlide.id, {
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
        isActive
      });
      toast.success('Hero slide updated');
    } else {
      const nextOrder = content.heroSlides.length + 1;
      addHeroSlide({
        id: `slide-${Date.now()}`,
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
        image: image.trim() || '/images/iphone-15-pro-max-front.png',
        badgeDisplay: badgeDisplay.trim(),
        badgeCamera: badgeCamera.trim(),
        specs: [badgeDisplay.trim(), badgeCamera.trim()].filter(Boolean),
        buttonText: buttonText.trim(),
        buttonLink: buttonLink.trim(),
        glowColor: '#B5122A',
        isActive,
        order: nextOrder
      });
      toast.success('Hero slide added to carousel');
    }
    setSlideModalOpen(false);
  };

  const moveSlide = (index: number, direction: -1 | 1) => {
    const nextIdx = index + direction;
    if (nextIdx < 0 || nextIdx >= content.heroSlides.length) return;
    const copy = [...content.heroSlides];
    const [removed] = copy.splice(index, 1);
    copy.splice(nextIdx, 0, removed);
    const reordered = copy.map((s, i) => ({ ...s, order: i + 1 }));
    reorderHeroSlides(reordered);
  };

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
            Manage announcement banners, homepage hero slides, and visible sections.
          </p>
        </div>

        <button
          onClick={() => {
            resetSection('all');
            setAnnouncementText(useSiteContentStore.getState().content.announcementBar.text);
            setAnnouncementLink(useSiteContentStore.getState().content.announcementBar.link || '');
            toast.success('Storefront CMS restored to factory defaults');
          }}
          className="px-3.5 py-2 rounded-[8px] border border-[#E9E9E9] bg-white hover:bg-[#F7F7F7] text-xs font-semibold text-[#666666] hover:text-[#252525] flex items-center gap-1.5 transition-colors self-start sm:self-auto"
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
            onClick={() => {
              updateAnnouncementBar({ isVisible: !content.announcementBar.isVisible });
              toast.success(content.announcementBar.isVisible ? 'Announcement bar hidden' : 'Announcement bar shown');
            }}
            className={`px-3 py-1.5 rounded-[6px] text-xs font-semibold flex items-center gap-1.5 border transition-colors ${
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
              className="self-end px-4 py-2.5 rounded-[8px] bg-[#B5122A] hover:bg-[#8F1024] text-white text-xs font-semibold whitespace-nowrap transition-colors"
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
            onClick={openNewSlideModal}
            className="px-4 py-2 rounded-[8px] bg-[#B5122A] hover:bg-[#8F1024] text-white text-xs font-semibold flex items-center gap-1.5 transition-colors self-start sm:self-auto"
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
                  onClick={() => moveSlide(idx, -1)}
                  disabled={idx === 0}
                  className="p-2 rounded-[6px] bg-white border border-[#E9E9E9] text-[#666666] hover:text-[#252525] disabled:opacity-40"
                  title="Move up"
                >
                  <ArrowUp className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => moveSlide(idx, 1)}
                  disabled={idx === content.heroSlides.length - 1}
                  className="p-2 rounded-[6px] bg-white border border-[#E9E9E9] text-[#666666] hover:text-[#252525] disabled:opacity-40"
                  title="Move down"
                >
                  <ArrowDown className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => {
                    updateHeroSlide(slide.id, { isActive: !slide.isActive });
                    toast.success(slide.isActive ? 'Slide hidden' : 'Slide activated');
                  }}
                  className="p-2 rounded-[6px] bg-white border border-[#E9E9E9] text-[#666666] hover:text-[#B5122A]"
                  title={slide.isActive ? 'Hide slide' : 'Show slide'}
                >
                  {slide.isActive ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                </button>
                <button
                  onClick={() => openEditSlideModal(slide)}
                  className="px-3 py-1.5 rounded-[6px] bg-white border border-[#E9E9E9] text-xs font-semibold text-[#252525] hover:border-[#B5122A]/40 flex items-center gap-1"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  Edit
                </button>
                <button
                  onClick={() => {
                    if (content.heroSlides.length <= 1) {
                      toast.error('At least one hero slide is required');
                      return;
                    }
                    deleteHeroSlide(slide.id);
                    toast.success('Hero slide removed');
                  }}
                  className="p-2 rounded-[6px] bg-[#FDECEC] border border-[#C62828]/15 text-[#C62828] hover:bg-[#FADADA]"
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
                  onClick={() => {
                    toggleSectionVisibility(sec.key);
                    toast.success(`${sec.label} ${visible ? 'hidden' : 'shown'}`);
                  }}
                  className={`px-2.5 py-1 rounded-[6px] text-[11px] font-semibold shrink-0 border transition-colors ${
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

      {/* Hero Slide Add/Edit Modal */}
      {slideModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-[12px] bg-white border border-[#E9E9E9] shadow-xl">
            <div className="px-5 py-4 border-b border-[#E9E9E9] bg-[#F7F7F7] flex items-center justify-between sticky top-0 z-10">
              <h2 className="text-sm font-bold text-[#252525]">
                {editingSlide ? `Edit Hero Slide — ${editingSlide.title}` : 'Create New Hero Slide'}
              </h2>
              <button
                onClick={() => setSlideModalOpen(false)}
                className="p-1.5 rounded-[6px] text-[#666666] hover:text-[#252525] hover:bg-white"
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
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#666666] mb-1">Product Image URL</label>
                  <input type="text" value={image} onChange={(e) => setImage(e.target.value)} className="w-full px-3 py-2 bg-white border border-[#E9E9E9] rounded-[8px] text-xs text-[#252525] focus:outline-none focus:border-[#B5122A]" />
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
                  className="px-4 py-2 rounded-[8px] border border-[#E9E9E9] text-xs font-semibold text-[#666666] hover:bg-[#F7F7F7]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-[8px] bg-[#B5122A] hover:bg-[#8F1024] text-white text-xs font-semibold transition-colors"
                >
                  Save Hero Slide
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
