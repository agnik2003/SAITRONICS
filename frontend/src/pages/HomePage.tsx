import { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  Store,
  HelpCircle,
  ChevronRight,
  Phone,
  MapPin,
  Award,
  ArrowRight,
  ArrowUpRight,
  Sparkles,
  SlidersHorizontal,
} from 'lucide-react';
import ProductCard from '@/components/ui/ProductCard';
import HeroCinematic from '@/components/home/HeroCinematic';
import BrandMarquee from '@/components/home/BrandMarquee';
import { useSiteContentStore } from '@/store/siteContentStore';
import { useProductStore } from '@/store/productStore';
import { useTaxonomyStore } from '@/store/taxonomyStore';
import { useStoreSettingsStore } from '@/store/storeSettingsStore';
import { expandCategoryAliases } from '@/utils/category';

const trustServices = [
  { icon: Award, title: 'Factory-Sealed Hardware', desc: 'Official brand warranty' },
  { icon: Store, title: 'Uttarpara Showroom', desc: 'Hands-on live demos' },
  { icon: HelpCircle, title: 'Specialist Guidance', desc: 'Unbiased spec advice' },
  { icon: Phone, title: 'Direct Support Desk', desc: '09831250575' },
];

type ShowcaseCollectionTab = 'featured' | 'bestseller' | 'premium' | 'new';

export default function HomePage() {
  const siteContent = useSiteContentStore((state) => state.content);
  const products = useProductStore((state) => state.products);
  const hasLoaded = useProductStore((state) => state.hasLoaded);
  const fetchProducts = useProductStore((state) => state.fetchProducts);
  const categories = useTaxonomyStore((state) => state.categories);
  const brandsList = useTaxonomyStore((state) => state.brands);
  const fetchPublicTaxonomy = useTaxonomyStore((state) => state.fetchPublicTaxonomy);
  const settings = useStoreSettingsStore((state) => state.settings);

  useEffect(() => {
    if (!hasLoaded) {
      void fetchProducts({ limit: 100 }).catch(() => {});
    }
    if (categories.length === 0 || brandsList.length === 0) {
      void fetchPublicTaxonomy();
    }
  }, [hasLoaded, categories.length, brandsList.length, fetchProducts, fetchPublicTaxonomy]);

  const [showcaseTab, setShowcaseTab] = useState<ShowcaseCollectionTab>('featured');
  const [selectedBrandFilter, setSelectedBrandFilter] = useState('All');

  const publishedProducts = useMemo(
    () => products.filter((p) => p.status !== 'draft' && p.status !== 'archived'),
    [products]
  );

  const newLaunchProductIds = siteContent?.newLaunchesHeading?.productIds || [];
  const newLaunches = useMemo(
    () =>
      publishedProducts.filter(
        (p) =>
          newLaunchProductIds.includes(p.id) ||
          newLaunchProductIds.includes(p.slug) ||
          p.isNewLaunch ||
          p.badge === 'new'
      ),
    [publishedProducts, newLaunchProductIds]
  );

  const featuredProductIds = siteContent?.featuredHeading?.productIds || [];
  const featuredProducts = useMemo(
    () =>
      publishedProducts.filter(
        (p) =>
          featuredProductIds.includes(p.id) ||
          featuredProductIds.includes(p.slug) ||
          p.isFeatured
      ),
    [publishedProducts, featuredProductIds]
  );

  const bestsellerProductIds = siteContent?.bestsellersHeading?.productIds || [];
  const bestsellers = useMemo(
    () =>
      publishedProducts.filter(
        (p) =>
          bestsellerProductIds.includes(p.id) ||
          bestsellerProductIds.includes(p.slug) ||
          p.isBestSeller ||
          p.badge === 'bestseller'
      ),
    [publishedProducts, bestsellerProductIds]
  );

  const premiumProducts = useMemo(
    () =>
      publishedProducts.filter(
        (p) => p.isPremium || p.collection === 'premium' || p.price >= 90000
      ),
    [publishedProducts]
  );

  const audioProducts = useMemo(
    () => publishedProducts.filter((p) => p.category === 'audio' || p.isPremiumAudio),
    [publishedProducts]
  );

  const visibleCollections = (siteContent?.featuredCollections || []).filter((c) => c.isVisible);

  const sec = siteContent?.sectionsVisibility || {
    announcementBar: true,
    hero: true,
    trustServices: true,
    categories: true,
    newLaunches: true,
    featured: true,
    collections: true,
    bestsellers: true,
    audioBanner: true,
    showroom: true,
  };

  // Interactive Showcase Pool based on selected tab + brand
  const showcaseBasePool = useMemo(() => {
    if (showcaseTab === 'bestseller') return bestsellers.length > 0 ? bestsellers : publishedProducts;
    if (showcaseTab === 'new') return newLaunches.length > 0 ? newLaunches : publishedProducts;
    if (showcaseTab === 'premium') return premiumProducts.length > 0 ? premiumProducts : publishedProducts;
    return featuredProducts.length > 0 ? featuredProducts : publishedProducts;
  }, [showcaseTab, featuredProducts, bestsellers, newLaunches, premiumProducts, publishedProducts]);

  const availableShowcaseBrands = useMemo(
    () => new Set(showcaseBasePool.map((p) => p.brand.toLowerCase())),
    [showcaseBasePool]
  );

  const brandNames = useMemo(
    () => [
      'All',
      ...brandsList
        .filter((b) => b.isActive && availableShowcaseBrands.has(b.name.toLowerCase()))
        .map((b) => b.name)
        .slice(0, 7),
    ],
    [brandsList, availableShowcaseBrands]
  );

  const filteredShowcase = useMemo(() => {
    if (selectedBrandFilter === 'All') return showcaseBasePool;
    return showcaseBasePool.filter(
      (p) => p.brand.toLowerCase() === selectedBrandFilter.toLowerCase()
    );
  }, [showcaseBasePool, selectedBrandFilter]);

  const visibleCategories = useMemo(() => {
    const list = categories.filter((c) => c.isVisible);
    // Prioritize distinct flagship departments up to 6 items for balanced architectural bento
    const preferredOrder = ['smartphones', 'laptops', 'audio', 'smartwatches', 'tablets', 'accessories'];
    const sorted = [...list].sort((a, b) => {
      const ia = preferredOrder.indexOf(a.slug.toLowerCase());
      const ib = preferredOrder.indexOf(b.slug.toLowerCase());
      if (ia !== -1 && ib !== -1) return ia - ib;
      if (ia !== -1) return -1;
      if (ib !== -1) return 1;
      return (a.order ?? 99) - (b.order ?? 99);
    });
    return sorted.slice(0, 6);
  }, [categories]);

  // Compute live hardware render + starting-from price per category
  const departmentCards = useMemo(() => {
    return visibleCategories.map((cat) => {
      const aliases = new Set(expandCategoryAliases(cat.slug));
      const matching = publishedProducts.filter(
        (p) =>
          aliases.has((p.category || '').toLowerCase()) ||
          aliases.has((p.subCategory || '').toLowerCase()) ||
          (p.tags || []).some((t) => aliases.has(t.toLowerCase()))
      );
      const inStockMatches = matching.filter((p) => p.inStock && p.stockCount > 0);
      const priceSource = inStockMatches.length > 0 ? inStockMatches : matching;
      const minPrice =
        priceSource.length > 0 ? Math.min(...priceSource.map((p) => p.price)) : undefined;
      const leadProduct = matching.find((p) => p.isFeatured) || matching[0];
      return {
        cat,
        count: matching.length || cat.productCount || 0,
        minPrice,
        hardwareImage: leadProduct?.images?.[0]?.url,
      };
    });
  }, [visibleCategories, publishedProducts]);

  const showroomPreviewDevices = useMemo(() => {
    const picks = publishedProducts
      .filter((p) => p.images?.[0]?.url)
      .slice(0, 3);
    return picks;
  }, [publishedProducts]);

  const topBanner = siteContent?.topBanner;
  const showTopBanner = Boolean(topBanner?.isEnabled && topBanner?.image?.trim());

  const bannerLinkedProducts = useMemo(() => {
    const ids = topBanner?.productIds || [];
    if (ids.length === 0) return [];
    const idSet = new Set(ids.map((id) => id.toLowerCase()));
    return publishedProducts.filter(
      (p) => idSet.has(p.slug.toLowerCase()) || idSet.has(p.id.toLowerCase())
    );
  }, [topBanner?.productIds, publishedProducts]);

  return (
    <div className="bg-[#FFFFFF] text-[#252525] overflow-hidden">

      {/* 0. TOP CAMPAIGN BANNER (ABOVE HERO, ADMIN-CONTROLLED) */}
      {showTopBanner && topBanner && (
        <section
          aria-label={topBanner.title || 'Featured Campaign Banner'}
          className="bg-[#FFFFFF] pt-5 pb-3 px-4 border-b border-[#E9E9E9]"
        >
          <div className="container-custom">
            <div className="rounded-[18px] overflow-hidden border border-[#E9E9E9] bg-[#F7F7F8] shadow-[0_6px_28px_rgba(0,0,0,0.04)]">
              <Link
                to="/products?banner=top"
                className="group relative block w-full overflow-hidden bg-[#141416]"
              >
                <img
                  src={topBanner.image}
                  alt={topBanner.title || topBanner.badgeText || 'Saitronics Campaign Banner'}
                  className="w-full h-auto max-h-[440px] object-cover transition-transform duration-700 group-hover:scale-[1.015]"
                />

                {(topBanner.title || topBanner.subtitle) ? (
                  <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/25 to-transparent flex flex-col justify-end p-6 sm:p-10">
                    <div className="max-w-2xl space-y-2">
                      {topBanner.badgeText && (
                        <span className="inline-block px-3 py-1 rounded-full bg-[#B5122A] text-white text-[10px] font-extrabold uppercase tracking-[0.16em]">
                          {topBanner.badgeText}
                        </span>
                      )}
                      {topBanner.title && (
                        <h2 className="font-heading text-2xl sm:text-4xl font-black text-white tracking-tight leading-tight">
                          {topBanner.title}
                        </h2>
                      )}
                      {topBanner.subtitle && (
                        <p className="text-xs sm:text-sm text-white/85 max-w-xl leading-relaxed">
                          {topBanner.subtitle}
                        </p>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="absolute top-4 left-4 flex items-center gap-2">
                    {topBanner.badgeText && (
                      <span className="px-3 py-1 rounded-full bg-white/95 backdrop-blur-sm text-[#B5122A] text-[10px] font-extrabold uppercase tracking-[0.16em] shadow-sm">
                        {topBanner.badgeText}
                      </span>
                    )}
                  </div>
                )}

                <span className="absolute bottom-4 right-4 sm:bottom-6 sm:right-6 inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-white/95 hover:bg-[#B5122A] text-[#252525] hover:text-white text-xs font-extrabold tracking-wide shadow-md transition-colors">
                  <span>
                    {topBanner.ctaText || 'Explore Collection'}
                    {bannerLinkedProducts.length > 0 ? ` (${bannerLinkedProducts.length})` : ''}
                  </span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </span>
              </Link>

              {/* Linked Products Rail so visitors see exactly what products go with the banner */}
              {bannerLinkedProducts.length > 0 && (
                <div className="px-4 sm:px-6 py-3.5 bg-white border-t border-[#EEEEEE] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 overflow-x-auto scrollbar-none py-0.5">
                    <span className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-[#B5122A] shrink-0">
                      Featured With Banner:
                    </span>
                    {bannerLinkedProducts.slice(0, 6).map((prod) => (
                      <Link
                        key={prod.id}
                        to={`/products/${prod.slug}`}
                        className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-[8px] bg-[#F7F7F7] hover:bg-[#FFF1F2] border border-[#E9E9E9] hover:border-[#B5122A]/40 transition-colors shrink-0"
                      >
                        <img
                          src={prod.images?.[0]?.url || '/products/apple/iphone-15-pro-max/front.webp'}
                          alt={prod.name}
                          className="w-6 h-6 object-contain rounded"
                        />
                        <span className="text-xs font-bold text-[#252525] whitespace-nowrap">
                          {prod.name}
                        </span>
                        <span className="text-[11px] font-extrabold text-[#B5122A] tabular-nums whitespace-nowrap">
                          ₹{prod.price.toLocaleString('en-IN')}
                        </span>
                      </Link>
                    ))}
                  </div>

                  <Link
                    to="/products?banner=top"
                    className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#B5122A] hover:underline shrink-0"
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5" />
                    Filter All ({bannerLinkedProducts.length})
                  </Link>
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      {/* 1. EDITORIAL HERO SHOWCASE */}
      {sec.hero && <HeroCinematic />}

      {/* 2. AUTHORIZED GLOBAL PARTNERS MARQUEE */}
      <BrandMarquee />

      {/* 3. ULTRA-CLEAN QUIET TRUST STRIP */}
      {sec.trustServices && (
        <section className="bg-[#FAFAFA] border-b border-[#E9E9E9] py-6 px-4">
          <div className="container-custom">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-6 lg:gap-8">
              {trustServices.map((item) => (
                <div key={item.title} className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-full bg-white border border-[#E9E9E9] flex items-center justify-center shrink-0">
                    <item.icon className="w-4 h-4 text-[#B5122A]" />
                  </div>
                  <div className="min-w-0">
                    <h4 className="font-heading font-extrabold text-xs sm:text-sm text-[#252525] truncate">
                      {item.title}
                    </h4>
                    <p className="text-[11px] text-[#666666] truncate">{item.desc}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* 4. ARCHITECTURAL DEPARTMENT BENTO (Hardware Studio Tiles) */}
      {sec.categories && departmentCards.length > 0 && (
        <section className="py-20 sm:py-24 px-4 bg-[#FFFFFF]">
          <div className="container-custom">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between mb-10 gap-4">
              <div>
                <p className="text-[11px] font-extrabold uppercase tracking-[0.22em] text-[#B5122A] mb-2">
                  Departments
                </p>
                <h2 className="font-heading text-3xl sm:text-5xl font-black tracking-tight text-[#252525]">
                  Curated by Device
                </h2>
              </div>
              <Link
                to="/products"
                className="text-xs sm:text-sm font-bold text-[#252525] hover:text-[#B5122A] inline-flex items-center gap-1.5 transition-colors"
              >
                Explore All Devices <ArrowUpRight className="w-4 h-4 text-[#B5122A]" />
              </Link>
            </div>

            {/* Asymmetric Architectural Bento Grid */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
              {departmentCards.map(({ cat, count, minPrice, hardwareImage }, idx) => {
                const isLead = idx < 2;
                return (
                  <Link
                    key={cat.id}
                    to={`/category/${cat.slug}`}
                    className={`group relative overflow-hidden rounded-[18px] bg-[#F7F7F8] border border-[#EAEAEA] hover:border-[#B5122A]/40 transition-all duration-300 flex ${
                      isLead
                        ? 'md:col-span-6 p-7 sm:p-9 min-h-[240px] sm:min-h-[270px] items-center justify-between gap-6'
                        : 'md:col-span-6 lg:col-span-3 p-6 min-h-[210px] flex-col justify-between'
                    }`}
                  >
                    <div className={`relative z-10 ${isLead ? 'max-w-[55%] space-y-2' : 'space-y-1'}`}>
                      <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.16em] text-[#858585]">
                        <span>{count > 0 ? `${count} Models` : 'Curated'}</span>
                        {minPrice !== undefined && (
                          <>
                            <span>•</span>
                            <span className="text-[#B5122A] tabular-nums">
                              From ₹{minPrice.toLocaleString('en-IN')}
                            </span>
                          </>
                        )}
                      </div>
                      <h3
                        className={`font-heading font-black text-[#252525] group-hover:text-[#B5122A] transition-colors tracking-tight ${
                          isLead ? 'text-2xl sm:text-3xl' : 'text-lg sm:text-xl'
                        }`}
                      >
                        {cat.name}
                      </h3>
                      {isLead && cat.description && (
                        <p className="text-xs sm:text-sm text-[#666666] line-clamp-2 leading-relaxed">
                          {cat.description}
                        </p>
                      )}
                      <span className="inline-flex items-center gap-1 pt-2 text-xs font-bold text-[#252525] group-hover:text-[#B5122A] transition-colors">
                        Browse <ArrowUpRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                      </span>
                    </div>

                    <div
                      className={`relative shrink-0 flex items-center justify-center ${
                        isLead
                          ? 'w-36 h-36 sm:w-48 sm:h-48'
                          : 'w-28 h-28 self-end mt-2'
                      }`}
                    >
                      <img
                        src={hardwareImage || cat.image || '/images/cat-smartphones.jpg'}
                        alt={cat.name}
                        className={`w-full h-full transition-transform duration-500 group-hover:scale-105 ${
                          hardwareImage
                            ? 'object-contain drop-shadow-[0_14px_20px_rgba(0,0,0,0.08)]'
                            : 'object-cover rounded-[12px]'
                        }`}
                      />
                    </div>
                  </Link>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* 5. MINIMAL EDITORIAL SPOTLIGHT (Newly Launched) */}
      {sec.newLaunches && newLaunches.length > 0 && (
        <section className="py-20 sm:py-24 px-4 bg-[#F7F7F7] border-y border-[#E9E9E9]">
          <div className="container-custom">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between mb-10 gap-4">
              <div>
                <p className="text-[11px] font-extrabold uppercase tracking-[0.22em] text-[#B5122A] mb-2">
                  {siteContent?.newLaunchesHeading?.label || 'Fresh Arrivals'}
                </p>
                <h2 className="font-heading text-3xl sm:text-5xl font-black text-[#252525] tracking-tight">
                  {siteContent?.newLaunchesHeading?.title || 'Newly Launched'}
                </h2>
              </div>
              <Link
                to="/products?filter=new"
                className="text-xs sm:text-sm font-bold text-[#B5122A] hover:text-[#8F1024] inline-flex items-center gap-1.5"
              >
                View All Releases <ChevronRight className="w-4 h-4" />
              </Link>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-stretch">
              {newLaunches[0] && (
                <Link
                  to={`/products/${newLaunches[0].slug}`}
                  className="lg:col-span-7 bg-white rounded-[18px] border border-[#EBEBEB] p-8 sm:p-11 flex flex-col justify-between group hover:border-[#B5122A]/40 hover:shadow-[0_14px_40px_rgba(0,0,0,0.04)] transition-all duration-300"
                >
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <span className="inline-block px-2.5 py-1 rounded-[5px] bg-[#FFF1F2] text-[#B5122A] text-[10px] font-extrabold uppercase tracking-[0.14em]">
                        {newLaunches[0].brand} &bull; New Release
                      </span>
                      <h3 className="font-heading text-2xl sm:text-4xl font-black text-[#252525] mt-3 group-hover:text-[#B5122A] transition-colors">
                        {newLaunches[0].name}
                      </h3>
                      <p className="text-xs sm:text-sm text-[#666666] max-w-md mt-2 leading-relaxed line-clamp-2">
                        {newLaunches[0].shortDescription || newLaunches[0].description}
                      </p>
                    </div>
                  </div>

                  <div className="relative aspect-[16/10] w-full my-6 flex items-center justify-center">
                    <img
                      src={newLaunches[0].images[0]?.url || '/products/huawei/mate-70-rs/front.webp'}
                      alt={newLaunches[0].name}
                      className="absolute inset-0 w-full h-full object-contain p-4 group-hover:scale-105 transition-transform duration-500"
                    />
                  </div>

                  <div className="flex items-center justify-between pt-5 border-t border-[#EEEEEE]">
                    <div className="flex items-baseline gap-2.5">
                      <span className="font-heading text-2xl sm:text-3xl font-black text-[#B5122A] tabular-nums">
                        ₹{newLaunches[0].price.toLocaleString('en-IN')}
                      </span>
                      {newLaunches[0].originalPrice && (
                        <span className="text-xs sm:text-sm text-[#858585] line-through tabular-nums">
                          ₹{newLaunches[0].originalPrice.toLocaleString('en-IN')}
                        </span>
                      )}
                    </div>
                    <span className="inline-flex items-center gap-2 text-xs sm:text-sm font-bold text-[#252525] group-hover:text-[#B5122A] transition-colors">
                      Discover <ArrowRight className="w-4 h-4" />
                    </span>
                  </div>
                </Link>
              )}

              <div className="lg:col-span-5 flex flex-col gap-6">
                {newLaunches.slice(1, 3).map((product) => (
                  <Link
                    key={product.id}
                    to={`/products/${product.slug}`}
                    className="flex-1 bg-white rounded-[18px] border border-[#EBEBEB] p-6 sm:p-7 flex flex-col sm:flex-row items-center gap-6 group hover:border-[#B5122A]/40 hover:shadow-[0_12px_32px_rgba(0,0,0,0.04)] transition-all duration-300"
                  >
                    <div className="relative w-32 h-32 shrink-0 bg-[#F7F7F8] rounded-[14px] overflow-hidden p-3">
                      <img
                        src={product.images[0]?.url || '/products/huawei/mate-70-rs/front.webp'}
                        alt={product.name}
                        className="absolute inset-0 w-full h-full object-contain group-hover:scale-105 transition-transform duration-300"
                      />
                    </div>
                    <div className="flex-1 text-center sm:text-left min-w-0">
                      <span className="text-[10px] uppercase tracking-[0.16em] font-extrabold text-[#858585]">
                        {product.brand}
                      </span>
                      <h4 className="font-heading text-lg sm:text-xl font-black text-[#252525] group-hover:text-[#B5122A] transition-colors mt-1 truncate">
                        {product.name}
                      </h4>
                      <p className="text-[11px] text-[#777777] line-clamp-1 mt-1">
                        {product.shortDescription}
                      </p>
                      <div className="flex items-center justify-center sm:justify-between mt-4 pt-3 border-t border-[#EEEEEE]">
                        <span className="font-heading text-lg font-black text-[#B5122A] tabular-nums">
                          ₹{product.price.toLocaleString('en-IN')}
                        </span>
                        <span className="text-xs font-bold text-[#252525] group-hover:text-[#B5122A]">
                          Explore →
                        </span>
                      </div>
                    </div>
                  </Link>
                ))}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* 6. UNIFIED INTERACTIVE SHOWCASE (Flagship / Most Selling / Premium / New + Brand Switcher) */}
      {(sec.featured !== false || sec.bestsellers) && (
        <section className="py-20 sm:py-24 px-4 bg-[#FFFFFF]">
          <div className="container-custom">
            <div className="flex flex-col lg:flex-row lg:items-end justify-between mb-10 gap-6">
              <div>
                <p className="text-[11px] font-extrabold uppercase tracking-[0.22em] text-[#B5122A] mb-2">
                  Showroom Curation
                </p>
                <h2 className="font-heading text-3xl sm:text-5xl font-black text-[#252525] tracking-tight">
                  The Essential Lineup
                </h2>

                {/* Clean Segmented Pill Switcher */}
                <div className="inline-flex flex-wrap items-center gap-1.5 p-1 rounded-full bg-[#F5F5F6] border border-[#E9E9E9] mt-5">
                  {[
                    { key: 'featured' as const, label: 'Flagship' },
                    { key: 'bestseller' as const, label: 'Most Selling' },
                    { key: 'premium' as const, label: 'Ultra Premium' },
                    { key: 'new' as const, label: 'New Arrivals' },
                  ].map((tab) => {
                    const active = showcaseTab === tab.key;
                    return (
                      <button
                        key={tab.key}
                        type="button"
                        onClick={() => {
                          setShowcaseTab(tab.key);
                          setSelectedBrandFilter('All');
                        }}
                        className={`px-4 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer ${
                          active
                            ? 'bg-[#B5122A] text-white shadow-xs'
                            : 'text-[#666666] hover:text-[#252525]'
                        }`}
                      >
                        {tab.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Clean Underlined Brand Filter */}
              <div className="flex flex-wrap items-center gap-5 border-b border-[#E9E9E9]">
                {brandNames.map((b) => {
                  const active = selectedBrandFilter === b;
                  return (
                    <button
                      key={b}
                      type="button"
                      onClick={() => setSelectedBrandFilter(b)}
                      className={`pb-3 text-xs sm:text-sm font-bold transition-colors relative cursor-pointer whitespace-nowrap ${
                        active ? 'text-[#B5122A]' : 'text-[#666666] hover:text-[#252525]'
                      }`}
                    >
                      {b}
                      {active && (
                        <span className="absolute inset-x-0 bottom-0 h-[2px] bg-[#B5122A] rounded-full" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {filteredShowcase.length === 0 ? (
              <div className="text-center py-14 rounded-[14px] bg-[#F7F7F7] border border-[#E9E9E9]">
                <p className="text-sm text-[#666666]">
                  No devices found for {selectedBrandFilter} in this view.
                </p>
                <button
                  type="button"
                  onClick={() => setSelectedBrandFilter('All')}
                  className="mt-3 btn-primary text-xs font-bold cursor-pointer"
                >
                  Show All Brands
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
                {filteredShowcase.slice(0, 8).map((product) => (
                  <ProductCard key={product.id} product={product} theme="light" />
                ))}
              </div>
            )}

            <div className="mt-10 flex justify-center">
              <Link
                to={`/products?filter=${showcaseTab}`}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-full border border-[#E9E9E9] hover:border-[#B5122A] bg-white text-xs font-bold uppercase tracking-[0.1em] text-[#252525] hover:text-[#B5122A] transition-colors"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                Open Full Filter &amp; Spec Explorer
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>
        </section>
      )}

      {/* 7. DARK OBSIDIAN SIGNATURE ACOUSTIC STUDIO BAND */}
      {sec.audioBanner && audioProducts.length > 0 && (
        <section className="relative py-20 sm:py-28 px-4 bg-[#121215] text-white overflow-hidden">
          <div
            className="absolute inset-0 pointer-events-none"
            style={{
              backgroundImage:
                'radial-gradient(ellipse 55% 60% at 82% 20%, rgba(181, 18, 42, 0.22) 0%, rgba(181, 18, 42, 0.06) 45%, transparent 75%)',
            }}
          />
          <div className="container-custom relative z-10">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-end mb-14">
              <div className="lg:col-span-7">
                <p className="text-[11px] font-extrabold uppercase tracking-[0.22em] text-[#FF5A70] mb-2.5">
                  Audiophile Acoustics
                </p>
                <h2 className="font-heading text-3xl sm:text-5xl font-black text-white leading-[1.06] tracking-tight">
                  Acoustic Engineering.{' '}
                  <span className="text-[#FF5A70]">Pure Silence.</span>
                </h2>
                <p className="text-sm sm:text-base text-neutral-400 mt-4 leading-relaxed max-w-xl">
                  {siteContent?.audioBanner?.subtitle ||
                    'Precision dual-processor active noise cancellation, lossless LDAC audio, and room-filling studio stereo sound.'}
                </p>
              </div>

              <div className="lg:col-span-5 flex items-center lg:justify-end gap-10">
                <div>
                  <p className="font-heading text-3xl sm:text-4xl font-black text-white">Hi-Res</p>
                  <p className="text-[11px] font-bold text-neutral-400 mt-1 uppercase tracking-wider">
                    Lossless LDAC
                  </p>
                </div>
                <div>
                  <p className="font-heading text-3xl sm:text-4xl font-black text-[#FF5A70]">30h+</p>
                  <p className="text-[11px] font-bold text-neutral-400 mt-1 uppercase tracking-wider">
                    Endurance
                  </p>
                </div>
                <Link
                  to="/category/audio"
                  className="hidden sm:inline-flex items-center gap-1.5 text-xs font-bold text-white hover:text-[#FF5A70] transition-colors"
                >
                  All Audio <ArrowUpRight className="w-4 h-4" />
                </Link>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-8">
              {audioProducts.slice(0, 3).map((product) => (
                <ProductCard key={product.id} product={product} theme="dark" />
              ))}
            </div>
          </div>
        </section>
      )}

      {/* 8. MINIMAL BUDGET PATHS & GUIDED ADVISOR */}
      <section className="py-16 sm:py-20 px-4 bg-[#FAFAFA] border-b border-[#E9E9E9]">
        <div className="container-custom space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div>
              <p className="text-[11px] font-extrabold uppercase tracking-[0.22em] text-[#B5122A] mb-1.5">
                Quick Discovery
              </p>
              <h2 className="font-heading text-2xl sm:text-3xl font-black text-[#252525] tracking-tight">
                Shop by Budget or Ask AI Advisor
              </h2>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              {
                eyebrow: 'Value Flagships',
                title: 'Under ₹50,000',
                desc: 'High-refresh OLED & fast charging',
                href: '/products?maxPrice=50000',
              },
              {
                eyebrow: 'Sweet Spot',
                title: '₹50,000 – ₹1,00,000',
                desc: 'ZEISS & Leica optics, flagship chips',
                href: '/products?minPrice=50000&maxPrice=100000',
              },
              {
                eyebrow: 'Collector Editions',
                title: '₹1,00,000 & Above',
                desc: 'Titanium Pro Max, Ultra & M3 laptops',
                href: '/products?minPrice=100000',
              },
            ].map((tier) => (
              <Link
                key={tier.title}
                to={tier.href}
                className="group rounded-[14px] bg-white border border-[#E9E9E9] hover:border-[#B5122A] p-6 flex flex-col justify-between transition-all"
              >
                <div>
                  <span className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-[#858585]">
                    {tier.eyebrow}
                  </span>
                  <h3 className="font-heading text-xl font-black text-[#252525] group-hover:text-[#B5122A] mt-1.5 tabular-nums transition-colors">
                    {tier.title}
                  </h3>
                  <p className="text-xs text-[#666666] mt-1">{tier.desc}</p>
                </div>
                <span className="inline-flex items-center gap-1 text-xs font-bold text-[#B5122A] mt-4">
                  Filter Now <ArrowUpRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                </span>
              </Link>
            ))}

            <button
              type="button"
              onClick={() => window.dispatchEvent(new CustomEvent('saitronics:open-advisor'))}
              className="group text-left rounded-[14px] bg-[#FFF1F2] border border-[#B5122A]/25 hover:border-[#B5122A] p-6 flex flex-col justify-between transition-all cursor-pointer"
            >
              <div>
                <span className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-[0.16em] text-[#B5122A]">
                  <Sparkles className="w-3 h-3" /> Guided Pick
                </span>
                <h3 className="font-heading text-xl font-black text-[#252525] mt-1.5">
                  Help Me Choose
                </h3>
                <p className="text-xs text-[#666666] mt-1">
                  5-step smart match from live in-stock models
                </p>
              </div>
              <span className="inline-flex items-center gap-1 text-xs font-bold text-[#B5122A] mt-4">
                Start Advisor <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
              </span>
            </button>
          </div>
        </div>
      </section>

      {/* 8B. CURATED COLLECTIONS (If configured) */}
      {sec.collections && visibleCollections.length > 0 && (
        <section className="py-16 px-4 bg-[#FFFFFF]">
          <div className="container-custom">
            <div className="mb-7 flex items-end justify-between gap-4">
              <div>
                <p className="text-[11px] font-extrabold uppercase tracking-[0.2em] text-[#B5122A] mb-1.5">
                  Curated Sets
                </p>
                <h2 className="font-heading text-2xl sm:text-3xl font-black text-[#252525] tracking-tight">
                  Featured Collections
                </h2>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {visibleCollections.map((col) => (
                <Link
                  key={col.id}
                  to={`/products?collection=${encodeURIComponent(col.key)}`}
                  className="group rounded-[14px] border border-[#E9E9E9] bg-[#FAFAFA] hover:bg-white hover:border-[#B5122A]/40 overflow-hidden flex items-center gap-4 p-4 transition-all"
                >
                  <div className="w-20 h-20 rounded-[10px] bg-white border border-[#E9E9E9] overflow-hidden shrink-0">
                    <img
                      src={col.image || '/images/cat-smartphones.jpg'}
                      alt={col.title}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-heading text-sm sm:text-base font-extrabold text-[#252525] group-hover:text-[#B5122A] transition-colors truncate">
                      {col.title}
                    </h3>
                    <p className="text-xs text-[#666666] line-clamp-2 mt-1">{col.description}</p>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* 9. UTTARPARA SHOWROOM ATELIER */}
      {sec.showroom && (
        <section id="store-experience" className="py-20 sm:py-24 px-4 bg-[#FFFFFF] border-t border-[#E9E9E9]">
          <div className="container-custom">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-center">
              <div className="lg:col-span-6 space-y-6">
                <p className="text-[11px] font-extrabold uppercase tracking-[0.22em] text-[#B5122A]">
                  Uttarpara Flagship Showroom
                </p>

                <h2 className="font-heading text-3xl sm:text-5xl font-black text-[#252525] leading-[1.06] tracking-tight">
                  Technology is better when you <span className="text-[#B5122A]">experience it.</span>
                </h2>

                <p className="text-sm sm:text-base text-[#666666] leading-relaxed">
                  {siteContent?.promoBlock?.desc ||
                    'Step into our flagship showroom in Uttarpara. Compare flagship displays, acoustics, and optics hands-on with our specialists.'}
                </p>

                <div className="space-y-2.5 pt-2 text-sm">
                  <p className="font-bold text-[#252525] flex items-center gap-2.5">
                    <MapPin className="w-4 h-4 text-[#B5122A] shrink-0" />
                    {settings.address}, {settings.city}, {settings.state} – {settings.pincode}
                  </p>
                  <p className="font-bold text-[#252525] flex items-center gap-2.5">
                    <Phone className="w-4 h-4 text-[#B5122A] shrink-0" />
                    <a href={`tel:${settings.phone}`} className="text-[#B5122A] hover:underline tabular-nums">
                      {settings.phone}
                    </a>
                    <span className="text-xs font-normal text-[#666666]">({settings.hours})</span>
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-4 pt-2">
                  <a
                    href={`tel:${settings.phone}`}
                    className="inline-flex items-center gap-2 bg-[#B5122A] hover:bg-[#8F1024] text-white font-bold text-sm px-6 py-3.5 rounded-[8px] transition-colors"
                  >
                    <Phone className="w-4 h-4" /> Call Showroom
                  </a>
                  <a
                    href={settings.mapsDirectionsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 bg-[#F7F7F7] hover:bg-[#EEEEEE] text-[#252525] font-bold text-sm px-6 py-3.5 rounded-[8px] transition-colors"
                  >
                    <MapPin className="w-4 h-4 text-[#B5122A]" /> Get Directions
                  </a>
                </div>
              </div>

              {/* Minimal Studio Composition showcasing Live Hardware + Showroom Card */}
              <div className="lg:col-span-6">
                <div className="relative rounded-[20px] bg-[#F7F7F8] border border-[#EAEAEA] p-8 sm:p-10 overflow-hidden">
                  <div
                    className="absolute inset-0 pointer-events-none"
                    style={{
                      backgroundImage:
                        'radial-gradient(ellipse 65% 60% at 50% 45%, rgba(181, 18, 42, 0.08) 0%, transparent 72%)',
                    }}
                  />
                  <div className="relative z-10 grid grid-cols-3 gap-4 items-center py-4">
                    {showroomPreviewDevices.length > 0 ? (
                      showroomPreviewDevices.map((dev, i) => (
                        <Link
                          key={dev.id}
                          to={`/products/${dev.slug}`}
                          className={`group rounded-[14px] bg-white border border-[#E9E9E9] p-4 shadow-sm hover:border-[#B5122A]/40 transition-all ${
                            i === 1 ? '-translate-y-3 shadow-md' : ''
                          }`}
                        >
                          <div className="aspect-square flex items-center justify-center">
                            <img
                              src={dev.images[0]?.url}
                              alt={dev.name}
                              className="w-full h-full object-contain group-hover:scale-105 transition-transform duration-300"
                            />
                          </div>
                          <p className="text-[10px] font-bold uppercase tracking-wider text-[#858585] mt-2 truncate">
                            {dev.brand}
                          </p>
                          <p className="text-xs font-extrabold text-[#252525] truncate">
                            {dev.name}
                          </p>
                        </Link>
                      ))
                    ) : (
                      <div className="col-span-3 aspect-[4/3] rounded-[14px] overflow-hidden">
                        <img
                          src="/images/cat-smartphones.jpg"
                          alt="Saitronics Flagship Showroom"
                          className="w-full h-full object-cover"
                        />
                      </div>
                    )}
                  </div>

                  <div className="relative z-10 mt-6 pt-5 border-t border-[#E5E5E5] flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-[#198754]" />
                      <span className="text-xs font-bold text-[#252525]">
                        Same-Day Showroom Pickup Available
                      </span>
                    </div>
                    <span className="text-[11px] font-bold text-[#B5122A] uppercase tracking-wider">
                      Live Demo Units
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
