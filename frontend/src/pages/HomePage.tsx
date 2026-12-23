import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  Store,
  HelpCircle,
  ChevronRight,
  Phone,
  MapPin,
  Award,
  ArrowRight,
  Sparkles,
} from 'lucide-react';
import ProductCard from '@/components/ui/ProductCard';
import HeroCinematic from '@/components/home/HeroCinematic';
import BrandMarquee from '@/components/home/BrandMarquee';
import { useSiteContentStore } from '@/store/siteContentStore';
import { useProductStore } from '@/store/productStore';
import { useTaxonomyStore } from '@/store/taxonomyStore';
import { useStoreSettingsStore } from '@/store/storeSettingsStore';

const trustServices = [
  { icon: Award, title: 'Genuine Global Hardware', desc: '100% authentic factory-sealed devices with official warranty' },
  { icon: Store, title: 'Experience Showroom', desc: 'Compare flagship models live in Uttarpara before buying' },
  { icon: HelpCircle, title: 'Specialist Advice', desc: 'Dedicated technical guidance from certified engineers' },
  { icon: Phone, title: 'Direct Support Desk', desc: 'Speak directly with our showroom team at 09831250575' },
];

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
      void fetchProducts({ limit: 60 }).catch(() => {});
    }
    if (categories.length === 0 || brandsList.length === 0) {
      void fetchPublicTaxonomy();
    }
  }, [hasLoaded, categories.length, brandsList.length, fetchProducts, fetchPublicTaxonomy]);

  const [selectedBrandFilter, setSelectedBrandFilter] = useState('All');

  const publishedProducts = products.filter((p) => p.status !== 'draft' && p.status !== 'archived');

  const newLaunchProductIds = siteContent?.newLaunchesHeading?.productIds || [];
  const newLaunches = publishedProducts.filter(
    (p) =>
      newLaunchProductIds.includes(p.id) ||
      newLaunchProductIds.includes(p.slug) ||
      p.isNewLaunch ||
      p.badge === 'new'
  );

  const featuredProductIds = siteContent?.featuredHeading?.productIds || [];
  const featuredProducts = publishedProducts.filter(
    (p) =>
      featuredProductIds.includes(p.id) ||
      featuredProductIds.includes(p.slug) ||
      p.isFeatured
  );

  const bestsellerProductIds = siteContent?.bestsellersHeading?.productIds || [];
  const bestsellers = publishedProducts.filter(
    (p) =>
      bestsellerProductIds.includes(p.id) ||
      bestsellerProductIds.includes(p.slug) ||
      p.isBestSeller ||
      p.badge === 'bestseller'
  );

  const allSmartphones = publishedProducts.filter((p) => p.category === 'smartphones');
  const audioProducts = publishedProducts.filter((p) => p.category === 'audio');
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

  const availablePhoneBrands = new Set(
    allSmartphones.map((p) => p.brand.toLowerCase())
  );
  const brandNames = [
    'All',
    ...brandsList
      .filter((b) => b.isActive && availablePhoneBrands.has(b.name.toLowerCase()))
      .map((b) => b.name)
      .slice(0, 7),
  ];

  const baseShowcasePhones =
    featuredProducts.filter((p) => p.category === 'smartphones').length > 0
      ? featuredProducts.filter((p) => p.category === 'smartphones')
      : allSmartphones;

  const filteredPhones =
    selectedBrandFilter === 'All'
      ? baseShowcasePhones.length > 0
        ? baseShowcasePhones
        : featuredProducts
      : allSmartphones.filter(
          (p) => p.brand.toLowerCase() === selectedBrandFilter.toLowerCase()
        );

  const visibleCategories = categories.filter((c) => c.isVisible).slice(0, 5);

  return (
    <div className="bg-[#FFFFFF] text-[#252525] overflow-hidden">

      {/* 1. EDITORIAL HERO SHOWCASE */}
      {sec.hero && <HeroCinematic />}

      {/* 2. FLOATING PARTNER LOGOS MARQUEE */}
      <BrandMarquee />

      {/* 3. QUIET TYPOGRAPHIC SERVICE PILLARS */}
      {sec.trustServices && (
        <section className="bg-[#FFFFFF] border-b border-[#E9E9E9] py-12 px-4">
          <div className="container-custom">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8 lg:gap-10">
              {trustServices.map((item) => (
                <div key={item.title} className="flex items-start gap-3.5">
                  <item.icon className="w-5 h-5 text-[#B5122A] shrink-0 mt-0.5" />
                  <div>
                    <h4 className="font-heading font-extrabold text-sm text-[#252525]">
                      {item.title}
                    </h4>
                    <p className="text-xs sm:text-sm text-[#666666] mt-1 leading-relaxed">
                      {item.desc}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* 4. SHOP BY CATEGORY */}
      {sec.categories && visibleCategories.length > 0 && (
        <section className="py-20 sm:py-28 px-4 bg-[#FFFFFF]">
          <div className="container-custom">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between mb-12 gap-4">
              <div>
                <p className="text-xs font-extrabold uppercase tracking-[0.2em] text-[#B5122A] mb-2">
                  Departments
                </p>
                <h2 className="font-heading text-3xl sm:text-5xl font-black tracking-tight text-[#252525]">
                  Shop By Category
                </h2>
              </div>
              <Link
                to="/products"
                className="text-sm font-bold text-[#B5122A] hover:text-[#8F1024] inline-flex items-center gap-1.5 transition-colors"
              >
                Browse All Products <ChevronRight className="w-4 h-4" />
              </Link>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-6">
              {visibleCategories.map((cat) => (
                <Link
                  key={cat.id}
                  to={`/category/${cat.slug}`}
                  className="group flex flex-col"
                >
                  <div className="relative aspect-[4/3] w-full overflow-hidden rounded-[14px] bg-[#F7F7F7]">
                    <img
                      src={cat.image || '/images/cat-smartphones.jpg'}
                      alt={cat.name}
                      className="absolute inset-0 w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                    />
                  </div>
                  <h3 className="font-heading text-base sm:text-lg font-extrabold text-[#252525] group-hover:text-[#B5122A] transition-colors mt-3.5">
                    {cat.name}
                  </h3>
                </Link>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* 5. NEW FLAGSHIP LAUNCHES */}
      {sec.newLaunches && newLaunches.length > 0 && (
        <section className="py-20 sm:py-28 px-4 bg-[#F7F7F7] border-y border-[#E9E9E9]">
          <div className="container-custom">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between mb-12 gap-4">
              <div>
                <p className="text-xs font-extrabold uppercase tracking-[0.2em] text-[#B5122A] mb-2">
                  {siteContent?.newLaunchesHeading?.label || 'Newly Launched'}
                </p>
                <h2 className="font-heading text-3xl sm:text-5xl font-black text-[#252525] tracking-tight">
                  {siteContent?.newLaunchesHeading?.title || 'Newly Launched Models'}
                </h2>
              </div>
              <Link
                to="/category/smartphones?filter=new"
                className="text-sm font-bold text-[#B5122A] hover:text-[#8F1024] inline-flex items-center gap-1.5"
              >
                All Newly Launched <ChevronRight className="w-4 h-4" />
              </Link>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
              {newLaunches[0] && (
                <Link
                  to={`/products/${newLaunches[0].slug}`}
                  className="lg:col-span-7 bg-white rounded-[16px] p-8 sm:p-12 flex flex-col justify-between group hover:shadow-[0_12px_36px_rgba(0,0,0,0.05)] transition-all duration-300"
                >
                  <div>
                    <p className="text-xs uppercase tracking-[0.18em] font-extrabold text-[#B5122A]">
                      {newLaunches[0].brand}
                    </p>
                    <h3 className="font-heading text-2xl sm:text-4xl font-black text-[#252525] mt-2 group-hover:text-[#B5122A] transition-colors">
                      {newLaunches[0].name}
                    </h3>
                    <p className="text-sm text-[#666666] max-w-md mt-2 leading-relaxed line-clamp-2">
                      {newLaunches[0].shortDescription || newLaunches[0].description}
                    </p>
                  </div>

                  <div className="relative aspect-video w-full my-8 flex items-center justify-center">
                    <img
                      src={newLaunches[0].images[0]?.url || '/products/huawei/mate-70-rs/front.webp'}
                      alt={newLaunches[0].name}
                      className="absolute inset-0 w-full h-full object-contain p-4 group-hover:scale-105 transition-transform duration-500"
                    />
                  </div>

                  <div className="flex items-center justify-between pt-5 border-t border-[#EEEEEE]">
                    <span className="font-heading text-2xl sm:text-3xl font-black text-[#B5122A] tabular-nums">
                      ₹{newLaunches[0].price.toLocaleString('en-IN')}
                    </span>
                    <span className="inline-flex items-center gap-2 text-sm font-bold text-[#252525] group-hover:text-[#B5122A] transition-colors">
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
                    className="flex-1 bg-white rounded-[16px] p-6 sm:p-8 flex flex-col sm:flex-row items-center gap-6 group hover:shadow-[0_12px_36px_rgba(0,0,0,0.05)] transition-all duration-300"
                  >
                    <div className="relative w-32 h-32 shrink-0 bg-[#F7F7F7] rounded-[12px] overflow-hidden p-3">
                      <img
                        src={product.images[0]?.url || '/products/huawei/mate-70-rs/front.webp'}
                        alt={product.name}
                        className="absolute inset-0 w-full h-full object-contain group-hover:scale-105 transition-transform duration-300"
                      />
                    </div>
                    <div className="flex-1 text-center sm:text-left">
                      <span className="text-[11px] uppercase tracking-[0.16em] font-extrabold text-[#858585]">
                        {product.brand}
                      </span>
                      <h4 className="font-heading text-lg sm:text-xl font-black text-[#252525] group-hover:text-[#B5122A] transition-colors mt-1">
                        {product.name}
                      </h4>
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

      {/* 6. FEATURED FLAGSHIP DEVICES */}
      {sec.featured !== false && (
        <section className="py-20 sm:py-28 px-4 bg-[#FFFFFF]">
          <div className="container-custom">
            <div className="flex flex-col lg:flex-row lg:items-end justify-between mb-12 gap-6">
              <div>
                <p className="text-xs font-extrabold uppercase tracking-[0.2em] text-[#B5122A] mb-2">
                  {siteContent?.featuredHeading?.label || 'Flagship Collection'}
                </p>
                <h2 className="font-heading text-3xl sm:text-5xl font-black text-[#252525] tracking-tight">
                  {siteContent?.featuredHeading?.title || 'Flagship Models'}
                </h2>
                <div className="flex flex-wrap items-center gap-2 mt-4">
                  <Link
                    to="/category/smartphones?filter=featured"
                    className="px-3 py-1 rounded-full bg-[#FFF1F2] text-[#B5122A] text-xs font-bold border border-[#B5122A]/20 hover:bg-[#B5122A] hover:text-white transition-colors"
                  >
                    Flagship Models
                  </Link>
                  <Link
                    to="/category/smartphones?filter=bestseller"
                    className="px-3 py-1 rounded-full bg-[#F7F7F7] text-[#252525] text-xs font-bold border border-[#E9E9E9] hover:border-[#B5122A] hover:text-[#B5122A] transition-colors"
                  >
                    Most Selling Models
                  </Link>
                  <Link
                    to="/category/smartphones?filter=new"
                    className="px-3 py-1 rounded-full bg-[#F7F7F7] text-[#252525] text-xs font-bold border border-[#E9E9E9] hover:border-[#B5122A] hover:text-[#B5122A] transition-colors"
                  >
                    Newly Launched Models
                  </Link>
                  <Link
                    to="/category/smartphones?filter=premium"
                    className="px-3 py-1 rounded-full bg-[#F7F7F7] text-[#252525] text-xs font-bold border border-[#E9E9E9] hover:border-[#B5122A] hover:text-[#B5122A] transition-colors"
                  >
                    Premium Models
                  </Link>
                </div>
              </div>

              {/* Clean Underlined Tab Filter */}
              <div className="flex flex-wrap items-center gap-5 border-b border-[#E9E9E9]">
                {brandNames.map((b) => {
                  const active = selectedBrandFilter === b;
                  return (
                    <button
                      key={b}
                      type="button"
                      onClick={() => setSelectedBrandFilter(b)}
                      className={`pb-3 text-sm font-bold transition-colors relative cursor-pointer whitespace-nowrap ${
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

            {filteredPhones.length === 0 ? (
              <div className="text-center py-14 rounded-[14px] bg-[#F7F7F7] border border-[#E9E9E9]">
                <p className="text-sm text-[#666666]">
                  No smartphones found for {selectedBrandFilter}.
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
                {filteredPhones.slice(0, 8).map((product) => (
                  <ProductCard key={product.id} product={product} theme="light" />
                ))}
              </div>
            )}
          </div>
        </section>
      )}

      {/* 6B. CURATED COLLECTIONS */}
      {sec.collections && visibleCollections.length > 0 && (
        <section className="pb-20 px-4 bg-[#FFFFFF]">
          <div className="container-custom">
            <div className="mb-8">
              <p className="text-xs font-extrabold uppercase tracking-[0.2em] text-[#B5122A] mb-1.5">
                Curated Sets
              </p>
              <h2 className="font-heading text-2xl sm:text-3xl font-black text-[#252525] tracking-tight">
                Featured Collections
              </h2>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {visibleCollections.map((col) => (
                <Link
                  key={col.id}
                  to={`/products?collection=${encodeURIComponent(col.key)}`}
                  className="group rounded-[14px] border border-[#E9E9E9] bg-[#FAFAFA] hover:border-[#B5122A]/40 overflow-hidden flex items-center gap-4 p-4 transition-all"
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

      {/* 7. SIGNATURE AUDIO */}
      {sec.audioBanner && (
        <section className="py-20 sm:py-28 px-4 bg-[#F7F7F7] border-y border-[#E9E9E9]">
          <div className="container-custom">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-end mb-14">
              <div className="lg:col-span-7">
                <p className="text-xs font-extrabold uppercase tracking-[0.2em] text-[#B5122A] mb-2.5">
                  Audiophile Acoustics
                </p>
                <h2 className="font-heading text-3xl sm:text-5xl font-black text-[#252525] leading-[1.06] tracking-tight">
                  Acoustic Engineering.{' '}
                  <span className="text-[#B5122A]">Pure Sound.</span>
                </h2>
                <p className="text-sm sm:text-base text-[#666666] mt-4 leading-relaxed max-w-xl">
                  {siteContent?.audioBanner?.subtitle || 'Precision active noise cancellation and studio-grade spatial audio headphones.'}
                </p>
              </div>

              <div className="lg:col-span-5 flex items-center lg:justify-end gap-10">
                <div>
                  <p className="font-heading text-3xl sm:text-4xl font-black text-[#252525]">Hi-Res</p>
                  <p className="text-xs font-bold text-[#666666] mt-1 uppercase tracking-wider">Lossless Audio</p>
                </div>
                <div>
                  <p className="font-heading text-3xl sm:text-4xl font-black text-[#B5122A]">30h+</p>
                  <p className="text-xs font-bold text-[#666666] mt-1 uppercase tracking-wider">Battery Life</p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-8">
              {audioProducts.slice(0, 3).map((product) => (
                <ProductCard key={product.id} product={product} theme="light" />
              ))}
            </div>
          </div>
        </section>
      )}

      {/* 8. BEST SELLERS */}
      {sec.bestsellers && bestsellers.length > 0 && (
        <section className="py-20 sm:py-28 px-4 bg-[#FFFFFF]">
          <div className="container-custom">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between mb-12 gap-4">
              <div>
                <p className="text-xs font-extrabold uppercase tracking-[0.2em] text-[#B5122A] mb-2">
                  In High Demand
                </p>
                <h2 className="font-heading text-3xl sm:text-5xl font-black text-[#252525] tracking-tight">
                  {siteContent?.bestsellersHeading?.title || 'Most Selling Models'}
                </h2>
              </div>
              <Link
                to="/products?filter=bestseller"
                className="text-sm font-bold text-[#B5122A] hover:text-[#8F1024] inline-flex items-center gap-1.5"
              >
                All Most Selling <ChevronRight className="w-4 h-4" />
              </Link>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
              {bestsellers.slice(0, 4).map((product) => (
                <ProductCard key={product.id} product={product} theme="light" />
              ))}
            </div>
          </div>
        </section>
      )}

      {/* 8B. HELP ME CHOOSE WIZARD BANNER */}
      <section className="py-12 px-4 bg-[#FAFAFA] border-t border-[#E9E9E9]">
        <div className="container-custom">
          <div className="rounded-[16px] bg-white border border-[#E9E9E9] p-6 sm:p-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6 shadow-[0_2px_10px_rgba(0,0,0,0.03)]">
            <div className="space-y-2 max-w-2xl">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.18em] text-[#B5122A]">
                <Sparkles className="w-3.5 h-3.5" /> Personalized Hardware Advisor
              </span>
              <h2 className="font-heading text-2xl sm:text-3xl font-black text-[#252525] tracking-tight">
                Not sure which flagship fits you best?
              </h2>
              <p className="text-xs sm:text-sm text-[#666666] leading-relaxed">
                Answer 5 quick questions on budget, camera optics, gaming power, and battery endurance. We score only verified in-stock hardware with transparent reasons.
              </p>
            </div>
            <button
              type="button"
              onClick={() => window.dispatchEvent(new CustomEvent('saitronics:open-advisor'))}
              className="btn-primary px-6 py-3.5 text-xs font-bold uppercase tracking-wider inline-flex items-center justify-center gap-2 shrink-0 cursor-pointer"
            >
              Ask AI Device Advisor <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </section>

      {/* 9. UTTARPARA SHOWROOM EXPERIENCE */}
      {sec.showroom && (
        <section id="store-experience" className="py-20 sm:py-28 px-4 bg-[#FFFFFF] border-t border-[#E9E9E9]">
          <div className="container-custom">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-center">
              <div className="lg:col-span-6 space-y-6">
                <p className="text-xs font-extrabold uppercase tracking-[0.2em] text-[#B5122A]">
                  Uttarpara Flagship Showroom
                </p>

                <h2 className="font-heading text-3xl sm:text-5xl font-black text-[#252525] leading-[1.06] tracking-tight">
                  Technology is better when you <span className="text-[#B5122A]">experience it.</span>
                </h2>

                <p className="text-sm sm:text-base text-[#666666] leading-relaxed">
                  {siteContent?.promoBlock?.desc || 'Step into our flagship showroom in Uttarpara. Compare flagship displays, acoustics, and optics hands-on with our specialists.'}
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

              <div className="lg:col-span-6">
                <div className="relative aspect-[4/3] rounded-[16px] overflow-hidden bg-[#F7F7F7]">
                  <img
                    src="/images/cat-smartphones.jpg"
                    alt="Saitronics Flagship Showroom Interior"
                    className="absolute inset-0 w-full h-full object-cover"
                  />
                </div>
              </div>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
