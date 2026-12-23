import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Bot,
  Sparkles,
  X,
  RotateCcw,
  Send,
  ShoppingCart,
  GitCompare,
  ArrowUpRight,
  ArrowRight,
  Maximize2,
  CheckCircle2,
  PenLine,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { apiRequest } from '@/lib/api';
import { useAuthStore } from '@/store/authStore';
import { useCartStore } from '@/store/cartStore';
import { useCompareStore } from '@/store/compareStore';
import { useTaxonomyStore } from '@/store/taxonomyStore';
import { subscribeRealtimeInvalidation } from '@/store/syncEngine';
import { checkSearchGuardrail } from '@/utils/searchGuardrail';
import { Product } from '@/types';

type StepKey = 'budget' | 'useCase' | 'camera' | 'gaming' | 'battery';

interface WizardOption {
  value: string;
  label: string;
  description?: string;
  minBudget?: number;
  maxBudget?: number;
}

interface WizardQuestion {
  id: string;
  stepKey: StepKey;
  title: string;
  subtitle?: string;
  isActive: boolean;
  order: number;
  options: WizardOption[];
}

interface ScoreBreakdown {
  budgetFit: number;
  useCaseFit: number;
  camera: number;
  gaming: number;
  battery: number;
  ratingBonus: number;
}

interface RecommendedDevice {
  product: Product;
  matchScore: number;
  reasons: string[];
  scoreBreakdown: ScoreBreakdown;
  effectivePrice: number;
  availableStock: number;
}

interface RecommendationResponse {
  engine: 'rule-based' | 'ml-service';
  mlConfigured: boolean;
  aiConfigured?: boolean;
  fallbackUsed: boolean;
  budgetFallbackUsed?: boolean;
  withinBudgetCount?: number;
  assistantSummary?: string;
  totalInStockEvaluated: number;
  appliedBudgetRange: { min: number; max?: number };
  recommendations: RecommendedDevice[];
}

interface ChatMessage {
  id: string;
  sender: 'bot' | 'user';
  text: string;
  recommendations?: RecommendedDevice[];
  metaNote?: string;
  responseMeta?: {
    engine: string;
    totalEvaluated: number;
    withinBudgetCount?: number;
    budgetFallbackUsed?: boolean;
    assistantSummary?: string;
    minBudget: number;
    maxBudget?: number;
    categoryLabel: string;
  };
}

function formatConversationalQuestion(q: WizardQuestion, scopeLabel: string): string {
  const cleanScope =
    scopeLabel && scopeLabel.toLowerCase() !== 'all devices'
      ? scopeLabel.toLowerCase()
      : 'device';
  switch (q.stepKey) {
    case 'budget':
      return `What's your budget range for this ${cleanScope}? Pick one below or click Other to enter a custom limit.`;
    case 'useCase':
      return `Got it! What will you mainly use your ${cleanScope} for?`;
    case 'camera':
      return 'How important is camera quality and optical zoom for you?';
    case 'gaming':
      return 'What level of gaming or sustained performance do you need?';
    case 'battery':
      return 'Last question — what kind of battery backup fits your daily routine?';
    default:
      return q.title;
  }
}

const DEFAULT_ANSWERS: Record<StepKey, string> = {
  budget: '50k-90k',
  useCase: 'everyday',
  camera: 'balanced',
  gaming: 'moderate',
  battery: 'all-day',
};

function parseBudgetNumber(text: string): number | undefined {
  const lower = text.toLowerCase();
  const lakhMatch = lower.match(/(\d+(?:\.\d+)?)\s*(?:lakh|lakhs|lac|lacs|l)\b/);
  const kMatch = lower.match(/(\d+(?:\.\d+)?)\s*k\b/);
  const numMatch = lower.match(/\b(\d{4,7})\b/);

  if (lakhMatch) return Math.round(parseFloat(lakhMatch[1]) * 100000);
  if (kMatch) return Math.round(parseFloat(kMatch[1]) * 1000);
  if (numMatch) return parseInt(numMatch[1], 10);
  return undefined;
}

function parseStepSpecificAnswer(
  stepKey: StepKey,
  text: string
): { value: string; customBudgetMax?: number } {
  const lower = text.toLowerCase();

  if (stepKey === 'budget') {
    const num = parseBudgetNumber(lower);
    if (num) return { value: 'custom', customBudgetMax: num };
    if (/unlimited|flagship|no limit|any|best/i.test(lower)) return { value: '120k-plus' };
    if (/cheap|budget|low|affordable/i.test(lower)) return { value: 'under-50k' };
    return { value: '50k-90k' };
  }

  if (stepKey === 'useCase') {
    const hasBalancedSignals =
      /(calls?|daily|everyday|smooth|reliable|all[- ]?round|battery)/i.test(lower);
    const hasPhotoSignals = /(photo|camera|vlog|reel|portrait|zoom)/i.test(lower);
    // Multi-factor requests like "Good camera, Calls, Good battery and smooth" map to everyday all-rounder
    if (hasPhotoSignals && hasBalancedSignals) return { value: 'everyday' };
    if (hasPhotoSignals) return { value: 'photography' };
    if (/(game|gaming|fps|bgmi|pubg|esport)/i.test(lower)) return { value: 'gaming' };
    if (/(work|office|business|coding|developer|edit|creator|study)/i.test(lower))
      return { value: 'business' };
    if (/(audio|music|sound|anc|podcast)/i.test(lower)) return { value: 'audio' };
    return { value: 'everyday' };
  }

  if (stepKey === 'camera') {
    if (/(pro|dslr|telephoto|zoom|200mp|50mp|leica|zeiss|best|high|studio)/i.test(lower))
      return { value: 'pro' };
    if (/(basic|rarely|casual|simple|normal)/i.test(lower)) return { value: 'casual' };
    return { value: 'balanced' };
  }

  if (stepKey === 'gaming') {
    if (/(heavy|pro|120fps|90fps|genshin|bgmi|aaa|high|hardcore)/i.test(lower))
      return { value: 'heavy' };
    if (/(none|light|casual|never|rarely|no game)/i.test(lower)) return { value: 'light' };
    return { value: 'moderate' };
  }

  // battery
  if (/(2\s*day|heavy|travel|endurance|long|max|5000|6000|backup|fast)/i.test(lower))
    return { value: 'endurance' };
  if (/(basic|light|compact|standard)/i.test(lower)) return { value: 'standard' };
  return { value: 'all-day' };
}

function parseFullNaturalLanguageQuery(text: string): {
  category: string;
  brand?: string;
  budgetPreset?: string;
  budgetMax?: number;
  useCase: string;
  camera: string;
  gaming: string;
  battery: string;
  isFullMultiIntent: boolean;
} {
  const lower = text.toLowerCase();

  let category = 'all';
  if (/(phone|iphone|smartphone|android|galaxy|pixel|oneplus|xiaomi|vivo|oppo|realme|motorola|huawei)/i.test(lower)) {
    category = 'smartphones';
  } else if (/(laptop|macbook|xps|ultrabook|notebook)/i.test(lower)) {
    category = 'laptops';
  } else if (/(tablet|ipad)/i.test(lower)) {
    category = 'tablets';
  } else if (/(watch|smartwatch)/i.test(lower)) {
    category = 'smartwatches';
  } else if (/(headphone|earbud|airpod|speaker|audio)/i.test(lower)) {
    category = 'audio';
  }

  let brand: string | undefined;
  const knownBrands = [
    'Apple',
    'Samsung',
    'Huawei',
    'OnePlus',
    'Google',
    'Xiaomi',
    'Vivo',
    'Oppo',
    'Realme',
    'Motorola',
    'Sony',
    'Dell',
    'Marshall',
    'Anker',
    'Asus',
  ];
  for (const b of knownBrands) {
    if (lower.includes(b.toLowerCase())) {
      brand = b;
      break;
    }
  }

  const budgetMax = parseBudgetNumber(lower);
  let budgetPreset: string | undefined;
  if (!budgetMax) {
    if (/flagship|unlimited|premium|no limit/i.test(lower)) budgetPreset = '120k-plus';
    else if (/budget|cheap|affordable/i.test(lower)) budgetPreset = 'under-50k';
  }

  let useCase = 'everyday';
  if (/(camera|photo|portrait|vlog|zoom|leica|telephoto)/i.test(lower)) useCase = 'photography';
  else if (/(game|gaming|fps|pubg|bgmi|esport)/i.test(lower)) useCase = 'gaming';
  else if (/(work|office|business|coding|developer|creator|productivity)/i.test(lower))
    useCase = 'business';
  else if (/(audio|music|sound|anc|headphone|earbud|speaker)/i.test(lower)) useCase = 'audio';

  const camera = /(camera|photo|portrait|zoom)/i.test(lower) ? 'pro' : 'balanced';
  const gaming = /(game|gaming|fps|performance)/i.test(lower) ? 'heavy' : 'moderate';
  const battery = /(battery|backup|charging|travel|long)/i.test(lower) ? 'endurance' : 'all-day';

  const hasBudgetSignal = Boolean(budgetMax || /under|below|above|budget|flagship/i.test(lower));
  const hasUseCaseSignal = useCase !== 'everyday';
  const isFullMultiIntent =
    (hasBudgetSignal && (category !== 'all' || Boolean(brand) || hasUseCaseSignal)) ||
    text.trim().split(/\s+/).length >= 4;

  return {
    category,
    brand,
    budgetPreset: budgetMax ? undefined : budgetPreset || '50k-90k',
    budgetMax,
    useCase,
    camera,
    gaming,
    battery,
    isFullMultiIntent,
  };
}

export default function HelpMeChooseChatbot() {
  const { pathname } = useLocation();
  const navigate = useNavigate();

  const authUser = useAuthStore((state) => state.user);
  const setPendingAction = useAuthStore((state) => state.setPendingAction);
  const addItem = useCartStore((state) => state.addItem);
  const toggleCompare = useCompareStore((state) => state.toggleProduct);
  const compareSlugs = useCompareStore((state) => state.slugs);
  const categories = useTaxonomyStore((state) => state.categories);

  const [isOpen, setIsOpen] = useState(false);
  const [isExpandedOpen, setIsExpandedOpen] = useState(false);
  const [expandedRecommendations, setExpandedRecommendations] = useState<{
    recommendations: RecommendedDevice[];
    meta?: ChatMessage['responseMeta'];
  } | null>(null);

  const [questions, setQuestions] = useState<WizardQuestion[]>([]);
  const [stepStage, setStepStage] = useState<'scope' | 'question' | 'results'>('scope');
  const [questionIdx, setQuestionIdx] = useState(0);
  const [categoryScope, setCategoryScope] = useState<string>('smartphones');
  const [categoryLabel, setCategoryLabel] = useState<string>('Smartphones');
  const [selectedBrand, setSelectedBrand] = useState<string | undefined>(undefined);
  const [answers, setAnswers] = useState<Record<StepKey, string>>(DEFAULT_ANSWERS);
  const [customBudgetMax, setCustomBudgetMax] = useState<number | undefined>(undefined);
  const [customNotesList, setCustomNotesList] = useState<string[]>([]);

  const [otherActive, setOtherActive] = useState(false);
  const [otherInput, setOtherInput] = useState('');
  const [textInput, setTextInput] = useState('');
  const [isThinking, setIsThinking] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const otherInputRef = useRef<HTMLInputElement | null>(null);

  const scopeOptions = useMemo(() => {
    const visible = categories.filter((c) => c.isVisible !== false);
    const preferredOrder = ['smartphones', 'laptop', 'laptops', 'audio', 'tablets', 'smartwatches'];
    const picked: Array<{ slug: string; label: string }> = [];

    for (const pref of preferredOrder) {
      const found = visible.find((c) => c.slug.toLowerCase() === pref);
      if (found && !picked.some((p) => p.slug === found.slug)) {
        picked.push({ slug: found.slug, label: found.name });
      }
    }
    for (const c of visible) {
      if (picked.length >= 5) break;
      if (!picked.some((p) => p.slug === c.slug)) {
        picked.push({ slug: c.slug, label: c.name });
      }
    }

    if (picked.length === 0) {
      return [
        { slug: 'smartphones', label: 'Smartphones' },
        { slug: 'laptops', label: 'Laptops' },
        { slug: 'audio', label: 'Audio' },
        { slug: 'tablets', label: 'Tablets' },
        { slug: 'all', label: 'All Devices' },
      ];
    }

    return [...picked, { slug: 'all', label: 'All Devices' }];
  }, [categories]);

  const loadConfig = useCallback(async () => {
    try {
      const res = await apiRequest<{ questions: WizardQuestion[] }>('/recommendations/config');
      const activeQs = (res.data.questions || [])
        .filter((q) => q.isActive)
        .sort((a, b) => a.order - b.order);
      setQuestions(activeQs);
      const initial: Record<StepKey, string> = { ...DEFAULT_ANSWERS };
      activeQs.forEach((q) => {
        if (q.options.length > 0 && !q.options.some((o) => o.value === initial[q.stepKey])) {
          initial[q.stepKey] = q.options[0].value;
        }
      });
      setAnswers(initial);
    } catch {
      // keep silent fallback
    }
  }, []);

  const resetChat = useCallback(() => {
    setStepStage('scope');
    setQuestionIdx(0);
    setCategoryScope('smartphones');
    setCategoryLabel('Smartphones');
    setSelectedBrand(undefined);
    setCustomBudgetMax(undefined);
    setCustomNotesList([]);
    setOtherActive(false);
    setOtherInput('');
    setIsThinking(false);
    setIsExpandedOpen(false);
    setExpandedRecommendations(null);
    setMessages([
      {
        id: `bot-welcome-${Date.now()}`,
        sender: 'bot',
        text: "Hi! I'm the Saitronics AI Device Advisor. Choose a specific device category below, click Other to type your own preference on any step, or ask directly (e.g. \"gaming phone under 65k\").",
      },
    ]);
  }, []);

  useEffect(() => {
    void loadConfig();
    resetChat();
    const handleOpenAdvisor = () => setIsOpen(true);
    window.addEventListener('saitronics:open-advisor', handleOpenAdvisor);
    const unsubRealtime = subscribeRealtimeInvalidation((event) => {
      if (event.domain === 'recommendations') {
        void loadConfig();
      }
    });
    return () => {
      window.removeEventListener('saitronics:open-advisor', handleOpenAdvisor);
      unsubRealtime();
    };
  }, [loadConfig, resetChat]);

  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isThinking, isOpen, stepStage, questionIdx, otherActive]);

  useEffect(() => {
    if (otherActive) {
      setTimeout(() => otherInputRef.current?.focus(), 40);
    }
  }, [otherActive]);

  if (pathname?.startsWith('/admin')) {
    return null;
  }

  const runRecommendations = async (payload: {
    budgetPreset?: string;
    budgetMin?: number;
    budgetMax?: number;
    category: string;
    categoryLabelOverride?: string;
    brand?: string;
    customNotes?: string;
    useCase: string;
    camera: string;
    gaming: string;
    battery: string;
  }) => {
    setIsThinking(true);
    setOtherActive(false);
    setOtherInput('');
    try {
      const res = await apiRequest<RecommendationResponse>('/recommendations', {
        method: 'POST',
        body: JSON.stringify({
          budgetPreset: payload.budgetPreset,
          budgetMin: payload.budgetMin,
          budgetMax: payload.budgetMax,
          category: payload.category,
          brand: payload.brand,
          customNotes: payload.customNotes,
          useCase: payload.useCase,
          camera: payload.camera,
          gaming: payload.gaming,
          battery: payload.battery,
        }),
      });
      const recs = res.data.recommendations || [];
      const engineLabel =
        res.data.engine === 'ml-service'
          ? 'Saitronics ML Advisor'
          : res.data.aiConfigured
          ? 'Saitronics AI Advisor'
          : 'Saitronics AI Spec Advisor';
      const meta = {
        engine: engineLabel,
        totalEvaluated: res.data.totalInStockEvaluated,
        withinBudgetCount: res.data.withinBudgetCount,
        budgetFallbackUsed: res.data.budgetFallbackUsed,
        assistantSummary: res.data.assistantSummary,
        minBudget: res.data.appliedBudgetRange.min,
        maxBudget: res.data.appliedBudgetRange.max,
        categoryLabel: payload.categoryLabelOverride || categoryLabel,
      };
      setStepStage('results');
      setExpandedRecommendations({ recommendations: recs, meta });
      const fallbackText =
        recs.length > 0
          ? `Found ${recs.length} verified in-stock match${recs.length === 1 ? '' : 'es'} from ${res.data.totalInStockEvaluated} ${meta.categoryLabel} device${res.data.totalInStockEvaluated === 1 ? '' : 's'}:`
          : `No in-stock ${meta.categoryLabel} matched those exact criteria. Try raising your budget, switching to All Devices, or restarting.`;
      setMessages((prev) => [
        ...prev,
        {
          id: `bot-res-${Date.now()}`,
          sender: 'bot',
          text: res.data.assistantSummary || fallbackText,
          recommendations: recs,
          metaNote: res.data.budgetFallbackUsed
            ? `${meta.engine} • Stretch Match (+15%)`
            : `${meta.engine} • Strictly Within Budget`,
          responseMeta: meta,
        },
      ]);
    } catch (err) {
      setStepStage('results');
      setMessages((prev) => [
        ...prev,
        {
          id: `bot-err-${Date.now()}`,
          sender: 'bot',
          text:
            err instanceof Error
              ? `Sorry, I couldn't fetch recommendations right now (${err.message}).`
              : 'Sorry, unable to compute recommendations right now.',
        },
      ]);
    } finally {
      setIsThinking(false);
    }
  };

  const advanceAfterQuestion = (
    nextAnswers: Record<StepKey, string>,
    nextCustomBudget: number | undefined,
    nextCustomNotes: string[],
    scopeLabelOverride?: string
  ) => {
    const nextIdx = questionIdx + 1;
    if (nextIdx < questions.length) {
      const nextQ = questions[nextIdx];
      setQuestionIdx(nextIdx);
      setOtherActive(false);
      setOtherInput('');
      setMessages((prev) => [
        ...prev,
        {
          id: `bot-q-${nextIdx}-${Date.now()}`,
          sender: 'bot',
          text: formatConversationalQuestion(nextQ, scopeLabelOverride || categoryLabel),
        },
      ]);
    } else {
      const notesJoined = nextCustomNotes.join(' ').trim();
      void runRecommendations({
        budgetPreset: nextCustomBudget ? undefined : nextAnswers.budget,
        budgetMin: nextCustomBudget ? 0 : undefined,
        budgetMax: nextCustomBudget,
        category: categoryScope,
        categoryLabelOverride: categoryLabel,
        brand: selectedBrand,
        customNotes: notesJoined || undefined,
        useCase: nextAnswers.useCase,
        camera: nextAnswers.camera,
        gaming: nextAnswers.gaming,
        battery: nextAnswers.battery,
      });
    }
  };

  const handleSelectScope = (
    scopeSlug: string,
    label: string,
    brandOverride?: string,
    extraNote?: string
  ) => {
    setCategoryScope(scopeSlug);
    setCategoryLabel(label);
    if (brandOverride) setSelectedBrand(brandOverride);
    const nextNotes = extraNote ? [...customNotesList, extraNote] : customNotesList;
    if (extraNote) setCustomNotesList(nextNotes);

    setOtherActive(false);
    setOtherInput('');
    setMessages((prev) => [
      ...prev,
      { id: `user-scope-${Date.now()}`, sender: 'user', text: extraNote || label },
    ]);

    if (questions.length === 0) {
      void runRecommendations({
        budgetPreset: answers.budget,
        category: scopeSlug,
        categoryLabelOverride: label,
        brand: brandOverride,
        customNotes: nextNotes.join(' ').trim() || undefined,
        useCase: answers.useCase,
        camera: answers.camera,
        gaming: answers.gaming,
        battery: answers.battery,
      });
      return;
    }

    setStepStage('question');
    setQuestionIdx(0);
    const firstQ = questions[0];
    setMessages((prev) => [
      ...prev,
      {
        id: `bot-q0-${Date.now()}`,
        sender: 'bot',
        text: formatConversationalQuestion(firstQ, label),
      },
    ]);
  };

  const handleAnswerOption = (q: WizardQuestion, opt: WizardOption) => {
    const nextAnswers = { ...answers, [q.stepKey]: opt.value };
    setAnswers(nextAnswers);
    const nextBudget = q.stepKey === 'budget' ? undefined : customBudgetMax;
    if (q.stepKey === 'budget') {
      setCustomBudgetMax(undefined);
    }

    setMessages((prev) => [
      ...prev,
      { id: `user-a-${Date.now()}`, sender: 'user', text: opt.label },
    ]);

    advanceAfterQuestion(nextAnswers, nextBudget, customNotesList);
  };

  const handleCustomStepAnswer = (rawText: string) => {
    const trimmed = rawText.trim();
    if (!trimmed || isThinking) return;

    const guard = checkSearchGuardrail(trimmed);
    if (!guard.allowed) {
      toast.error(guard.reason || 'Query blocked by content guardrail');
      setMessages((prev) => [
        ...prev,
        {
          id: `bot-guard-${Date.now()}`,
          sender: 'bot',
          text:
            guard.reason ||
            "I'm the Saitronics AI Device Advisor and can only help with smartphones, laptops, audio, tablets, and electronics. Please keep your queries respectful.",
        },
      ]);
      return;
    }

    if (stepStage === 'scope') {
      const parsed = parseFullNaturalLanguageQuery(trimmed);
      if (parsed.isFullMultiIntent) {
        const label =
          parsed.brand ||
          scopeOptions.find((s) => s.slug === parsed.category)?.label ||
          'Matching Devices';
        setCategoryScope(parsed.category);
        setCategoryLabel(label);
        if (parsed.brand) setSelectedBrand(parsed.brand);
        setMessages((prev) => [
          ...prev,
          { id: `user-full-${Date.now()}`, sender: 'user', text: trimmed },
        ]);
        void runRecommendations({
          budgetPreset: parsed.budgetMax ? undefined : parsed.budgetPreset,
          budgetMin: parsed.budgetMax ? 0 : undefined,
          budgetMax: parsed.budgetMax,
          category: parsed.category,
          categoryLabelOverride: label,
          brand: parsed.brand,
          customNotes: trimmed,
          useCase: parsed.useCase,
          camera: parsed.camera,
          gaming: parsed.gaming,
          battery: parsed.battery,
        });
        return;
      }

      const label =
        parsed.brand ||
        scopeOptions.find((s) => s.slug === parsed.category)?.label ||
        trimmed;
      handleSelectScope(parsed.category, label, parsed.brand, trimmed);
      return;
    }

    if (stepStage === 'question' && questions[questionIdx]) {
      const q = questions[questionIdx];
      const parsedStep = parseStepSpecificAnswer(q.stepKey, trimmed);
      const nextAnswers = {
        ...answers,
        [q.stepKey]:
          parsedStep.value === 'custom' ? answers[q.stepKey] : parsedStep.value,
      };
      setAnswers(nextAnswers);

      let nextBudget = customBudgetMax;
      if (q.stepKey === 'budget' && parsedStep.customBudgetMax) {
        nextBudget = parsedStep.customBudgetMax;
        setCustomBudgetMax(nextBudget);
      }

      const nextNotes =
        q.stepKey === 'budget' && parsedStep.customBudgetMax
          ? customNotesList
          : [...customNotesList, trimmed];
      setCustomNotesList(nextNotes);

      const displayBubble =
        q.stepKey === 'budget' && parsedStep.customBudgetMax
          ? `Up to ₹${parsedStep.customBudgetMax.toLocaleString('en-IN')} (${trimmed})`
          : trimmed;

      setMessages((prev) => [
        ...prev,
        { id: `user-other-${Date.now()}`, sender: 'user', text: displayBubble },
      ]);

      advanceAfterQuestion(nextAnswers, nextBudget, nextNotes);
      return;
    }

    // Results stage: treat typed prompt as a fresh natural-language query
    const parsed = parseFullNaturalLanguageQuery(trimmed);
    const label =
      parsed.brand ||
      scopeOptions.find((s) => s.slug === parsed.category)?.label ||
      'Matching Devices';
    setCategoryScope(parsed.category);
    setCategoryLabel(label);
    setMessages((prev) => [
      ...prev,
      { id: `user-follow-${Date.now()}`, sender: 'user', text: trimmed },
    ]);
    void runRecommendations({
      budgetPreset: parsed.budgetMax ? undefined : parsed.budgetPreset,
      budgetMin: parsed.budgetMax ? 0 : undefined,
      budgetMax: parsed.budgetMax,
      category: parsed.category,
      categoryLabelOverride: label,
      brand: parsed.brand,
      customNotes: trimmed,
      useCase: parsed.useCase,
      camera: parsed.camera,
      gaming: parsed.gaming,
      battery: parsed.battery,
    });
  };

  const handleOtherFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!otherInput.trim()) return;
    const val = otherInput;
    setOtherInput('');
    setOtherActive(false);
    handleCustomStepAnswer(val);
  };

  const handleBottomInputSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!textInput.trim()) return;
    const val = textInput;
    setTextInput('');
    handleCustomStepAnswer(val);
  };

  const handleAddToBag = (rec: RecommendedDevice) => {
    const prod = rec.product;
    const defaultVariant = prod.variants?.find((v) => v.stockCount > 0) || prod.variants?.[0];
    const configuredProduct = { ...prod, price: defaultVariant?.price ?? prod.price };
    const selectedColor = prod.colorVariants?.[0]?.name;
    const selectedStorage = defaultVariant?.name || prod.storageVariants?.[0];

    if (!authUser) {
      setPendingAction({
        type: 'add_to_cart',
        product: configuredProduct,
        selectedColor,
        selectedStorage,
        maxStock: rec.availableStock,
        quantity: 1,
        variantId: defaultVariant?.id,
        returnTo: pathname || '/',
      });
      toast('Please sign in with your email OTP to add items to your bag');
      setIsExpandedOpen(false);
      setIsOpen(false);
      navigate(`/login?redirect=${encodeURIComponent(pathname || '/')}`);
      return;
    }

    const ok = addItem(
      configuredProduct,
      selectedColor,
      selectedStorage,
      rec.availableStock,
      1,
      defaultVariant?.id
    );
    if (ok) {
      toast.success(`${prod.name} added to bag`);
    }
  };

  const currentQuestion = stepStage === 'question' ? questions[questionIdx] : undefined;

  const getStepPlaceholder = () => {
    if (stepStage === 'scope') {
      return 'Or type category / brand (e.g. Samsung, Laptop, phone under 50k)...';
    }
    if (stepStage === 'question' && currentQuestion) {
      switch (currentQuestion.stepKey) {
        case 'budget':
          return 'Type your exact budget (e.g. 65k, 1.2 lakh, 45000)...';
        case 'useCase':
          return 'Type your use case (e.g. coding, vlogging, travel)...';
        case 'camera':
          return 'Type camera need (e.g. 200MP zoom, portrait, basic)...';
        case 'gaming':
          return 'Type gaming need (e.g. 120fps BGMI, casual, none)...';
        case 'battery':
          return 'Type battery need (e.g. 2-day backup, fast charge)...';
      }
    }
    return 'Ask another query (e.g. phone under 70k)...';
  };

  return (
    <>
      {/* Chat Window */}
      {isOpen && (
        <div
          role="dialog"
          aria-label="Saitronics AI Help Me Choose Chatbot"
          className="fixed bottom-20 right-4 sm:right-5 z-50 w-[calc(100vw-2rem)] sm:w-[420px] h-[580px] max-h-[calc(100vh-7rem)] bg-white border border-[#E9E9E9] rounded-[16px] shadow-[0_24px_64px_rgba(0,0,0,0.16)] flex flex-col overflow-hidden animate-in fade-in slide-in-from-bottom-4 duration-200"
        >
          {/* Header */}
          <div className="px-4 py-3.5 bg-[#252525] text-white flex items-center justify-between shrink-0 border-b border-white/10">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-full bg-[#B5122A] flex items-center justify-center shadow-sm">
                <Bot className="w-5 h-5 text-white" />
              </div>
              <div>
                <div className="flex items-center gap-1.5">
                  <span className="text-sm font-bold tracking-tight">Saitronics AI Advisor</span>
                  <span className="w-2 h-2 rounded-full bg-[#198754] animate-pulse" />
                </div>
                <p className="text-[11px] text-white/70">Help Me Choose • Live Stock Match</p>
              </div>
            </div>

            <div className="flex items-center gap-1">
              {expandedRecommendations && expandedRecommendations.recommendations.length > 0 && (
                <button
                  type="button"
                  onClick={() => setIsExpandedOpen(true)}
                  title="Expand full results view"
                  className="p-1.5 rounded-[8px] text-white/80 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                >
                  <Maximize2 className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                onClick={resetChat}
                title="Restart conversation"
                className="p-1.5 rounded-[8px] text-white/75 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                title="Close chat"
                className="p-1.5 rounded-[8px] text-white/75 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Messages Thread */}
          <div className="flex-1 overflow-y-auto p-4 space-y-3.5 bg-[#FAFAFA]">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col ${
                  msg.sender === 'user' ? 'items-end' : 'items-start'
                }`}
              >
                <div
                  className={`max-w-[88%] px-3.5 py-2.5 rounded-[14px] text-xs leading-relaxed ${
                    msg.sender === 'user'
                      ? 'bg-[#B5122A] text-white rounded-br-[4px] font-medium'
                      : 'bg-white border border-[#E9E9E9] text-[#252525] rounded-bl-[4px] shadow-[0_1px_2px_rgba(0,0,0,0.03)]'
                  }`}
                >
                  {msg.text}
                </div>

                {msg.metaNote && (
                  <span className="mt-1 text-[10px] font-semibold text-[#858585] px-1">
                    {msg.metaNote}
                  </span>
                )}

                {msg.recommendations && msg.recommendations.length > 0 && (
                  <div className="mt-2.5 w-full space-y-2.5">
                    {msg.recommendations.map((rec, idx) => {
                      const p = rec.product;
                      const isCompared = compareSlugs.includes(p.slug.toLowerCase());
                      return (
                        <div
                          key={p.id}
                          className="p-3 rounded-[12px] bg-white border border-[#E9E9E9] shadow-[0_2px_8px_rgba(0,0,0,0.04)] space-y-2"
                        >
                          <div className="flex items-start gap-3">
                            <img
                              src={p.images?.[0]?.url || '/products/apple/iphone-15-pro-max/front.webp'}
                              alt={p.name}
                              className="w-14 h-14 rounded-[8px] object-contain bg-white border border-[#EEEEEE] shrink-0"
                            />
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[10px] font-bold uppercase tracking-wider text-[#B5122A]">
                                  #{idx + 1} • {rec.matchScore}% Match
                                </span>
                                <span className="text-[10px] font-semibold text-[#198754]">
                                  {rec.availableStock} in stock
                                </span>
                              </div>
                              <Link
                                to={`/products/${p.slug}`}
                                onClick={() => setIsOpen(false)}
                                className="text-xs font-extrabold text-[#252525] hover:text-[#B5122A] line-clamp-1 block mt-0.5"
                              >
                                {p.name}
                              </Link>
                              <p className="text-xs font-black text-[#252525] tabular-nums mt-0.5">
                                ₹{rec.effectivePrice.toLocaleString('en-IN')}
                              </p>
                            </div>
                          </div>

                          {rec.reasons.length > 0 && (
                            <ul className="space-y-0.5 text-[11px] text-[#666666] bg-[#FAFAFA] rounded-[8px] px-2.5 py-1.5 border border-[#EEEEEE]">
                              {rec.reasons.slice(0, 2).map((reason, rIdx) => (
                                <li key={rIdx} className="truncate">
                                  • {reason}
                                </li>
                              ))}
                            </ul>
                          )}

                          <div className="flex items-center gap-1.5 pt-0.5">
                            <button
                              type="button"
                              onClick={() => handleAddToBag(rec)}
                              className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-[7px] bg-[#B5122A] hover:bg-[#8F1024] text-white text-[11px] font-bold transition-colors cursor-pointer"
                            >
                              <ShoppingCart className="w-3 h-3" />
                              Add to Bag
                            </button>
                            <button
                              type="button"
                              onClick={() => toggleCompare({ slug: p.slug, name: p.name })}
                              className={`px-2.5 py-1.5 rounded-[7px] border text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer ${
                                isCompared
                                  ? 'bg-[#FFF1F2] border-[#B5122A] text-[#B5122A]'
                                  : 'bg-white border-[#E9E9E9] text-[#666666] hover:text-[#252525]'
                              }`}
                            >
                              <GitCompare className="w-3 h-3" />
                              {isCompared ? 'Added' : 'Compare'}
                            </button>
                            <Link
                              to={`/products/${p.slug}`}
                              onClick={() => setIsOpen(false)}
                              className="p-1.5 rounded-[7px] border border-[#E9E9E9] bg-white text-[#666666] hover:text-[#B5122A]"
                              title="Open product page"
                            >
                              <ArrowUpRight className="w-3.5 h-3.5" />
                            </Link>
                          </div>
                        </div>
                      );
                    })}

                    <button
                      type="button"
                      onClick={() => {
                        setExpandedRecommendations({
                          recommendations: msg.recommendations || [],
                          meta: msg.responseMeta,
                        });
                        setIsExpandedOpen(true);
                      }}
                      className="w-full py-2.5 px-3 rounded-[10px] bg-[#252525] hover:bg-[#B5122A] text-white text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-xs"
                    >
                      <Maximize2 className="w-3.5 h-3.5" />
                      Open Full Detailed View ({msg.recommendations.length} Models)
                    </button>
                  </div>
                )}
              </div>
            ))}

            {isThinking && (
              <div className="flex items-start">
                <div className="px-3.5 py-2.5 rounded-[14px] rounded-bl-[4px] bg-white border border-[#E9E9E9] text-xs text-[#666666] flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-[#B5122A] animate-spin" />
                  <span>Analyzing specs &amp; showroom stock...</span>
                </div>
              </div>
            )}

            {/* Specific Category Chips + Other on Step 0 */}
            {!isThinking && stepStage === 'scope' && (
              <div className="space-y-2 pt-1">
                <div className="flex flex-wrap gap-1.5">
                  {scopeOptions.map((opt) => (
                    <button
                      key={opt.slug}
                      type="button"
                      onClick={() => handleSelectScope(opt.slug, opt.label)}
                      className="px-3 py-1.5 rounded-full bg-white border border-[#E9E9E9] hover:border-[#B5122A] hover:bg-[#FFF1F2] text-[11px] font-bold text-[#252525] hover:text-[#B5122A] transition-colors cursor-pointer shadow-xs"
                    >
                      {opt.label}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setOtherActive((v) => !v)}
                    className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-full border text-[11px] font-bold transition-colors cursor-pointer shadow-xs ${
                      otherActive
                        ? 'bg-[#B5122A] text-white border-[#B5122A]'
                        : 'bg-[#FFF1F2] text-[#B5122A] border-[#B5122A]/30 hover:bg-[#B5122A] hover:text-white'
                    }`}
                  >
                    <PenLine className="w-3 h-3" />
                    Other (Type my own)
                  </button>
                </div>

                {otherActive && (
                  <form
                    onSubmit={handleOtherFormSubmit}
                    className="flex items-center gap-1.5 bg-white border border-[#B5122A]/40 rounded-[10px] p-2 shadow-xs"
                  >
                    <input
                      ref={otherInputRef}
                      type="text"
                      value={otherInput}
                      onChange={(e) => setOtherInput(e.target.value)}
                      placeholder="e.g. Apple, Samsung phone under 70k, gaming..."
                      className="flex-1 text-[11px] text-[#252525] bg-transparent focus:outline-none px-1"
                    />
                    <button
                      type="submit"
                      className="px-3 py-1 rounded-[6px] bg-[#B5122A] hover:bg-[#8F1024] text-white text-[10px] font-bold cursor-pointer"
                    >
                      Next
                    </button>
                  </form>
                )}
              </div>
            )}

            {/* Question Chips + "Other (Type my own)" on EVERY Question Step */}
            {!isThinking && stepStage === 'question' && currentQuestion && (
              <div className="space-y-2 pt-1">
                <div className="flex flex-wrap gap-1.5">
                  {currentQuestion.options.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => handleAnswerOption(currentQuestion, opt)}
                      className="px-3 py-1.5 rounded-full bg-white border border-[#E9E9E9] hover:border-[#B5122A] hover:bg-[#FFF1F2] text-[11px] font-bold text-[#252525] hover:text-[#B5122A] transition-colors cursor-pointer"
                    >
                      {opt.label}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setOtherActive((v) => !v)}
                    className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-full border text-[11px] font-bold transition-colors cursor-pointer ${
                      otherActive
                        ? 'bg-[#B5122A] text-white border-[#B5122A]'
                        : 'bg-[#FFF1F2] text-[#B5122A] border-[#B5122A]/30 hover:bg-[#B5122A] hover:text-white'
                    }`}
                  >
                    <PenLine className="w-3 h-3" />
                    Other (Type my own)
                  </button>
                </div>

                {otherActive && (
                  <form
                    onSubmit={handleOtherFormSubmit}
                    className="flex items-center gap-1.5 bg-white border border-[#B5122A]/40 rounded-[10px] p-2 shadow-xs"
                  >
                    <input
                      ref={otherInputRef}
                      type="text"
                      value={otherInput}
                      onChange={(e) => setOtherInput(e.target.value)}
                      placeholder={getStepPlaceholder()}
                      className="flex-1 text-[11px] text-[#252525] bg-transparent focus:outline-none px-1"
                    />
                    <button
                      type="submit"
                      className="px-3 py-1 rounded-[6px] bg-[#B5122A] hover:bg-[#8F1024] text-white text-[10px] font-bold cursor-pointer"
                    >
                      Apply
                    </button>
                  </form>
                )}
              </div>
            )}

            {!isThinking && stepStage === 'results' && (
              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  onClick={resetChat}
                  className="px-3 py-1.5 rounded-full bg-white border border-[#B5122A]/30 text-[11px] font-bold text-[#B5122A] hover:bg-[#FFF1F2] cursor-pointer"
                >
                  Start Over / Change Criteria
                </button>
                <Link
                  to="/products"
                  onClick={() => setIsOpen(false)}
                  className="px-3 py-1.5 rounded-full bg-white border border-[#E9E9E9] text-[11px] font-bold text-[#252525] hover:border-[#B5122A]"
                >
                  Browse Full Catalog
                </Link>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* Bottom Step-Aware Text Input */}
          <form
            onSubmit={handleBottomInputSubmit}
            className="p-3 bg-white border-t border-[#E9E9E9] flex items-center gap-2 shrink-0"
          >
            <input
              type="text"
              value={textInput}
              onChange={(e) => setTextInput(e.target.value)}
              placeholder={getStepPlaceholder()}
              className="flex-1 px-3 py-2 rounded-[10px] bg-[#F7F7F7] border border-[#E9E9E9] focus:bg-white focus:border-[#B5122A] text-xs text-[#252525] placeholder-[#858585] focus:outline-none"
            />
            <button
              type="submit"
              disabled={!textInput.trim() || isThinking}
              aria-label="Send message"
              className="p-2.5 rounded-[10px] bg-[#B5122A] hover:bg-[#8F1024] text-white disabled:opacity-40 transition-colors cursor-pointer shrink-0"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      )}

      {/* Expanded Full-Size Recommendations Modal */}
      {isExpandedOpen && expandedRecommendations && (
        <div className="fixed inset-0 z-[60] bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150">
          <div className="w-full max-w-5xl max-h-[90vh] bg-white rounded-[16px] border border-[#E9E9E9] shadow-2xl flex flex-col overflow-hidden">
            {/* Modal Header */}
            <div className="px-6 py-4 bg-[#252525] text-white flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
              <div>
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[#B5122A]" />
                  <h2 className="text-base sm:text-lg font-black tracking-tight">
                    Saitronics AI Advisor — Full Ranked Matches
                  </h2>
                </div>
                {expandedRecommendations.meta && (
                  <p className="text-xs text-white/75 mt-0.5">
                    {expandedRecommendations.meta.categoryLabel} • Budget ₹
                    {expandedRecommendations.meta.minBudget.toLocaleString('en-IN')}
                    {expandedRecommendations.meta.maxBudget
                      ? ` – ₹${expandedRecommendations.meta.maxBudget.toLocaleString('en-IN')}`
                      : '+'}
                    {' • '}Evaluated {expandedRecommendations.meta.totalEvaluated} verified in-stock devices
                  </p>
                )}
              </div>

              <div className="flex items-center gap-2 self-end sm:self-auto">
                <button
                  type="button"
                  onClick={() => {
                    setIsExpandedOpen(false);
                    resetChat();
                    setIsOpen(true);
                  }}
                  className="px-3 py-1.5 rounded-[8px] bg-white/10 hover:bg-white/20 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" /> Refine Answers
                </button>
                <button
                  type="button"
                  onClick={() => setIsExpandedOpen(false)}
                  className="p-2 rounded-[8px] bg-white/10 hover:bg-white/20 text-white cursor-pointer"
                  aria-label="Close expanded view"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Modal Body: All Ranked Results in Order */}
            <div className="flex-1 overflow-y-auto p-6 space-y-5 bg-[#FAFAFA]">
              {expandedRecommendations.meta?.assistantSummary && (
                <div className="p-4 rounded-[12px] bg-white border border-[#E9E9E9] flex items-start gap-3 shadow-xs">
                  <div className="w-8 h-8 rounded-full bg-[#FFF1F2] text-[#B5122A] flex items-center justify-center shrink-0">
                    <Bot className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-wider text-[#B5122A]">
                      {expandedRecommendations.meta.budgetFallbackUsed
                        ? 'Closest Stretch Match (+15%)'
                        : 'Verified Budget & Spec Summary'}
                    </p>
                    <p className="text-xs text-[#252525] leading-relaxed mt-0.5">
                      {expandedRecommendations.meta.assistantSummary}
                    </p>
                  </div>
                </div>
              )}

              {expandedRecommendations.recommendations.map((rec, idx) => {
                const prod = rec.product;
                const compared = compareSlugs.includes(prod.slug.toLowerCase());
                return (
                  <div
                    key={prod.id}
                    className={`rounded-[14px] bg-white border p-5 sm:p-6 shadow-[0_2px_10px_rgba(0,0,0,0.03)] ${
                      idx === 0 ? 'border-[#B5122A]/45 ring-1 ring-[#B5122A]/15' : 'border-[#E9E9E9]'
                    }`}
                  >
                    <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
                      <div className="md:col-span-3 flex flex-col items-center">
                        <div className="relative w-full aspect-square max-w-[175px] rounded-[12px] overflow-hidden bg-white border border-[#EEEEEE] flex items-center justify-center">
                          <img
                            src={
                              prod.images?.[0]?.url ||
                              '/products/apple/iphone-15-pro-max/front.webp'
                            }
                            alt={prod.name}
                            className="w-full h-full object-contain"
                          />
                        </div>
                      </div>

                      <div className="md:col-span-6 space-y-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="px-2.5 py-1 rounded-[5px] bg-[#B5122A] text-white text-[10px] font-bold uppercase tracking-wider">
                            #{idx + 1} {idx === 0 ? 'Best Match' : 'Recommended'}
                          </span>
                          <span className="px-2.5 py-1 rounded-[5px] bg-[#FFF1F2] text-[#B5122A] border border-[#B5122A]/20 text-[10px] font-bold">
                            {rec.matchScore}% Match
                          </span>
                          <span className="px-2.5 py-1 rounded-[5px] bg-[#E8F5EC] text-[#198754] border border-[#198754]/20 text-[10px] font-semibold">
                            {rec.availableStock} In Stock
                          </span>
                        </div>

                        <div>
                          <span className="text-[11px] font-bold uppercase tracking-wider text-[#858585]">
                            {prod.brand} • {prod.category}
                          </span>
                          <Link
                            to={`/products/${prod.slug}`}
                            onClick={() => {
                              setIsExpandedOpen(false);
                              setIsOpen(false);
                            }}
                            className="block font-heading text-xl sm:text-2xl font-black text-[#252525] hover:text-[#B5122A] transition-colors mt-0.5"
                          >
                            {prod.name}
                          </Link>
                          <p className="text-xs text-[#666666] mt-1 line-clamp-2">
                            {prod.shortDescription}
                          </p>
                        </div>

                        <div className="space-y-1.5 pt-1">
                          <p className="text-[10px] font-bold uppercase tracking-wider text-[#858585]">
                            Why Saitronics Recommends This
                          </p>
                          {rec.reasons.map((reason, rIdx) => (
                            <div key={rIdx} className="flex items-start gap-2 text-xs text-[#252525]">
                              <CheckCircle2 className="w-3.5 h-3.5 text-[#198754] shrink-0 mt-0.5" />
                              <span>{reason}</span>
                            </div>
                          ))}
                        </div>

                        {rec.scoreBreakdown && (
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2">
                            {[
                              { label: 'Budget', val: rec.scoreBreakdown.budgetFit },
                              { label: 'Camera', val: rec.scoreBreakdown.camera },
                              { label: 'Gaming', val: rec.scoreBreakdown.gaming },
                              { label: 'Battery', val: rec.scoreBreakdown.battery },
                            ].map((bar) => (
                              <div
                                key={bar.label}
                                className="bg-[#F7F7F7] rounded-[6px] p-2 border border-[#EEEEEE]"
                              >
                                <div className="flex justify-between text-[10px] font-semibold text-[#666666] mb-1">
                                  <span>{bar.label}</span>
                                  <span className="text-[#252525] tabular-nums">{bar.val}%</span>
                                </div>
                                <div className="h-1 bg-[#E5E5E5] rounded-full overflow-hidden">
                                  <div
                                    className="h-full bg-[#B5122A]"
                                    style={{ width: `${bar.val}%` }}
                                  />
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="md:col-span-3 flex flex-col gap-2.5 md:border-l md:border-[#EEEEEE] md:pl-5">
                        <div>
                          <span className="text-[10px] uppercase tracking-wider font-semibold text-[#858585] block">
                            Starting In-Stock Price
                          </span>
                          <span className="font-heading text-2xl font-black text-[#B5122A] tabular-nums">
                            ₹{rec.effectivePrice.toLocaleString('en-IN')}
                          </span>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleAddToBag(rec)}
                          className="w-full py-2.5 px-4 rounded-[8px] bg-[#B5122A] hover:bg-[#8F1024] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                        >
                          <ShoppingCart className="w-3.5 h-3.5" /> Add to Bag
                        </button>

                        <Link
                          to={`/products/${prod.slug}`}
                          onClick={() => {
                            setIsExpandedOpen(false);
                            setIsOpen(false);
                          }}
                          className="w-full py-2.5 px-4 rounded-[8px] bg-[#F7F7F7] hover:bg-[#EFEFEF] border border-[#E9E9E9] text-[#252525] text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors"
                        >
                          View Specs <ArrowRight className="w-3.5 h-3.5" />
                        </Link>

                        <button
                          type="button"
                          onClick={() => toggleCompare({ slug: prod.slug, name: prod.name })}
                          className={`w-full py-2 px-3 rounded-[8px] border text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                            compared
                              ? 'bg-[#FFF1F2] text-[#B5122A] border-[#B5122A]/30'
                              : 'bg-white text-[#666666] border-[#E9E9E9] hover:text-[#252525]'
                          }`}
                        >
                          <GitCompare className="w-3.5 h-3.5" />
                          {compared ? 'In Compare List' : 'Compare Device'}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Floating Bottom-Right Launcher */}
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-label={isOpen ? 'Close Help Me Choose AI Chatbot' : 'Open Help Me Choose AI Chatbot'}
        className="fixed bottom-5 right-5 z-50 inline-flex items-center gap-2.5 px-4 py-3 rounded-full bg-[#B5122A] hover:bg-[#8F1024] text-white shadow-[0_12px_32px_rgba(181,18,42,0.35)] transition-all hover:scale-[1.03] active:scale-95 cursor-pointer"
      >
        <div className="relative flex items-center justify-center">
          {isOpen ? <X className="w-5 h-5" /> : <Sparkles className="w-5 h-5" />}
          {!isOpen && (
            <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-[#198754] border-2 border-[#B5122A]" />
          )}
        </div>
        <span className="text-xs font-extrabold tracking-wide hidden sm:inline">
          {isOpen ? 'Close Advisor' : 'Help Me Choose AI'}
        </span>
      </button>
    </>
  );
}
