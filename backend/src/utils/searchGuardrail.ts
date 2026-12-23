export interface SearchGuardrailResult {
  allowed: boolean;
  reason?: string;
  category?: 'explicit' | 'violence' | 'profanity' | 'illegal';
}

const GUARDRAIL_MESSAGE =
  'Please keep searches respectful and focused on smartphones, laptops, audio, and electronics.';

/**
 * Unambiguous single-token blocklist (matched on whole words after safe normalization).
 * Carefully avoids electronics/normal vocabulary false positives (e.g., "bass", "glass", "therapist", "canal", "A55", "XS").
 */
const EXPLICIT_WORDS = new Set([
  'sex',
  'sexy',
  'xxx',
  'xxxx',
  'porn',
  'porno',
  'pornhub',
  'xvideos',
  'xnxx',
  'xhamster',
  'redtube',
  'youporn',
  'brazzers',
  'hentai',
  'nsfw',
  'nude',
  'nudes',
  'nudity',
  'naked',
  'boob',
  'boobs',
  'tits',
  'titties',
  'pussy',
  'dick',
  'cock',
  'penis',
  'vagina',
  'clit',
  'clitoris',
  'anal',
  'blowjob',
  'handjob',
  'rimjob',
  'dildo',
  'vibrator',
  'erotic',
  'erotica',
  'escort',
  'onlyfans',
  'camgirl',
  'stripper',
  'milf',
  'bdsm',
  'fetish',
  'orgasm',
  'masturbate',
  'masturbation',
  'horny',
  'cum',
  'cumming',
  'semen',
  'sperm',
  'slut',
  'slutty',
  'whore',
  'prostitute',
  'brothel',
  'threesome',
  'gangbang',
  'incest',
  'upskirt',
  'deepfake',
  'sextape',
  'sexchat',
  'sextoy',
  'sextoys',
  'lingerie',
  'callgirl',
]);

const VIOLENCE_ABUSE_WORDS = new Set([
  'rape',
  'raped',
  'rapes',
  'raping',
  'rapist',
  'molest',
  'molested',
  'molesting',
  'molestation',
  'molester',
  'pedophile',
  'paedophile',
  'pedo',
  'csam',
  'bestiality',
  'zoophilia',
  'necrophilia',
  'suicide',
  'bomb',
  'explosive',
  'terrorist',
  'terrorism',
  'murder',
  'assassinate',
]);

const PROFANITY_SLUR_WORDS = new Set([
  'fuck',
  'fucked',
  'fucker',
  'fucking',
  'fucks',
  'motherfucker',
  'motherfucking',
  'mofo',
  'shit',
  'bullshit',
  'shitty',
  'bitch',
  'bitches',
  'bitching',
  'bastard',
  'asshole',
  'dumbass',
  'jackass',
  'cunt',
  'nigga',
  'nigger',
  'faggot',
  'retard',
  'retarded',
  'chutiya',
  'chutiye',
  'madarchod',
  'bhenchod',
  'behenchod',
  'bhosdike',
  'bhosdi',
  'gandu',
  'randi',
  'harami',
  'haramkhor',
  'loda',
  'lauda',
  'lund',
  'chut',
  'gaand',
  'gand',
  'jhant',
  'kamina',
  'kaminey',
]);

const ILLEGAL_SUBSTANCE_WORDS = new Set([
  'cocaine',
  'heroin',
  'methamphetamine',
  'lsd',
  'ecstasy',
  'mdma',
  'opium',
  'marijuana',
  'cannabis',
  'weed',
  'hashish',
  'gun',
  'pistol',
  'revolver',
  'rifle',
  'shotgun',
  'ak47',
  'ammo',
  'ammunition',
]);

const BLOCKED_PHRASES: Array<{
  pattern: RegExp;
  category: SearchGuardrailResult['category'];
}> = [
  { pattern: /\b(child\s*porn|kiddie\s*porn|underage\s*sex)\b/i, category: 'explicit' },
  { pattern: /\b(blow\s*job|hand\s*job|gang\s*bang|phone\s*sex|sex\s*video|sex\s*chat|sex\s*toy|hot\s*girl|call\s*girl|adult\s*video|blue\s*film|bf\s*video)\b/i, category: 'explicit' },
  { pattern: /\b(kill\s*myself|kill\s*yourself|self\s*harm|how\s*to\s*die)\b/i, category: 'violence' },
  { pattern: /\b(sexual\s*assault|non\s*consensual|buy\s*drugs|buy\s*weed|dark\s*web)\b/i, category: 'illegal' },
  { pattern: /(?:^|\s)(?:s[*_.]x+|p[*_.0]+r+n+|r[*_@]+p+e+|x[*_.]+x)(?:\s|$)/i, category: 'explicit' },
  { pattern: /(?:^|\s)(?:f+[*_]{1,2}[c*]*k+|s+h+[*_]+t+|b+[*_]{1,3}c+h+)(?:\s|$)/i, category: 'profanity' },
];

const ALL_BLOCKED_SETS: Array<{
  set: Set<string>;
  category: NonNullable<SearchGuardrailResult['category']>;
}> = [
  { set: VIOLENCE_ABUSE_WORDS, category: 'violence' },
  { set: EXPLICIT_WORDS, category: 'explicit' },
  { set: PROFANITY_SLUR_WORDS, category: 'profanity' },
  { set: ILLEGAL_SUBSTANCE_WORDS, category: 'illegal' },
];

function classifyToken(token: string): NonNullable<SearchGuardrailResult['category']> | null {
  if (!token) return null;
  for (const entry of ALL_BLOCKED_SETS) {
    if (entry.set.has(token)) {
      return entry.category;
    }
  }
  return null;
}

/**
 * Decodes common leetspeak/symbol masking (e.g. "s3x", "r@pe", "f*ck", "p0rn", "sexxx")
 * while explicitly preserving real electronics model numbers (e.g. "A55", "S24", "X100", "M4").
 */
function normalizeMaskedToken(rawToken: string): string {
  // Preserve legitimate hardware model numbers like A55, S24, X100, M4, G84
  if (/^[a-z]{1,3}\d{1,4}[a-z]?$/i.test(rawToken)) {
    return rawToken.toLowerCase();
  }

  const hasMaskSignals = /[@$!*_.\-013457]/.test(rawToken);
  let decoded = rawToken.toLowerCase();
  if (hasMaskSignals) {
    decoded = decoded
      .replace(/[@4]/g, 'a')
      .replace(/3/g, 'e')
      .replace(/[1!|]/g, 'i')
      .replace(/0/g, 'o')
      .replace(/[5$]/g, 's')
      .replace(/7/g, 't');
  }

  return decoded
    .replace(/[^a-z0-9]/g, '')
    .replace(/(.)\1{2,}/g, '$1');
}

/**
 * Evaluates any user search query, filter input, or chatbot prompt against safety guardrails.
 */
export function checkSearchGuardrail(rawInput?: string | null): SearchGuardrailResult {
  if (!rawInput || typeof rawInput !== 'string') {
    return { allowed: true };
  }

  const trimmed = rawInput.trim();
  if (!trimmed) {
    return { allowed: true };
  }

  const normalizedSpaces = trimmed.toLowerCase().replace(/\s+/g, ' ');

  // 1. Multi-word unsafe phrase matching
  for (const phrase of BLOCKED_PHRASES) {
    if (phrase.pattern.test(normalizedSpaces)) {
      return {
        allowed: false,
        category: phrase.category,
        reason: GUARDRAIL_MESSAGE,
      };
    }
  }

  // 2. Clean whole-word tokenization (zero false positives on substrings)
  const plainWords = normalizedSpaces.split(/[^a-z0-9]+/).filter(Boolean);
  for (const word of plainWords) {
    const collapsed = word.replace(/(.)\1{2,}/g, '$1');
    const hit = classifyToken(word) || classifyToken(collapsed);
    if (hit) {
      return {
        allowed: false,
        category: hit,
        reason: GUARDRAIL_MESSAGE,
      };
    }
  }

  // 3. Obfuscated/leetspeak single-chunk tokens (e.g. "s.e.x", "f*ck", "r@pe", "p0rn")
  const rawChunks = normalizedSpaces.split(/\s+/).filter(Boolean);
  for (const chunk of rawChunks) {
    const unmasked = normalizeMaskedToken(chunk);
    const hit = classifyToken(unmasked);
    if (hit) {
      return {
        allowed: false,
        category: hit,
        reason: GUARDRAIL_MESSAGE,
      };
    }
  }

  // 4. Spaced single-letter evasion (e.g. "s e x", "x x x", "r a p e", "f u c k")
  const spacedLetterGroups = normalizedSpaces.match(/\b(?:[a-z0-9*@$!]\s+){2,}[a-z0-9*@$!]\b/g);
  if (spacedLetterGroups) {
    for (const group of spacedLetterGroups) {
      const joined = normalizeMaskedToken(group.replace(/\s+/g, ''));
      const hit = classifyToken(joined);
      if (hit) {
        return {
          allowed: false,
          category: hit,
          reason: GUARDRAIL_MESSAGE,
        };
      }
    }
  }

  return { allowed: true };
}
