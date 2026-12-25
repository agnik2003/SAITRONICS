import { IProduct } from '../models/Product';

export interface ProductSpecFilterInput {
  brands?: string[];
  minPrice?: number;
  maxPrice?: number;
  inStockOnly?: boolean;
  minRating?: number;
  minDiscount?: number;
  minCameraMp?: number;
  maxCameraMp?: number;
  minBatteryMah?: number;
  maxBatteryMah?: number;
  minBatteryHours?: number;
  minChargingW?: number;
  ram?: string[];
  storage?: string[];
  minRefreshRate?: number;
  processor?: string[];
  displayType?: string[];
  features?: string[];
  audioType?: string[];
  minWattage?: number;
}

export interface ProductSpecProfile {
  cameraMp?: number;
  allCameraMps: number[];
  frontCameraMp?: number;
  batteryMah?: number;
  batteryHours?: number;
  chargingWatts?: number;
  ramOptions: string[];
  storageOptions: string[];
  refreshRateHz?: number;
  displayTypes: string[];
  processorTags: string[];
  featureTags: string[];
  audioType?: 'Headphones' | 'Earbuds' | 'Speakers';
  discountPercent: number;
}

function getSpecRecord(product: IProduct | Record<string, unknown>): Record<string, string> {
  const raw = (product as { specifications?: Map<string, string> | Record<string, string> }).specifications;
  if (!raw) return {};
  if (raw instanceof Map) {
    return Object.fromEntries(raw.entries());
  }
  return { ...raw };
}

function findSpecValues(specs: Record<string, string>, patterns: RegExp[]): string[] {
  const out: string[] = [];
  for (const [k, v] of Object.entries(specs)) {
    if (!v) continue;
    if (patterns.some((p) => p.test(k))) {
      out.push(String(v));
    }
  }
  return out;
}

export function extractProductSpecProfile(
  product: IProduct | Record<string, unknown>
): ProductSpecProfile {
  const specs = getSpecRecord(product);
  const name = String((product as { name?: string }).name || '');
  const category = String((product as { category?: string }).category || '').toLowerCase();
  const subCategory = String((product as { subCategory?: string }).subCategory || '').toLowerCase();
  const shortDesc = String((product as { shortDescription?: string }).shortDescription || '');
  const desc = String((product as { description?: string }).description || '');
  const features = Array.isArray((product as { features?: string[] }).features)
    ? (product as { features: string[] }).features
    : [];
  const highlights = Array.isArray((product as { highlights?: string[] }).highlights)
    ? (product as { highlights: string[] }).highlights
    : [];
  const tags = Array.isArray((product as { tags?: string[] }).tags)
    ? (product as { tags: string[] }).tags
    : [];
  const storageVariants = Array.isArray((product as { storageVariants?: string[] }).storageVariants)
    ? (product as { storageVariants: string[] }).storageVariants
    : [];
  const variants = Array.isArray((product as { variants?: Array<{ name?: string; storage?: string }> }).variants)
    ? (product as { variants: Array<{ name?: string; storage?: string }> }).variants
    : [];

  const price = Number((product as { price?: number }).price || 0);
  const originalPrice = Number((product as { originalPrice?: number }).originalPrice || 0);
  const discountPercent =
    originalPrice > price && originalPrice > 0
      ? Math.round(((originalPrice - price) / originalPrice) * 100)
      : 0;

  const fullText = [
    name,
    shortDesc,
    desc,
    ...features,
    ...highlights,
    ...tags,
    ...Object.entries(specs).map(([k, v]) => `${k} ${v}`),
  ]
    .join(' ')
    .toLowerCase();

  // 1. Camera MP (Rear / Main)
  const rearCameraTexts = findSpecValues(specs, [/rear\s*camera/i, /camera\s*system/i, /^camera$/i, /main\s*camera/i]);
  const frontCameraTexts = findSpecValues(specs, [/front\s*camera/i, /selfie/i]);
  const cameraSearchSource =
    rearCameraTexts.length > 0 ? rearCameraTexts.join(' ') : `${shortDesc} ${features.join(' ')}`;

  const mpMatches = Array.from(cameraSearchSource.matchAll(/(\d{1,3})\s*mp\b/gi)).map((m) =>
    Number(m[1])
  );
  const validMps = mpMatches.filter((n) => n >= 2 && n <= 400);
  const cameraMp = validMps.length > 0 ? Math.max(...validMps) : undefined;

  const frontMpMatches = Array.from(frontCameraTexts.join(' ').matchAll(/(\d{1,3})\s*mp\b/gi)).map((m) =>
    Number(m[1])
  );
  const frontCameraMp = frontMpMatches.length > 0 ? Math.max(...frontMpMatches) : undefined;

  // 2. Battery mAh & Battery Hours
  const batteryTexts = findSpecValues(specs, [/battery/i, /power/i, /playtime/i]);
  const batterySource = `${batteryTexts.join(' ')} ${shortDesc} ${features.join(' ')}`;
  const mahMatches = Array.from(batterySource.matchAll(/(\d{3,5})\s*mah\b/gi)).map((m) => Number(m[1]));
  const batteryMah = mahMatches.length > 0 ? Math.max(...mahMatches) : undefined;

  const hourMatches = Array.from(batterySource.matchAll(/(\d{1,3})\s*(?:\+\s*)?(?:hours?|hrs?|h)\b/gi)).map((m) =>
    Number(m[1])
  );
  const batteryHours = hourMatches.length > 0 ? Math.max(...hourMatches) : undefined;

  // 3. Charging / Power Wattage
  const wattageTexts = findSpecValues(specs, [/charging/i, /wattage/i, /power\s*output/i, /battery/i]);
  const wattageSource = `${wattageTexts.join(' ')} ${name} ${shortDesc} ${features.join(' ')}`;
  const wattMatches = Array.from(wattageSource.matchAll(/(\d{2,3})\s*w\b/gi)).map((m) => Number(m[1]));
  const validWatts = wattMatches.filter((w) => w >= 10 && w <= 500);
  const chargingWatts = validWatts.length > 0 ? Math.max(...validWatts) : undefined;

  // 4. RAM & Storage
  const ramSet = new Set<string>();
  const storageSet = new Set<string>();

  const ramTexts = findSpecValues(specs, [/^ram$/i, /^memory$/i, /ram\s*&\s*storage/i, /unified\s*memory/i]);
  const storageTexts = findSpecValues(specs, [/^storage$/i, /internal\s*storage/i, /ram\s*&\s*storage/i, /rom/i]);

  const variantStrings = [
    ...storageVariants,
    ...variants.map((v) => v.storage || v.name || ''),
    ...storageTexts,
    ...ramTexts,
  ].filter(Boolean);

  for (const rawEntry of variantStrings) {
    // Pattern like "16GB+512GB" or "16GB + 1TB"
    const comboMatch = rawEntry.match(/(\d{1,2})\s*GB\s*\+\s*(\d{2,4}\s*(?:GB|TB))/i);
    if (comboMatch) {
      ramSet.add(`${comboMatch[1]}GB`);
      storageSet.add(comboMatch[2].replace(/\s+/g, '').toUpperCase());
      continue;
    }

    // Storage sizes >= 64GB or TB
    const storageMatches = rawEntry.matchAll(/\b(64GB|128GB|256GB|512GB|1TB|2TB|4TB)\b/gi);
    for (const m of storageMatches) {
      storageSet.add(m[1].toUpperCase());
    }

    // Small GB values like 4GB..64GB when explicitly in RAM/Memory context
    if (/\b(ram|memory|ddr|lpddr|unified)\b/i.test(rawEntry) || ramTexts.includes(rawEntry)) {
      const ramMatches = rawEntry.matchAll(/\b(4|6|8|12|16|18|24|32|36|48|64)\s*GB\b/gi);
      for (const m of ramMatches) {
        ramSet.add(`${m[1]}GB`);
      }
    }
  }

  for (const rt of ramTexts) {
    const ramMatches = rt.matchAll(/\b(4|6|8|12|16|18|24|32|36|48|64)\s*GB\b/gi);
    for (const m of ramMatches) {
      ramSet.add(`${m[1]}GB`);
    }
  }

  // Also check features/description for explicit "16GB ... RAM"
  const inlineRamMatches = fullText.matchAll(/\b(4|6|8|12|16|18|24|32|36|48|64)\s*gb\s+(?:lpddr\d*x?\s+|ddr\d*\s+|unified\s+)?ram\b/gi);
  for (const m of inlineRamMatches) {
    ramSet.add(`${m[1]}GB`);
  }

  // 5. Display Refresh Rate & Panel Type
  const displayTexts = findSpecValues(specs, [/display/i, /screen/i, /refresh/i]);
  const displaySource = `${displayTexts.join(' ')} ${shortDesc} ${features.join(' ')}`;
  const hzMatches = Array.from(displaySource.matchAll(/\b(60|90|120|144|165|240)\s*hz\b/gi)).map((m) =>
    Number(m[1])
  );
  const refreshRateHz = hzMatches.length > 0 ? Math.max(...hzMatches) : undefined;

  const displayTypes: string[] = [];
  if (/tandem\s*oled/i.test(displaySource)) displayTypes.push('Tandem OLED');
  if (/amoled/i.test(displaySource)) displayTypes.push('AMOLED');
  if (/\boled\b|\bpoled\b/i.test(displaySource)) displayTypes.push('OLED');
  if (/liquid\s*retina\s*xdr/i.test(displaySource)) displayTypes.push('Liquid Retina XDR');
  else if (/liquid\s*retina|super\s*retina/i.test(displaySource)) displayTypes.push('Retina Display');
  if (/ltpo/i.test(displaySource)) displayTypes.push('LTPO');
  if (/\bips\b/i.test(displaySource)) displayTypes.push('IPS');

  // 6. Processor / Chipset Family
  const procTexts = findSpecValues(specs, [/processor/i, /chip/i, /cpu/i, /gpu/i]);
  const procSource = `${procTexts.join(' ')} ${name} ${shortDesc}`;
  const processorTags: string[] = [];
  if (/snapdragon/i.test(procSource)) processorTags.push('Snapdragon');
  if (/\ba1[5-9]\b|\ba\d+\s*pro\b/i.test(procSource)) processorTags.push('Apple A-Series');
  if (/\bm[1-5](?:\s*pro|\s*max|\s*ultra)?\b/i.test(procSource)) processorTags.push('Apple M-Series');
  if (/dimensity/i.test(procSource)) processorTags.push('MediaTek Dimensity');
  if (/tensor/i.test(procSource)) processorTags.push('Google Tensor');
  if (/kirin/i.test(procSource)) processorTags.push('Huawei Kirin');
  if (/intel|core\s*ultra|core\s*i[579]/i.test(procSource)) processorTags.push('Intel Core');
  if (/ryzen/i.test(procSource)) processorTags.push('AMD Ryzen');
  if (/exynos|s9\s*sip/i.test(procSource)) processorTags.push('Wearable SiP');
  if (/rtx/i.test(procSource)) processorTags.push('NVIDIA RTX');

  // 7. Essential Features
  const featureTags: string[] = [];
  if (/\b5g\b/i.test(fullText) || (category === 'smartphones' && price >= 25000)) {
    featureTags.push('5G');
  }
  if (/\banc\b|noise\s*cancel/i.test(fullText)) featureTags.push('ANC');
  if (/ldac|hi-res|high-resolution/i.test(fullText)) featureTags.push('Hi-Res Audio');
  if (/spatial\s*audio/i.test(fullText)) featureTags.push('Spatial Audio');
  if (/ip68|ip67|ip54|ip48|5atm|100m\s*water|waterproof|water\s*resistant/i.test(fullText)) {
    featureTags.push('Water Resistant');
  }
  if (/titanium/i.test(fullText)) featureTags.push('Titanium Build');
  if (/sapphire/i.test(fullText)) featureTags.push('Sapphire Crystal');
  if (/wireless\s*charg|magsafe|airvooc/i.test(fullText)) featureTags.push('Wireless Charging');
  if (/ganprime|\bgan\b/i.test(fullText)) featureTags.push('GaN Fast Power');
  if (/foldable|\bfold\b/i.test(fullText)) featureTags.push('Foldable');
  if ((chargingWatts && chargingWatts >= 30) || /fast\s*charg|supercharge|supervooc|turbopower|flash\s*charg/i.test(fullText)) {
    featureTags.push('Fast Charging');
  }
  if (/rtx\s*\d{4}/i.test(fullText)) featureTags.push('Dedicated RTX GPU');

  // 8. Audio Sub-type
  let audioType: ProductSpecProfile['audioType'];
  if (subCategory.includes('headphone') || tags.includes('headphones') || /headphone|wh-1000/i.test(name)) {
    audioType = 'Headphones';
  } else if (subCategory.includes('earbud') || tags.includes('earbuds') || /earbud|airpods|wf-1000/i.test(name)) {
    audioType = 'Earbuds';
  } else if (subCategory.includes('speaker') || tags.includes('speakers') || /speaker|stanmore|emberton/i.test(name)) {
    audioType = 'Speakers';
  }

  return {
    cameraMp,
    allCameraMps: validMps,
    frontCameraMp,
    batteryMah,
    batteryHours,
    chargingWatts,
    ramOptions: Array.from(ramSet),
    storageOptions: Array.from(storageSet),
    refreshRateHz,
    displayTypes: Array.from(new Set(displayTypes)),
    processorTags: Array.from(new Set(processorTags)),
    featureTags: Array.from(new Set(featureTags)),
    audioType,
    discountPercent,
  };
}

export interface CriterionEvaluation {
  matched: boolean;
  matchedLabel?: string;
  unmatchedLabel?: string;
}

export function evaluateProductAgainstSpecFilters(
  product: IProduct | Record<string, unknown>,
  profile: ProductSpecProfile,
  filters: ProductSpecFilterInput
): {
  matchesAll: boolean;
  matchedCriteria: string[];
  unmatchedCriteria: string[];
  totalChecked: number;
} {
  const matchedCriteria: string[] = [];
  const unmatchedCriteria: string[] = [];
  const price = Number((product as { price?: number }).price || 0);
  const brand = String((product as { brand?: string }).brand || '');
  const rating = Number((product as { rating?: number }).rating || 0);
  const inStock = Boolean((product as { inStock?: boolean }).inStock) && Number((product as { stockCount?: number }).stockCount || 0) > 0;
  const stockCount = Number((product as { stockCount?: number }).stockCount || 0);

  // 1. Price range
  if (filters.minPrice !== undefined || filters.maxPrice !== undefined) {
    const minOk = filters.minPrice === undefined || price >= filters.minPrice;
    const maxOk = filters.maxPrice === undefined || price <= filters.maxPrice;
    if (minOk && maxOk) {
      matchedCriteria.push(`Price: ₹${price.toLocaleString('en-IN')} (within range)`);
    } else if (!minOk && filters.minPrice !== undefined) {
      unmatchedCriteria.push(
        `Price ₹${price.toLocaleString('en-IN')} (below min ₹${filters.minPrice.toLocaleString('en-IN')})`
      );
    } else if (!maxOk && filters.maxPrice !== undefined) {
      unmatchedCriteria.push(
        `Price ₹${price.toLocaleString('en-IN')} (₹${(price - filters.maxPrice).toLocaleString('en-IN')} above ₹${filters.maxPrice.toLocaleString('en-IN')})`
      );
    }
  }

  // 2. Brands
  if (filters.brands && filters.brands.length > 0) {
    const brandMatched = filters.brands.some(
      (b) => b.toLowerCase() === brand.toLowerCase()
    );
    if (brandMatched) {
      matchedCriteria.push(`Brand: ${brand}`);
    } else {
      unmatchedCriteria.push(`Brand: ${brand} (selected ${filters.brands.join(', ')})`);
    }
  }

  // 3. In Stock
  if (filters.inStockOnly) {
    if (inStock) {
      matchedCriteria.push(`In Stock (${stockCount} units)`);
    } else {
      unmatchedCriteria.push('Out of Stock');
    }
  }

  // 4. Rating
  if (filters.minRating !== undefined) {
    if (rating >= filters.minRating) {
      matchedCriteria.push(`Rating: ${rating.toFixed(1)}★ (≥ ${filters.minRating}★)`);
    } else {
      unmatchedCriteria.push(`Rating: ${rating.toFixed(1)}★ (below ${filters.minRating}★)`);
    }
  }

  // 5. Discount
  if (filters.minDiscount !== undefined) {
    if (profile.discountPercent >= filters.minDiscount) {
      matchedCriteria.push(`Discount: ${profile.discountPercent}% OFF (≥ ${filters.minDiscount}%)`);
    } else {
      unmatchedCriteria.push(
        profile.discountPercent > 0
          ? `Discount: ${profile.discountPercent}% OFF (below ${filters.minDiscount}%)`
          : `No discount (requested ${filters.minDiscount}%+ OFF)`
      );
    }
  }

  // 6. Camera MP
  if (filters.minCameraMp !== undefined || filters.maxCameraMp !== undefined) {
    const mp = profile.cameraMp;
    const minOk = filters.minCameraMp === undefined || (mp !== undefined && mp >= filters.minCameraMp);
    const maxOk = filters.maxCameraMp === undefined || (mp !== undefined && mp <= filters.maxCameraMp);
    const rangeLabel =
      filters.minCameraMp !== undefined && filters.maxCameraMp !== undefined
        ? `${filters.minCameraMp}–${filters.maxCameraMp}MP`
        : filters.minCameraMp !== undefined
        ? `${filters.minCameraMp}MP+`
        : `up to ${filters.maxCameraMp}MP`;

    if (mp !== undefined && minOk && maxOk) {
      matchedCriteria.push(`Camera: ${mp}MP (matches ${rangeLabel})`);
    } else if (mp !== undefined) {
      unmatchedCriteria.push(`Camera: ${mp}MP (outside ${rangeLabel})`);
    } else {
      unmatchedCriteria.push(`Camera spec not listed (requested ${rangeLabel})`);
    }
  }

  // 7. Battery mAh
  if (filters.minBatteryMah !== undefined || filters.maxBatteryMah !== undefined) {
    const mah = profile.batteryMah;
    const minOk = filters.minBatteryMah === undefined || (mah !== undefined && mah >= filters.minBatteryMah);
    const maxOk = filters.maxBatteryMah === undefined || (mah !== undefined && mah <= filters.maxBatteryMah);
    const rangeLabel =
      filters.minBatteryMah !== undefined && filters.maxBatteryMah !== undefined
        ? `${filters.minBatteryMah}–${filters.maxBatteryMah} mAh`
        : filters.minBatteryMah !== undefined
        ? `${filters.minBatteryMah}+ mAh`
        : `up to ${filters.maxBatteryMah} mAh`;

    if (mah !== undefined && minOk && maxOk) {
      matchedCriteria.push(`Battery: ${mah} mAh (matches ${rangeLabel})`);
    } else if (mah !== undefined) {
      unmatchedCriteria.push(`Battery: ${mah} mAh (outside ${rangeLabel})`);
    } else {
      unmatchedCriteria.push(`Battery mAh not applicable (requested ${rangeLabel})`);
    }
  }

  // 8. Battery Hours (Audio / Watches / Laptops)
  if (filters.minBatteryHours !== undefined) {
    const hrs = profile.batteryHours;
    if (hrs !== undefined && hrs >= filters.minBatteryHours) {
      matchedCriteria.push(`Battery Life: ${hrs}h+ (≥ ${filters.minBatteryHours}h)`);
    } else if (hrs !== undefined) {
      unmatchedCriteria.push(`Battery Life: ${hrs}h (below ${filters.minBatteryHours}h)`);
    } else {
      unmatchedCriteria.push(`Playtime/Hours not specified (requested ${filters.minBatteryHours}h+)`);
    }
  }

  // 9. Charging / Output Wattage
  const requestedWatts = filters.minChargingW ?? filters.minWattage;
  if (requestedWatts !== undefined) {
    const w = profile.chargingWatts;
    if (w !== undefined && w >= requestedWatts) {
      matchedCriteria.push(`Charging / Power: ${w}W (≥ ${requestedWatts}W)`);
    } else if (w !== undefined) {
      unmatchedCriteria.push(`Charging / Power: ${w}W (below ${requestedWatts}W)`);
    } else {
      unmatchedCriteria.push(`Wattage not listed (requested ${requestedWatts}W+)`);
    }
  }

  // 10. RAM
  if (filters.ram && filters.ram.length > 0) {
    const matchedRam = profile.ramOptions.filter((r) =>
      filters.ram!.some((req) => req.toUpperCase() === r.toUpperCase())
    );
    if (matchedRam.length > 0) {
      matchedCriteria.push(`RAM: ${matchedRam.join(' / ')}`);
    } else {
      unmatchedCriteria.push(
        profile.ramOptions.length > 0
          ? `RAM: ${profile.ramOptions.join('/')} (requested ${filters.ram.join('/')})`
          : `RAM not listed (requested ${filters.ram.join('/')})`
      );
    }
  }

  // 11. Storage
  if (filters.storage && filters.storage.length > 0) {
    const matchedStorage = profile.storageOptions.filter((s) =>
      filters.storage!.some((req) => req.toUpperCase() === s.toUpperCase())
    );
    if (matchedStorage.length > 0) {
      matchedCriteria.push(`Storage: ${matchedStorage.join(' / ')}`);
    } else {
      unmatchedCriteria.push(
        profile.storageOptions.length > 0
          ? `Storage: ${profile.storageOptions.join('/')} (requested ${filters.storage.join('/')})`
          : `Storage not listed (requested ${filters.storage.join('/')})`
      );
    }
  }

  // 12. Display Refresh Rate
  if (filters.minRefreshRate !== undefined) {
    const hz = profile.refreshRateHz;
    if (hz !== undefined && hz >= filters.minRefreshRate) {
      matchedCriteria.push(`Display: ${hz}Hz (≥ ${filters.minRefreshRate}Hz)`);
    } else if (hz !== undefined) {
      unmatchedCriteria.push(`Display: ${hz}Hz (below ${filters.minRefreshRate}Hz)`);
    } else {
      unmatchedCriteria.push(`Refresh rate not specified (requested ${filters.minRefreshRate}Hz+)`);
    }
  }

  // 13. Display Type
  if (filters.displayType && filters.displayType.length > 0) {
    const matchedDisp = profile.displayTypes.filter((d) =>
      filters.displayType!.some((req) => req.toLowerCase() === d.toLowerCase())
    );
    if (matchedDisp.length > 0) {
      matchedCriteria.push(`Display Panel: ${matchedDisp.join(' / ')}`);
    } else {
      unmatchedCriteria.push(`Display: ${profile.displayTypes[0] || 'Standard'} (requested ${filters.displayType.join('/')})`);
    }
  }

  // 14. Processor
  if (filters.processor && filters.processor.length > 0) {
    const matchedProc = profile.processorTags.filter((p) =>
      filters.processor!.some((req) => p.toLowerCase().includes(req.toLowerCase()) || req.toLowerCase().includes(p.toLowerCase()))
    );
    if (matchedProc.length > 0) {
      matchedCriteria.push(`Processor: ${matchedProc.join(', ')}`);
    } else {
      unmatchedCriteria.push(
        profile.processorTags.length > 0
          ? `Processor: ${profile.processorTags[0]} (requested ${filters.processor.join('/')})`
          : `Processor mismatch (requested ${filters.processor.join('/')})`
      );
    }
  }

  // 15. Essential Features (require all selected feature tags, or track individually)
  if (filters.features && filters.features.length > 0) {
    for (const feat of filters.features) {
      const hasFeat = profile.featureTags.some(
        (f) => f.toLowerCase() === feat.toLowerCase()
      );
      if (hasFeat) {
        matchedCriteria.push(`Feature: ${feat}`);
      } else {
        unmatchedCriteria.push(`Missing: ${feat}`);
      }
    }
  }

  // 16. Audio Type
  if (filters.audioType && filters.audioType.length > 0) {
    const matchedAudio =
      profile.audioType &&
      filters.audioType.some((a) => a.toLowerCase() === profile.audioType!.toLowerCase());
    if (matchedAudio) {
      matchedCriteria.push(`Audio Type: ${profile.audioType}`);
    } else {
      unmatchedCriteria.push(
        `Audio Type: ${profile.audioType || 'Other'} (requested ${filters.audioType.join('/')})`
      );
    }
  }

  const totalChecked = matchedCriteria.length + unmatchedCriteria.length;
  return {
    matchesAll: unmatchedCriteria.length === 0,
    matchedCriteria,
    unmatchedCriteria,
    totalChecked,
  };
}

export function buildCatalogFacets(products: Array<IProduct | Record<string, unknown>>) {
  const inStockProducts = products.filter(
    (p) => Boolean((p as { inStock?: boolean }).inStock) && Number((p as { stockCount?: number }).stockCount || 0) > 0
  );
  const priceSource = inStockProducts.length > 0 ? inStockProducts : products;
  const prices = priceSource
    .map((p) => Number((p as { price?: number }).price || 0))
    .filter((p) => Number.isFinite(p) && p > 0);

  const rawMin = prices.length > 0 ? Math.min(...prices) : 0;
  const rawMax = prices.length > 0 ? Math.max(...prices) : 200000;
  const minInStock = Math.floor(rawMin / 100) * 100;
  const maxInStock = Math.max(minInStock + 100, Math.ceil(rawMax / 100) * 100);

  const brandCountMap = new Map<string, number>();
  const cameraMpSet = new Set<number>();
  const batteryMahList: number[] = [];
  const ramSet = new Set<string>();
  const storageSet = new Set<string>();
  const processorSet = new Set<string>();
  const displaySet = new Set<string>();
  const refreshSet = new Set<number>();
  const featureSet = new Set<string>();
  const audioTypeSet = new Set<string>();
  const wattageList: number[] = [];

  for (const prod of products) {
    const brandName = String((prod as { brand?: string }).brand || '').trim();
    if (brandName) {
      brandCountMap.set(brandName, (brandCountMap.get(brandName) || 0) + 1);
    }
    const profile = extractProductSpecProfile(prod);
    if (profile.cameraMp) cameraMpSet.add(profile.cameraMp);
    if (profile.batteryMah) batteryMahList.push(profile.batteryMah);
    profile.ramOptions.forEach((r) => ramSet.add(r));
    profile.storageOptions.forEach((s) => storageSet.add(s));
    profile.processorTags.forEach((p) => processorSet.add(p));
    profile.displayTypes.forEach((d) => displaySet.add(d));
    if (profile.refreshRateHz) refreshSet.add(profile.refreshRateHz);
    profile.featureTags.forEach((f) => featureSet.add(f));
    if (profile.audioType) audioTypeSet.add(profile.audioType);
    if (profile.chargingWatts) wattageList.push(profile.chargingWatts);
  }

  const sortStorage = (a: string, b: string) => {
    const toGb = (s: string) => (s.endsWith('TB') ? parseInt(s, 10) * 1024 : parseInt(s, 10));
    return toGb(a) - toGb(b);
  };

  const sortRam = (a: string, b: string) => parseInt(a, 10) - parseInt(b, 10);

  const cameraMps = Array.from(cameraMpSet).sort((a, b) => a - b);

  return {
    priceBounds: {
      minInStock,
      maxInStock,
      rawMinInStock: rawMin,
      rawMaxInStock: rawMax,
      step: 100 as const,
      inStockCount: inStockProducts.length,
    },
    brands: Array.from(brandCountMap.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)),
    cameraMpRange:
      cameraMps.length > 0
        ? { min: Math.min(...cameraMps), max: Math.max(...cameraMps), options: cameraMps }
        : undefined,
    batteryMahRange:
      batteryMahList.length > 0
        ? { min: Math.min(...batteryMahList), max: Math.max(...batteryMahList) }
        : undefined,
    wattageRange:
      wattageList.length > 0
        ? { min: Math.min(...wattageList), max: Math.max(...wattageList) }
        : undefined,
    ramOptions: Array.from(ramSet).sort(sortRam),
    storageOptions: Array.from(storageSet).sort(sortStorage),
    processorOptions: Array.from(processorSet).sort(),
    displayOptions: Array.from(displaySet).sort(),
    refreshRateOptions: Array.from(refreshSet).sort((a, b) => a - b),
    featureOptions: Array.from(featureSet).sort(),
    audioTypeOptions: Array.from(audioTypeSet).sort(),
  };
}
