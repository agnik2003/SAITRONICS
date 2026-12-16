import { ISiteContent, SiteContent } from '../models/SiteContent';
import { IStoreSettings, StoreSettings } from '../models/StoreSettings';
import { DEFAULT_SITE_CONTENT, DEFAULT_STORE_SETTINGS } from '../seed/cmsSeedData';
import { BadRequestError, NotFoundError } from '../utils/appError';

function toSiteContentDto(doc: ISiteContent) {
  const obj = doc.toObject();
  return {
    announcementBar: obj.announcementBar,
    heroSlides: [...(obj.heroSlides || [])].sort((a, b) => a.order - b.order),
    sectionsVisibility: obj.sectionsVisibility,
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

async function ensureSiteContentDoc(): Promise<ISiteContent> {
  let doc = await SiteContent.findOne({ singletonKey: 'default' });
  if (!doc) {
    doc = await SiteContent.create(DEFAULT_SITE_CONTENT);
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
  return toSiteContentDto(doc);
}

export async function updateSectionsVisibility(patch: Record<string, boolean | undefined>) {
  const doc = await ensureSiteContentDoc();
  Object.entries(patch).forEach(([key, val]) => {
    if (typeof val === 'boolean' && key in doc.sectionsVisibility) {
      (doc.sectionsVisibility as Record<string, boolean>)[key] = val;
    }
  });
  await doc.save();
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
  return toSiteContentDto(doc);
}

export async function updateSiteContent(patch: Record<string, unknown>) {
  const doc = await ensureSiteContentDoc();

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
  return toSiteContentDto(doc);
}

export async function resetSiteContent(
  section: 'hero' | 'announcement' | 'launches' | 'featured' | 'collections' | 'bestsellers' | 'all'
) {
  const doc = await ensureSiteContentDoc();

  if (section === 'hero') {
    doc.heroSlides = DEFAULT_SITE_CONTENT.heroSlides;
  } else if (section === 'announcement') {
    doc.announcementBar = { ...DEFAULT_SITE_CONTENT.announcementBar };
  } else if (section === 'launches') {
    doc.newLaunchesHeading = { ...DEFAULT_SITE_CONTENT.newLaunchesHeading };
  } else if (section === 'featured') {
    doc.featuredHeading = { ...DEFAULT_SITE_CONTENT.featuredHeading };
  } else if (section === 'collections') {
    doc.featuredCollections = DEFAULT_SITE_CONTENT.featuredCollections;
  } else if (section === 'bestsellers') {
    doc.bestsellersHeading = { ...DEFAULT_SITE_CONTENT.bestsellersHeading };
  } else {
    Object.assign(doc, DEFAULT_SITE_CONTENT);
  }

  await doc.save();
  return toSiteContentDto(doc);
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
  return toStoreSettingsDto(doc);
}
