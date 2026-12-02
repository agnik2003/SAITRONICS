'use client';

import Link from 'next/link';
import { Heart, ArrowLeft } from 'lucide-react';
import { useWishlistStore } from '@/store/wishlistStore';
import ProductCard from '@/components/ui/ProductCard';

export default function WishlistPage() {
  const items = useWishlistStore(state => state.items);

  return (
    <div className="bg-[#FFFFFF] text-[#252525] min-h-screen py-10 px-4">
      <div className="container-custom">

        {/* Header */}
        <div className="flex items-center gap-3 mb-8 pb-4 border-b border-[#E9E9E9]">
          <Link href="/products" className="p-2 bg-[#F7F7F7] border border-[#E9E9E9] rounded-[6px] text-[#252525] hover:text-[#B5122A] transition-colors">
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div>
            <h1 className="font-heading text-2xl sm:text-3xl font-extrabold text-[#252525] flex items-center gap-2.5">
              <Heart className="w-6 h-6 text-[#B5122A] fill-[#B5122A]" />
              Saved Wishlist
            </h1>
            <p className="text-xs text-[#666666] mt-0.5 font-sans">
              <span className="tabular-nums font-mono text-[#B5122A] font-bold">{items.length}</span> saved electronics items
            </p>
          </div>
        </div>

        {items.length === 0 ? (
          <div className="bg-[#F7F7F7] border border-[#E9E9E9] rounded-[10px] p-14 text-center max-w-md mx-auto">
            <Heart className="w-12 h-12 text-[#B5122A] mx-auto mb-4 opacity-70" />
            <h2 className="font-heading text-xl font-bold text-[#252525] mb-2">Your Wishlist is Empty</h2>
            <p className="text-xs text-[#666666] mb-6 font-sans">
              Save products while browsing to compare prices and review them anytime.
            </p>
            <Link href="/products" className="btn-primary text-xs font-semibold px-6 py-3 uppercase tracking-wider inline-block">
              Discover Products
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {items.map(product => (
              <ProductCard key={product.id} product={product} theme="light" />
            ))}
          </div>
        )}

      </div>
    </div>
  );
}
