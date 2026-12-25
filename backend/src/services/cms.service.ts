import { Category } from '../models/Category';
import { INavbarItem, ISiteContent, SiteContent } from '../models/SiteContent';
import { IStoreSettings, StoreSettings } from '../models/StoreSettings';
import { broadcastRealtimeEvent } from '../realtime/wsServer';
import {
  DEFAULT_NAVBAR_ITEMS,
  DEFAULT_SITE_CONTENT,
  DEFAULT_STORE_SETTINGS,
} from '../seed/cmsSeedData';
import { BadRequestError, NotFoundError } from '../utils/appError';
import { expandCategoryAliases } from '../utils/categoryAlias';

function toSiteContentDto(doc: ISiteContent) {
  const obj = doc.toObject();
  const topBanner = {
    isEnabled: Boolean(obj.topBanner?.isEnabled),
    title: obj.topBanner?.title || '',
    subtitle: obj.topBanner?.subtitle || '',
    badgeText: obj.topBanner?.badgeText ?? 'FEATURED CAMPAIGN',
    ctaText: obj.topBanner?.ctaText ?? 'Explore Linked Devices',
    image: obj.topBanner?.image || '',
    productIds: Array.isArray(obj.topBanner?.productIds) ? obj.topBanner.productIds : [],
  };
  return {
    navbar: [...(obj.navbar || DEFAULT_NAVBAR_ITEMS)].sort((a, b) => a.order - b.order),
    topBanner,
    announcementBar: obj.announcementBar,
    heroSlides: [...(obj.heroSlides || [])].sort((a, b) => a.order - b.order),
    sectionsVisibility: {
      ...obj.sectionsVisibility,
      topBanner: topBanner.isEnabled,
    },
    newLaunchesHeading: obj.newLaunchesHeading,
    featuredHeading: obj.featuredHeading || DEFAULT_SITE_CONTENT.featuredHeading,
    featuredCollections: [...(obj.featuredCollections || [])].sort((a, b) => a.order - b.order),
    bestsellersHeading: obj.bestsellersHeading,
    audioBanner: obj.audioBanner,
    promoBlock: obj.promoBlock,
  };
}

function toStoreSettingsDto(doc: IStoreSettings) {
  const obj = doc.toObject();
  return {
    storeName: obj.storeName,
    tagline: obj.tagline,
    logoUrl: obj.logoUrl,
    address: obj.address,
    city: obj.city,
    state: obj.state,
    pincode: obj.pincode,
    phone: obj.phone,
    email: obj.email,
    hours: obj.hours,
    mapsDirectionsUrl: obj.mapsDirectionsUrl,
    showroomLat: obj.showroomLat,
    showroomLng: obj.showroomLng,
    deliveryRadiusKm: obj.deliveryRadiusKm,
    gst: obj.gst,
    currencySymbol: obj.currencySymbol,
    currencyCode: obj.currencyCode,
    defaultLowStockThreshold: obj.defaultLowStockThreshold,
    orderIdPrefix: obj.orderIdPrefix,
    socialLinks: obj.socialLinks,
  };
}

async function buildInitialNavbarItems(): Promise<INavbarItem[]> {
  const categories = await Category.find().select('name slug isVisible');
  if (categories.length === 0) {
    return DEFAULT_NAVBAR_ITEMS.map((item) => ({
      ...item,
      children: (item.children || []).map((c) => ({ ...c })),
    }));
  }

  const findCat = (slugOrName: string) => {
    const aliases = new Set(expandCategoryAliases(slugOrName));
    return categories.find(
      (c) => aliases.has(c.slug.toLowerCase()) || aliases.has(c.name.toLowerCase())
    );
  };

  const resolved: INavbarItem[] = [];
  for (const item of DEFAULT_NAVBAR_ITEMS) {
    if (item.kind === 'category') {
      const matched = findCat(item.categorySlug || item.label);
      if (!matched) continue;
      resolved.push({
        ...item,
        categorySlug: matched.slug,
        href: `/category/${matched.slug}${item.href.includes('?') ? `?${item.href.split('?')[1]}` : ''}`,
        isVisible: matched.isVisible !== false,
        children: (item.children || [])
          .map((child) => {
            if (!child.categorySlug) return { ...child };
            const subCat = findCat(child.categorySlug);
            if (!subCat) return null;
            const querySuffix = child.href.includes('?') ? `?${child.href.split('?')[1]}` : '';
            return {
              ...child,
              categorySlug: subCat.slug,
              href: `/category/${subCat.slug}${querySuffix}`,
            };
          })
          .filter((c): c is NonNullable<typeof c> => Boolean(c)),
      });
    } else {
      resolved.push({
        ...item,
        children: (item.children || []).map((c) => ({ ...c })),
      });
    }
  }
  return resolved.map((item, idx) => ({ ...item, order: idx + 1 }));
}

async function ensureSiteContentDoc(): Promise<ISiteContent> {
  let doc = await SiteContent.findOne({ singletonKey: 'default' });
  if (!doc) {
    const navbar = await buildInitialNavbarItems();
    doc = await SiteContent.create({ ...DEFAULT_SITE_CONTENT, navbar });
  } else if (!Array.isArray(doc.navbar)) {
    doc.navbar = await buildInitialNavbarItems();
    await doc.save();
  } else {
    const smartNav = doc.navbar.find((n) => n.id === 'nav-smartphones');
    const hasLegacyChildren = Boolean(
      smartNav?.children?.some(
        (c) => c.href === '/category/iphones' || c.label === 'Apple iPhones'
      )
    );
    if (smartNav && hasLegacyChildren) {
      const freshNav = await buildInitialNavbarItems();
      const freshSmart = freshNav.find((n) => n.id === 'nav-smartphones');
      if (freshSmart?.children) {
        smartNav.children = freshSmart.children;
        await doc.save();
      }
    }
  }
  return doc;
}

async function ensureStoreSettingsDoc(): Promise<IStoreSettings> {
  let doc = await StoreSettings.findOne({ singletonKey: 'default' });
  if (!doc) {
    doc = await StoreSettings.create(DEFAULT_STORE_SETTINGS);
  }
  return doc;
}

export async function getSiteContent() {
  const doc = await ensureSiteContentDoc();
  return toSiteContentDto(doc);
}

export async function updateTopBanner(patch: {
  isEnabled?: boolean;
  title?: string;
  subtitle?: string;
  badgeText?: string;
  ctaText?: string;
  image?: string;
  productIds?: string[];
}) {
  const doc = await ensureSiteContentDoc();
  const current = doc.topBanner
    ? {
        isEnabled: Boolean(doc.topBanner.isEnabled),
        title: doc.topBanner.title || '',
        subtitle: doc.topBanner.subtitle || '',
        badgeText: doc.topBanner.badgeText ?? 'FEATURED CAMPAIGN',
        ctaText: doc.topBanner.ctaText ?? 'Explore Linked Devices',
        image: doc.topBanner.image || '',
        productIds: Array.isArray(doc.topBanner.productIds) ? [...doc.topBanner.productIds] : [],
      }
    : { ...DEFAULT_SITE_CONTENT.topBanner };

  const next = {
    ...current,
    ...(patch.isEnabled !== undefined ? { isEnabled: patch.isEnabled } : {}),
    ...(patch.title !== undefined ? { title: patch.title } : {}),
    ...(patch.subtitle !== undefined ? { subtitle: patch.subtitle } : {}),
    ...(patch.badgeText !== undefined ? { badgeText: patch.badgeText } : {}),
    ...(patch.ctaText !== undefined ? { ctaText: patch.ctaText } : {}),
    ...(patch.image !== undefined ? { image: patch.image } : {}),
    ...(patch.productIds !== undefined ? { productIds: [...patch.productIds] } : {}),
  };

  doc.set('topBanner', next);
  doc.set('sectionsVisibility.topBanner', next.isEnabled);
  doc.markModified('topBanner');
  doc.markModified('sectionsVisibility');
  await doc.save();
  broadcastRealtimeEvent({ domain: 'cms', action: 'top_banner_updated', scope: 'public' });
  return toSiteContentDto(doc);
}

export async function updateAnnouncementBar(patch: {
  text?: string;
  link?: string;
  isVisible?: boolean;
}) {
  const doc = await ensureSiteContentDoc();
  if (patch.text !== undefined) doc.announcementBar.text = patch.text;
  if (patch.link !== undefined) doc.announcementBar.link = patch.link || undefined;
  if (patch.isVisible !== undefined) doc.announcementBar.isVisible = patch.isVisible;
  await doc.save();
  broadcastRealtimeEvent({ domain: 'cms', action: 'announcement_updated', scope: 'public' });
  return toSiteContentDto(doc);
}

export async function updateSectionsVisibility(patch: Record<string, boolean | undefined>) {
  const doc = await ensureSiteContentDoc();
  Object.entries(patch).forEach(([key, val]) => {
    if (typeof val === 'boolean' && key in doc.sectionsVisibility) {
      (doc.sectionsVisibility as Record<string, boolean>)[key] = val;
    }
  });
  if (typeof patch.topBanner === 'boolean') {
    const current = doc.topBanner || { ...DEFAULT_SITE_CONTENT.topBanner };
    doc.set('topBanner', { ...current, isEnabled: patch.topBanner });
    doc.markModified('topBanner');
  }
  doc.markModified('sectionsVisibility');
  await doc.save();
  broadcastRealtimeEvent({ domain: 'cms', action: 'visibility_updated', scope: 'public' });
  return toSiteContentDto(doc);
}

export async function addHeroSlide(slideInput: Record<string, unknown>) {
  const doc = await ensureSiteContentDoc();
  const nextOrder = doc.heroSlides.length + 1;
  const newSlide = {
    id: (slideInput.id as string) || `slide-${Date.now()}`,
    eyebrow: String(slideInput.eyebrow || ''),
    brand: String(slideInput.brand),
    title: String(slideInput.title),
    highlight: String(slideInput.highlight || ''),
    subtitle: String(slideInput.subtitle || ''),
    description: String(slideInput.description || ''),
    price: String(slideInput.price),
    originalPrice: slideInput.originalPrice ? String(slideInput.originalPrice) : undefined,
    discount: slideInput.discount ? String(slideInput.discount) : undefined,
    slug: String(slideInput.slug || 'flagship'),
    image: String(slideInput.image),
    badgeDisplay: String(slideInput.badgeDisplay || ''),
    badgeCamera: String(slideInput.badgeCamera || ''),
    specs: Array.isArray(slideInput.specs) ? (slideInput.specs as string[]) : [],
    buttonText: slideInput.buttonText ? String(slideInput.buttonText) : 'Explore Flagship',
    buttonLink: slideInput.buttonLink ? String(slideInput.buttonLink) : '/products',
    glowColor: slideInput.glowColor ? String(slideInput.glowColor) : '#B5122A',
    stageTilt: slideInput.stageTilt as { x: number; y: number } | undefined,
    callout: slideInput.callout as
      | { label: string; text: string; anchor?: 'camera' | 'screen' | 'side' }
      | undefined,
    isActive: typeof slideInput.isActive === 'boolean' ? slideInput.isActive : true,
    order: typeof slideInput.order === 'number' ? slideInput.order : nextOrder,
  };
  doc.heroSlides.push(newSlide);
  await doc.save();
  broadcastRealtimeEvent({ domain: 'cms', action: 'hero_slide_added', scope: 'public' });
  return toSiteContentDto(doc);
}

export async function updateHeroSlide(slideId: string, updates: Record<string, unknown>) {
  const doc = await ensureSiteContentDoc();
  const target = doc.heroSlides.find((s) => s.id === slideId);
  if (!target) {
    throw new NotFoundError('Hero slide not found');
  }
  Object.assign(target, updates);
  await doc.save();
  broadcastRealtimeEvent({ domain: 'cms', action: 'hero_slide_updated', scope: 'public', entityId: slideId });
  return toSiteContentDto(doc);
}

export async function deleteHeroSlide(slideId: string) {
  const doc = await ensureSiteContentDoc();
  const exists = doc.heroSlides.some((s) => s.id === slideId);
  if (!exists) {
    throw new NotFoundError('Hero slide not found');
  }
  if (doc.heroSlides.length <= 1) {
    throw new BadRequestError('At least one hero slide is required', undefined, 'LAST_SLIDE_REQUIRED');
  }
  doc.heroSlides = doc.heroSlides
    .filter((s) => s.id !== slideId)
    .map((s, idx) => ({ ...s, order: idx + 1 }));
  await doc.save();
  broadcastRealtimeEvent({ domain: 'cms', action: 'hero_slide_deleted', scope: 'public', entityId: slideId });
  return toSiteContentDto(doc);
}

export async function reorderHeroSlides(slideIds: string[]) {
  const doc = await ensureSiteContentDoc();
  const slideMap = new Map(doc.heroSlides.map((s) => [s.id, s]));
  const reordered: typeof doc.heroSlides = [];

  for (const id of slideIds) {
    const found = slideMap.get(id);
    if (found) {
      reordered.push({ ...found, order: reordered.length + 1 });
      slideMap.delete(id);
    }
  }

  for (const remaining of slideMap.values()) {
    reordered.push({ ...remaining, order: reordered.length + 1 });
  }

  doc.heroSlides = reordered;
  await doc.save();
  broadcastRealtimeEvent({ domain: 'cms', action: 'hero_slides_reordered', scope: 'public' });
  return toSiteContentDto(doc);
}

export async function updateFeaturedCollection(
  collectionId: string,
  updates: Record<string, unknown>
) {
  const doc = await ensureSiteContentDoc();
  const target = doc.featuredCollections.find((c) => c.id === collectionId);
  if (!target) {
    throw new NotFoundError('Featured collection not found');
  }
  Object.assign(target, updates);
  await doc.save();
  broadcastRealtimeEvent({ domain: 'cms', action: 'collection_updated', scope: 'public', entityId: collectionId });
  return toSiteContentDto(doc);
}

export async function updateSiteContent(patch: Record<string, unknown>) {
  const doc = await ensureSiteContentDoc();

  if (Array.isArray(patch.navbar)) {
    doc.navbar = (patch.navbar as INavbarItem[]).map((item, idx) => ({
      ...item,
      order: typeof item.order === 'number' ? item.order : idx + 1,
    }));
  }
  if (patch.topBanner && typeof patch.topBanner === 'object') {
    const incoming = patch.topBanner as Record<string, unknown>;
    const current = doc.topBanner
      ? {
          isEnabled: Boolean(doc.topBanner.isEnabled),
          title: doc.topBanner.title || '',
          subtitle: doc.topBanner.subtitle || '',
          badgeText: doc.topBanner.badgeText ?? 'FEATURED CAMPAIGN',
          ctaText: doc.topBanner.ctaText ?? 'Explore Linked Devices',
          image: doc.topBanner.image || '',
          productIds: Array.isArray(doc.topBanner.productIds) ? [...doc.topBanner.productIds] : [],
        }
      : { ...DEFAULT_SITE_CONTENT.topBanner };
    const next = { ...current, ...incoming };
    doc.set('topBanner', next);
    doc.set('sectionsVisibility.topBanner', Boolean(next.isEnabled));
    doc.markModified('topBanner');
    doc.markModified('sectionsVisibility');
  }
  if (patch.announcementBar && typeof patch.announcementBar === 'object') {
    Object.assign(doc.announcementBar, patch.announcementBar);
  }
  if (patch.sectionsVisibility && typeof patch.sectionsVisibility === 'object') {
    Object.assign(doc.sectionsVisibility, patch.sectionsVisibility);
  }
  if (patch.newLaunchesHeading && typeof patch.newLaunchesHeading === 'object') {
    Object.assign(doc.newLaunchesHeading, patch.newLaunchesHeading);
  }
  if (patch.featuredHeading && typeof patch.featuredHeading === 'object') {
    if (!doc.featuredHeading) {
      doc.featuredHeading = { ...DEFAULT_SITE_CONTENT.featuredHeading };
    }
    Object.assign(doc.featuredHeading, patch.featuredHeading);
  }
  if (Array.isArray(patch.featuredCollections)) {
    doc.featuredCollections = patch.featuredCollections as typeof doc.featuredCollections;
  }
  if (patch.bestsellersHeading && typeof patch.bestsellersHeading === 'object') {
    Object.assign(doc.bestsellersHeading, patch.bestsellersHeading);
  }
  if (patch.audioBanner && typeof patch.audioBanner === 'object') {
    Object.assign(doc.audioBanner, patch.audioBanner);
  }
  if (patch.promoBlock && typeof patch.promoBlock === 'object') {
    Object.assign(doc.promoBlock, patch.promoBlock);
  }

  await doc.save();
  broadcastRealtimeEvent({ domain: 'cms', action: 'content_updated', scope: 'public' });
  return toSiteContentDto(doc);
}

export async function resetSiteContent(
  section: 'hero' | 'announcement' | 'topBanner' | 'launches' | 'featured' | 'collections' | 'bestsellers' | 'navbar' | 'all'
) {
  const doc = await ensureSiteContentDoc();

  if (section === 'hero') {
    doc.heroSlides = DEFAULT_SITE_CONTENT.heroSlides;
  } else if (section === 'announcement') {
    doc.announcementBar = { ...DEFAULT_SITE_CONTENT.announcementBar };
  } else if (section === 'topBanner') {
    doc.topBanner = { ...DEFAULT_SITE_CONTENT.topBanner };
    doc.sectionsVisibility.topBanner = false;
  } else if (section === 'launches') {
    doc.newLaunchesHeading = { ...DEFAULT_SITE_CONTENT.newLaunchesHeading };
  } else if (section === 'featured') {
    doc.featuredHeading = { ...DEFAULT_SITE_CONTENT.featuredHeading };
  } else if (section === 'collections') {
    doc.featuredCollections = DEFAULT_SITE_CONTENT.featuredCollections;
  } else if (section === 'bestsellers') {
    doc.bestsellersHeading = { ...DEFAULT_SITE_CONTENT.bestsellersHeading };
  } else if (section === 'navbar') {
    doc.navbar = await buildInitialNavbarItems();
  } else {
    Object.assign(doc, DEFAULT_SITE_CONTENT, { navbar: await buildInitialNavbarItems() });
  }

  await doc.save();
  broadcastRealtimeEvent({ domain: 'cms', action: 'content_reset', scope: 'public' });
  return toSiteContentDto(doc);
}

export async function syncNavbarWithDeletedCategory(slug: string, name?: string): Promise<void> {
  const doc = await SiteContent.findOne({ singletonKey: 'default' });
  if (!doc || !Array.isArray(doc.navbar)) return;

  const aliases = new Set([
    ...expandCategoryAliases(slug),
    ...(name ? expandCategoryAliases(name) : []),
  ]);

  let changed = false;
  const nextNavbar: INavbarItem[] = [];

  for (const item of doc.navbar) {
    const itemSlug = item.categorySlug?.toLowerCase();
    const hrefSlug = item.href.startsWith('/category/')
      ? item.href.replace('/category/', '').toLowerCase()
      : '';
    const isDeletedCat =
      (item.kind === 'category' && itemSlug && aliases.has(itemSlug)) ||
      (item.kind === 'category' && hrefSlug && aliases.has(hrefSlug));

    if (isDeletedCat) {
      changed = true;
      continue;
    }

    const filteredChildren = (item.children || []).filter((child) => {
      const cSlug = child.categorySlug?.toLowerCase();
      const cHrefSlug = child.href.startsWith('/category/')
        ? child.href.replace('/category/', '').toLowerCase()
        : '';
      const drop = (cSlug && aliases.has(cSlug)) || (cHrefSlug && aliases.has(cHrefSlug));
      if (drop) changed = true;
      return !drop;
    });

    nextNavbar.push({
      ...item,
      children: filteredChildren,
    });
  }

  if (changed) {
    doc.navbar = nextNavbar.map((item, idx) => ({ ...item, order: idx + 1 }));
    await doc.save();
    broadcastRealtimeEvent({ domain: 'cms', action: 'navbar_category_removed', scope: 'public' });
  }
}

export async function syncNavbarWithUpdatedCategorySlug(
  oldSlug: string,
  newSlug: string
): Promise<void> {
  const doc = await SiteContent.findOne({ singletonKey: 'default' });
  if (!doc || !Array.isArray(doc.navbar)) return;

  const oldLower = oldSlug.toLowerCase();
  let changed = false;

  doc.navbar = doc.navbar.map((item) => {
    const nextItem = { ...item };
    const itemBaseHref = nextItem.href.split('?')[0].toLowerCase();
    const itemQuery = nextItem.href.includes('?') ? `?${nextItem.href.split('?')[1]}` : '';
    if (
      nextItem.kind === 'category' &&
      (nextItem.categorySlug?.toLowerCase() === oldLower ||
        itemBaseHref === `/category/${oldLower}`)
    ) {
      nextItem.categorySlug = newSlug;
      nextItem.href = `/category/${newSlug}${itemQuery}`;
      changed = true;
    }
    if (nextItem.children && nextItem.children.length > 0) {
      nextItem.children = nextItem.children.map((child) => {
        const cBaseHref = child.href.split('?')[0].toLowerCase();
        const cQuery = child.href.includes('?') ? `?${child.href.split('?')[1]}` : '';
        if (
          child.categorySlug?.toLowerCase() === oldLower ||
          cBaseHref === `/category/${oldLower}`
        ) {
          changed = true;
          return {
            ...child,
            categorySlug: newSlug,
            href: `/category/${newSlug}${cQuery}`,
          };
        }
        return child;
      });
    }
    return nextItem;
  });

  if (changed) {
    await doc.save();
    broadcastRealtimeEvent({ domain: 'cms', action: 'navbar_category_updated', scope: 'public' });
  }
}

export async function getStoreSettings() {
  const doc = await ensureStoreSettingsDoc();
  return toStoreSettingsDto(doc);
}

export async function updateStoreSettings(patch: Record<string, unknown>) {
  const doc = await ensureStoreSettingsDoc();
  if (patch.gst && typeof patch.gst === 'object') {
    doc.gst = { ...doc.gst, ...(patch.gst as typeof doc.gst) };
  }
  if (patch.socialLinks && typeof patch.socialLinks === 'object') {
    doc.socialLinks = { ...doc.socialLinks, ...(patch.socialLinks as typeof doc.socialLinks) };
  }
  const rest = { ...patch };
  delete rest.gst;
  delete rest.socialLinks;
  Object.assign(doc, rest);
  await doc.save();
  broadcastRealtimeEvent({ domain: 'settings', action: 'updated', scope: 'public' });
  return toStoreSettingsDto(doc);
}
