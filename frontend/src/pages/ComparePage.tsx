import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  Award,
  BatteryCharging,
  Camera,
  Check,
  Cpu,
  GitCompare,
  Plus,
  Search,
  Share2,
  ShoppingBag,
  Sparkles,
  Star,
  Trash2,
  TrendingUp,
  X,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { Product } from '@/types';
import { CompareMlInsights, useProductStore } from '@/store/productStore';
import { useCompareStore } from '@/store/compareStore';
import { useCartStore } from '@/store/cartStore';
import { useAuthStore } from '@/store/authStore';
import { FALLBACK_PRODUCT_IMAGE } from '@/data/productImages';

export default function ComparePage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { slugs: storeSlugs, addSlug, removeSlug, clearCompare } = useCompareStore();
  const compareProductsApi = useProductStore((state) => state.compareProducts);
  const fetchProducts = useProductStore((state) => state.fetchProducts);
  const addItem = useCartStore((state) => state.addItem);
  const authUser = useAuthStore((state) => state.user);
  const setPendingAction = useAuthStore((state) => state.setPendingAction);

  const [comparedProducts, setComparedProducts] = useState<Product[]>([]);
  const [specKeys, setSpecKeys] = useState<string[]>([]);
  const [differingSpecKeys, setDifferingSpecKeys] = useState<string[]>([]);
  const [mlInsights, setMlInsights] = useState<CompareMlInsights | null>(null);
  const [showOnlyDifferences, setShowOnlyDifferences] = useState(false);
  const [loading, setLoading] = useState(false);
  const [pickerQuery, setPickerQuery] = useState('');
  const [pickerResults, setPickerResults] = useState<Product[]>([]);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerLoading, setPickerLoading] = useState(false);
  const [copied, setCopied] = useState(false);
  const pickerRef = useRef<HTMLDivElement>(null);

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
    const handleOutside = (event: MouseEvent) => {
      if (pickerRef.current && !pickerRef.current.contains(event.target as Node)) {
        setPickerOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  useEffect(() => {
    let cancelled = false;
    setPickerLoading(true);
    const timer = window.setTimeout(async () => {
      try {
        const res = await fetchProducts(
          {
            search: pickerQuery.trim() || undefined,
            limit: 12,
          },
          { replaceStore: false }
        );
        if (!cancelled) {
          setPickerResults(res.products);
        }
      } catch {
        if (!cancelled) setPickerResults([]);
      } finally {
        if (!cancelled) setPickerLoading(false);
      }
    }, 160);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [pickerQuery, fetchProducts]);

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
        setMlInsights(null);
        return;
      }
      setLoading(true);
      try {
        const res = await compareProductsApi({ slugs: slugsForRequest });
        if (!active) return;
        setComparedProducts(res.products);
        setSpecKeys(res.specKeys);
        setDifferingSpecKeys(res.differingSpecKeys);
        setMlInsights(res.mlInsights || null);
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

  const handleSelectDevice = (slug: string, name?: string) => {
    const normalized = slug.toLowerCase();
    if (activeSlugs.includes(normalized)) {
      toast('Device is already in comparison');
      return;
    }
    if (activeSlugs.length >= 4) {
      toast.error('Maximum 4 devices can be compared side by side');
      return;
    }
    addSlug(normalized, name);
    updateSlugs([...activeSlugs, normalized]);
    setPickerQuery('');
    setPickerOpen(false);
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

  const availableOptions = pickerResults.filter(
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

        {/* Live searchable device picker (scales to 500+ products) */}
        {activeSlugs.length < 4 && (
          <div ref={pickerRef} className="mt-6 relative">
            <div className="bg-[#F8F8F8] border border-[#E9E9E9] rounded-[12px] p-3 sm:p-4 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-[#858585] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={pickerQuery}
                  onFocus={() => setPickerOpen(true)}
                  onChange={(e) => {
                    setPickerQuery(e.target.value);
                    setPickerOpen(true);
                  }}
                  placeholder="Search across all devices by model, brand, or budget (e.g. iphone 15, camera under 50k)..."
                  className="w-full bg-white border border-[#E5E5E5] rounded-[8px] pl-10 pr-4 py-2.5 text-sm font-medium text-[#252525] focus:outline-none focus:border-[#B5122A]"
                />
              </div>
              {availableOptions[0] && (
                <button
                  type="button"
                  onClick={() => handleSelectDevice(availableOptions[0].slug, availableOptions[0].name)}
                  className="px-5 py-2.5 rounded-[8px] bg-[#252525] hover:bg-[#B5122A] text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer shrink-0"
                >
                  <Plus className="w-4 h-4" /> Add Top Match
                </button>
              )}
            </div>

            {pickerOpen && (
              <div className="absolute left-0 right-0 top-full mt-1.5 z-30 bg-white border border-[#E5E5E5] rounded-[12px] shadow-xl max-h-80 overflow-y-auto divide-y divide-[#F3F3F3]">
                {pickerLoading ? (
                  <div className="p-4 text-xs text-[#777777] font-medium">Searching catalog...</div>
                ) : availableOptions.length === 0 ? (
                  <div className="p-4 text-xs text-[#777777] font-medium">
                    No matching devices found. Try searching by brand or price range.
                  </div>
                ) : (
                  availableOptions.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleSelectDevice(item.slug, item.name)}
                      className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-[#FFF5F6] transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <img
                          src={item.images?.[0]?.url || FALLBACK_PRODUCT_IMAGE}
                          alt={item.name}
                          className="w-10 h-10 object-contain rounded-[6px] bg-[#F7F7F7] p-1 shrink-0"
                        />
                        <div className="min-w-0">
                          <p className="text-[10px] font-bold uppercase tracking-wider text-[#858585]">
                            {item.brand}
                          </p>
                          <p className="text-sm font-bold text-[#252525] truncate">{item.name}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <span className="text-sm font-extrabold text-[#B5122A] tabular-nums">
                          ₹{item.price.toLocaleString('en-IN')}
                        </span>
                        <span className="inline-flex items-center gap-1 text-xs font-bold px-2.5 py-1 rounded-[6px] bg-[#252525] text-white">
                          <Plus className="w-3.5 h-3.5" /> Compare
                        </span>
                      </div>
                    </button>
                  ))
                )}
              </div>
            )}
          </div>
        )}

        {/* ML Smart Comparison Verdict Card */}
        {!loading && comparedProducts.length >= 2 && mlInsights && mlInsights.summary && (
          <div className="mt-6 rounded-[14px] border border-[#F1D5D9] bg-gradient-to-br from-[#FFF9FA] to-white p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.16em] text-[#B5122A]">
                <Sparkles className="w-3.5 h-3.5" />
                {mlInsights.engine === 'ml-service' ? 'Smart ML Verdict' : 'Smart Hardware Verdict'}
              </span>
              <span className="text-[11px] font-semibold text-[#777777]">
                Based on live specs, optics, battery & pricing
              </span>
            </div>
            <p className="text-sm sm:text-base font-bold text-[#252525] leading-relaxed">
              {mlInsights.summary}
            </p>

            <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
              {mlInsights.winners.overall && (
                <div className="rounded-[10px] border border-[#ECECEC] bg-white p-3">
                  <p className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-[#B5122A]">
                    <Award className="w-3 h-3" /> Overall Pick
                  </p>
                  <p className="text-xs font-extrabold text-[#252525] mt-1 truncate">
                    {mlInsights.winners.overall.name}
                  </p>
                  <p className="text-[11px] text-[#666666] mt-0.5 truncate">
                    {mlInsights.winners.overall.detail}
                  </p>
                </div>
              )}
              {mlInsights.winners.value && (
                <div className="rounded-[10px] border border-[#ECECEC] bg-white p-3">
                  <p className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-emerald-700">
                    <TrendingUp className="w-3 h-3" /> Best Value
                  </p>
                  <p className="text-xs font-extrabold text-[#252525] mt-1 truncate">
                    {mlInsights.winners.value.name}
                  </p>
                  <p className="text-[11px] text-[#666666] mt-0.5 truncate">
                    {mlInsights.winners.value.detail}
                  </p>
                </div>
              )}
              {mlInsights.winners.camera && (
                <div className="rounded-[10px] border border-[#ECECEC] bg-white p-3">
                  <p className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-[#252525]">
                    <Camera className="w-3 h-3" /> Best Camera
                  </p>
                  <p className="text-xs font-extrabold text-[#252525] mt-1 truncate">
                    {mlInsights.winners.camera.name}
                  </p>
                  <p className="text-[11px] text-[#666666] mt-0.5 truncate">
                    {mlInsights.winners.camera.detail}
                  </p>
                </div>
              )}
              {mlInsights.winners.battery && (
                <div className="rounded-[10px] border border-[#ECECEC] bg-white p-3">
                  <p className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-[#252525]">
                    <BatteryCharging className="w-3 h-3" /> Best Battery
                  </p>
                  <p className="text-xs font-extrabold text-[#252525] mt-1 truncate">
                    {mlInsights.winners.battery.name}
                  </p>
                  <p className="text-[11px] text-[#666666] mt-0.5 truncate">
                    {mlInsights.winners.battery.detail}
                  </p>
                </div>
              )}
              {mlInsights.winners.performance && (
                <div className="rounded-[10px] border border-[#ECECEC] bg-white p-3">
                  <p className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-[#252525]">
                    <Cpu className="w-3 h-3" /> Top Speed
                  </p>
                  <p className="text-xs font-extrabold text-[#252525] mt-1 truncate">
                    {mlInsights.winners.performance.name}
                  </p>
                  <p className="text-[11px] text-[#666666] mt-0.5 truncate">
                    {mlInsights.winners.performance.detail}
                  </p>
                </div>
              )}
            </div>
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
                        {mlInsights?.verdicts.find((v) => v.slug === product.slug)?.badge && (
                          <span className="inline-flex items-center gap-1 mt-1 px-2 py-0.5 rounded-[5px] bg-[#FFF2F4] border border-[#F3CBD1] text-[10px] font-extrabold text-[#B5122A]">
                            <Sparkles className="w-2.5 h-2.5" />
                            {mlInsights.verdicts.find((v) => v.slug === product.slug)?.badge}
                          </span>
                        )}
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
                            if (!authUser) {
                              setPendingAction({
                                type: 'add_to_cart',
                                product,
                                quantity: 1,
                                returnTo: '/compare',
                              });
                              toast.error('Please sign in to add items to your cart');
                              navigate('/login', { state: { from: '/compare' } });
                              return;
                            }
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

        {/* ML Similar Alternatives across full catalog */}
        {!loading &&
          comparedProducts.length > 0 &&
          mlInsights &&
          mlInsights.similarAlternatives.length > 0 && (
            <section className="mt-10 pt-8 border-t border-[#E9E9E9]">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#B5122A]">
                    Comparable Alternatives
                  </span>
                  <h2 className="font-heading text-xl font-black text-[#252525]">
                    Similar Devices Worth Considering
                  </h2>
                </div>
                <span className="text-xs text-[#666666]">
                  Matched by specs, category & price similarity
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {mlInsights.similarAlternatives.map((alt) => (
                  <div
                    key={alt.slug}
                    className="rounded-[12px] border border-[#EAEAEA] bg-white p-4 flex flex-col justify-between gap-3 hover:border-[#B5122A]/40 transition-colors"
                  >
                    <div className="flex items-start gap-3">
                      <img
                        src={alt.image || FALLBACK_PRODUCT_IMAGE}
                        alt={alt.name}
                        className="w-14 h-14 object-contain rounded-[8px] bg-[#F7F7F7] p-1.5 shrink-0"
                        onError={(e) => {
                          (e.currentTarget as HTMLImageElement).src = FALLBACK_PRODUCT_IMAGE;
                        }}
                      />
                      <div className="min-w-0">
                        <span className="inline-block text-[10px] font-bold text-[#B5122A] bg-[#FFF2F4] px-2 py-0.5 rounded-full">
                          {alt.similarityScore}% Similar
                        </span>
                        <p className="text-[10px] font-bold uppercase tracking-wider text-[#858585] mt-1">
                          {alt.brand}
                        </p>
                        <Link
                          to={`/products/${alt.slug}`}
                          className="text-sm font-extrabold text-[#252525] hover:text-[#B5122A] line-clamp-2 block"
                        >
                          {alt.name}
                        </Link>
                        <p className="text-sm font-black text-[#252525] mt-1 tabular-nums">
                          ₹{Number(alt.price || 0).toLocaleString('en-IN')}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 pt-1">
                      {activeSlugs.length < 4 ? (
                        <button
                          type="button"
                          onClick={() => handleSelectDevice(alt.slug, alt.name)}
                          className="flex-1 py-2 px-3 rounded-[8px] bg-[#252525] hover:bg-[#B5122A] text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" /> Add to Compare
                        </button>
                      ) : (
                        <Link
                          to={`/products/${alt.slug}`}
                          className="flex-1 py-2 px-3 rounded-[8px] border border-[#E5E5E5] hover:border-[#B5122A] text-xs font-bold text-[#252525] text-center"
                        >
                          View Device
                        </Link>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
      </div>
    </div>
  );
}
