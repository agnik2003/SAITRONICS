import { memo, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ShoppingBag, Heart, Star, GitCompare } from 'lucide-react';
import toast from 'react-hot-toast';
import { Product } from '@/types';
import { useAuthStore } from '@/store/authStore';
import { useCartStore } from '@/store/cartStore';
import { useWishlistStore } from '@/store/wishlistStore';
import { useCompareStore } from '@/store/compareStore';
import { FALLBACK_PRODUCT_IMAGE } from '@/data/productImages';
import Badge from './Badge';
import { Skeleton } from './Loading';

interface ProductCardProps {
  product: Product;
  theme?: 'dark' | 'light';
}

function getQuietSpecLine(product: Product): string {
  if (product.shortDescription) {
    return product.shortDescription;
  }
  const specs = product.specifications || {};
  const parts = Object.values(specs).filter(Boolean).slice(0, 2);
  return parts.join(' • ');
}

function ProductCard({ product, theme = 'light' }: ProductCardProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const [imgError, setImgError] = useState(false);
  const [altImgError, setAltImgError] = useState(false);
  const [imgLoaded, setImgLoaded] = useState(false);
  const [wishlistBusy, setWishlistBusy] = useState(false);
  const authUser = useAuthStore((state) => state.user);
  const setPendingAction = useAuthStore((state) => state.setPendingAction);
  const addItem = useCartStore((state) => state.addItem);
  const toggleWishlist = useWishlistStore((state) => state.toggle);
  const wishlisted = useWishlistStore((state) => state.items.some((i) => i.id === product.id));
  const toggleCompare = useCompareStore((state) => state.toggleProduct);
  const compared = useCompareStore((state) => state.slugs.includes(product.slug.toLowerCase()));

  const isDark = theme === 'dark';

  const rawImgUrl = product.images?.[0]?.url;
  const displayImg = (!rawImgUrl || imgError) ? FALLBACK_PRODUCT_IMAGE : rawImgUrl;
  const secondImgUrl =
    !altImgError && product.images?.[1]?.url && product.images[1].url !== rawImgUrl
      ? product.images[1].url
      : undefined;

  const isAvailable = product.inStock && product.stockCount > 0;

  const discount = product.originalPrice
    ? Math.round(((product.originalPrice - product.price) / product.originalPrice) * 100)
    : null;

  const specLine = getQuietSpecLine(product);
  const returnPath = `${location.pathname}${location.search}`;

  const handleAddToCart = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isAvailable) {
      toast.error('Item is currently out of stock');
      return;
    }
    if (!authUser) {
      setPendingAction({
        type: 'add_to_cart',
        product,
        returnTo: returnPath,
      });
      toast('Please sign in with your email OTP to add items to your bag');
      navigate(`/login?redirect=${encodeURIComponent(returnPath)}`);
      return;
    }
    const success = addItem(product);
    if (success) {
      toast.success(`${product.name} added to bag`);
    }
  };

  const handleWishlist = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!authUser) {
      setPendingAction({
        type: 'toggle_wishlist',
        product,
        returnTo: returnPath,
      });
      toast('Please sign in with your email OTP to save items to your wishlist');
      navigate(`/login?redirect=${encodeURIComponent(returnPath)}`);
      return;
    }
    if (wishlistBusy) return;
    setWishlistBusy(true);
    void toggleWishlist(product)
      .then(() => {
        toast(wishlisted ? 'Removed from Wishlist' : 'Saved to Wishlist');
      })
      .catch(() => {
        toast.error('Unable to update wishlist');
      })
      .finally(() => {
        setWishlistBusy(false);
      });
  };

  const handleCompare = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    toggleCompare(product);
  };

  return (
    <div className="group h-full flex flex-col">
      <Link to={`/products/${product.slug}`} className="flex-1 flex flex-col">
        {/* Studio Frame with Hover Secondary Angle Reveal */}
        <div
          className={`relative aspect-square w-full overflow-hidden rounded-[16px] transition-colors duration-300 flex items-center justify-center p-6 ${
            isDark
              ? 'bg-[#1D1D21] group-hover:bg-[#232328] border border-white/10'
              : 'bg-[#F6F6F7] group-hover:bg-[#F0F0F2]'
          }`}
        >
          <div className="absolute top-3.5 left-3.5 right-3.5 z-10 flex items-center justify-between pointer-events-none">
            <div className="flex items-center gap-1.5">
              {discount && discount > 0 ? (
                <span className="bg-[#B5122A] text-white text-[10px] font-bold px-2.5 py-1 rounded-[6px] tracking-wide">
                  -{discount}%
                </span>
              ) : (
                product.badge && <Badge type={product.badge} />
              )}
            </div>

            <div className="flex items-center gap-1.5 pointer-events-auto">
              <button
                type="button"
                onClick={handleCompare}
                className={`w-8 h-8 rounded-full flex items-center justify-center transition-all cursor-pointer ${
                  compared
                    ? 'bg-[#B5122A] text-white shadow-sm'
                    : isDark
                    ? 'bg-white/10 text-white/75 opacity-80 group-hover:opacity-100 hover:bg-white hover:text-[#B5122A]'
                    : 'bg-white/90 text-[#666666] opacity-80 group-hover:opacity-100 hover:text-[#B5122A]'
                }`}
                aria-label="Compare"
                title={compared ? 'Remove from comparison' : 'Compare device'}
              >
                <GitCompare className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={handleWishlist}
                className={`w-8 h-8 rounded-full flex items-center justify-center transition-all cursor-pointer ${
                  wishlisted
                    ? 'bg-[#FFF1F2] text-[#B5122A]'
                    : isDark
                    ? 'bg-white/10 text-white/75 opacity-80 group-hover:opacity-100 hover:bg-white hover:text-[#B5122A]'
                    : 'bg-white/90 text-[#666666] opacity-80 group-hover:opacity-100 hover:text-[#B5122A]'
                }`}
                aria-label="Wishlist"
              >
                <Heart className={`w-4 h-4 ${wishlisted ? 'fill-[#B5122A] text-[#B5122A]' : ''}`} />
              </button>
            </div>
          </div>

          {!imgLoaded && (
            <Skeleton className="absolute inset-4 rounded-[10px]" />
          )}

          <img
            src={displayImg}
            alt={product.name}
            loading="lazy"
            decoding="async"
            className={`absolute inset-0 w-full h-full object-contain p-6 transition-all duration-500 ${
              secondImgUrl
                ? 'group-hover:opacity-0 group-hover:scale-95'
                : 'group-hover:scale-105'
            } ${imgLoaded ? 'opacity-100' : 'opacity-0'}`}
            onLoad={() => setImgLoaded(true)}
            onError={() => {
              setImgError(true);
              setImgLoaded(true);
            }}
          />

          {secondImgUrl && (
            <img
              src={secondImgUrl}
              alt={`${product.name} alternate view`}
              loading="lazy"
              decoding="async"
              className="absolute inset-0 w-full h-full object-contain p-6 opacity-0 scale-95 transition-all duration-500 group-hover:opacity-100 group-hover:scale-105 pointer-events-none"
              onError={() => setAltImgError(true)}
            />
          )}

          {!isAvailable && (
            <div className="absolute inset-0 bg-white/80 backdrop-blur-[1px] flex items-center justify-center z-10 pointer-events-none">
              <span className="px-3 py-1 bg-white border border-[#E9E9E9] text-[#C62828] text-xs font-bold uppercase tracking-wider rounded-[6px]">
                Out of Stock
              </span>
            </div>
          )}
        </div>

        {/* Minimal Editorial Typography */}
        <div className="pt-4 pb-3 flex-1 flex flex-col justify-between gap-2">
          <div>
            <div className="flex items-center justify-between text-[11px] font-bold mb-1">
              <span
                className={`uppercase tracking-[0.14em] ${
                  isDark ? 'text-neutral-400' : 'text-[#858585]'
                }`}
              >
                {product.brand}
              </span>
              <span
                className={`flex items-center gap-1 tabular-nums ${
                  isDark ? 'text-neutral-300' : 'text-[#666666]'
                }`}
              >
                <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                {product.rating.toFixed(1)}
              </span>
            </div>

            <h3
              className={`font-heading font-extrabold text-base sm:text-[17px] transition-colors leading-snug line-clamp-1 ${
                isDark
                  ? 'text-white group-hover:text-[#FF5A70]'
                  : 'text-[#252525] group-hover:text-[#B5122A]'
              }`}
            >
              {product.name}
            </h3>

            {specLine && (
              <p
                className={`text-[11px] line-clamp-1 mt-0.5 ${
                  isDark ? 'text-neutral-400' : 'text-[#777777]'
                }`}
              >
                {specLine}
              </p>
            )}
          </div>

          <div className="flex items-baseline gap-2.5 pt-1">
            <span
              className={`font-heading font-black text-lg sm:text-xl tabular-nums tracking-tight ${
                isDark
                  ? discount
                    ? 'text-[#FF5A70]'
                    : 'text-white'
                  : discount
                  ? 'text-[#B5122A]'
                  : 'text-[#252525]'
              }`}
            >
              ₹{product.price.toLocaleString('en-IN')}
            </span>
            {product.originalPrice && (
              <span
                className={`text-xs sm:text-sm line-through tabular-nums ${
                  isDark ? 'text-neutral-500' : 'text-[#858585]'
                }`}
              >
                ₹{product.originalPrice.toLocaleString('en-IN')}
              </span>
            )}
          </div>
        </div>
      </Link>

      {/* Clean Minimal Action Button */}
      <button
        type="button"
        onClick={handleAddToCart}
        disabled={!isAvailable}
        className={`w-full py-2.5 px-4 text-xs font-bold rounded-[8px] flex items-center justify-center gap-2 transition-all active:scale-[0.98] ${
          isAvailable
            ? isDark
              ? 'bg-white/10 hover:bg-[#B5122A] text-white border border-white/15 hover:border-[#B5122A] cursor-pointer'
              : 'bg-[#252525] hover:bg-[#B5122A] text-white cursor-pointer'
            : isDark
            ? 'bg-white/5 text-neutral-500 cursor-not-allowed'
            : 'bg-[#F1F1F1] text-[#858585] cursor-not-allowed'
        }`}
      >
        <ShoppingBag className="w-3.5 h-3.5" />
        {isAvailable ? 'Add to Cart' : 'Out of Stock'}
      </button>
    </div>
  );
}

export default memo(ProductCard);
