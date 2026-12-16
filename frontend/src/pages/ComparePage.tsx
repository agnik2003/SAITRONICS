import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  Check,
  GitCompare,
  Plus,
  Share2,
  ShoppingBag,
  Sparkles,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { Product } from '@/types';
import { useProductStore } from '@/store/productStore';
import { useCompareStore } from '@/store/compareStore';
import { useCartStore } from '@/store/cartStore';
import { FALLBACK_PRODUCT_IMAGE } from '@/data/productImages';

export default function ComparePage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { slugs: storeSlugs, addSlug, removeSlug, clearCompare } = useCompareStore();
  const compareProductsApi = useProductStore((state) => state.compareProducts);
  const storeProducts = useProductStore((state) => state.products);
  const fetchProducts = useProductStore((state) => state.fetchProducts);
  const addItem = useCartStore((state) => state.addItem);

  const [comparedProducts, setComparedProducts] = useState<Product[]>([]);
  const [specKeys, setSpecKeys] = useState<string[]>([]);
  const [differingSpecKeys, setDifferingSpecKeys] = useState<string[]>([]);
  const [showOnlyDifferences, setShowOnlyDifferences] = useState(false);
  const [loading, setLoading] = useState(false);
  const [pickerSlug, setPickerSlug] = useState('');
  const [copied, setCopied] = useState(false);

  const urlSlugsParam = searchParams.get('slugs') || '';
  const activeSlugs = urlSlugsParam
    ? urlSlugsParam
        .split(',')
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean)
        .slice(0, 4)
    : storeSlugs.slice(0, 4);

  const activeSlugsKey = activeSlugs.join(',');

  useEffect(() => {
    if (storeProducts.length === 0) {
      void fetchProducts({ limit: 50 }).catch(() => {});
    }
  }, [storeProducts.length, fetchProducts]);

  useEffect(() => {
    if (!urlSlugsParam && storeSlugs.length > 0) {
      setSearchParams({ slugs: storeSlugs.join(',') }, { replace: true });
    }
  }, [urlSlugsParam, storeSlugs, setSearchParams]);

  useEffect(() => {
    let active = true;
    const slugsForRequest = activeSlugsKey ? activeSlugsKey.split(',').filter(Boolean) : [];
    const loadComparison = async () => {
      if (slugsForRequest.length === 0) {
        setComparedProducts([]);
        setSpecKeys([]);
        setDifferingSpecKeys([]);
        return;
      }
      setLoading(true);
      try {
        const res = await compareProductsApi({ slugs: slugsForRequest });
        if (!active) return;
        setComparedProducts(res.products);
        setSpecKeys(res.specKeys);
        setDifferingSpecKeys(res.differingSpecKeys);
      } catch (err) {
        if (active) {
          toast.error(err instanceof Error ? err.message : 'Could not load comparison');
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    void loadComparison();
    return () => {
      active = false;
    };
  }, [activeSlugsKey, compareProductsApi]);

  const updateSlugs = (nextSlugs: string[]) => {
    const unique = Array.from(new Set(nextSlugs.map((s) => s.toLowerCase()))).slice(0, 4);
    if (unique.length > 0) {
      setSearchParams({ slugs: unique.join(',') });
    } else {
      setSearchParams({});
    }
  };

  const handleAddDevice = () => {
    if (!pickerSlug) return;
    if (activeSlugs.includes(pickerSlug)) {
      toast('Device is already in comparison');
      return;
    }
    if (activeSlugs.length >= 4) {
      toast.error('Maximum 4 devices can be compared side by side');
      return;
    }
    const candidate = storeProducts.find((p) => p.slug === pickerSlug);
    addSlug(pickerSlug, candidate?.name);
    updateSlugs([...activeSlugs, pickerSlug]);
    setPickerSlug('');
  };

  const handleRemoveDevice = (slug: string) => {
    removeSlug(slug);
    updateSlugs(activeSlugs.filter((s) => s !== slug.toLowerCase()));
  };

  const handleClearAll = () => {
    clearCompare();
    setSearchParams({});
  };

  const handleCopyShareLink = async () => {
    const shareUrl = `${window.location.origin}/compare?slugs=${activeSlugs.join(',')}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      toast.success('Shareable comparison link copied!');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error('Could not copy link');
    }
  };

  const displayedSpecKeys = showOnlyDifferences
    ? specKeys.filter((k) => differingSpecKeys.includes(k))
    : specKeys;

  const availableOptions = storeProducts.filter(
    (p) => p.status !== 'draft' && p.status !== 'archived' && !activeSlugs.includes(p.slug.toLowerCase())
  );

  return (
    <div className="min-h-screen bg-[#FFFFFF] py-8 sm:py-12">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="mb-6">
          <Link
            to="/products"
            className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#666666] hover:text-[#B5122A] transition-colors"
          >
            <ArrowLeft className="w-4 h-4" /> Back to Catalog
          </Link>
        </div>

        {/* Header */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5 pb-6 border-b border-[#E9E9E9]">
          <div>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.2em] text-[#B5122A] mb-2">
              <GitCompare className="w-3.5 h-3.5" /> Side-by-Side Spec Matrix
            </span>
            <h1 className="font-heading text-3xl sm:text-4xl font-black text-[#252525] tracking-tight">
              Compare Devices ({comparedProducts.length}/4)
            </h1>
            <p className="text-sm text-[#666666] mt-1">
              Compare pricing, stock, and full hardware specifications across up to 4 phones or accessories.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {comparedProducts.length >= 2 && (
              <button
                type="button"
                onClick={() => setShowOnlyDifferences((v) => !v)}
                className={`px-3.5 py-2 rounded-[8px] text-xs font-bold border transition-colors cursor-pointer flex items-center gap-1.5 ${
                  showOnlyDifferences
                    ? 'bg-[#B5122A] border-[#B5122A] text-white'
                    : 'bg-white border-[#E5E5E5] text-[#252525] hover:border-[#B5122A]'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                {showOnlyDifferences ? 'Showing Differences Only' : `Highlight Differences (${differingSpecKeys.length})`}
              </button>
            )}

            {activeSlugs.length > 0 && (
              <>
                <button
                  type="button"
                  onClick={handleCopyShareLink}
                  className="px-3.5 py-2 rounded-[8px] text-xs font-bold border border-[#E5E5E5] bg-white text-[#252525] hover:border-[#B5122A] hover:text-[#B5122A] transition-colors cursor-pointer flex items-center gap-1.5"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Share2 className="w-3.5 h-3.5" />}
                  {copied ? 'Link Copied' : 'Share Link'}
                </button>
                <button
                  type="button"
                  onClick={handleClearAll}
                  className="px-3.5 py-2 rounded-[8px] text-xs font-bold border border-[#E5E5E5] text-[#666666] hover:text-[#C62828] hover:border-red-200 transition-colors cursor-pointer flex items-center gap-1.5"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Clear
                </button>
              </>
            )}
          </div>
        </div>

        {/* Add device selector */}
        {activeSlugs.length < 4 && (
          <div className="mt-6 bg-[#F8F8F8] border border-[#E9E9E9] rounded-[12px] p-4 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            <select
              value={pickerSlug}
              onChange={(e) => setPickerSlug(e.target.value)}
              className="flex-1 bg-white border border-[#E5E5E5] rounded-[8px] px-3.5 py-2.5 text-sm font-semibold text-[#252525] focus:outline-none focus:border-[#B5122A]"
            >
              <option value="">Select a device to add to comparison...</option>
              {availableOptions.map((p) => (
                <option key={p.id} value={p.slug}>
                  {p.brand} — {p.name} (₹{p.price.toLocaleString('en-IN')})
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={handleAddDevice}
              disabled={!pickerSlug}
              className="px-5 py-2.5 rounded-[8px] bg-[#252525] hover:bg-[#B5122A] disabled:opacity-40 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" /> Add to Compare
            </button>
          </div>
        )}

        {/* Loading / Empty / Comparison Table */}
        {loading ? (
          <div className="py-24 text-center text-sm font-semibold text-[#666666]">
            Loading hardware comparison...
          </div>
        ) : comparedProducts.length === 0 ? (
          <div className="py-20 text-center border border-dashed border-[#E5E5E5] rounded-[16px] mt-8 bg-[#FAFAFA] px-4">
            <GitCompare className="w-10 h-10 text-[#B5122A] mx-auto mb-3 opacity-80" />
            <h2 className="font-heading text-xl font-black text-[#252525]">No devices selected yet</h2>
            <p className="text-sm text-[#666666] max-w-md mx-auto mt-1 mb-6">
              Pick up to 4 smartphones or devices using the selector above or click the Compare icon on any product card.
            </p>
            <Link
              to="/products"
              className="inline-flex items-center gap-2 bg-[#B5122A] text-white text-xs font-bold px-5 py-3 rounded-[8px] hover:bg-[#9B0D22] transition-colors"
            >
              Browse Devices
            </Link>
          </div>
        ) : (
          <div className="mt-8 overflow-x-auto pb-4">
            <table className="w-full min-w-[640px] border-collapse">
              <thead>
                <tr>
                  <th className="w-44 align-bottom p-4 text-left text-xs font-bold uppercase tracking-wider text-[#858585] border-b border-[#E9E9E9]">
                    Specification
                  </th>
                  {comparedProducts.map((product) => {
                    const available = product.inStock && product.stockCount > 0;
                    const imgUrl = product.images?.[0]?.url || FALLBACK_PRODUCT_IMAGE;
                    return (
                      <th
                        key={product.id}
                        className="align-top p-4 border-b border-[#E9E9E9] min-w-[200px] text-left font-normal"
                      >
                        <div className="relative bg-[#F7F7F7] rounded-[12px] p-4 mb-3 flex items-center justify-center h-44">
                          <button
                            type="button"
                            onClick={() => handleRemoveDevice(product.slug)}
                            aria-label={`Remove ${product.name}`}
                            className="absolute top-2.5 right-2.5 w-7 h-7 rounded-full bg-white border border-[#E5E5E5] text-[#666666] hover:text-[#C62828] flex items-center justify-center cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                          <img
                            src={imgUrl}
                            alt={product.name}
                            className="max-h-36 object-contain"
                            onError={(e) => {
                              (e.currentTarget as HTMLImageElement).src = FALLBACK_PRODUCT_IMAGE;
                            }}
                          />
                        </div>

                        <p className="text-[11px] font-bold uppercase tracking-widest text-[#858585]">
                          {product.brand}
                        </p>
                        <Link
                          to={`/products/${product.slug}`}
                          className="font-heading font-extrabold text-base text-[#252525] hover:text-[#B5122A] transition-colors line-clamp-2 block mt-0.5"
                        >
                          {product.name}
                        </Link>

                        <div className="mt-2 flex items-baseline gap-2">
                          <span className="font-heading font-black text-lg text-[#B5122A] tabular-nums">
                            ₹{product.price.toLocaleString('en-IN')}
                          </span>
                          {product.originalPrice && (
                            <span className="text-xs text-[#858585] line-through tabular-nums">
                              ₹{product.originalPrice.toLocaleString('en-IN')}
                            </span>
                          )}
                        </div>

                        <div className="mt-2 flex items-center justify-between text-xs">
                          <span className="inline-flex items-center gap-1 font-semibold text-[#555555]">
                            <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                            {product.rating.toFixed(1)}
                          </span>
                          <span
                            className={`font-bold ${
                              available ? 'text-emerald-700' : 'text-[#C62828]'
                            }`}
                          >
                            {available ? `In Stock (${product.stockCount})` : 'Out of Stock'}
                          </span>
                        </div>

                        <button
                          type="button"
                          disabled={!available}
                          onClick={() => {
                            if (addItem(product)) {
                              toast.success(`${product.name} added to bag`);
                            }
                          }}
                          className={`mt-3 w-full py-2.5 rounded-[8px] text-xs font-bold flex items-center justify-center gap-1.5 transition-colors ${
                            available
                              ? 'bg-[#252525] hover:bg-[#B5122A] text-white cursor-pointer'
                              : 'bg-[#F1F1F1] text-[#858585] cursor-not-allowed'
                          }`}
                        >
                          <ShoppingBag className="w-3.5 h-3.5" />
                          {available ? 'Add to Cart' : 'Out of Stock'}
                        </button>
                      </th>
                    );
                  })}
                </tr>
              </thead>

              <tbody className="divide-y divide-[#EEEEEE]">
                {displayedSpecKeys.map((key) => {
                  const differs = differingSpecKeys.includes(key) && comparedProducts.length > 1;
                  return (
                    <tr key={key} className={differs ? 'bg-[#FFF5F6]' : 'bg-white'}>
                      <td className="p-4 text-xs font-bold text-[#252525] align-top">
                        <div className="flex flex-col gap-1">
                          <span>{key}</span>
                          {differs && (
                            <span className="inline-block w-fit text-[9px] font-extrabold uppercase tracking-wider px-1.5 py-0.5 rounded bg-[#B5122A]/10 text-[#B5122A]">
                              Differs
                            </span>
                          )}
                        </div>
                      </td>
                      {comparedProducts.map((product) => (
                        <td
                          key={`${product.id}-${key}`}
                          className={`p-4 text-xs sm:text-sm align-top ${
                            differs ? 'font-bold text-[#252525]' : 'text-[#555555]'
                          }`}
                        >
                          {product.specifications?.[key] || '—'}
                        </td>
                      ))}
                    </tr>
                  );
                })}
                {displayedSpecKeys.length === 0 && (
                  <tr>
                    <td
                      colSpan={comparedProducts.length + 1}
                      className="p-8 text-center text-sm text-[#666666]"
                    >
                      All specifications match across the selected devices.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
