import { useState, useEffect, useRef } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import {
  ShoppingCart, Heart, Search, Menu, User,
  ChevronDown, Package, X, GitCompare
} from 'lucide-react';
import { useCartStore } from '@/store/cartStore';
import { useWishlistStore } from '@/store/wishlistStore';
import { useCompareStore } from '@/store/compareStore';
import { useSiteContentStore } from '@/store/siteContentStore';
import { useAuthStore } from '@/store/authStore';
import SaitronicsLogo from '@/components/ui/SaitronicsLogo';
import MobileMenu from './MobileMenu';

const navigationLinks = [
  { name: 'Home', href: '/' },
  {
    name: 'Smartphones',
    href: '/category/smartphones',
    children: [
      { name: 'All Flagships', href: '/category/smartphones', desc: 'Browse all verified smartphones' },
      { name: 'Apple iPhones', href: '/category/iphones', desc: 'iPhone 15 Pro Max & Pro series' },
      { name: 'Android Flagships', href: '/category/android-phones', desc: 'Snapdragon 8 Gen 3 & 200MP' },
      { name: 'Huawei Ultimate Design', href: '/products/huawei-mate-70-rs', desc: 'Master Octagonal Ceramic' },
      { name: 'Samsung Galaxy', href: '/products/samsung-galaxy-s24-ultra', desc: 'Titanium & Built-in S-Pen' },
    ]
  },
  { name: 'Laptops', href: '/category/laptops' },
  { name: 'Audio', href: '/category/audio' },
  { name: 'Accessories', href: '/category/accessories' },
  { name: 'All Products', href: '/products' },
  { name: 'Help Me Choose', href: '/help-me-choose' },
  { name: 'Compare', href: '/compare' },
  { name: 'Contact', href: '/contact' },
];

const popularSearches = [
  'iPhone 15 Pro Max',
  'Huawei Mate 70 RS',
  'Galaxy S24 Ultra',
  'Sony WH-1000XM5',
  'MacBook Pro 14',
  'AirPods Pro 2',
];

export default function Header() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const siteContent = useSiteContentStore((state) => state.content);

  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isHeaderVisible, setIsHeaderVisible] = useState(true);
  const [isScrolledPastTop, setIsScrolledPastTop] = useState(false);
  const lastScrollYRef = useRef(0);

  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeDropdown, setActiveDropdown] = useState<string | null>(null);
  const [isAccountOpen, setIsAccountOpen] = useState(false);

  const closeTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const searchContainerRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const cartCount = useCartStore(state => state.items.reduce((acc, i) => acc + i.quantity, 0));
  const wishlistCount = useWishlistStore(state => state.items.length);
  const compareCount = useCompareStore(state => state.slugs.length);
  const authUser = useAuthStore((state) => state.user);

  // Smart Headroom Navbar: Hides smoothly on scroll down, reveals on scroll up
  useEffect(() => {
    let ticking = false;

    const handleScroll = () => {
      if (isMobileMenuOpen || isSearchOpen) return;
      const currentScrollY = window.scrollY;

      if (!ticking) {
        window.requestAnimationFrame(() => {
          const lastScrollY = lastScrollYRef.current;
          const diff = currentScrollY - lastScrollY;

          setIsScrolledPastTop(currentScrollY > 40);

          if (currentScrollY <= 20) {
            setIsHeaderVisible(true);
          } else if (diff > 8 && currentScrollY > 80) {
            setIsHeaderVisible(false);
            setActiveDropdown(null);
            setIsAccountOpen(false);
          } else if (diff < -5) {
            setIsHeaderVisible(true);
          }

          lastScrollYRef.current = currentScrollY;
          ticking = false;
        });
        ticking = true;
      }
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, [isMobileMenuOpen, isSearchOpen]);

  useEffect(() => {
    if (isSearchOpen) {
      setTimeout(() => searchInputRef.current?.focus(), 60);
    }
  }, [isSearchOpen]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (searchContainerRef.current && !searchContainerRef.current.contains(e.target as Node)) {
        setIsSearchOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  if (pathname?.startsWith('/admin')) {
    return null;
  }

  const handleMouseEnter = (name: string) => {
    if (closeTimeoutRef.current) {
      clearTimeout(closeTimeoutRef.current);
      closeTimeoutRef.current = null;
    }
    setActiveDropdown(name);
  };

  const handleMouseLeave = () => {
    if (closeTimeoutRef.current) clearTimeout(closeTimeoutRef.current);
    closeTimeoutRef.current = setTimeout(() => {
      setActiveDropdown(null);
    }, 150);
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    setIsSearchOpen(false);
    navigate(`/products?search=${encodeURIComponent(searchQuery.trim())}`);
  };

  const handleQuickSearch = (term: string) => {
    setSearchQuery(term);
    setIsSearchOpen(false);
    navigate(`/products?search=${encodeURIComponent(term)}`);
  };

  return (
    <>
      {/* Slim Announcement Strip */}
      {siteContent?.sectionsVisibility?.announcementBar && siteContent?.announcementBar?.isVisible && (
        <div className="bg-[#B5122A] text-white text-[11px] font-semibold tracking-wide py-2 px-4 text-center select-none">
          <div className="container-custom flex items-center justify-center gap-2">
            <span className="truncate">{siteContent.announcementBar.text}</span>
            {siteContent.announcementBar.link && (
              <Link
                to={siteContent.announcementBar.link}
                className="underline hover:text-[#FFE4E8] transition-colors font-bold whitespace-nowrap shrink-0"
              >
                Explore →
              </Link>
            )}
          </div>
        </div>
      )}

      {/* Single Minimal Editorial Navigation Header */}
      <header
        ref={searchContainerRef}
        className={`sticky top-0 z-50 transition-transform duration-300 ease-in-out border-b border-[#E9E9E9] ${
          isHeaderVisible ? 'translate-y-0' : '-translate-y-full'
        } ${
          isScrolledPastTop
            ? 'bg-white/95 backdrop-blur-md shadow-[0_4px_24px_rgba(0,0,0,0.04)]'
            : 'bg-white'
        }`}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            setActiveDropdown(null);
            setIsAccountOpen(false);
            setIsSearchOpen(false);
          }
        }}
      >
        <div className="container-custom h-14 sm:h-[74px] flex items-center justify-between gap-2 sm:gap-4">
          {/* Clean Brand Identity */}
          <SaitronicsLogo href="/" size="md" showTagline={false} />

          {/* Spacious Center Navigation Links */}
          <nav className="hidden lg:flex items-center gap-8" aria-label="Main Navigation">
            {navigationLinks.map((item) => {
              const isActive =
                item.href === '/'
                  ? pathname === '/'
                  : pathname?.startsWith(item.href.split('?')[0]);

              return (
                <div
                  key={item.name}
                  className="relative py-2 group"
                  onMouseEnter={() => item.children && handleMouseEnter(item.name)}
                  onMouseLeave={handleMouseLeave}
                >
                  <Link
                    to={item.href}
                    className={`inline-flex items-center gap-1 text-[13px] font-bold tracking-tight transition-colors ${
                      isActive
                        ? 'text-[#B5122A]'
                        : 'text-[#252525] hover:text-[#B5122A]'
                    }`}
                  >
                    {item.name}
                    {item.children && (
                      <ChevronDown className="w-3.5 h-3.5 opacity-55 transition-transform group-hover:rotate-180" />
                    )}
                  </Link>

                  {isActive && (
                    <span className="absolute inset-x-0 bottom-0 h-[2px] bg-[#B5122A] rounded-full" />
                  )}

                  {item.children && activeDropdown === item.name && (
                    <div
                      className="absolute top-full left-0 pt-2 w-72 z-50 animate-in fade-in slide-in-from-top-1 duration-150"
                      onMouseEnter={() => handleMouseEnter(item.name)}
                      onMouseLeave={handleMouseLeave}
                    >
                      <div className="bg-white border border-[#E9E9E9] rounded-[10px] shadow-[0_16px_40px_rgba(0,0,0,0.08)] p-2">
                        {item.children.map((sub) => (
                          <Link
                            key={sub.name}
                            to={sub.href}
                            onClick={() => setActiveDropdown(null)}
                            className="flex flex-col px-3.5 py-2.5 rounded-[8px] text-xs font-medium text-[#666666] hover:text-[#B5122A] hover:bg-[#FFF1F2]/60 transition-all group/sub"
                          >
                            <span className="font-bold text-[#252525] group-hover/sub:text-[#B5122A] flex items-center justify-between">
                              {sub.name}
                              <span className="opacity-0 group-hover/sub:opacity-100 transition-opacity">→</span>
                            </span>
                            {sub.desc && (
                              <span className="text-[11px] text-[#858585] mt-0.5">{sub.desc}</span>
                            )}
                          </Link>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </nav>

          {/* Clean Minimalist Utility Icons */}
          <div className="flex items-center gap-0.5 sm:gap-2 shrink-0">
            {/* Search Toggle */}
            <button
              type="button"
              onClick={() => setIsSearchOpen((prev) => !prev)}
              className={`p-1.5 sm:p-2.5 rounded-[8px] transition-colors cursor-pointer ${
                isSearchOpen
                  ? 'bg-[#FFF1F2] text-[#B5122A]'
                  : 'text-[#252525] hover:bg-[#F7F7F7] hover:text-[#B5122A]'
              }`}
              aria-label="Search Products"
            >
              {isSearchOpen ? <X className="w-[18px] h-[18px] sm:w-5 sm:h-5" /> : <Search className="w-[18px] h-[18px] sm:w-5 sm:h-5" />}
            </button>

            {/* User Account Dropdown */}
            <div
              className="relative"
              onMouseEnter={() => setIsAccountOpen(true)}
              onMouseLeave={() => setIsAccountOpen(false)}
            >
              <Link
                to="/account"
                className="flex items-center p-1.5 sm:p-2.5 rounded-[8px] text-[#252525] hover:bg-[#F7F7F7] hover:text-[#B5122A] transition-colors"
                aria-label="User Account"
              >
                <User className="w-[18px] h-[18px] sm:w-5 sm:h-5" />
              </Link>

              {isAccountOpen && (
                <div className="absolute top-full right-0 pt-2 w-56 z-50 animate-in fade-in duration-150">
                  <div className="bg-white border border-[#E9E9E9] rounded-[10px] shadow-[0_16px_40px_rgba(0,0,0,0.08)] p-2">
                    <div className="px-3 py-2 border-b border-[#EEEEEE] mb-1">
                      <span className="text-[10px] text-[#858585] uppercase tracking-wider block font-bold">Account</span>
                      <span className="text-xs font-bold text-[#252525] truncate block">
                        {authUser ? authUser.name : 'Guest Visitor'}
                      </span>
                    </div>
                    {!authUser && (
                      <Link
                        to="/login"
                        onClick={() => setIsAccountOpen(false)}
                        className="flex items-center gap-2.5 px-3 py-2 rounded-[8px] text-xs font-bold text-[#B5122A] hover:bg-[#FFF1F2] transition-colors"
                      >
                        <User className="w-4 h-4 text-[#B5122A]" /> Sign In / Register
                      </Link>
                    )}
                    <Link
                      to="/my-orders"
                      onClick={() => setIsAccountOpen(false)}
                      className="flex items-center gap-2.5 px-3 py-2 rounded-[8px] text-xs font-semibold text-[#666666] hover:text-[#252525] hover:bg-[#F7F7F7] transition-colors"
                    >
                      <Package className="w-4 h-4 text-[#B5122A]" /> Track Orders
                    </Link>
                    <Link
                      to="/wishlist"
                      onClick={() => setIsAccountOpen(false)}
                      className="flex items-center gap-2.5 px-3 py-2 rounded-[8px] text-xs font-semibold text-[#666666] hover:text-[#252525] hover:bg-[#F7F7F7] transition-colors"
                    >
                      <Heart className="w-4 h-4 text-[#B5122A]" /> Wishlist ({wishlistCount})
                    </Link>
                    <Link
                      to="/account"
                      onClick={() => setIsAccountOpen(false)}
                      className="flex items-center gap-2.5 px-3 py-2 rounded-[8px] text-xs font-semibold text-[#666666] hover:text-[#252525] hover:bg-[#F7F7F7] transition-colors"
                    >
                      <User className="w-4 h-4 text-[#B5122A]" /> Member Profile
                    </Link>
                  </div>
                </div>
              )}
            </div>

            {/* Compare Icon */}
            <Link
              to="/compare"
              className="relative p-1.5 sm:p-2.5 rounded-[8px] text-[#252525] hover:bg-[#F7F7F7] hover:text-[#B5122A] transition-colors hidden sm:inline-flex"
              aria-label={`Compare Devices (${compareCount})`}
              title="Compare Devices"
            >
              <GitCompare className="w-[18px] h-[18px] sm:w-5 sm:h-5" />
              {compareCount > 0 && (
                <span className="absolute top-0.5 right-0.5 sm:top-1 sm:right-1 w-4 h-4 bg-[#B5122A] text-white text-[10px] font-bold rounded-full flex items-center justify-center tabular-nums">
                  {compareCount}
                </span>
              )}
            </Link>

            {/* Wishlist Icon */}
            <Link
              to="/wishlist"
              className="relative p-1.5 sm:p-2.5 rounded-[8px] text-[#252525] hover:bg-[#F7F7F7] hover:text-[#B5122A] transition-colors"
              aria-label={`Wishlist (${wishlistCount})`}
            >
              <Heart className="w-[18px] h-[18px] sm:w-5 sm:h-5" />
              {wishlistCount > 0 && (
                <span className="absolute top-0.5 right-0.5 sm:top-1 sm:right-1 w-4 h-4 bg-[#B5122A] text-white text-[10px] font-bold rounded-full flex items-center justify-center tabular-nums">
                  {wishlistCount}
                </span>
              )}
            </Link>

            {/* Cart Icon */}
            <Link
              to="/cart"
              className="relative p-1.5 sm:p-2.5 rounded-[8px] text-[#252525] hover:bg-[#FFF1F2] hover:text-[#B5122A] transition-colors"
              aria-label={`Cart (${cartCount})`}
            >
              <ShoppingCart className="w-[18px] h-[18px] sm:w-5 sm:h-5" />
              {cartCount > 0 && (
                <span className="absolute top-0.5 right-0.5 sm:top-1 sm:right-1 w-4 h-4 bg-[#B5122A] text-white text-[10px] font-bold rounded-full flex items-center justify-center tabular-nums">
                  {cartCount}
                </span>
              )}
            </Link>

            {/* Mobile Hamburger */}
            <button
              type="button"
              className="p-1.5 sm:p-2.5 rounded-[8px] hover:bg-[#F7F7F7] text-[#252525] lg:hidden transition-colors"
              onClick={() => setIsMobileMenuOpen(true)}
              aria-label="Open Navigation Menu"
            >
              <Menu className="w-5 h-5 sm:w-6 sm:h-6" />
            </button>
          </div>
        </div>

        {/* Clean Expandable Search Bar Overlay */}
        {isSearchOpen && (
          <div className="border-t border-[#E9E9E9] bg-[#FAFAFA] py-5 px-4 animate-in fade-in slide-in-from-top-1 duration-150">
            <div className="container-custom max-w-3xl">
              <form onSubmit={handleSearchSubmit} className="flex items-center gap-3">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-[#858585] absolute left-4 top-1/2 -translate-y-1/2" />
                  <input
                    ref={searchInputRef}
                    type="text"
                    placeholder="Search smartphones, laptops, headphones..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full pl-11 pr-4 py-3 bg-white border border-[#E9E9E9] focus:border-[#B5122A] rounded-[8px] text-sm font-medium text-[#252525] placeholder-[#858585] focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  className="px-6 py-3 rounded-[8px] bg-[#B5122A] hover:bg-[#8F1024] text-white text-sm font-bold transition-colors cursor-pointer shrink-0"
                >
                  Search
                </button>
              </form>

              <div className="flex flex-wrap items-center gap-2 mt-3.5">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#858585] mr-1">
                  Trending:
                </span>
                {popularSearches.map((term) => (
                  <button
                    key={term}
                    type="button"
                    onClick={() => handleQuickSearch(term)}
                    className="px-3 py-1 rounded-full bg-white border border-[#E9E9E9] hover:border-[#B5122A] hover:text-[#B5122A] text-xs font-semibold text-[#666666] transition-colors cursor-pointer"
                  >
                    {term}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </header>

      {/* Mobile Slide-Out Menu */}
      <MobileMenu
        isOpen={isMobileMenuOpen}
        onClose={() => setIsMobileMenuOpen(false)}
        navigation={navigationLinks}
      />
    </>
  );
}
