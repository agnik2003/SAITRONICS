'use client';

import Link from 'next/link';
import { X, ShoppingCart, Heart, User, Phone, MapPin, ChevronRight, Package, Store } from 'lucide-react';
import { useEffect } from 'react';
import SaitronicsLogo from '@/components/ui/SaitronicsLogo';

interface NavigationItem {
  name: string;
  href: string;
  children?: { name: string; href: string }[];
}

interface MobileMenuProps {
  isOpen: boolean;
  onClose: () => void;
  navigation: NavigationItem[];
}

export default function MobileMenu({ isOpen, onClose, navigation }: MobileMenuProps) {
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => { document.body.style.overflow = ''; };
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[60] lg:hidden animate-in fade-in duration-200">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-[#252525]/40 backdrop-blur-sm"
        onClick={onClose}
      />

      {/* Drawer */}
      <div className="absolute left-0 top-0 h-full w-[85%] max-w-sm bg-white border-r border-[#E9E9E9] shadow-2xl flex flex-col z-10">
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-[#E9E9E9] bg-[#F7F7F7]">
          <SaitronicsLogo href="/" size="sm" subtitle="Uttarpara Showroom" />
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-[6px] text-[#666666] hover:text-[#252525] hover:bg-[#E9E9E9]/50 transition-colors"
            aria-label="Close Menu"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Links */}
        <div className="flex-1 overflow-y-auto p-4 space-y-1">
          <p className="px-3 py-2 text-[10px] font-bold uppercase tracking-wider text-[#666666]">
            Store Categories
          </p>

          {navigation.map(item => (
            <div key={item.name}>
              <Link
                href={item.href}
                onClick={onClose}
                className="flex items-center justify-between px-3.5 py-2.5 rounded-[6px] text-xs font-semibold text-[#252525] hover:text-[#B5122A] hover:bg-[#FFF1F2]/60 transition-all"
              >
                <span>{item.name}</span>
                <ChevronRight className="w-3.5 h-3.5 text-[#858585]" />
              </Link>
            </div>
          ))}

          {/* Quick eCommerce Links */}
          <div className="pt-4 border-t border-[#EEEEEE] my-2 space-y-1">
            <p className="px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-[#666666]">
              Customer Service
            </p>
            <Link
              href="/cart"
              onClick={onClose}
              className="flex items-center gap-3 px-3.5 py-2 rounded-[6px] text-xs font-medium text-[#252525] hover:text-[#B5122A] hover:bg-[#F7F7F7]"
            >
              <ShoppingCart className="w-4 h-4 text-[#B5122A]" /> Shopping Bag
            </Link>
            <Link
              href="/wishlist"
              onClick={onClose}
              className="flex items-center gap-3 px-3.5 py-2 rounded-[6px] text-xs font-medium text-[#252525] hover:text-[#B5122A] hover:bg-[#F7F7F7]"
            >
              <Heart className="w-4 h-4 text-[#B5122A]" /> Saved Wishlist
            </Link>
            <Link
              href="/my-orders"
              onClick={onClose}
              className="flex items-center gap-3 px-3.5 py-2 rounded-[6px] text-xs font-medium text-[#252525] hover:text-[#B5122A] hover:bg-[#F7F7F7]"
            >
              <Package className="w-4 h-4 text-[#B5122A]" /> Track My Orders
            </Link>
            <Link
              href="/contact"
              onClick={onClose}
              className="flex items-center gap-3 px-3.5 py-2 rounded-[6px] text-xs font-medium text-[#252525] hover:text-[#B5122A] hover:bg-[#F7F7F7]"
            >
              <Store className="w-4 h-4 text-[#B5122A]" /> Showroom & Google Map
            </Link>
            <Link
              href="/account"
              onClick={onClose}
              className="flex items-center gap-3 px-3.5 py-2 rounded-[6px] text-xs font-medium text-[#252525] hover:text-[#B5122A] hover:bg-[#F7F7F7]"
            >
              <User className="w-4 h-4 text-[#B5122A]" /> Member Account
            </Link>
          </div>
        </div>

        {/* Store Quick Contact */}
        <div className="p-4 bg-[#F7F7F7] border-t border-[#E9E9E9] text-xs text-[#666666] space-y-2">
          <div className="flex items-start gap-2">
            <MapPin className="w-4 h-4 text-[#B5122A] flex-shrink-0 mt-0.5" />
            <span className="text-[11px] leading-tight text-[#252525] font-medium">58/3, New GT Road, Near College Bus Stop, Uttarpara – 712258</span>
          </div>
          <div className="flex items-center gap-2">
            <Phone className="w-4 h-4 text-[#B5122A] flex-shrink-0" />
            <a href="tel:09831250575" className="hover:text-[#8F1024] text-[11px] tabular-nums font-bold text-[#B5122A]">09831250575 (10 AM – 9 PM)</a>
          </div>
        </div>
      </div>
    </div>
  );
}
