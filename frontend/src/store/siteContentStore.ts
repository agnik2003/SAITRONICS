import { create } from 'zustand';
import { SiteContent, HeroSlide, FeaturedCollection, NavbarItem } from '@/types';
import { apiRequest } from '@/lib/api';

const EMPTY_SITE_CONTENT: SiteContent = {
  navbar: [],
  topBanner: {
    isEnabled: false,
    title: '',
    subtitle: '',
    badgeText: 'FEATURED CAMPAIGN',
    ctaText: 'Explore Linked Devices',
    image: '',
    productIds: [],
  },
  announcementBar: {
    text: '',
    link: '',
    isVisible: false,
  },
  heroSlides: [],
  sectionsVisibility: {
    topBanner: false,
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
  },
  newLaunchesHeading: {
    title: 'New Flagship Launches',
    subtitle: '',
    label: 'NEW ARRIVALS',
    productIds: [],
  },
  featuredHeading: {
    title: 'Flagship Devices',
    subtitle: '',
    label: 'SMARTPHONE COLLECTION',
    productIds: [],
  },
  featuredCollections: [],
  bestsellersHeading: {
    title: 'Most Acclaimed Electronics',
    subtitle: '',
    productIds: [],
  },
  audioBanner: {
    title: 'ACOUSTIC ENGINEERING',
    subtitle: '',
    highlight: 'PURE SOUND.',
    link: '/products',
    specs: [],
  },
  promoBlock: {
    title: '',
    desc: '',
    phone: '',
    location: '',
  },
};

type SectionKey = keyof SiteContent['sectionsVisibility'];
type ResetSection = 'hero' | 'announcement' | 'topBanner' | 'launches' | 'featured' | 'collections' | 'bestsellers' | 'navbar' | 'all';

interface SiteContentStore {
  content: SiteContent;
  isLoading: boolean;
  hasLoaded: boolean;

  fetchSiteContent: (admin?: boolean) => Promise<SiteContent>;
  updateNavbar: (navbar: NavbarItem[]) => Promise<SiteContent>;
  updateTopBanner: (banner: Partial<NonNullable<SiteContent['topBanner']>>) => Promise<SiteContent>;
  updateAnnouncementBar: (bar: Partial<SiteContent['announcementBar']>) => Promise<SiteContent>;
  addHeroSlide: (slide: Partial<HeroSlide>) => Promise<SiteContent>;
  updateHeroSlide: (id: string, updates: Partial<HeroSlide>) => Promise<SiteContent>;
  deleteHeroSlide: (id: string) => Promise<SiteContent>;
  reorderHeroSlides: (slides: HeroSlide[]) => Promise<SiteContent>;
  toggleSectionVisibility: (sectionKey: SectionKey) => Promise<SiteContent>;
  updateNewLaunches: (data: Partial<SiteContent['newLaunchesHeading']>) => Promise<SiteContent>;
  updateFeaturedHeading: (data: Partial<SiteContent['featuredHeading']>) => Promise<SiteContent>;
  updateFeaturedCollections: (collections: FeaturedCollection[]) => Promise<SiteContent>;
  updateFeaturedCollection: (id: string, updates: Partial<FeaturedCollection>) => Promise<SiteContent>;
  updateBestsellersHeading: (data: Partial<SiteContent['bestsellersHeading']>) => Promise<SiteContent>;
  updateAudioBanner: (data: Partial<SiteContent['audioBanner']>) => Promise<SiteContent>;
  updatePromoBlock: (data: Partial<SiteContent['promoBlock']>) => Promise<SiteContent>;
  resetSection: (section: ResetSection) => Promise<SiteContent>;
}

export const useSiteContentStore = create<SiteContentStore>((set, get) => ({
  content: EMPTY_SITE_CONTENT,
  isLoading: false,
  hasLoaded: false,

  fetchSiteContent: async (admin = false) => {
    set({ isLoading: true });
    try {
      const { data } = await apiRequest<{ content: SiteContent }>(
        admin ? '/admin/cms/content' : '/cms/content'
      );
      set({ content: data.content, isLoading: false, hasLoaded: true });
      return data.content;
    } catch (error) {
      set({ isLoading: false });
      throw error;
    }
  },

  updateNavbar: async (navbar) => {
    const { data } = await apiRequest<{ content: SiteContent }>('/admin/cms/content', {
      method: 'PATCH',
      body: JSON.stringify({ navbar }),
    });
    set({ content: data.content });
    return data.content;
  },

  updateTopBanner: async (banner) => {
    const current = get().content.topBanner || {
      isEnabled: false,
      title: '',
      subtitle: '',
      badgeText: 'FEATURED CAMPAIGN',
      ctaText: 'Explore Linked Devices',
      image: '',
      productIds: [],
    };
    const payload = {
      isEnabled: banner.isEnabled ?? current.isEnabled ?? false,
      title: banner.title ?? current.title ?? '',
      subtitle: banner.subtitle ?? current.subtitle ?? '',
      badgeText: banner.badgeText ?? current.badgeText ?? '',
      ctaText: banner.ctaText ?? current.ctaText ?? 'Explore Linked Devices',
      image: banner.image ?? current.image ?? '',
      productIds: banner.productIds ?? current.productIds ?? [],
    };
    const { data } = await apiRequest<{ content: SiteContent }>('/admin/cms/top-banner', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
    set({ content: data.content });
    return data.content;
  },

  updateAnnouncementBar: async (bar) => {
    const { data } = await apiRequest<{ content: SiteContent }>('/admin/cms/announcement', {
      method: 'PATCH',
      body: JSON.stringify(bar),
    });
    set({ content: data.content });
    return data.content;
  },

  addHeroSlide: async (slide) => {
    const { data } = await apiRequest<{ content: SiteContent }>('/admin/cms/hero-slides', {
      method: 'POST',
      body: JSON.stringify(slide),
    });
    set({ content: data.content });
    return data.content;
  },

  updateHeroSlide: async (id, updates) => {
    const { data } = await apiRequest<{ content: SiteContent }>(`/admin/cms/hero-slides/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(updates),
    });
    set({ content: data.content });
    return data.content;
  },

  deleteHeroSlide: async (id) => {
    const { data } = await apiRequest<{ content: SiteContent }>(`/admin/cms/hero-slides/${id}`, {
      method: 'DELETE',
    });
    set({ content: data.content });
    return data.content;
  },

  reorderHeroSlides: async (slides) => {
    const slideIds = slides.map((s) => s.id);
    const { data } = await apiRequest<{ content: SiteContent }>('/admin/cms/hero-slides/reorder', {
      method: 'PATCH',
      body: JSON.stringify({ slideIds }),
    });
    set({ content: data.content });
    return data.content;
  },

  toggleSectionVisibility: async (sectionKey) => {
    const nextValue = !get().content.sectionsVisibility[sectionKey];
    const { data } = await apiRequest<{ content: SiteContent }>('/admin/cms/visibility', {
      method: 'PATCH',
      body: JSON.stringify({ [sectionKey]: nextValue }),
    });
    set({ content: data.content });
    return data.content;
  },

  updateNewLaunches: async (patch) => {
    const { data } = await apiRequest<{ content: SiteContent }>('/admin/cms/content', {
      method: 'PATCH',
      body: JSON.stringify({ newLaunchesHeading: patch }),
    });
    set({ content: data.content });
    return data.content;
  },

  updateFeaturedHeading: async (patch) => {
    const { data } = await apiRequest<{ content: SiteContent }>('/admin/cms/content', {
      method: 'PATCH',
      body: JSON.stringify({ featuredHeading: patch }),
    });
    set({ content: data.content });
    return data.content;
  },

  updateFeaturedCollections: async (featuredCollections) => {
    const { data } = await apiRequest<{ content: SiteContent }>('/admin/cms/content', {
      method: 'PATCH',
      body: JSON.stringify({ featuredCollections }),
    });
    set({ content: data.content });
    return data.content;
  },

  updateFeaturedCollection: async (id, updates) => {
    const { data } = await apiRequest<{ content: SiteContent }>(`/admin/cms/collections/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(updates),
    });
    set({ content: data.content });
    return data.content;
  },

  updateBestsellersHeading: async (patch) => {
    const { data } = await apiRequest<{ content: SiteContent }>('/admin/cms/content', {
      method: 'PATCH',
      body: JSON.stringify({ bestsellersHeading: patch }),
    });
    set({ content: data.content });
    return data.content;
  },

  updateAudioBanner: async (patch) => {
    const { data } = await apiRequest<{ content: SiteContent }>('/admin/cms/content', {
      method: 'PATCH',
      body: JSON.stringify({ audioBanner: patch }),
    });
    set({ content: data.content });
    return data.content;
  },

  updatePromoBlock: async (patch) => {
    const { data } = await apiRequest<{ content: SiteContent }>('/admin/cms/content', {
      method: 'PATCH',
      body: JSON.stringify({ promoBlock: patch }),
    });
    set({ content: data.content });
    return data.content;
  },

  resetSection: async (section) => {
    const { data } = await apiRequest<{ content: SiteContent }>('/admin/cms/reset', {
      method: 'POST',
      body: JSON.stringify({ section }),
    });
    set({ content: data.content });
    return data.content;
  },
}));
