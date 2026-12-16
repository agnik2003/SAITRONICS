import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import ProductCard from '@/components/ui/ProductCard';
import { useProductStore } from '@/store/productStore';
import { useTaxonomyStore } from '@/store/taxonomyStore';
import { Product } from '@/types';

const categoryMeta: Record<string, { title: string; subtitle: string; description: string }> = {
  smartphones: {
    title: 'Smartphones & Flagships',
    subtitle: 'Cutting-Edge Mobile Engineering',
    description: 'Explore our complete showroom of flagship smartphones from Apple, Huawei, Samsung, OnePlus, Google, Xiaomi, Vivo, Oppo, Realme, and Motorola.'
  },
  iphones: {
    title: 'Apple iPhones',
    subtitle: 'Titanium. Pro Performance.',
    description: 'Official factory-sealed Apple iPhones with A17 Pro performance, ProMotion displays, and titanium craftsmanship.'
  },
  'android-phones': {
    title: 'Android Flagships',
    subtitle: 'AI, 200MP Cameras & Fast Charging',
    description: 'Flagship Android devices featuring Snapdragon 8 Gen 3, Hasselblad and Leica optics, and ultra-fast charging capabilities.'
  },
  laptops: {
    title: 'Laptops & Workstations',
    subtitle: 'Power for Creators & Professionals',
    description: 'Liquid Retina XDR MacBooks and OLED Windows creator workstations engineered for uncompromised productivity.'
  },
  tablets: {
    title: 'Tablets & Touch Displays',
    subtitle: 'Ultra-thin Tandem OLED',
    description: 'Next-generation M4 iPad Pros and premium creative tablets with stylus precision and all-day battery.'
  },
  smartwatches: {
    title: 'Smartwatches & Wearables',
    subtitle: 'Titanium, Sapphire & Wellness',
    description: 'High-altitude adventure watches and AI health monitors with dual-frequency GPS and sapphire crystal.'
  },
  audio: {
    title: 'Audiophile Sound & Acoustics',
    subtitle: 'Dual-Processor ANC & Spatial Sound',
    description: 'Industry-leading noise cancellation headphones, wireless earbuds, and room-filling Marshall stereo sound.'
  },
  accessories: {
    title: 'GaN Power & Essentials',
    subtitle: 'Ultra-Fast Desktop Hubs',
    description: 'Anker GaNPrime multi-port charging stations and premium cables designed for reliable high-wattage power.'
  },
};

export default function CategoryPage() {
  const { category = '' } = useParams<{ category: string }>();
  const catKey = category.toLowerCase();
  const categories = useTaxonomyStore((state) => state.categories);
  const fetchProducts = useProductStore((state) => state.fetchProducts);

  const liveCat = categories.find((c) => c.slug.toLowerCase() === catKey);
  const meta = categoryMeta[catKey] || {
    title: liveCat?.name || category.toUpperCase(),
    subtitle: 'Saitronics Curated Electronics',
    description:
      liveCat?.description || `Explore all products in the ${category} collection at Saitronics.`,
  };

  const [categoryProducts, setCategoryProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetchProducts({ category: catKey, limit: 48 }, { replaceStore: false })
      .then((res) => {
        if (active) setCategoryProducts(res.products);
      })
      .catch(() => {
        if (active) setCategoryProducts([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [catKey, fetchProducts]);

  useEffect(() => {
    document.title = `${meta.title} | Saitronics Premium Electronics`;
  }, [meta.title]);

  return (
    <div className="bg-[#FFFFFF] text-[#252525] min-h-screen py-12 sm:py-16 px-4">
      <div className="container-custom">
        {/* Breadcrumb */}
        <div className="flex items-center gap-2 text-xs font-semibold text-[#858585] mb-6">
          <Link to="/" className="hover:text-[#B5122A] transition-colors">Home</Link>
          <span>/</span>
          <Link to="/products" className="hover:text-[#B5122A] transition-colors">Categories</Link>
          <span>/</span>
          <span className="text-[#B5122A] capitalize">{meta.title}</span>
        </div>

        {/* Minimal Bold Editorial Header */}
        <div className="mb-12 pb-8 border-b border-[#E9E9E9] flex flex-col md:flex-row md:items-end md:justify-between gap-4">
          <div className="max-w-2xl">
            <p className="text-xs font-extrabold uppercase tracking-[0.2em] text-[#B5122A] mb-2">
              {meta.subtitle}
            </p>
            <h1 className="font-heading text-4xl sm:text-6xl font-black text-[#252525] tracking-tight">
              {meta.title}
            </h1>
            <p className="text-sm sm:text-base text-[#666666] mt-3 leading-relaxed">
              {meta.description}
            </p>
          </div>

          <p className="text-sm font-bold text-[#666666] tabular-nums shrink-0">
            <span className="text-[#B5122A] font-black">{categoryProducts.length}</span> Verified{' '}
            {categoryProducts.length === 1 ? 'Model' : 'Models'}
          </p>
        </div>

        {/* Products Grid */}
        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="aspect-[3/4] rounded-[14px] bg-[#F7F7F7] animate-pulse" />
            ))}
          </div>
        ) : categoryProducts.length === 0 ? (
          <div className="text-center py-20 rounded-[12px] bg-[#F7F7F7]">
            <p className="text-sm text-[#666666]">No products currently available in this category.</p>
            <Link to="/products" className="mt-4 btn-primary text-xs font-bold inline-flex items-center gap-2">
              <ArrowLeft className="w-4 h-4" /> View All Products
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
            {categoryProducts.map((product) => (
              <ProductCard key={product.id} product={product} theme="light" />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
