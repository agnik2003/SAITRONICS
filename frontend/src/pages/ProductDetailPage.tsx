import { useState, useEffect, useMemo, useRef } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ShoppingBag, Heart, Share2, ShieldCheck,
  ChevronDown, ChevronUp, Check, Star, Store, Award, GitCompare, MessageSquare
} from 'lucide-react';
import toast from 'react-hot-toast';
import { Product } from '@/types';
import { useCartStore } from '@/store/cartStore';
import { useWishlistStore } from '@/store/wishlistStore';
import { useProductStore } from '@/store/productStore';
import { useCompareStore } from '@/store/compareStore';
import { useReviewStore } from '@/store/reviewStore';
import { useAuthStore } from '@/store/authStore';
import { subscribeRealtimeInvalidation } from '@/store/syncEngine';
import ProductGallery from '@/components/ui/ProductGallery';
import ColorSwatch from '@/components/ui/ColorSwatch';
import Badge from '@/components/ui/Badge';
import ProductCard from '@/components/ui/ProductCard';
import { ProductDetailSkeleton } from '@/components/ui/Loading';
import NotFoundPage from '@/pages/NotFoundPage';
import ProductInquiryModal from '@/components/inquiry/ProductInquiryModal';
import { InquiryType } from '@/store/inquiryStore';

interface Props {
  product: Product;
  related: Product[];
}

export default function ProductDetailPage() {
  const { slug = '' } = useParams<{ slug: string }>();
  const products = useProductStore((state) => state.products);
  const fetchProductBySlug = useProductStore((state) => state.fetchProductBySlug);

  const cachedProduct = useMemo(
    () => products.find((p) => p.slug === slug),
    [products, slug]
  );
  const cachedProductRef = useRef(cachedProduct);
  cachedProductRef.current = cachedProduct;

  const [fetchedData, setFetchedData] = useState<{
    product: Product;
    related: Product[];
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    let active = true;
    const load = (showLoader: boolean) => {
      if (showLoader) {
        setLoading(true);
        setNotFound(false);
      }

      fetchProductBySlug(slug)
        .then((res) => {
          if (!active) return;
          setFetchedData(res);
        })
        .catch(() => {
          if (!active) return;
          if (!cachedProductRef.current) {
            setNotFound(true);
          }
        })
        .finally(() => {
          if (active && showLoader) setLoading(false);
        });
    };

    load(true);
    const unsub = subscribeRealtimeInvalidation((event) => {
      if (event.domain === 'products' || event.domain === 'reviews') {
        load(false);
      }
    });

    return () => {
      active = false;
      unsub();
    };
  }, [slug, fetchProductBySlug]);

  const product = fetchedData?.product || cachedProduct;

  const related = useMemo(() => {
    if (fetchedData?.related && fetchedData.related.length > 0) {
      return fetchedData.related;
    }
    if (!product) return [];
    return products
      .filter(
        (p) =>
          p.status !== 'draft' &&
          p.status !== 'archived' &&
          (p.category === product.category || p.brand === product.brand) &&
          p.id !== product.id
      )
      .slice(0, 4);
  }, [fetchedData, products, product]);

  useEffect(() => {
    if (product) {
      document.title = product.metaTitle || `${product.name} | Saitronics Premium Electronics`;
    }
  }, [product]);

  if (loading && !product) {
    return <ProductDetailSkeleton />;
  }

  if (notFound || !product) {
    return <NotFoundPage />;
  }

  return <ProductDetailView key={product.id} product={product} related={related} />;
}

function ProductDetailView({ product, related }: Props) {
  const navigate = useNavigate();

  const variantOptions = useMemo(() => {
    if (product.variants && product.variants.length > 0) {
      return product.variants.map((v) => v.storage || v.name);
    }
    return product.storageVariants || [];
  }, [product.variants, product.storageVariants]);

  const [selectedColor, setSelectedColor] = useState(product.colorVariants?.[0]?.name ?? '');
  const [selectedStorage, setSelectedStorage] = useState(variantOptions[0] ?? '');
  const [quantity, setQuantity] = useState(1);
  const [activeTab, setActiveTab] = useState<'features' | 'specs' | 'warranty' | 'reviews'>('features');
  const [specsExpanded, setSpecsExpanded] = useState(false);

  const authUser = useAuthStore((state) => state.user);
  const setPendingAction = useAuthStore((state) => state.setPendingAction);
  const [reviewName, setReviewName] = useState(authUser?.name || '');
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewTitle, setReviewTitle] = useState('');
  const [reviewComment, setReviewComment] = useState('');
  const [isSubmittingReview, setIsSubmittingReview] = useState(false);
  const [inquiryModalType, setInquiryModalType] = useState<InquiryType | null>(null);

  const addItem = useCartStore((state) => state.addItem);
  const { toggle, isWishlisted } = useWishlistStore();
  const wishlisted = isWishlisted(product.id);
  const toggleCompare = useCompareStore((state) => state.toggleProduct);
  const compared = useCompareStore((state) => state.slugs.includes(product.slug.toLowerCase()));

  const fetchProductReviews = useReviewStore((state) => state.fetchProductReviews);
  const submitProductReview = useReviewStore((state) => state.submitProductReview);
  const productReviewsBySlug = useReviewStore((state) => state.productReviewsBySlug);
  const ratingSummaryBySlug = useReviewStore((state) => state.ratingSummaryBySlug);

  useEffect(() => {
    void fetchProductReviews(product.slug).catch(() => {});
  }, [product.slug, fetchProductReviews]);

  const reviews = useMemo(
    () => productReviewsBySlug[product.slug] || [],
    [productReviewsBySlug, product.slug]
  );

  const ratingSummary = useMemo(() => {
    const summary = ratingSummaryBySlug[product.slug];
    if (summary) return summary;
    return { average: product.rating || 0, count: product.reviewCount || 0 };
  }, [ratingSummaryBySlug, product.slug, product.rating, product.reviewCount]);

  const activeVariant = useMemo(() => {
    if (!product.variants || product.variants.length === 0) return undefined;
    return (
      product.variants.find(
        (v) =>
          (v.storage === selectedStorage || v.name === selectedStorage) &&
          (!v.colorName || !selectedColor || v.colorName === selectedColor)
      ) ||
      product.variants.find((v) => v.storage === selectedStorage || v.name === selectedStorage) ||
      product.variants[0]
    );
  }, [product.variants, selectedStorage, selectedColor]);

  const storageIndex = variantOptions.indexOf(selectedStorage);
  const activePrice = activeVariant
    ? activeVariant.price
    : product.price + (storageIndex > 0 ? storageIndex * 10000 : 0);
  const activeOriginalPrice = activeVariant?.originalPrice
    ? activeVariant.originalPrice
    : product.originalPrice
    ? product.originalPrice + (storageIndex > 0 ? storageIndex * 12000 : 0)
    : undefined;

  const currentTotalStock = activeVariant ? activeVariant.stockCount : product.stockCount;
  const isOutOfStock = !product.inStock || currentTotalStock <= 0;
  const threshold = product.lowStockThreshold || 5;
  const isLowStock = !isOutOfStock && currentTotalStock <= threshold;

  const discount = activeOriginalPrice && activeOriginalPrice > activePrice
    ? Math.round(((activeOriginalPrice - activePrice) / activeOriginalPrice) * 100)
    : null;

  useEffect(() => {
    if (isOutOfStock) {
      if (quantity !== 1) setQuantity(1);
    } else if (currentTotalStock > 0 && quantity > currentTotalStock) {
      setQuantity(currentTotalStock);
    }
  }, [currentTotalStock, isOutOfStock, quantity]);

  const handleAddToCart = () => {
    if (isOutOfStock) {
      toast.error('This device is currently out of stock');
      return;
    }

    const pricedProduct = { ...product, price: activePrice, originalPrice: activeOriginalPrice };
    if (!authUser) {
      setPendingAction({
        type: 'add_to_cart',
        product: pricedProduct,
        selectedColor: selectedColor || undefined,
        selectedStorage: selectedStorage || undefined,
        maxStock: currentTotalStock,
        quantity,
        variantId: activeVariant?.id,
        returnTo: `/products/${product.slug}`,
      });
      toast('Please sign in with your email OTP to add items to your bag');
      navigate(`/login?redirect=${encodeURIComponent(`/products/${product.slug}`)}`);
      return;
    }

    const success = addItem(
      pricedProduct,
      selectedColor || undefined,
      selectedStorage || undefined,
      currentTotalStock,
      quantity,
      activeVariant?.id
    );

    if (success) {
      toast.success(`${quantity}× ${product.name} (${selectedStorage || 'Standard'}) added to bag`);
    }
  };

  const handleBuyNow = () => {
    if (isOutOfStock) {
      toast.error('This device is currently out of stock');
      return;
    }

    const pricedProduct = { ...product, price: activePrice, originalPrice: activeOriginalPrice };
    if (!authUser) {
      setPendingAction({
        type: 'add_to_cart',
        product: pricedProduct,
        selectedColor: selectedColor || undefined,
        selectedStorage: selectedStorage || undefined,
        maxStock: currentTotalStock,
        quantity,
        variantId: activeVariant?.id,
        returnTo: '/checkout',
      });
      toast('Please sign in with your email OTP to continue to checkout');
      navigate(`/login?redirect=${encodeURIComponent('/checkout')}`);
      return;
    }

    const success = addItem(
      pricedProduct,
      selectedColor || undefined,
      selectedStorage || undefined,
      currentTotalStock,
      quantity,
      activeVariant?.id
    );
    if (success) {
      navigate('/checkout');
    }
  };

  const handleWishlist = () => {
    if (!authUser) {
      setPendingAction({
        type: 'toggle_wishlist',
        product,
        returnTo: `/products/${product.slug}`,
      });
      toast('Please sign in with your email OTP to save items to your wishlist');
      navigate(`/login?redirect=${encodeURIComponent(`/products/${product.slug}`)}`);
      return;
    }
    void toggle(product)
      .then(() => {
        toast(wishlisted ? 'Removed from Wishlist' : 'Saved to Wishlist');
      })
      .catch(() => {
        toast.error('Unable to update wishlist');
      });
  };

  const handleShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: product.name,
          text: product.shortDescription,
          url: window.location.href,
        });
      } catch {
        // user dismissed
      }
    } else {
      navigator.clipboard.writeText(window.location.href);
      toast.success('Link copied to clipboard');
    }
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewName.trim() || !reviewComment.trim()) {
      toast.error('Please enter your name and comments');
      return;
    }

    setIsSubmittingReview(true);
    try {
      await submitProductReview(product.slug, {
        customerName: reviewName.trim(),
        rating: reviewRating,
        title: reviewTitle.trim() || 'Customer Review',
        comment: reviewComment.trim(),
      });
      setReviewTitle('');
      setReviewComment('');
      toast.success('Thank you! Your review has been submitted for showroom moderation.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to submit review');
    } finally {
      setIsSubmittingReview(false);
    }
  };

  const specEntries = Object.entries(product.specifications || {});

  return (
    <div className="bg-[#FFFFFF] text-[#252525] min-h-screen py-8 sm:py-10 px-4">
      <div className="container-custom">

        {/* Breadcrumb Navigation */}
        <nav className="flex items-center gap-2 text-xs text-[#666666] mb-8 pb-3 border-b border-[#E9E9E9]">
          <Link to="/" className="hover:text-[#B5122A] transition-colors">Home</Link>
          <span>/</span>
          <Link to="/products" className="hover:text-[#B5122A] transition-colors">Products</Link>
          <span>/</span>
          <Link to={`/category/${product.category}`} className="hover:text-[#B5122A] transition-colors capitalize">
            {product.category}
          </Link>
          <span>/</span>
          <span className="text-[#B5122A] font-semibold truncate">{product.name}</span>
        </nav>

        {/* Product Hero Section */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12">

          {/* LEFT: Gallery */}
          <div className="lg:col-span-7 min-w-0">
            <ProductGallery
              images={product.images}
              colorVariants={product.colorVariants}
              selectedColor={selectedColor}
              productName={product.name}
            />
          </div>

          {/* RIGHT: Details & Purchase Controls */}
          <div className="lg:col-span-5 space-y-6 min-w-0">
            <div>
              <div className="flex items-center gap-2.5 mb-2">
                <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#B5122A]">
                  {product.brand}
                </span>
                {product.badge && <Badge type={product.badge} />}
              </div>

              <h1 className="font-heading text-2xl sm:text-3xl font-extrabold text-[#252525] tracking-tight leading-snug">
                {product.name}
              </h1>

              {/* Star Rating */}
              <div className="flex items-center gap-3 mt-2 text-xs text-[#666666]">
                <div className="flex items-center gap-1 text-amber-500">
                  <Star className="w-3.5 h-3.5 fill-current" />
                  <span className="text-xs font-bold text-[#252525] tabular-nums">{ratingSummary.average.toFixed(1)}</span>
                </div>
                <span>•</span>
                <button
                  type="button"
                  onClick={() => setActiveTab('reviews')}
                  className="hover:text-[#B5122A] hover:underline cursor-pointer"
                >
                  ({ratingSummary.count} Verified Customer Reviews)
                </button>
              </div>
            </div>

            {/* Price Card */}
            <div className="p-4 sm:p-5 rounded-[8px] bg-[#F7F7F7] border border-[#E9E9E9]">
              <div className="flex items-baseline gap-3 flex-wrap">
                <span className="font-heading text-3xl font-extrabold text-[#B5122A] tabular-nums tracking-tight">
                  ₹{activePrice.toLocaleString('en-IN')}
                </span>
                {activeOriginalPrice && (
                  <span className="text-sm text-[#858585] line-through tabular-nums">
                    ₹{activeOriginalPrice.toLocaleString('en-IN')}
                  </span>
                )}
                {discount && discount > 0 && (
                  <span className="px-2 py-0.5 rounded-[5px] bg-[#FFF1F2] border border-[#B5122A]/20 text-[#B5122A] text-xs font-bold">
                    {discount}% OFF
                  </span>
                )}
              </div>
              <p className="text-[11px] text-[#666666] mt-1">
                {product.taxNote || 'Inclusive of all taxes. Eligible for store pickup in Uttarpara.'}
              </p>
            </div>

            <p className="text-xs sm:text-sm text-[#666666] leading-relaxed font-sans">
              {product.description}
            </p>

            {/* Color Selector */}
            {product.colorVariants && product.colorVariants.length > 0 && (
              <div className="pt-1">
                <span className="text-xs font-bold uppercase tracking-wider text-[#666666] block mb-2">
                  Select Finish: <span className="text-[#252525]">{selectedColor}</span>
                </span>
                <ColorSwatch
                  variants={product.colorVariants}
                  selected={selectedColor}
                  onChange={setSelectedColor}
                />
              </div>
            )}

            {/* Storage Variants Selector */}
            {variantOptions.length > 0 && (
              <div className="pt-1">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-[#666666]">
                    Storage / Configuration:
                  </span>
                  {activeVariant?.sku && (
                    <span className="text-[11px] font-mono text-[#858585]">SKU: {activeVariant.sku}</span>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  {variantOptions.map((v) => {
                    const matched = product.variants?.find((pv) => pv.storage === v || pv.name === v);
                    const variantOut = matched ? matched.stockCount <= 0 : isOutOfStock;
                    return (
                      <button
                        key={v}
                        type="button"
                        onClick={() => setSelectedStorage(v)}
                        className={`px-3.5 py-2 rounded-[6px] text-xs font-semibold transition-all cursor-pointer border ${
                          selectedStorage === v
                            ? 'bg-[#B5122A] text-white border-[#B5122A] shadow-sm'
                            : variantOut
                            ? 'bg-[#F7F7F7] text-[#858585] line-through border-[#E9E9E9]'
                            : 'bg-white text-[#252525] hover:border-[#B5122A] border-[#E9E9E9]'
                        }`}
                      >
                        {v}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Stock Status Indicator */}
            <div className={`p-3.5 rounded-[8px] border flex items-center justify-between ${
              isOutOfStock
                ? 'bg-[#FDECEC] border-[#C62828]/20'
                : isLowStock
                ? 'bg-[#FFF6E5] border-[#B7791F]/25'
                : 'bg-[#E8F5EC] border-[#198754]/20'
            }`}>
              <div className="flex items-center gap-2">
                <span className={`w-2 h-2 rounded-full ${
                  isOutOfStock ? 'bg-[#C62828]' : isLowStock ? 'bg-[#B7791F]' : 'bg-[#198754]'
                }`} />
                <span className={`text-xs font-bold ${
                  isOutOfStock ? 'text-[#C62828]' : isLowStock ? 'text-[#B7791F]' : 'text-[#198754]'
                }`}>
                  {isOutOfStock ? 'Out of Stock' : isLowStock ? `Only ${currentTotalStock} Units Left` : `In Stock (${currentTotalStock} Units Available)`}
                </span>
              </div>
              <span className="text-[11px] text-[#666666] font-medium">Uttarpara Showroom</span>
            </div>

            {/* Quantity & CTA Actions */}
            <div className="space-y-3 pt-1">
              <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
                <div className="flex items-center border border-[#E9E9E9] rounded-[6px] bg-white shrink-0">
                  <button
                    type="button"
                    onClick={() => setQuantity(Math.max(1, quantity - 1))}
                    disabled={isOutOfStock || quantity <= 1}
                    className="px-3 sm:px-3.5 py-2.5 text-[#252525] hover:text-[#B5122A] font-bold transition-colors disabled:opacity-30 cursor-pointer"
                  >
                    -
                  </button>
                  <span className="px-2.5 sm:px-3 py-2.5 text-xs font-mono font-bold tabular-nums min-w-[2.25rem] text-center border-x border-[#EEEEEE]">
                    {isOutOfStock ? 0 : quantity}
                  </span>
                  <button
                    type="button"
                    onClick={() => setQuantity(Math.min(currentTotalStock, quantity + 1))}
                    disabled={isOutOfStock || quantity >= currentTotalStock}
                    className="px-3 sm:px-3.5 py-2.5 text-[#252525] hover:text-[#B5122A] font-bold transition-colors disabled:opacity-30 cursor-pointer"
                  >
                    +
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleAddToCart}
                  disabled={isOutOfStock}
                  className={`flex-1 min-w-[140px] py-3 px-4 sm:px-5 text-xs font-semibold uppercase tracking-wider rounded-[6px] flex items-center justify-center gap-2 transition-all ${
                    isOutOfStock
                      ? 'bg-[#F1F1F1] text-[#858585] cursor-not-allowed border border-[#E9E9E9]'
                      : 'bg-[#B5122A] hover:bg-[#8F1024] text-white shadow-sm cursor-pointer'
                  }`}
                >
                  <ShoppingBag className="w-4 h-4 shrink-0" />
                  <span>{isOutOfStock ? 'Out Of Stock' : 'Add To Cart'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => toggleCompare(product)}
                  className={`p-3 rounded-[6px] border bg-white transition-colors cursor-pointer shrink-0 ${
                    compared ? 'border-[#B5122A] text-[#B5122A] bg-[#FFF1F2]' : 'border-[#E9E9E9] text-[#666666] hover:text-[#B5122A]'
                  }`}
                  aria-label="Compare"
                  title={compared ? 'In comparison' : 'Compare device'}
                >
                  <GitCompare className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={handleWishlist}
                  className={`p-3 rounded-[6px] border bg-white transition-colors cursor-pointer shrink-0 ${
                    wishlisted ? 'border-[#B5122A]/40 text-[#B5122A] bg-[#FFF1F2]' : 'border-[#E9E9E9] text-[#666666] hover:text-[#B5122A]'
                  }`}
                  aria-label="Wishlist"
                >
                  <Heart className={`w-4 h-4 ${wishlisted ? 'fill-[#B5122A] text-[#B5122A]' : ''}`} />
                </button>

                <button
                  type="button"
                  onClick={handleShare}
                  className="p-3 rounded-[6px] border border-[#E9E9E9] bg-white text-[#666666] hover:text-[#B5122A] transition-colors cursor-pointer shrink-0"
                  aria-label="Share"
                >
                  <Share2 className="w-4 h-4" />
                </button>
              </div>

              <button
                type="button"
                onClick={handleBuyNow}
                disabled={isOutOfStock}
                className={`w-full py-3 px-5 text-xs font-semibold uppercase tracking-wider rounded-[6px] border transition-all ${
                  isOutOfStock
                    ? 'bg-[#F1F1F1] text-[#858585] border-[#E9E9E9] cursor-not-allowed'
                    : 'bg-[#252525] hover:bg-[#000000] border-[#252525] text-white cursor-pointer'
                }`}
              >
                Buy Now (Direct Checkout)
              </button>
            </div>

            {/* Showroom Guarantees */}
            <div className="pt-4 border-t border-[#E9E9E9] space-y-2.5 text-xs text-[#666666]">
              <div className="flex items-center gap-2">
                <Store className="w-4 h-4 text-[#B5122A]" />
                <span>Experience live demo in Uttarpara showroom before buying</span>
              </div>
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[#B5122A]" />
                <span>100% Brand Sealed with Official Manufacturer Warranty</span>
              </div>
              <div className="flex items-center gap-2">
                <Award className="w-4 h-4 text-[#B5122A]" />
                <span>Direct Showroom Helpline: 09831250575</span>
              </div>
            </div>

            {/* Product Inquiry Actions */}
            <div className="pt-3 grid grid-cols-1 sm:grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => setInquiryModalType('demo_request')}
                className="px-3 py-2.5 rounded-[6px] bg-[#F7F7F7] hover:bg-[#FFF1F2] border border-[#E9E9E9] hover:border-[#B5122A]/40 text-xs font-semibold text-[#252525] hover:text-[#B5122A] transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Store className="w-3.5 h-3.5 text-[#B5122A]" /> Request Demo
              </button>
              <button
                type="button"
                onClick={() => setInquiryModalType('stock_reservation')}
                className="px-3 py-2.5 rounded-[6px] bg-[#F7F7F7] hover:bg-[#FFF1F2] border border-[#E9E9E9] hover:border-[#B5122A]/40 text-xs font-semibold text-[#252525] hover:text-[#B5122A] transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <ShoppingBag className="w-3.5 h-3.5 text-[#B5122A]" /> Reserve Stock
              </button>
              <button
                type="button"
                onClick={() => setInquiryModalType('product_inquiry')}
                className="px-3 py-2.5 rounded-[6px] bg-[#F7F7F7] hover:bg-[#FFF1F2] border border-[#E9E9E9] hover:border-[#B5122A]/40 text-xs font-semibold text-[#252525] hover:text-[#B5122A] transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <MessageSquare className="w-3.5 h-3.5 text-[#B5122A]" /> Ask a Question
              </button>
            </div>

            <ProductInquiryModal
              isOpen={inquiryModalType !== null}
              defaultType={inquiryModalType || 'product_inquiry'}
              product={{
                id: product.id,
                slug: product.slug,
                name: product.name,
                price: activePrice,
              }}
              onClose={() => setInquiryModalType(null)}
            />
          </div>
        </div>

        {/* ===================== TABBED SPECIFICATIONS & REVIEWS ===================== */}
        <div className="mt-16 pt-8 border-t border-[#E9E9E9]">
          <div className="flex items-center gap-2 border-b border-[#E9E9E9] overflow-x-auto scrollbar-none pb-px">
            {[
              { id: 'features', label: 'Key Features' },
              { id: 'specs', label: `Technical Specifications (${specEntries.length})` },
              { id: 'warranty', label: 'Warranty & Authenticity' },
              { id: 'reviews', label: `Customer Reviews (${ratingSummary.count})` }
            ].map(tab => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id as typeof activeTab)}
                className={`py-3 px-5 text-xs font-semibold transition-all whitespace-nowrap cursor-pointer border-b-2 ${
                  activeTab === tab.id
                    ? 'border-[#B5122A] text-[#B5122A] bg-[#FFF1F2]/50'
                    : 'border-transparent text-[#666666] hover:text-[#252525]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="py-8">
            {activeTab === 'features' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 max-w-4xl">
                {product.features?.map((f, i) => (
                  <div key={i} className="flex items-start gap-3 p-4 rounded-[8px] bg-[#F7F7F7] border border-[#E9E9E9]">
                    <Check className="w-4 h-4 text-[#B5122A] flex-shrink-0 mt-0.5" />
                    <span className="text-xs sm:text-sm text-[#252525] leading-relaxed">{f}</span>
                  </div>
                ))}
              </div>
            )}

            {activeTab === 'specs' && (
              <div className="max-w-3xl space-y-4">
                <div className="divide-y divide-[#EEEEEE] border border-[#E9E9E9] rounded-[8px] bg-white overflow-hidden">
                  {(specsExpanded ? specEntries : specEntries.slice(0, 8)).map(([k, v]) => (
                    <div key={k} className="grid grid-cols-1 sm:grid-cols-3 p-3.5 text-xs even:bg-[#FAFAFA]">
                      <span className="font-semibold text-[#252525]">{k}</span>
                      <span className="sm:col-span-2 text-[#666666] mt-1 sm:mt-0 font-sans">{v}</span>
                    </div>
                  ))}
                </div>

                {specEntries.length > 8 && (
                  <button
                    type="button"
                    onClick={() => setSpecsExpanded(!specsExpanded)}
                    className="flex items-center gap-1.5 text-xs font-semibold text-[#B5122A] hover:underline cursor-pointer"
                  >
                    {specsExpanded ? (
                      <><ChevronUp className="w-4 h-4" /> Collapse Specifications</>
                    ) : (
                      <><ChevronDown className="w-4 h-4" /> View All {specEntries.length} Technical Specifications</>
                    )}
                  </button>
                )}
              </div>
            )}

            {activeTab === 'warranty' && (
              <div className="space-y-4 max-w-2xl text-xs sm:text-sm text-[#666666] leading-relaxed">
                <p>
                  All devices sold through Saitronics come in manufacturer factory-sealed packaging with genuine serial numbers eligible for direct brand authorization and official India warranty.
                </p>
                <div className="p-5 rounded-[8px] bg-[#F7F7F7] border border-[#E9E9E9] space-y-2 text-[#252525]">
                  <p className="font-bold">Warranty Coverage:</p>
                  <p>• 1-Year Official Manufacturer Limited Warranty on Handsets / Laptops</p>
                  <p>• 6-Month Manufacturer Limited Warranty on in-box charger & accessories</p>
                  <p>• Serviceable at authorized brand centers across India or via Saitronics store support</p>
                </div>
              </div>
            )}

            {activeTab === 'reviews' && (
              <div className="space-y-8 max-w-3xl">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-6 p-6 rounded-[8px] bg-[#F7F7F7] border border-[#E9E9E9]">
                  <div className="flex items-center gap-6">
                    <div className="text-center pr-6 border-r border-[#E9E9E9]">
                      <p className="font-heading text-4xl font-extrabold text-[#252525] tabular-nums">{ratingSummary.average.toFixed(1)}</p>
                      <p className="text-[11px] text-[#666666] mt-1">out of 5.0</p>
                    </div>
                    <div>
                      <div className="flex items-center gap-1 text-amber-500">
                        {[...Array(5)].map((_, i) => (
                          <Star key={i} className={`w-4 h-4 ${i < Math.round(ratingSummary.average) ? 'fill-current' : 'text-[#D4D4D4]'}`} />
                        ))}
                      </div>
                      <p className="text-xs text-[#666666] mt-1.5">Based on {ratingSummary.count} verified customer ratings</p>
                    </div>
                  </div>
                </div>

                {/* Reviews List */}
                <div className="space-y-4">
                  <h3 className="font-heading text-sm font-bold uppercase tracking-wider text-[#252525]">
                    Verified Customer Feedback ({reviews.length})
                  </h3>
                  {reviews.length === 0 ? (
                    <p className="text-xs text-[#666666] p-4 rounded-[8px] bg-[#F7F7F7] border border-[#E9E9E9]">
                      No reviews submitted yet for this model. Be the first to review!
                    </p>
                  ) : (
                    reviews.map(r => (
                      <div key={r.id} className="p-4 rounded-[8px] bg-white border border-[#E9E9E9] space-y-2 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-[#252525]">{r.customerName}</span>
                          <span className="text-[11px] text-[#666666] font-mono">{r.date}</span>
                        </div>
                        <div className="flex items-center gap-1 text-amber-500">
                          {[...Array(5)].map((_, i) => (
                            <Star key={i} className={`w-3.5 h-3.5 ${i < r.rating ? 'fill-current' : 'text-[#D4D4D4]'}`} />
                          ))}
                        </div>
                        <p className="text-xs font-bold text-[#252525]">{r.title}</p>
                        <p className="text-xs text-[#666666] leading-relaxed font-sans">{r.comment}</p>
                      </div>
                    ))
                  )}
                </div>

                {/* Submit Review Form */}
                <div className="p-6 rounded-[8px] bg-[#F7F7F7] border border-[#E9E9E9] space-y-4">
                  <h3 className="font-heading text-sm font-bold uppercase tracking-wider text-[#252525]">
                    Submit Customer Review
                  </h3>
                  {!authUser ? (
                    <div className="space-y-3 text-xs">
                      <p className="text-[#666666]">
                        Please sign in with your verified email OTP to submit a product review.
                      </p>
                      <Link
                        to={`/login?redirect=${encodeURIComponent(`/products/${product.slug}`)}`}
                        className="btn-primary inline-flex py-2.5 px-5 text-xs font-semibold uppercase tracking-wider"
                      >
                        Sign In to Write Review
                      </Link>
                    </div>
                  ) : (
                    <form onSubmit={handleSubmitReview} className="space-y-4 text-xs">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label className="text-[#666666] font-semibold block mb-1">Your Name *</label>
                          <input
                            type="text"
                            required
                            value={reviewName}
                            onChange={e => setReviewName(e.target.value)}
                            placeholder="e.g. Marcus Arilius"
                            className="w-full px-3 py-2.5 bg-white border border-[#E9E9E9] rounded-[6px] text-[#252525] focus:outline-none focus:border-[#B5122A]"
                          />
                        </div>
                        <div>
                          <label className="text-[#666666] font-semibold block mb-1">Star Rating</label>
                          <select
                            value={reviewRating}
                            onChange={e => setReviewRating(Number(e.target.value))}
                            className="w-full px-3 py-2.5 bg-white border border-[#E9E9E9] rounded-[6px] text-[#252525] focus:outline-none focus:border-[#B5122A]"
                          >
                            <option value={5}>5 Stars - Outstanding</option>
                            <option value={4}>4 Stars - Great Quality</option>
                            <option value={3}>3 Stars - Average</option>
                            <option value={2}>2 Stars - Needs Improvement</option>
                            <option value={1}>1 Star - Unsatisfied</option>
                          </select>
                        </div>
                      </div>

                      <div>
                        <label className="text-[#666666] font-semibold block mb-1">Review Headline</label>
                        <input
                          type="text"
                          value={reviewTitle}
                          onChange={e => setReviewTitle(e.target.value)}
                          placeholder="Summary of your experience..."
                          className="w-full px-3 py-2.5 bg-white border border-[#E9E9E9] rounded-[6px] text-[#252525] focus:outline-none focus:border-[#B5122A]"
                        />
                      </div>

                      <div>
                        <label className="text-[#666666] font-semibold block mb-1">Detailed Review *</label>
                        <textarea
                          required
                          rows={3}
                          value={reviewComment}
                          onChange={e => setReviewComment(e.target.value)}
                          placeholder="Detail the device build quality, display clarity, camera performance, etc..."
                          className="w-full px-3 py-2.5 bg-white border border-[#E9E9E9] rounded-[6px] text-[#252525] focus:outline-none focus:border-[#B5122A]"
                        />
                      </div>

                      <button
                        type="submit"
                        disabled={isSubmittingReview}
                        className="btn-primary py-2.5 px-6 text-xs font-semibold uppercase tracking-wider"
                      >
                        {isSubmittingReview ? 'Submitting...' : 'Post Review'}
                      </button>
                    </form>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* RELATED PRODUCTS */}
        {related.length > 0 && (
          <section className="mt-16 pt-12 border-t border-[#E9E9E9]">
            <div className="flex items-center justify-between mb-8">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#B5122A] block mb-1">
                  You Might Also Like
                </span>
                <h2 className="font-heading text-2xl font-bold text-[#252525]">
                  Related Flagships
                </h2>
              </div>
              <Link to="/products" className="text-xs font-semibold text-[#B5122A] hover:underline">
                Browse All Collection →
              </Link>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
              {related.map(rel => (
                <ProductCard key={rel.id} product={rel} theme="light" />
              ))}
            </div>
          </section>
        )}

      </div>
    </div>
  );
}
