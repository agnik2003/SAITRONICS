import mongoose from 'mongoose';
import { env } from '../config/env';
import { IProduct, Product } from '../models/Product';
import {
  IRecommendationConfig,
  IRecommendationQuestion,
  IRecommendationWeights,
  RecommendationConfig,
} from '../models/RecommendationConfig';
import {
  DEFAULT_RECOMMENDATION_QUESTIONS,
  DEFAULT_RECOMMENDATION_WEIGHTS,
} from '../seed/seedRecommendations';
import { toProductDto } from './catalog.service';

export interface RecommendationPreferences {
  budgetPreset?: string;
  budgetMin?: number;
  budgetMax?: number;
  category?: string;
  useCase: 'photography' | 'gaming' | 'business' | 'everyday' | 'audio';
  camera: 'casual' | 'balanced' | 'pro';
  gaming: 'light' | 'moderate' | 'heavy';
  battery: 'standard' | 'all-day' | 'endurance';
  limit?: number;
}

export interface RecommendationScoreBreakdown {
  budgetFit: number;
  useCaseFit: number;
  camera: number;
  gaming: number;
  battery: number;
  ratingBonus: number;
}

export interface RecommendedDeviceItem {
  product: Record<string, unknown>;
  matchScore: number;
  reasons: string[];
  scoreBreakdown: RecommendationScoreBreakdown;
  effectivePrice: number;
  availableStock: number;
}

export interface RecommendationResult {
  engine: 'rule-based' | 'ml-service';
  mlConfigured: boolean;
  fallbackUsed: boolean;
  fallbackReason?: string;
  totalInStockEvaluated: number;
  appliedBudgetRange: { min: number; max?: number };
  recommendations: RecommendedDeviceItem[];
}

function getEffectiveInStockPrice(product: IProduct): number {
  const inStockVariants = (product.variants || []).filter((v) => v.stockCount > 0);
  if (inStockVariants.length > 0) {
    return Math.min(...inStockVariants.map((v) => v.price));
  }
  return product.price;
}

function getAvailableStockCount(product: IProduct): number {
  if (product.variants && product.variants.length > 0) {
    const variantSum = product.variants.reduce(
      (sum, v) => sum + Math.max(0, v.stockCount || 0),
      0
    );
    return Math.min(product.stockCount, variantSum);
  }
  return product.stockCount;
}

function collectSearchableText(product: IProduct): {
  fullText: string;
  cameraText: string;
  chipText: string;
  displayText: string;
  batteryText: string;
} {
  const specEntries: Array<[string, string]> =
    product.specifications instanceof Map
      ? Array.from(product.specifications.entries())
      : Object.entries(product.specifications || {});

  const specByKey = (regex: RegExp) =>
    specEntries
      .filter(([k]) => regex.test(k))
      .map(([, v]) => v)
      .join(' ');

  const fullText = [
    product.name,
    product.brand,
    product.category,
    product.subCategory || '',
    product.shortDescription,
    product.description,
    ...(product.features || []),
    ...(product.highlights || []),
    ...(product.tags || []),
    ...specEntries.map(([k, v]) => `${k} ${v}`),
  ]
    .join(' ')
    .toLowerCase();

  return {
    fullText,
    cameraText: specByKey(/camera|optics|lens|video|aperture/i).toLowerCase() || fullText,
    chipText: specByKey(/processor|chip|cpu|gpu|soc|ram|memory/i).toLowerCase() || fullText,
    displayText: specByKey(/display|screen|refresh|oled|amoled/i).toLowerCase() || fullText,
    batteryText: specByKey(/battery|power|charge|charging|playtime/i).toLowerCase() || fullText,
  };
}

function resolveBudgetRange(
  prefs: RecommendationPreferences,
  questions: IRecommendationQuestion[]
): { min: number; max?: number; label: string } {
  if (prefs.budgetMin !== undefined || prefs.budgetMax !== undefined) {
    const min = Math.max(0, prefs.budgetMin ?? 0);
    const max = prefs.budgetMax !== undefined ? Math.max(min, prefs.budgetMax) : undefined;
    return {
      min,
      max,
      label: max
        ? `₹${min.toLocaleString('en-IN')} – ₹${max.toLocaleString('en-IN')}`
        : `₹${min.toLocaleString('en-IN')}+`,
    };
  }

  if (prefs.budgetPreset && prefs.budgetPreset !== 'any') {
    const budgetQuestion = questions.find((q) => q.stepKey === 'budget');
    const matchedOpt = budgetQuestion?.options.find((o) => o.value === prefs.budgetPreset);
    if (matchedOpt) {
      return {
        min: matchedOpt.minBudget ?? 0,
        max: matchedOpt.maxBudget,
        label: matchedOpt.label,
      };
    }

    const fallbackMap: Record<string, { min: number; max?: number; label: string }> = {
      'under-50k': { min: 0, max: 50000, label: 'Under ₹50,000' },
      '50k-90k': { min: 50000, max: 90000, label: '₹50,000 – ₹90,000' },
      '90k-140k': { min: 90000, max: 140000, label: '₹90,000 – ₹1,40,000' },
      '140k-plus': { min: 140000, max: 500000, label: '₹1,40,000+' },
    };
    if (fallbackMap[prefs.budgetPreset]) {
      return fallbackMap[prefs.budgetPreset];
    }
  }

  return { min: 0, label: 'Flexible Budget' };
}

function scoreBudgetFit(price: number, min: number, max?: number): { score: number; reason?: string } {
  if (!max && min === 0) {
    return { score: 0.85, reason: `Priced competitively at ₹${price.toLocaleString('en-IN')}` };
  }

  if (max !== undefined) {
    if (price >= min && price <= max) {
      return {
        score: 1,
        reason: `Fits cleanly inside your ₹${min.toLocaleString('en-IN')}–₹${max.toLocaleString('en-IN')} budget at ₹${price.toLocaleString('en-IN')}`,
      };
    }
    if (price < min) {
      const ratioUnder = min > 0 ? (min - price) / min : 0;
      const score = Math.max(0.45, 0.9 - ratioUnder * 0.45);
      return {
        score,
        reason: `Under your target bracket at ₹${price.toLocaleString('en-IN')} for extra value`,
      };
    }
    // Over max budget
    const overageRatio = max > 0 ? (price - max) / max : 1;
    const score = Math.max(0.05, 0.82 - overageRatio * 1.4);
    if (overageRatio <= 0.15) {
      return {
        score,
        reason: `Slightly above your target ceiling at ₹${price.toLocaleString('en-IN')}`,
      };
    }
    return { score };
  }

  // Only min specified
  if (price >= min) {
    return {
      score: 1,
      reason: `Matches your flagship budget tier at ₹${price.toLocaleString('en-IN')}`,
    };
  }
  const underRatio = min > 0 ? (min - price) / min : 0;
  return { score: Math.max(0.4, 0.9 - underRatio * 0.5) };
}

function scoreCameraSignal(fullText: string, cameraText: string): number {
  let signal = 0.35;
  if (/200mp|1-inch|xmage|variable aperture|periscope|5x optical|10x|leica|hasselblad|zeiss|pro camera|quad tele/i.test(`${cameraText} ${fullText}`)) {
    signal += 0.5;
  } else if (/50mp|48mp|ois|telephoto|4k|ultrawide|triple camera/i.test(`${cameraText} ${fullText}`)) {
    signal += 0.32;
  } else if (/camera|mp|video/i.test(cameraText)) {
    signal += 0.15;
  }

  if (/proraw|log video|8k|hdr10|dolby vision/i.test(fullText)) {
    signal += 0.15;
  }
  return Math.min(1, signal);
}

function scoreGamingSignal(fullText: string, chipText: string, displayText: string): number {
  let signal = 0.3;
  if (/snapdragon 8 gen|a17 pro|m3 pro|m3 max|dimensity 9300|kirin 9020|ray tracing|vapor chamber/i.test(`${chipText} ${fullText}`)) {
    signal += 0.45;
  } else if (/snapdragon|tensor|apple m|bionic|ryzen|core i7|core i9/i.test(`${chipText} ${fullText}`)) {
    signal += 0.28;
  }

  if (/120hz|144hz|promotion|ltpo|amoled|tandem oled|xdr/i.test(`${displayText} ${fullText}`)) {
    signal += 0.25;
  }
  return Math.min(1, signal);
}

function scoreBatterySignal(fullText: string, batteryText: string): number {
  let signal = 0.35;
  const mahMatch = `${batteryText} ${fullText}`.match(/(\d{4})\s*mah/i);
  if (mahMatch) {
    const mah = Number(mahMatch[1]);
    if (mah >= 5000) signal += 0.42;
    else if (mah >= 4400) signal += 0.3;
    else signal += 0.15;
  }

  if (/100w|90w|80w|66w|45w|hypercharge|supervooc|magsafe|wireless charging/i.test(`${batteryText} ${fullText}`)) {
    signal += 0.2;
  }
  if (/30\+?\s*h|30h|24h|all-day|endurance|multi-day|dual cell/i.test(`${batteryText} ${fullText}`)) {
    signal += 0.22;
  }
  return Math.min(1, signal);
}

function scoreProductRuleBased(
  product: IProduct,
  prefs: RecommendationPreferences,
  weights: IRecommendationWeights,
  budgetRange: { min: number; max?: number; label: string }
): RecommendedDeviceItem {
  const effectivePrice = getEffectiveInStockPrice(product);
  const availableStock = getAvailableStockCount(product);
  const text = collectSearchableText(product);

  const budgetEval = scoreBudgetFit(effectivePrice, budgetRange.min, budgetRange.max);
  const rawCamSignal = scoreCameraSignal(text.fullText, text.cameraText);
  const rawGameSignal = scoreGamingSignal(text.fullText, text.chipText, text.displayText);
  const rawBattSignal = scoreBatterySignal(text.fullText, text.batteryText);

  const isSmartphone = product.category === 'smartphones';
  const isAudio = product.category === 'audio' || product.isPremiumAudio;
  const isLaptopOrTablet = product.category === 'laptops' || product.category === 'tablets';

  // Use case fit (0..1)
  let useCaseFit = 0.55;
  let useCaseReason: string | undefined;

  if (prefs.useCase === 'photography') {
    useCaseFit = isSmartphone ? rawCamSignal : isLaptopOrTablet ? 0.4 : 0.2;
    if (rawCamSignal >= 0.75 && isSmartphone) {
      useCaseReason = 'Flagship telephoto/aperture camera system tuned for photography & reels';
    }
  } else if (prefs.useCase === 'gaming') {
    useCaseFit = isSmartphone || isLaptopOrTablet ? rawGameSignal : 0.2;
    if (rawGameSignal >= 0.75) {
      useCaseReason = 'Flagship silicon and high-refresh display built for sustained gaming';
    }
  } else if (prefs.useCase === 'business') {
    const prodCue = /titanium|s pen|fold|ai|pro|macbook|xps|ipad|productivity|multitasking/i.test(
      text.fullText
    );
    useCaseFit = prodCue ? 0.92 : isSmartphone || isLaptopOrTablet ? 0.65 : 0.3;
    if (prodCue) {
      useCaseReason = 'Designed for productivity, AI workflows, and heavy multitasking';
    }
  } else if (prefs.useCase === 'audio') {
    useCaseFit = isAudio ? 0.98 : /dolby|stereo|spatial audio|speaker/i.test(text.fullText) ? 0.65 : 0.4;
    if (isAudio) {
      useCaseReason = 'Studio acoustic engineering and Hi-Res wireless audio match your media focus';
    }
  } else {
    // everyday
    useCaseFit = isSmartphone
      ? 0.8 + Math.min(0.2, (product.rating || 4.5) * 0.04)
      : 0.62;
    if (isSmartphone) {
      useCaseReason = 'Balanced flagship performance for seamless daily use';
    }
  }

  // Calibrate attribute scores according to user's priority level
  const cameraScore =
    prefs.camera === 'pro'
      ? rawCamSignal
      : prefs.camera === 'balanced'
      ? Math.min(1, 0.25 + rawCamSignal * 0.75)
      : 0.85;

  const gamingScore =
    prefs.gaming === 'heavy'
      ? rawGameSignal
      : prefs.gaming === 'moderate'
      ? Math.min(1, 0.25 + rawGameSignal * 0.75)
      : 0.85;

  const batteryScore =
    prefs.battery === 'endurance'
      ? rawBattSignal
      : prefs.battery === 'all-day'
      ? Math.min(1, 0.2 + rawBattSignal * 0.8)
      : 0.85;

  const ratingScore = Math.min(1, Math.max(0, (product.rating || 4.5) / 5));

  const totalWeight =
    weights.budgetFit +
    weights.useCaseFit +
    weights.camera +
    weights.gaming +
    weights.battery +
    weights.ratingBonus || 1;

  const weightedSum =
    budgetEval.score * weights.budgetFit +
    useCaseFit * weights.useCaseFit +
    cameraScore * weights.camera +
    gamingScore * weights.gaming +
    batteryScore * weights.battery +
    ratingScore * weights.ratingBonus;

  const matchScore = Math.min(99, Math.max(25, Math.round((weightedSum / totalWeight) * 100)));

  const reasons: string[] = [];
  if (budgetEval.reason) reasons.push(budgetEval.reason);
  if (useCaseReason) reasons.push(useCaseReason);
  if (prefs.camera !== 'casual' && rawCamSignal >= 0.7 && isSmartphone && !useCaseReason?.includes('camera')) {
    reasons.push('High-grade multi-lens optics and stabilized 4K/8K capture');
  }
  if (prefs.gaming === 'heavy' && rawGameSignal >= 0.7 && !useCaseReason?.includes('gaming')) {
    reasons.push('Top-tier processor & 120Hz smooth panel handle demanding 3D titles');
  }
  if (prefs.battery !== 'standard' && rawBattSignal >= 0.65) {
    const mahMatch = text.batteryText.match(/(\d{4}\s*mah)/i);
    reasons.push(
      mahMatch
        ? `${mahMatch[1].toUpperCase()} battery architecture supports all-day usage`
        : 'All-day battery efficiency and fast charging support'
    );
  }
  if (product.highlights && product.highlights.length > 0 && reasons.length < 3) {
    reasons.push(product.highlights[0]);
  }
  reasons.push(`Ready to ship or pick up now (${availableStock} units in stock)`);

  return {
    product: toProductDto(product),
    matchScore,
    reasons: Array.from(new Set(reasons)).slice(0, 4),
    scoreBreakdown: {
      budgetFit: Math.round(budgetEval.score * 100),
      useCaseFit: Math.round(useCaseFit * 100),
      camera: Math.round(cameraScore * 100),
      gaming: Math.round(gamingScore * 100),
      battery: Math.round(batteryScore * 100),
      ratingBonus: Math.round(ratingScore * 100),
    },
    effectivePrice,
    availableStock,
  };
}

/**
 * Ensures the singleton RecommendationConfig document exists with sensible defaults.
 */
export async function getRecommendationConfig(): Promise<IRecommendationConfig> {
  let doc = await RecommendationConfig.findOne({ key: 'default' });
  if (!doc) {
    doc = await RecommendationConfig.create({
      key: 'default',
      weights: DEFAULT_RECOMMENDATION_WEIGHTS,
      questions: DEFAULT_RECOMMENDATION_QUESTIONS,
      maxResults: 4,
      mlTimeoutMs: 2500,
    });
  }
  return doc;
}

export async function getPublicRecommendationConfig() {
  const cfg = await getRecommendationConfig();
  return {
    questions: [...cfg.questions]
      .filter((q) => q.isActive)
      .sort((a, b) => a.order - b.order),
    maxResults: cfg.maxResults,
  };
}

export async function getAdminRecommendationConfig() {
  const cfg = await getRecommendationConfig();
  return {
    weights: cfg.weights,
    questions: [...cfg.questions].sort((a, b) => a.order - b.order),
    maxResults: cfg.maxResults,
    mlTimeoutMs: cfg.mlTimeoutMs,
    mlConfigured: env.integrations.mlConfigured,
    updatedAt: cfg.updatedAt.toISOString(),
  };
}

export async function updateRecommendationConfig(params: {
  weights?: Partial<IRecommendationWeights>;
  questions?: IRecommendationQuestion[];
  maxResults?: number;
  mlTimeoutMs?: number;
  actorId: string;
}) {
  const cfg = await getRecommendationConfig();

  if (params.weights) {
    cfg.weights = {
      budgetFit: params.weights.budgetFit ?? cfg.weights.budgetFit,
      useCaseFit: params.weights.useCaseFit ?? cfg.weights.useCaseFit,
      camera: params.weights.camera ?? cfg.weights.camera,
      gaming: params.weights.gaming ?? cfg.weights.gaming,
      battery: params.weights.battery ?? cfg.weights.battery,
      ratingBonus: params.weights.ratingBonus ?? cfg.weights.ratingBonus,
    };
  }
  if (params.questions) {
    cfg.questions = params.questions;
  }
  if (params.maxResults !== undefined) {
    cfg.maxResults = params.maxResults;
  }
  if (params.mlTimeoutMs !== undefined) {
    cfg.mlTimeoutMs = params.mlTimeoutMs;
  }
  cfg.updatedBy = new mongoose.Types.ObjectId(params.actorId);
  await cfg.save();

  return getAdminRecommendationConfig();
}

export async function resetRecommendationConfig(actorId: string) {
  const cfg = await getRecommendationConfig();
  cfg.weights = DEFAULT_RECOMMENDATION_WEIGHTS;
  cfg.questions = DEFAULT_RECOMMENDATION_QUESTIONS;
  cfg.maxResults = 4;
  cfg.mlTimeoutMs = 2500;
  cfg.updatedBy = new mongoose.Types.ObjectId(actorId);
  await cfg.save();
  return getAdminRecommendationConfig();
}

interface MlRecommendationEntry {
  productId?: string;
  slug?: string;
  score?: number;
  reasons?: string[];
}

/**
 * Generates device recommendations from strictly in-stock published catalog items.
 * Uses external ML_SERVICE_URL when configured, automatically falling back to rule-based scoring on error or timeout.
 */
export async function generateRecommendations(
  prefs: RecommendationPreferences
): Promise<RecommendationResult> {
  const config = await getRecommendationConfig();
  const budgetRange = resolveBudgetRange(prefs, config.questions);
  const limit = Math.min(8, Math.max(1, prefs.limit ?? config.maxResults ?? 4));

  const queryFilter: Record<string, unknown> = {
    status: 'published',
    inStock: true,
    stockCount: { $gt: 0 },
  };
  if (prefs.category && prefs.category !== 'all') {
    queryFilter.category = prefs.category.toLowerCase();
  }

  const candidateDocs = await Product.find(queryFilter).sort({ isFeatured: -1, rating: -1 });
  const inStockCandidates = candidateDocs.filter((p) => getAvailableStockCount(p) > 0);

  if (inStockCandidates.length === 0) {
    return {
      engine: 'rule-based',
      mlConfigured: env.integrations.mlConfigured,
      fallbackUsed: false,
      totalInStockEvaluated: 0,
      appliedBudgetRange: { min: budgetRange.min, max: budgetRange.max },
      recommendations: [],
    };
  }

  // Deterministic rule-based baseline is always computed for breakdown + seamless fallback
  const scoredById = new Map<string, RecommendedDeviceItem>();
  const productByIdOrSlug = new Map<string, IProduct>();

  const ruleRanked = inStockCandidates
    .map((prod) => {
      const scored = scoreProductRuleBased(prod, prefs, config.weights, budgetRange);
      scoredById.set(prod._id.toString(), scored);
      productByIdOrSlug.set(prod._id.toString(), prod);
      productByIdOrSlug.set(prod.slug.toLowerCase(), prod);
      return scored;
    })
    .sort((a, b) => b.matchScore - a.matchScore || b.availableStock - a.availableStock);

  let fallbackUsed = false;
  let fallbackReason: string | undefined;

  if (env.integrations.mlConfigured) {
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (env.ML_SERVICE_API_KEY) {
        headers.Authorization = `Bearer ${env.ML_SERVICE_API_KEY}`;
        headers['X-API-Key'] = env.ML_SERVICE_API_KEY;
      }

      const response = await fetch(env.ML_SERVICE_URL, {
        method: 'POST',
        headers,
        signal: AbortSignal.timeout(config.mlTimeoutMs),
        body: JSON.stringify({
          preferences: prefs,
          budgetRange,
          weights: config.weights,
          candidates: inStockCandidates.map((p) => ({
            id: p._id.toString(),
            slug: p.slug,
            name: p.name,
            brand: p.brand,
            category: p.category,
            price: getEffectiveInStockPrice(p),
            rating: p.rating,
            stockCount: getAvailableStockCount(p),
            highlights: p.highlights,
          })),
        }),
      });

      if (!response.ok) {
        throw new Error(`ML service returned HTTP ${response.status}`);
      }

      const payload = (await response.json()) as {
        recommendations?: MlRecommendationEntry[];
        data?: { recommendations?: MlRecommendationEntry[] };
      };

      const rawMlItems =
        payload.recommendations || payload.data?.recommendations || [];

      const validMlRecommendations: RecommendedDeviceItem[] = [];
      const seenProductIds = new Set<string>();

      for (const entry of rawMlItems) {
        const key = entry.productId || entry.slug?.toLowerCase();
        if (!key) continue;
        const matchedProd = productByIdOrSlug.get(key);
        if (!matchedProd) continue; // Guard against out-of-stock or unknown IDs

        const pid = matchedProd._id.toString();
        if (seenProductIds.has(pid)) continue;
        seenProductIds.add(pid);

        const baseline = scoredById.get(pid)!;
        const mlScore =
          typeof entry.score === 'number'
            ? Math.min(99, Math.max(1, Math.round(entry.score)))
            : baseline.matchScore;

        validMlRecommendations.push({
          ...baseline,
          matchScore: mlScore,
          reasons:
            Array.isArray(entry.reasons) && entry.reasons.length > 0
              ? entry.reasons.slice(0, 4)
              : baseline.reasons,
        });
      }

      if (validMlRecommendations.length > 0) {
        return {
          engine: 'ml-service',
          mlConfigured: true,
          fallbackUsed: false,
          totalInStockEvaluated: inStockCandidates.length,
          appliedBudgetRange: { min: budgetRange.min, max: budgetRange.max },
          recommendations: validMlRecommendations.slice(0, limit),
        };
      }

      throw new Error('ML service returned no valid in-stock product matches');
    } catch (err) {
      fallbackUsed = true;
      fallbackReason =
        err instanceof Error ? err.message : 'ML recommendation service unavailable';
      if (env.NODE_ENV !== 'test') {
        console.warn(
          `[ML FALLBACK] Falling back to rule-based recommendations: ${fallbackReason}`
        );
      }
    }
  }

  return {
    engine: 'rule-based',
    mlConfigured: env.integrations.mlConfigured,
    fallbackUsed,
    fallbackReason,
    totalInStockEvaluated: inStockCandidates.length,
    appliedBudgetRange: { min: budgetRange.min, max: budgetRange.max },
    recommendations: ruleRanked.slice(0, limit),
  };
}
