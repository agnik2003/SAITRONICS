import { env } from '../config/env';
import { Order } from '../models/Order';
import { IProduct } from '../models/Product';

export interface MlCandidatePayload {
  id: string;
  slug: string;
  name: string;
  brand: string;
  category: string;
  subCategory?: string;
  price: number;
  rating: number;
  reviewCount: number;
  stockCount: number;
  inStock: boolean;
  isFeatured: boolean;
  isBestSeller: boolean;
  salesCount: number;
  highlights: string[];
  shortDescription?: string;
  specifications: Record<string, string>;
  image?: string;
}

export interface MlSearchResponse {
  model: string;
  results: Array<{
    id: string;
    slug: string;
    score: number;
    matchedTerms: string[];
  }>;
  matchedConcepts: string[];
  predictedIntents?: Array<{
    intent: string;
    confidence: number;
    cosine?: number;
  }>;
  latencyMs?: number;
}

export interface CompareWinnerInfo {
  slug: string;
  name: string;
  detail: string;
}

export interface CompareVerdictItem {
  slug: string;
  name: string;
  badge: string;
  reason: string;
}

export interface CompareSimilarAlternative {
  id: string;
  slug: string;
  name: string;
  brand: string;
  price: number;
  image?: string;
  similarityScore: number;
}

export interface CompareMlInsights {
  engine: 'ml-service' | 'rule-based';
  model: string;
  winners: {
    overall?: CompareWinnerInfo;
    value?: CompareWinnerInfo;
    camera?: CompareWinnerInfo;
    battery?: CompareWinnerInfo;
    performance?: CompareWinnerInfo;
  };
  verdicts: CompareVerdictItem[];
  summary: string;
  similarAlternatives: CompareSimilarAlternative[];
}

const SALES_CACHE_TTL_MS = 60_000;
let salesCache: { expiresAt: number; counts: Map<string, number> } | null = null;

/** Cached non-cancelled order quantities per productId for Bayesian sales popularity priors. */
export async function getProductSalesCounts(): Promise<Map<string, number>> {
  const now = Date.now();
  if (salesCache && salesCache.expiresAt > now) {
    return salesCache.counts;
  }

  try {
    const rows = await Order.aggregate<{ _id: unknown; count: number }>([
      { $match: { status: { $nin: ['cancelled', 'delivery_rejected'] } } },
      { $unwind: '$items' },
      {
        $group: {
          _id: '$items.productId',
          count: { $sum: { $ifNull: ['$items.quantity', 1] } },
        },
      },
    ]);

    const map = new Map<string, number>();
    for (const row of rows) {
      if (row._id) {
        map.set(String(row._id), Number(row.count) || 0);
      }
    }
    salesCache = { expiresAt: now + SALES_CACHE_TTL_MS, counts: map };
    return map;
  } catch {
    return new Map<string, number>();
  }
}

export function specsToPlainObject(
  specs: IProduct['specifications'] | Map<string, string> | Record<string, string> | undefined
): Record<string, string> {
  if (!specs) return {};
  if (specs instanceof Map) {
    return Object.fromEntries(specs.entries());
  }
  return { ...specs };
}

export function toMlCandidate(
  doc: IProduct | (Record<string, unknown> & { _id?: unknown; id?: string }),
  salesCount = 0
): MlCandidatePayload {
  const id = String((doc as { _id?: unknown; id?: string })._id ?? (doc as { id?: string }).id ?? '');
  const specs = specsToPlainObject(doc.specifications as Map<string, string> | Record<string, string> | undefined);
  const images = Array.isArray(doc.images)
    ? (doc.images as Array<string | { url?: string }>)
    : [];
  const firstImg = images[0];
  const imageUrl =
    typeof firstImg === 'string'
      ? firstImg
      : firstImg && typeof firstImg === 'object' && typeof firstImg.url === 'string'
      ? firstImg.url
      : undefined;
  const price =
    typeof doc.price === 'number' && Number.isFinite(doc.price) ? doc.price : 0;

  return {
    id,
    slug: String(doc.slug || ''),
    name: String(doc.name || ''),
    brand: String(doc.brand || ''),
    category: String(doc.category || ''),
    subCategory: doc.subCategory ? String(doc.subCategory) : undefined,
    price,
    rating: Number(doc.rating ?? 4.5),
    reviewCount: Number(doc.reviewCount ?? 0),
    stockCount: Math.max(0, Number(doc.stockCount ?? 0)),
    inStock: Boolean(doc.inStock) && Number(doc.stockCount ?? 0) > 0,
    isFeatured: Boolean(doc.isFeatured),
    isBestSeller: Boolean(doc.isBestSeller),
    salesCount,
    highlights: Array.isArray(doc.highlights) ? (doc.highlights as string[]) : [],
    shortDescription: doc.shortDescription ? String(doc.shortDescription) : undefined,
    specifications: specs,
    image: imageUrl,
  };
}

export function resolveMlEndpoint(endpointPath: '/recommend' | '/search' | '/compare'): string | null {
  if (!env.integrations.mlConfigured || !env.ML_SERVICE_URL) {
    return null;
  }
  try {
    return new URL(endpointPath, env.ML_SERVICE_URL).toString();
  } catch {
    return null;
  }
}

export function buildMlHeaders(): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (env.ML_SERVICE_API_KEY) {
    headers['X-API-Key'] = env.ML_SERVICE_API_KEY;
    headers.Authorization = `Bearer ${env.ML_SERVICE_API_KEY}`;
  }
  return headers;
}

export async function callMlSearch(params: {
  query: string;
  candidates: MlCandidatePayload[];
  limit?: number;
}): Promise<MlSearchResponse | null> {
  const url = resolveMlEndpoint('/search');
  if (!url || !params.query.trim() || params.candidates.length === 0) {
    return null;
  }

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: buildMlHeaders(),
      signal: AbortSignal.timeout(2500),
      body: JSON.stringify({
        query: params.query,
        limit: params.limit ?? 60,
        candidates: params.candidates.map(({ image: _img, ...rest }) => rest),
      }),
    });
    if (!response.ok) return null;
    const data = (await response.json()) as MlSearchResponse;
    if (!Array.isArray(data.results)) return null;
    return data;
  } catch {
    return null;
  }
}

function parseMaxNumber(text: string, regex: RegExp): number {
  let maxVal = 0;
  for (const match of text.matchAll(regex)) {
    const val = Number(match[1]);
    if (Number.isFinite(val) && val > maxVal) maxVal = val;
  }
  return maxVal;
}

function buildFallbackCompareInsights(
  comparedProducts: MlCandidatePayload[],
  candidatePool: MlCandidatePayload[]
): CompareMlInsights {
  if (comparedProducts.length === 0) {
    return {
      engine: 'rule-based',
      model: 'saitronics-compare-fallback',
      winners: {},
      verdicts: [],
      summary: '',
      similarAlternatives: [],
    };
  }

  const scored = comparedProducts.map((p) => {
    const specText = `${p.name} ${p.highlights.join(' ')} ${Object.entries(p.specifications).map(([k, v]) => `${k} ${v}`).join(' ')}`.toLowerCase();
    const maxMp = parseMaxNumber(specText, /(\d{2,3})\s*mp/g);
    const maxMah = parseMaxNumber(specText, /(\d{4,5})\s*mah/g);
    const maxWatt = parseMaxNumber(specText, /(\d{2,3})\s*w\b/g);
    const maxHz = parseMaxNumber(specText, /(\d{2,3})\s*hz/g);
    const camera = Math.min(1, 0.35 + (maxMp >= 200 ? 0.55 : maxMp >= 50 ? 0.42 : 0.2));
    const battery = Math.min(1, 0.3 + (maxMah >= 5500 ? 0.45 : maxMah >= 4500 ? 0.32 : 0.2) + (maxWatt >= 80 ? 0.22 : 0.08));
    const perf = Math.min(1, 0.45 + (maxHz >= 120 ? 0.2 : 0.08) + (/snapdragon 8|apple a1[789]|dimensity 9|m[34]/i.test(specText) ? 0.3 : 0.12));
    const utility = camera * 0.34 + perf * 0.34 + battery * 0.24 + (p.rating / 5) * 0.08;
    const value = (utility * 100_000) / Math.max(1, p.price);
    return { p, maxMp, maxMah, maxWatt, maxHz, camera, battery, perf, utility, value };
  });

  const winners: CompareMlInsights['winners'] = {};
  const verdicts: CompareVerdictItem[] = [];
  let summary = '';

  if (scored.length >= 2) {
    const bestOverall = [...scored].sort((a, b) => b.utility - a.utility)[0];
    const bestValue = [...scored].sort((a, b) => b.value - a.value)[0];
    const bestCamera = [...scored].sort((a, b) => b.camera - a.camera)[0];
    const bestBattery = [...scored].sort((a, b) => b.battery - a.battery)[0];
    const bestPerf = [...scored].sort((a, b) => b.perf - a.perf)[0];

    winners.overall = {
      slug: bestOverall.p.slug,
      name: bestOverall.p.name,
      detail: `${Math.round(bestOverall.utility * 100)}/100 balanced hardware index`,
    };
    winners.value = {
      slug: bestValue.p.slug,
      name: bestValue.p.name,
      detail: `Highest spec-to-price ratio at ₹${Math.round(bestValue.p.price).toLocaleString('en-IN')}`,
    };
    winners.camera = {
      slug: bestCamera.p.slug,
      name: bestCamera.p.name,
      detail: bestCamera.maxMp > 0 ? `${bestCamera.maxMp}MP optics` : 'Top camera system',
    };
    winners.battery = {
      slug: bestBattery.p.slug,
      name: bestBattery.p.name,
      detail: bestBattery.maxMah > 0 ? `${bestBattery.maxMah}mAh • ${bestBattery.maxWatt || 25}W charge` : 'Endurance battery',
    };
    winners.performance = {
      slug: bestPerf.p.slug,
      name: bestPerf.p.name,
      detail: bestPerf.maxHz > 0 ? `${bestPerf.maxHz}Hz • Flagship chipset tier` : 'High-speed processing',
    };

    for (const item of scored) {
      const tags: string[] = [];
      if (item.p.slug === bestOverall.p.slug) tags.push('Best Overall Hardware');
      if (item.p.slug === bestValue.p.slug) tags.push('Best Value for Money');
      if (item.p.slug === bestCamera.p.slug) tags.push('Best Camera');
      if (item.p.slug === bestBattery.p.slug) tags.push('Longest Battery / Charging');
      if (item.p.slug === bestPerf.p.slug && !tags.includes('Best Overall Hardware')) {
        tags.push('Top Gaming & Speed');
      }
      if (tags.length === 0) tags.push('Balanced Alternative');

      verdicts.push({
        slug: item.p.slug,
        name: item.p.name,
        badge: tags[0],
        reason: tags.join(', '),
      });
    }

    summary = `${bestOverall.p.name} leads overall hardware scoring, while ${bestValue.p.name} delivers the strongest value per rupee.`;
  }

  const comparedSlugs = new Set(comparedProducts.map((p) => p.slug.toLowerCase()));
  const comparedCats = new Set(comparedProducts.map((p) => p.category.toLowerCase()));
  const avgPrice =
    comparedProducts.reduce((sum, p) => sum + p.price, 0) / Math.max(1, comparedProducts.length);

  const similarAlternatives = candidatePool
    .filter((p) => !comparedSlugs.has(p.slug.toLowerCase()) && p.inStock)
    .map((alt) => {
      const catScore = comparedCats.has(alt.category.toLowerCase()) ? 40 : 0;
      const diffRatio = Math.abs(alt.price - avgPrice) / Math.max(1, avgPrice);
      const priceScore = Math.max(0, 1 - diffRatio) * 45;
      const popScore = Math.min(14, (alt.rating / 5) * 10 + Math.min(4, alt.salesCount));
      return { alt, sim: Math.min(99, Math.max(52, Math.round(catScore + priceScore + popScore))) };
    })
    .sort((a, b) => b.sim - a.sim)
    .slice(0, 4)
    .map(({ alt, sim }) => ({
      id: alt.id,
      slug: alt.slug,
      name: alt.name,
      brand: alt.brand,
      price: alt.price,
      image: alt.image,
      similarityScore: sim,
    }));

  return {
    engine: 'rule-based',
    model: 'saitronics-compare-fallback',
    winners,
    verdicts,
    summary,
    similarAlternatives,
  };
}

export async function callMlCompare(params: {
  comparedProducts: MlCandidatePayload[];
  candidatePool: MlCandidatePayload[];
}): Promise<CompareMlInsights> {
  const url = resolveMlEndpoint('/compare');
  const poolBySlug = new Map(params.candidatePool.map((c) => [c.slug.toLowerCase(), c]));

  if (!url || params.comparedProducts.length === 0) {
    return buildFallbackCompareInsights(params.comparedProducts, params.candidatePool);
  }

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: buildMlHeaders(),
      signal: AbortSignal.timeout(2000),
      body: JSON.stringify({
        comparedProducts: params.comparedProducts.map(({ image: _img, ...rest }) => rest),
        candidatePool: params.candidatePool.map(({ image: _img, ...rest }) => rest),
      }),
    });

    if (!response.ok) {
      return buildFallbackCompareInsights(params.comparedProducts, params.candidatePool);
    }

    const data = (await response.json()) as {
      model?: string;
      winners?: CompareMlInsights['winners'];
      verdicts?: CompareVerdictItem[];
      summary?: string;
      similarAlternatives?: CompareSimilarAlternative[];
    };

    const hydratedAlts = (data.similarAlternatives || []).map((alt) => ({
      ...alt,
      image: poolBySlug.get(alt.slug.toLowerCase())?.image,
    }));

    return {
      engine: 'ml-service',
      model: data.model || 'saitronics-compare-ml-v2',
      winners: data.winners || {},
      verdicts: data.verdicts || [],
      summary: data.summary || '',
      similarAlternatives: hydratedAlts,
    };
  } catch {
    return buildFallbackCompareInsights(params.comparedProducts, params.candidatePool);
  }
}
