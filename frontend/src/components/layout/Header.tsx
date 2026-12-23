import { useState, useEffect, useMemo, useRef } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import {
  ShoppingCart, Heart, Search, Menu, User,
  ChevronDown, Package, X, GitCompare, Sparkles, ArrowRight, Layers, ShieldAlert
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useCartStore } from '@/store/cartStore';
import { useWishlistStore } from '@/store/wishlistStore';
import { useCompareStore } from '@/store/compareStore';
import { useSiteContentStore } from '@/store/siteContentStore';
import { useAuthStore } from '@/store/authStore';
import { useTaxonomyStore } from '@/store/taxonomyStore';
import { SearchSuggestionsResponse, useProductStore } from '@/store/productStore';
import { findMatchingCategory } from '@/utils/category';
import { checkSearchGuardrail } from '@/utils/searchGuardrail';
import { NavbarItem } from '@/types';
import SaitronicsLogo from '@/components/ui/SaitronicsLogo';
import MobileMenu from './MobileMenu';

const fallbackNavbarItems: NavbarItem[] = [
  { id: 'nav-home', label: 'Home', href: '/', kind: 'link', isVisible: true, order: 1, children: [] },
  {
    id: 'nav-smartphones',
    label: 'Smartphones',
    href: '/category/smartphones',
    kind: 'category',
    categorySlug: 'smartphones',
    isVisible: true,
    order: 2,
    children: [
      { id: 'nav-sub-1', label: 'Flagship Models', href: '/category/smartphones?filter=featured', desc: 'Benchmark devices engineered for peak performance', categorySlug: 'smartphones' },
      { id: 'nav-sub-2', label: 'Most Selling Models', href: '/category/smartphones?filter=bestseller', desc: 'Top-rated showroom favourites in high demand', categorySlug: 'smartphones' },
      { id: 'nav-sub-3', label: 'Newly Launched Models', href: '/category/smartphones?filter=new', desc: 'Latest global releases now in stock', categorySlug: 'smartphones' },
      { id: 'nav-sub-4', label: 'Premium Models', href: '/category/smartphones?filter=premium', desc: 'Ultra-luxury titanium, ceramic & pro-grade editions', categorySlug: 'smartphones' },
    ],
  },
  { id: 'nav-laptops', label: 'Laptops', href: '/category/laptops', kind: 'category', categorySlug: 'laptops', isVisible: true, order: 3, children: [] },
  { id: 'nav-audio', label: 'Audio', href: '/category/audio', kind: 'category', categorySlug: 'audio', isVisible: true, order: 4, children: [] },
  { id: 'nav-products', label: 'All Products', href: '/products', kind: 'link', isVisible: true, order: 5, children: [] },
  { id: 'nav-compare', label: 'Compare', href: '/compare', kind: 'link', isVisible: true, order: 6, children: [] },
  { id: 'nav-contact', label: 'Contact', href: '/contact', kind: 'link', isVisible: true, order: 7, children: [] },
];

const popularSearches = [
  'iPhone 15 Pro Max',
  'Phone under 50k',
  'Galaxy S24 Ultra',
  'Laptop under 2 lakh',
  'Sony WH-1000XM5',
  'AirPods Pro 2',
];

export default function Header() {
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  const siteContent = useSiteContentStore((state) => state.content);

  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isHeaderVisible, setIsHeaderVisible] = useState(true);
  const [isScrolledPastTop, setIsScrolledPastTop] = useState(false);
  const lastScrollYRef = useRef(0);

  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [suggestionsData, setSuggestionsData] = useState<SearchSuggestionsResponse | null>(null);
  const [suggestionsLoading, setSuggestionsLoading] = useState(false);
  const [activeDropdown, setActiveDropdown] = useState<string | null>(null);
  const [isAccountOpen, setIsAccountOpen] = useState(false);

  const fetchSearchSuggestions = useProductStore((state) => state.fetchSearchSuggestions);

  const closeTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const searchContainerRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const cartCount = useCartStore(state => state.items.reduce((acc, i) => acc + i.quantity, 0));
  const wishlistCount = useWishlistStore(state => state.items.length);
  const compareCount = useCompareStore(state => state.slugs.length);
  const authUser = useAuthStore((state) => state.user);
  const categories = useTaxonomyStore((state) => state.categories);

  const navigationLinks = useMemo(() => {
    const rawItems =
      siteContent?.navbar && siteContent.navbar.length > 0
        ? siteContent.navbar
        : fallbackNavbarItems;
    const hasTaxonomyLoaded = categories.length > 0;
    const visibleCategories = categories.filter((c) => c.isVisible !== false);

    const resolved: Array<{
      name: string;
      href: string;
      children?: Array<{ name: string; href: string; desc?: string }>;
    }> = [];

    const sorted = [...rawItems].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
    for (const item of sorted) {
      if (item.isVisible === false) continue;

      let href = item.href;
      if (item.kind === 'category') {
        const [baseHref, queryPart] = item.href.split('?');
        const targetSlug = item.categorySlug || baseHref.replace('/category/', '');
        if (hasTaxonomyLoaded) {
          const matched = findMatchingCategory(visibleCategories, targetSlug);
          if (!matched) continue;
          href = `/category/${matched.slug}${queryPart ? `?${queryPart}` : ''}`;
        }
      }

      const resolvedChildren = (item.children || [])
        .map((child) => {
          const [cBaseHref, cQueryPart] = child.href.split('?');
          const isCatChild = Boolean(child.categorySlug) || cBaseHref.startsWith('/category/');
          if (isCatChild && hasTaxonomyLoaded) {
            const cSlug = child.categorySlug || cBaseHref.replace('/category/', '');
            const matchedChild = findMatchingCategory(visibleCategories, cSlug);
            if (!matchedChild) return null;
            return {
              name: child.label,
              href: `/category/${matchedChild.slug}${cQueryPart ? `?${cQueryPart}` : ''}`,
              desc: child.desc,
            };
          }
          return {
            name: child.label,
            href: child.href,
            desc: child.desc,
          };
        })
        .filter((c): c is NonNullable<typeof c> => Boolean(c));

      resolved.push({
        name: item.label,
        href,
        ...(resolvedChildren.length > 0 ? { children: resolvedChildren } : {}),
      });
    }

    return resolved;
  }, [siteContent?.navbar, categories]);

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
    if (!isSearchOpen) return;
    const trimmed = searchQuery.trim();
    if (trimmed) {
      const guard = checkSearchGuardrail(trimmed);
      if (!guard.allowed) {
        setSuggestionsLoading(false);
        setSuggestionsData({
          suggestions: [],
          categories: [],
          products: [],
          totalMatches: 0,
          blocked: true,
          blockReason: guard.reason,
          parsedIntent: null,
        });
        return;
      }
    }

    let active = true;
    const timer = window.setTimeout(() => {
      setSuggestionsLoading(true);
      void fetchSearchSuggestions(searchQuery)
        .then((res) => {
          if (active) setSuggestionsData(res);
        })
        .catch(() => {
          if (active) setSuggestionsData(null);
        })
        .finally(() => {
          if (active) setSuggestionsLoading(false);
        });
    }, trimmed ? 140 : 0);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [isSearchOpen, searchQuery, fetchSearchSuggestions]);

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
    const trimmed = searchQuery.trim();
    if (!trimmed) return;
    const guard = checkSearchGuardrail(trimmed);
    if (!guard.allowed) {
      toast.error(guard.reason || 'Search blocked by content guardrail');
      setSuggestionsData({
        suggestions: [],
        categories: [],
        products: [],
        totalMatches: 0,
        blocked: true,
        blockReason: guard.reason,
        parsedIntent: null,
      });
      return;
    }
    setIsSearchOpen(false);
    navigate(`/products?search=${encodeURIComponent(trimmed)}`);
  };

  const handleQuickSearch = (term: string) => {
    const guard = checkSearchGuardrail(term);
    if (!guard.allowed) {
      toast.error(guard.reason || 'Search blocked by content guardrail');
      return;
    }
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
                        {item.children.map((sub) => {
                          const isChildActive = `${pathname}${search}` === sub.href;
                          return (
                            <Link
                              key={sub.name}
                              to={sub.href}
                              onClick={() => setActiveDropdown(null)}
                              className={`flex flex-col px-3.5 py-2.5 rounded-[8px] text-xs font-medium transition-all group/sub ${
                                isChildActive
                                  ? 'bg-[#FFF1F2] text-[#B5122A]'
                                  : 'text-[#666666] hover:text-[#B5122A] hover:bg-[#FFF1F2]/60'
                              }`}
                            >
                              <span
                                className={`font-bold flex items-center justify-between ${
                                  isChildActive
                                    ? 'text-[#B5122A]'
                                    : 'text-[#252525] group-hover/sub:text-[#B5122A]'
                                }`}
                              >
                                {sub.name}
                                <span className={`transition-opacity ${isChildActive ? 'opacity-100' : 'opacity-0 group-hover/sub:opacity-100'}`}>→</span>
                              </span>
                              {sub.desc && (
                                <span className="text-[11px] text-[#858585] mt-0.5">{sub.desc}</span>
                              )}
                            </Link>
                          );
                        })}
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

        {/* Amazon-Style Expandable Smart Search Overlay */}
        {isSearchOpen && (
          <div className="border-t border-[#E9E9E9] bg-[#FAFAFA] py-5 px-4 animate-in fade-in slide-in-from-top-1 duration-150 shadow-[0_20px_50px_rgba(0,0,0,0.08)]">
            <div className="container-custom max-w-4xl">
              <form onSubmit={handleSearchSubmit} className="flex items-center gap-3">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-[#858585] absolute left-4 top-1/2 -translate-y-1/2" />
                  <input
                    ref={searchInputRef}
                    type="text"
                    placeholder="Search iPhone, phone under 50k, laptop, Samsung..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full pl-11 pr-10 py-3 bg-white border border-[#E9E9E9] focus:border-[#B5122A] rounded-[8px] text-sm font-medium text-[#252525] placeholder-[#858585] focus:outline-none"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery('');
                        searchInputRef.current?.focus();
                      }}
                      aria-label="Clear search text"
                      className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-[#858585] hover:text-[#252525] cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>
                <button
                  type="submit"
                  className="px-6 py-3 rounded-[8px] bg-[#B5122A] hover:bg-[#8F1024] text-white text-sm font-bold transition-colors cursor-pointer shrink-0"
                >
                  Search
                </button>
              </form>

              {/* Live Autocomplete & Smart Suggestions */}
              {suggestionsData?.blocked ? (
                <div className="mt-3 px-4 py-3.5 bg-[#FFF1F2] border border-[#B5122A]/30 rounded-[12px] flex items-start gap-3">
                  <ShieldAlert className="w-4 h-4 text-[#B5122A] shrink-0 mt-0.5" />
                  <div className="text-xs">
                    <p className="font-bold text-[#B5122A]">Search Blocked by Guardrail</p>
                    <p className="text-[#666666] mt-0.5">
                      {suggestionsData.blockReason ||
                        'Please keep searches respectful and focused on smartphones, laptops, audio, and electronics.'}
                    </p>
                  </div>
                </div>
              ) : suggestionsData && (
                <div className="mt-3 bg-white border border-[#E9E9E9] rounded-[12px] overflow-hidden shadow-sm">
                  {suggestionsData.didYouMean &&
                    searchQuery.trim() &&
                    suggestionsData.didYouMean.toLowerCase() !== searchQuery.trim().toLowerCase() && (
                      <div className="px-4 py-2.5 bg-[#FFF8F8] border-b border-[#EEEEEE] flex flex-wrap items-center gap-2 text-xs">
                        <span className="text-[#666666]">Showing smart matches. Did you mean:</span>
                        <button
                          type="button"
                          onClick={() => handleQuickSearch(suggestionsData.didYouMean!)}
                          className="font-bold text-[#B5122A] hover:underline cursor-pointer"
                        >
                          &ldquo;{suggestionsData.didYouMean}&rdquo;
                        </button>
                      </div>
                    )}

                  <div className="grid grid-cols-1 md:grid-cols-12 divide-y md:divide-y-0 md:divide-x divide-[#EEEEEE]">
                    {/* Left: Smart Query & Category Suggestions */}
                    <div className="md:col-span-5 p-2 space-y-1">
                      <p className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-[#858585]">
                        {searchQuery.trim() ? 'Smart Suggestions' : 'Popular Searches'}
                      </p>

                      {suggestionsData.suggestions.length === 0 ? (
                        <p className="px-3 py-3 text-xs text-[#858585]">
                          {suggestionsLoading ? 'Searching catalog...' : 'No suggestions found'}
                        </p>
                      ) : (
                        suggestionsData.suggestions.map((sug, idx) => (
                          <Link
                            key={`${sug.label}-${idx}`}
                            to={sug.href}
                            onClick={() => setIsSearchOpen(false)}
                            className="flex items-center justify-between gap-2 px-3 py-2 rounded-[8px] hover:bg-[#FFF1F2]/70 transition-colors group"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              {sug.kind === 'intent' ? (
                                <Sparkles className="w-3.5 h-3.5 text-[#B5122A] shrink-0" />
                              ) : (
                                <Search className="w-3.5 h-3.5 text-[#858585] shrink-0" />
                              )}
                              <div className="min-w-0">
                                <span className="text-xs font-bold text-[#252525] group-hover:text-[#B5122A] block truncate">
                                  {sug.label}
                                </span>
                                {sug.sublabel && (
                                  <span className="text-[10px] text-[#858585] block truncate">
                                    {sug.sublabel}
                                  </span>
                                )}
                              </div>
                            </div>
                            <ArrowRight className="w-3.5 h-3.5 text-[#B5122A] opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
                          </Link>
                        ))
                      )}

                      {suggestionsData.categories.length > 0 && (
                        <div className="pt-2 mt-1 border-t border-[#EEEEEE]">
                          <p className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-[#858585]">
                            Categories
                          </p>
                          <div className="flex flex-wrap gap-1.5 px-2 pb-1">
                            {suggestionsData.categories.map((cat) => (
                              <Link
                                key={cat.id}
                                to={`/category/${cat.slug}`}
                                onClick={() => setIsSearchOpen(false)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#F7F7F7] hover:bg-[#FFF1F2] text-[11px] font-bold text-[#252525] hover:text-[#B5122A] border border-[#E9E9E9]"
                              >
                                <Layers className="w-3 h-3 text-[#B5122A]" />
                                {cat.name}
                              </Link>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Right: Live Matching Devices */}
                    <div className="md:col-span-7 p-2 flex flex-col justify-between">
                      <div>
                        <p className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-[#858585]">
                          {searchQuery.trim() ? 'Matching Devices' : 'Featured in Showroom'}
                        </p>

                        {suggestionsData.products.length === 0 ? (
                          <div className="px-3 py-6 text-center text-xs text-[#858585]">
                            {suggestionsLoading
                              ? 'Checking live inventory...'
                              : 'No devices matched that exact query. Try broadening your price or model name.'}
                          </div>
                        ) : (
                          <div className="space-y-1">
                            {suggestionsData.products.map((prod) => (
                              <Link
                                key={prod.id}
                                to={`/products/${prod.slug}`}
                                onClick={() => setIsSearchOpen(false)}
                                className="flex items-center gap-3 p-2 rounded-[8px] hover:bg-[#F7F7F7] transition-colors group"
                              >
                                <img
                                  src={
                                    prod.images?.[0]?.url ||
                                    '/products/apple/iphone-15-pro-max/front.webp'
                                  }
                                  alt={prod.name}
                                  className="w-11 h-11 rounded-[6px] object-contain bg-[#FAFAFA] border border-[#EEEEEE] p-1 shrink-0"
                                />
                                <div className="min-w-0 flex-1">
                                  <span className="text-xs font-bold text-[#252525] group-hover:text-[#B5122A] block truncate">
                                    {prod.name}
                                  </span>
                                  <span className="text-[10px] text-[#666666] block">
                                    {prod.brand} •{' '}
                                    <span className={prod.inStock ? 'text-[#198754] font-semibold' : 'text-[#C62828]'}>
                                      {prod.inStock ? 'In Stock' : 'Out of Stock'}
                                    </span>
                                  </span>
                                </div>
                                <div className="text-right shrink-0">
                                  <span className="text-xs font-black text-[#B5122A] tabular-nums block">
                                    ₹{prod.price.toLocaleString('en-IN')}
                                  </span>
                                  {prod.originalPrice && prod.originalPrice > prod.price && (
                                    <span className="text-[10px] text-[#858585] line-through tabular-nums block">
                                      ₹{prod.originalPrice.toLocaleString('en-IN')}
                                    </span>
                                  )}
                                </div>
                              </Link>
                            ))}
                          </div>
                        )}
                      </div>

                      {searchQuery.trim() && (suggestionsData.totalMatches ?? 0) > 0 && (
                        <button
                          type="button"
                          onClick={handleSearchSubmit}
                          className="mt-2 w-full py-2 px-3 rounded-[8px] bg-[#F7F7F7] hover:bg-[#FFF1F2] text-xs font-bold text-[#B5122A] flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                        >
                          View all {suggestionsData.totalMatches} result
                          {suggestionsData.totalMatches === 1 ? '' : 's'} for &ldquo;{searchQuery.trim()}&rdquo;
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2 mt-3.5">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#858585] mr-1">
                  Try:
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
