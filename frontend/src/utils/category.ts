import { Category } from '@/types';

/**
 * Generates singular/plural aliases for a category slug or name so routes like
 * `/category/laptops` and `/category/laptop` resolve consistently.
 */
export function expandCategoryAliases(slugOrName: string): string[] {
  const normalized = slugOrName.toLowerCase().trim();
  if (!normalized) return [];

  const candidates = new Set<string>([normalized]);
  if (normalized.endsWith('ies') && normalized.length > 3) {
    candidates.add(`${normalized.slice(0, -3)}y`);
  } else if (
    normalized.endsWith('ches') ||
    normalized.endsWith('shes') ||
    normalized.endsWith('xes') ||
    normalized.endsWith('ses')
  ) {
    candidates.add(normalized.slice(0, -2));
  } else if (normalized.endsWith('s') && normalized.length > 2) {
    candidates.add(normalized.slice(0, -1));
  } else if (normalized.endsWith('y') && !/[aeiou]y$/.test(normalized)) {
    candidates.add(`${normalized.slice(0, -1)}ies`);
  } else if (
    normalized.endsWith('ch') ||
    normalized.endsWith('sh') ||
    normalized.endsWith('x') ||
    normalized.endsWith('s')
  ) {
    candidates.add(`${normalized}es`);
  } else {
    candidates.add(`${normalized}s`);
  }

  return Array.from(candidates);
}

export type ModelTierFilter = 'featured' | 'bestseller' | 'new' | 'premium';

export const MODEL_TIERS: Array<{
  key: ModelTierFilter;
  label: string;
  shortDesc: string;
}> = [
  {
    key: 'featured',
    label: 'Flagship Models',
    shortDesc: 'Benchmark devices engineered for peak performance',
  },
  {
    key: 'bestseller',
    label: 'Most Selling Models',
    shortDesc: 'Top-rated showroom favourites in high demand',
  },
  {
    key: 'new',
    label: 'Newly Launched Models',
    shortDesc: 'Latest global releases now in stock',
  },
  {
    key: 'premium',
    label: 'Premium Models',
    shortDesc: 'Ultra-luxury titanium, ceramic & pro-grade editions',
  },
];

export function isModelTierFilter(value: string | null | undefined): value is ModelTierFilter {
  return value === 'featured' || value === 'bestseller' || value === 'new' || value === 'premium';
}

export function getModelTierLabel(value: string | null | undefined): string | undefined {
  return MODEL_TIERS.find((t) => t.key === value)?.label;
}

/**
 * Finds the best matching Category record for a given slug or name,
 * checking exact slug first, then singular/plural aliases and names.
 */
export function findMatchingCategory(
  categories: Category[],
  slugOrName: string
): Category | undefined {
  const aliases = expandCategoryAliases(slugOrName);
  if (aliases.length === 0) return undefined;

  const exact = categories.find((c) => c.slug.toLowerCase() === aliases[0]);
  if (exact) return exact;

  const aliasSet = new Set(aliases);
  return categories.find(
    (c) => aliasSet.has(c.slug.toLowerCase()) || aliasSet.has(c.name.toLowerCase())
  );
}
