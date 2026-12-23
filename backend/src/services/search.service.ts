import { Category } from '../models/Category';
import { IProduct } from '../models/Product';
import { expandCategoryAliases } from '../utils/categoryAlias';

export interface ParsedSmartQuery {
  raw: string;
  normalizedPhrase: string;
  collapsedPhrase: string;
  tokens: string[];
  minPrice?: number;
  maxPrice?: number;
  categoryAliases: string[];
  detectedCategoryLabel?: string;
  detectedBrand?: string;
  tierFilter?: 'new' | 'featured' | 'bestseller' | 'premium' | 'audio';
}

const STOP_WORDS = new Set([
  'a',
  'an',
  'the',
  'and',
  'or',
  'for',
  'with',
  'in',
  'on',
  'of',
  'to',
  'at',
  'by',
  'under',
  'below',
  'less',
  'than',
  'within',
  'upto',
  'up',
  'max',
  'maximum',
  'above',
  'over',
  'more',
  'min',
  'minimum',
  'between',
  'from',
  'around',
  'near',
  'budget',
  'price',
  'cost',
  'rs',
  'inr',
  'rupees',
  'best',
  'good',
  'top',
  'nice',
  'model',
  'models',
  'device',
  'devices',
  'buy',
  'show',
  'me',
  'find',
]);

const CATEGORY_KEYWORD_MAP: Array<{
  keywords: string[];
  slug: string;
  label: string;
}> = [
  {
    keywords: ['smartphone', 'smartphones', 'phone', 'phones', 'mobile', 'mobiles', 'cellphone'],
    slug: 'smartphones',
    label: 'Smartphones',
  },
  {
    keywords: ['laptop', 'laptops', 'notebook', 'notebooks', 'ultrabook', 'ultrabooks', 'leptop', 'lptop'],
    slug: 'laptops',
    label: 'Laptops',
  },
  {
    keywords: ['tablet', 'tablets', 'tab', 'tabs', 'ipad', 'ipads'],
    slug: 'tablets',
    label: 'Tablets',
  },
  {
    keywords: ['smartwatch', 'smartwatches', 'watch', 'watches', 'wearable', 'wearables'],
    slug: 'smartwatches',
    label: 'Smartwatches',
  },
  {
    keywords: ['headphone', 'headphones', 'headset', 'audio', 'hifi', 'anc'],
    slug: 'audio',
    label: 'Audio & Headphones',
  },
  {
    keywords: ['earbud', 'earbuds', 'tws', 'earphone', 'earphones', 'pods'],
    slug: 'earbuds',
    label: 'Earbuds',
  },
  {
    keywords: ['speaker', 'speakers', 'soundbar', 'bluetooth speaker'],
    slug: 'speakers',
    label: 'Speakers',
  },
  {
    keywords: ['accessory', 'accessories', 'charger', 'chargers', 'cable', 'cables', 'gan', 'adapter'],
    slug: 'accessories',
    label: 'Accessories',
  },
];

// Common multi-word / shorthand / phonetic normalizations for electronics
const PHRASE_REWRITES: Array<[RegExp, string]> = [
  [/\bi\s+phones?\b/gi, 'iphone'],
  [/\bifones?\b/gi, 'iphone'],
  [/\bmack?\s+books?\b/gi, 'macbook'],
  [/\bair\s+pods?\b/gi, 'airpods'],
  [/\bone\s+plus\b/gi, 'oneplus'],
  [/\bsam\s+sung\b/gi, 'samsung'],
  [/\bsmart\s+watch(?:es)?\b/gi, 'smartwatch'],
  [/\bsmart\s+phones?\b/gi, 'smartphone'],
  [/\bi\s+pads?\b/gi, 'ipad'],
  [/\bgalaxy\s+s\s*(\d+)/gi, 'galaxy s$1'],
  [/\bs\s*24\s*u\b/gi, 's24 ultra'],
];

const KNOWN_VOCABULARY = [
  'iphone',
  'apple',
  'samsung',
  'galaxy',
  'ultra',
  'huawei',
  'mate',
  'oneplus',
  'google',
  'pixel',
  'xiaomi',
  'vivo',
  'oppo',
  'realme',
  'motorola',
  'sony',
  'dell',
  'xps',
  'asus',
  'marshall',
  'anker',
  'macbook',
  'ipad',
  'airpods',
  'smartwatch',
  'smartphone',
  'laptop',
  'tablet',
  'headphones',
  'earbuds',
  'speaker',
  'titanium',
  'pro',
  'max',
  'flagship',
  'gaming',
  'camera',
  'battery',
  'wireless',
  'ceramic',
  'fold',
  'grandmom',
  'grandma',
  'grandmother',
  'grandpa',
  'grandfather',
  'grandparents',
  'elderly',
  'senior',
  'seniors',
  'parents',
  'mother',
  'father',
  'student',
  'coding',
  'study',
  'office',
  'business',
  'calls',
  'smooth',
  'reliable',
  'travel',
  'vlogging',
];

const KNOWN_BRAND_ALIASES: Record<string, string> = {
  apple: 'apple',
  iphone: 'apple',
  iphones: 'apple',
  ipad: 'apple',
  ipads: 'apple',
  macbook: 'apple',
  airpods: 'apple',
  huawei: 'huawei',
  samsung: 'samsung',
  galaxy: 'samsung',
  oneplus: 'oneplus',
  google: 'google',
  pixel: 'google',
  xiaomi: 'xiaomi',
  vivo: 'vivo',
  oppo: 'oppo',
  realme: 'realme',
  motorola: 'motorola',
  sony: 'sony',
  dell: 'dell',
  xps: 'dell',
  marshall: 'marshall',
  anker: 'anker',
  asus: 'asus',
  rog: 'asus',
};

const BRAND_ONLY_WORDS = new Set([
  'apple',
  'huawei',
  'samsung',
  'oneplus',
  'google',
  'xiaomi',
  'vivo',
  'oppo',
  'realme',
  'motorola',
  'sony',
  'dell',
  'marshall',
  'anker',
  'asus',
]);

const INTENT_FALLBACK_KEYWORDS = new Set([
  'grandmom',
  'grandma',
  'grandmother',
  'grandpa',
  'grandfather',
  'grandparents',
  'elderly',
  'senior',
  'seniors',
  'parents',
  'mother',
  'father',
  'mom',
  'dad',
  'easy',
  'simple',
  'calls',
  'calling',
  'smooth',
  'reliable',
  'student',
  'study',
  'coding',
  'office',
  'business',
  'travel',
  'daily',
  'everyday',
  'gift',
]);

function parseAmount(rawNumber: string, unit?: string): number | undefined {
  const num = Number(rawNumber.replace(/,/g, ''));
  if (!Number.isFinite(num) || num <= 0) return undefined;
  const u = (unit || '').toLowerCase();
  if (u === 'k') return Math.round(num * 1000);
  if (u === 'lakh' || u === 'lakhs' || u === 'lac' || u === 'lacs' || u === 'l') {
    return Math.round(num * 100000);
  }
  return Math.round(num);
}

function normalizeForPhonetic(value: string): string {
  return value
    .toLowerCase()
    .replace(/ph/g, 'f')
    .replace(/([a-z])\1+/g, '$1')
    .replace(/[^a-z0-9]/g, '');
}

/**
 * Damerau-Levenshtein edit distance (supports adjacent transpositions like "iphoen" <-> "iphone").
 */
export function damerauLevenshtein(a: string, b: string): number {
  const alen = a.length;
  const blen = b.length;
  if (alen === 0) return blen;
  if (blen === 0) return alen;

  const dp: number[][] = Array.from({ length: alen + 1 }, () =>
    new Array<number>(blen + 1).fill(0)
  );

  for (let i = 0; i <= alen; i++) dp[i][0] = i;
  for (let j = 0; j <= blen; j++) dp[0][j] = j;

  for (let i = 1; i <= alen; i++) {
    for (let j = 1; j <= blen; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let val = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost
      );
      if (
        i > 1 &&
        j > 1 &&
        a[i - 1] === b[j - 2] &&
        a[i - 2] === b[j - 1]
      ) {
        val = Math.min(val, dp[i - 2][j - 2] + 1);
      }
      dp[i][j] = val;
    }
  }

  return dp[alen][blen];
}

function maxEditsForLength(len: number): number {
  if (len <= 2) return 0;
  if (len <= 5) return 1;
  return 2;
}

export function parseSmartSearchQuery(rawQuery: string): ParsedSmartQuery {
  let working = rawQuery.trim().toLowerCase();
  for (const [pattern, replacement] of PHRASE_REWRITES) {
    working = working.replace(pattern, replacement);
  }

  let minPrice: number | undefined;
  let maxPrice: number | undefined;

  // Between X and Y / X to Y / X - Y
  const rangePattern =
    /(?:between\s+)?(?:₹|rs\.?|inr)?\s*(\d+(?:,\d+)*(?:\.\d+)?)\s*(k|lakhs?|lacs?|l)?\s*(?:and|to|-)\s*(?:₹|rs\.?|inr)?\s*(\d+(?:,\d+)*(?:\.\d+)?)\s*(k|lakhs?|lacs?|l)?\b/gi;
  working = working.replace(rangePattern, (full, n1, u1, n2, u2) => {
    const effectiveU1 = u1 || u2;
    const p1 = parseAmount(n1, effectiveU1);
    const p2 = parseAmount(n2, u2);
    if (p1 && p2 && (effectiveU1 || u2 || p1 >= 1000)) {
      minPrice = Math.min(p1, p2);
      maxPrice = Math.max(p1, p2);
      return ' ';
    }
    return full;
  });

  // Under / below / less than / within / upto / <= X
  const maxPattern =
    /(?:under|below|less\s+than|within|upto|up\s+to|max(?:imum)?|<=|<)\s*(?:₹|rs\.?|inr)?\s*(\d+(?:,\d+)*(?:\.\d+)?)\s*(k|lakhs?|lacs?|l)?\b/gi;
  working = working.replace(maxPattern, (full, num, unit) => {
    const val = parseAmount(num, unit);
    if (val && (unit || val >= 500)) {
      maxPrice = maxPrice !== undefined ? Math.min(maxPrice, val) : val;
      return ' ';
    }
    return full;
  });

  // Above / over / more than / >= X
  const minPattern =
    /(?:above|over|more\s+than|greater\s+than|min(?:imum)?|>=|>)\s*(?:₹|rs\.?|inr)?\s*(\d+(?:,\d+)*(?:\.\d+)?)\s*(k|lakhs?|lacs?|l)?\b/gi;
  working = working.replace(minPattern, (full, num, unit) => {
    const val = parseAmount(num, unit);
    if (val && (unit || val >= 500)) {
      minPrice = minPrice !== undefined ? Math.max(minPrice, val) : val;
      return ' ';
    }
    return full;
  });

  // Detect category intent words
  let categoryAliases: string[] = [];
  let detectedCategoryLabel: string | undefined;

  // Preserve specific brand-device keywords like "iphone" / "ipad" / "macbook" as search tokens too
  const rawTokens = working
    .replace(/[₹,?!()[\]{}]/g, ' ')
    .split(/\s+/)
    .map((t) => t.trim())
    .filter(Boolean);

  for (const tok of rawTokens) {
    for (const entry of CATEGORY_KEYWORD_MAP) {
      if (entry.keywords.includes(tok)) {
        categoryAliases = expandCategoryAliases(entry.slug);
        detectedCategoryLabel = entry.label;
        break;
      }
    }
    if (categoryAliases.length > 0) break;
  }

  // Detect tier intent words
  let tierFilter: ParsedSmartQuery['tierFilter'];
  if (/\b(flagship)\b/.test(working)) tierFilter = 'featured';
  else if (/\b(bestsellers?|best\s+selling|most\s+selling|top\s+selling|popular)\b/.test(working)) {
    tierFilter = 'bestseller';
  } else if (/\b(newly\s+launched|latest|new\s+launch)\b/.test(working)) {
    tierFilter = 'new';
  } else if (/\b(premium|luxury|ultimate)\b/.test(working)) {
    tierFilter = 'premium';
  }

  // Build search tokens (keep meaningful words, drop generic category words only if another specific token or price/category exists)
  const genericCategoryOnlyWords = new Set([
    'phone',
    'phones',
    'mobile',
    'mobiles',
    'smartphone',
    'smartphones',
    'laptop',
    'laptops',
    'notebook',
    'notebooks',
    'tablet',
    'tablets',
    'watch',
    'watches',
    'smartwatch',
    'smartwatches',
    'headphone',
    'headphones',
    'earbud',
    'earbuds',
    'speaker',
    'speakers',
    'accessory',
    'accessories',
  ]);

  const meaningfulTokens: string[] = [];
  for (const tok of rawTokens) {
    const clean = tok.replace(/[^a-z0-9.+-]/g, '');
    if (!clean) continue;
    if (STOP_WORDS.has(clean)) continue;
    // If we already extracted a category intent (e.g. "phone under 50k"),
    // don't require the literal word "phone" inside product title ("Galaxy S24 Ultra" doesn't contain "phone"!)
    if (categoryAliases.length > 0 && genericCategoryOnlyWords.has(clean)) {
      continue;
    }
    meaningfulTokens.push(clean);
  }

  let detectedBrand: string | undefined;
  for (const tok of rawTokens) {
    const clean = tok.replace(/[^a-z0-9]/g, '');
    if (KNOWN_BRAND_ALIASES[clean]) {
      detectedBrand = KNOWN_BRAND_ALIASES[clean];
      break;
    }
  }

  const normalizedPhrase = meaningfulTokens.join(' ');
  const collapsedPhrase = meaningfulTokens.join('');

  return {
    raw: rawQuery.trim(),
    normalizedPhrase,
    collapsedPhrase,
    tokens: meaningfulTokens,
    minPrice,
    maxPrice,
    categoryAliases,
    detectedCategoryLabel,
    detectedBrand,
    tierFilter,
  };
}

function tokenMatchesWord(
  queryToken: string,
  candidateWord: string,
  allowFuzzy = true
): number {
  if (!queryToken || !candidateWord) return 0;
  if (candidateWord === queryToken) return 1.0;

  const qHasDigit = /\d/.test(queryToken);
  if (qHasDigit) {
    // Numeric/alphanumeric model tokens (e.g. "s26", "15", "16") must NOT fuzzy-match
    // different numbers (e.g. "s24" or "15" vs "6")
    if (/^\d+$/.test(queryToken) && /^\d+$/.test(candidateWord)) {
      return candidateWord === queryToken ? 1.0 : 0;
    }
    if (candidateWord.startsWith(queryToken)) {
      const rest = candidateWord.slice(queryToken.length);
      if (!rest || !/^\d/.test(rest)) return 0.9;
    }
    return 0;
  }

  if (candidateWord.startsWith(queryToken)) return 0.9;
  if (queryToken.length >= 3 && candidateWord.includes(queryToken)) {
    // Do not let "phone" substring match count if query is "iphone" etc. (already won't because "phone".includes("iphone") is false)
    return 0.75;
  }

  const qPhon = normalizeForPhonetic(queryToken);
  const cPhon = normalizeForPhonetic(candidateWord);

  // Prevent "iphone" / "ifone" / "ipone" from fuzzy-matching generic "phone" / "phones"
  if (
    (qPhon === 'ifone' || qPhon === 'ipone' || queryToken === 'iphone') &&
    /^fones?$/.test(cPhon)
  ) {
    return 0;
  }

  if (qPhon.length >= 3 && cPhon.length >= 3) {
    if (cPhon === qPhon) return 0.92;
    if (cPhon.startsWith(qPhon)) return 0.82;
    if (cPhon.includes(qPhon)) return 0.7;
  }

  if (!allowFuzzy) return 0;

  const maxDist = maxEditsForLength(queryToken.length);
  if (maxDist > 0 && Math.abs(queryToken.length - candidateWord.length) <= maxDist) {
    const dist = damerauLevenshtein(queryToken, candidateWord);
    if (dist <= maxDist) {
      return dist === 1 ? 0.72 : 0.58;
    }
    if (qPhon.length >= 3 && cPhon.length >= 3) {
      const phonDist = damerauLevenshtein(qPhon, cPhon);
      if (phonDist <= maxDist) {
        return phonDist === 1 ? 0.68 : 0.54;
      }
    }
  }

  return 0;
}

export function scoreProductForSearch(
  product: IProduct,
  parsed: ParsedSmartQuery
): number {
  const brandLower = (product.brand || '').toLowerCase();

  // Enforce explicit brand match (e.g. "samsung phones" must never return ASUS/Apple)
  if (parsed.detectedBrand && brandLower !== parsed.detectedBrand) {
    return 0;
  }

  // If user queried pure intent like "phone under 50k" or "laptops" or "phone for grandmom"
  // (where category already matched and remaining tokens are persona/use-case intent words),
  // score matching category items in rule-based fallback rather than returning 0.
  const onlyIntentTokens =
    parsed.categoryAliases.length > 0 &&
    parsed.tokens.length > 0 &&
    parsed.tokens.every((t) => INTENT_FALLBACK_KEYWORDS.has(t));

  if (parsed.tokens.length === 0 || onlyIntentTokens) {
    let base = 50;
    if (product.isFeatured) base += 10;
    if (product.isBestSeller) base += 8;
    if (product.inStock) base += 5;
    return base;
  }

  const nameLower = (product.name || '').toLowerCase();
  const categoryLower = (product.category || '').toLowerCase();
  const shortDescLower = (product.shortDescription || '').toLowerCase();
  const skuText = (product.variants || []).map((v) => (v.sku || '').toLowerCase()).join(' ');
  const tagsText = (product.tags || []).join(' ').toLowerCase();
  const specsObj =
    product.specifications instanceof Map
      ? Object.fromEntries(product.specifications.entries())
      : product.specifications || {};
  const specsText = Object.entries(specsObj)
    .map(([k, v]) => `${k} ${v}`)
    .join(' ')
    .toLowerCase();
  const highlightsText = [...(product.highlights || []), ...(product.features || [])]
    .join(' ')
    .toLowerCase();

  const collapsedName = nameLower.replace(/[^a-z0-9]/g, '');
  const collapsedBrandAndName = `${brandLower}${collapsedName}`.replace(/[^a-z0-9]/g, '');
  const phoneticName = normalizeForPhonetic(nameLower);

  let totalScore = 0;

  // Phrase-level bonuses (including space-collapsed like "i phone" -> "iphone")
  if (parsed.normalizedPhrase && nameLower.includes(parsed.normalizedPhrase)) {
    totalScore += 120;
  } else if (
    parsed.collapsedPhrase.length >= 3 &&
    (collapsedName.includes(parsed.collapsedPhrase) ||
      collapsedBrandAndName.includes(parsed.collapsedPhrase) ||
      phoneticName.includes(normalizeForPhonetic(parsed.collapsedPhrase)))
  ) {
    totalScore += 100;
  }

  const splitWords = (text: string) =>
    text
      .split(/[^a-z0-9]+/)
      .map((w) => w.trim())
      .filter(Boolean);

  const nameWords = splitWords(nameLower);
  const brandWords = splitWords(brandLower);
  const tagAndCatWords = splitWords(
    `${categoryLower} ${product.subCategory || ''} ${tagsText}`
  );
  const detailWords = splitWords(
    `${shortDescLower} ${skuText} ${highlightsText} ${specsText}`
  );

  let matchedTokenCount = 0;

  for (const token of parsed.tokens) {
    let bestTokenScore = 0;
    const isBrandToken = BRAND_ONLY_WORDS.has(token);

    for (const w of nameWords) {
      const sim = tokenMatchesWord(token, w, true);
      if (sim > 0) bestTokenScore = Math.max(bestTokenScore, sim * 60);
    }
    for (const w of brandWords) {
      const sim = tokenMatchesWord(token, w, true);
      if (sim > 0) bestTokenScore = Math.max(bestTokenScore, sim * 50);
    }
    if (
      token.length >= 3 &&
      !/\d/.test(token) &&
      (collapsedName.includes(token) ||
        normalizeForPhonetic(collapsedName).includes(normalizeForPhonetic(token)))
    ) {
      bestTokenScore = Math.max(bestTokenScore, 48);
    }
    for (const w of tagAndCatWords) {
      const sim = tokenMatchesWord(token, w, true);
      if (sim > 0) bestTokenScore = Math.max(bestTokenScore, sim * 30);
    }
    // Detail prose (descriptions, specs, highlights) must NOT match brand tokens
    // (prevents ASUS "Samsung flexible AMOLED" from matching "samsung phones")
    if (!isBrandToken) {
      for (const w of detailWords) {
        const sim = tokenMatchesWord(token, w, false);
        if (sim > 0) bestTokenScore = Math.max(bestTokenScore, sim * 22);
      }
    }

    if (bestTokenScore > 0) {
      matchedTokenCount += 1;
      totalScore += bestTokenScore;
    }
  }

  // Require all tokens to match when multi-token (or at least majority if 3+ tokens and fuzzy)
  if (parsed.tokens.length <= 2 && matchedTokenCount < parsed.tokens.length) {
    return 0;
  }
  if (parsed.tokens.length > 2 && matchedTokenCount < Math.ceil(parsed.tokens.length * 0.6)) {
    return 0;
  }

  if (totalScore <= 0) return 0;

  // Tie-breakers for quality & availability
  if (product.inStock && product.stockCount > 0) totalScore += 6;
  if (product.isFeatured) totalScore += 4;
  if (product.isBestSeller) totalScore += 3;

  return totalScore;
}

export function suggestDidYouMean(
  rawQuery: string,
  extraVocabulary: string[] = []
): string | undefined {
  const parsed = parseSmartSearchQuery(rawQuery);
  if (parsed.tokens.length === 0) return undefined;

  const vocab = Array.from(
    new Set([
      ...KNOWN_VOCABULARY,
      ...extraVocabulary.map((v) => v.toLowerCase()),
    ])
  );

  let changed = false;
  const correctedTokens = parsed.tokens.map((tok) => {
    if (vocab.includes(tok)) return tok;

    const tokPhon = normalizeForPhonetic(tok);
    let bestWord = tok;
    let bestDist = Infinity;

    for (const cand of vocab) {
      if (cand.startsWith(tok) && tok.length >= 4) {
        return tok;
      }
      const maxDist = maxEditsForLength(tok.length);
      if (maxDist === 0) continue;

      const d1 = damerauLevenshtein(tok, cand);
      const d2 =
        tokPhon.length >= 3
          ? damerauLevenshtein(tokPhon, normalizeForPhonetic(cand))
          : d1;
      const dist = Math.min(d1, d2);
      if (dist <= maxDist && dist < bestDist) {
        bestDist = dist;
        bestWord = cand;
      }
    }

    if (bestWord !== tok) {
      changed = true;
    }
    return bestWord;
  });

  if (!changed) return undefined;
  return correctedTokens.join(' ');
}

export async function resolveCategoryIdsForAliases(aliases: string[]) {
  if (aliases.length === 0) return { slugList: [], categoryIds: [] };
  const regexes = aliases.map(
    (a) => new RegExp(`^${a.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i')
  );
  const matchedCats = await Category.find({
    $or: [{ slug: { $in: aliases } }, { name: { $in: regexes } }],
  }).select('_id slug');

  const slugList = Array.from(
    new Set([...aliases, ...matchedCats.map((c) => c.slug.toLowerCase())])
  );
  const categoryIds = matchedCats.map((c) => c._id);
  return { slugList, categoryIds };
}
