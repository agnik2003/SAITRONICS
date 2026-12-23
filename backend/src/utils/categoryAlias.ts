/**
 * Generates singular/plural aliases for a category slug or name so
 * category queries and navbar category links resolve consistently.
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
