import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Sparkles,
  ArrowRight,
  ArrowLeft,
  RotateCcw,
  CheckCircle2,
  ShoppingCart,
  GitCompare,
  Camera,
  Gamepad2,
  BatteryCharging,
  Wallet,
  Cpu,
  SlidersHorizontal,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { apiRequest } from '@/lib/api';
import { useAuthStore } from '@/store/authStore';
import { useCartStore } from '@/store/cartStore';
import { useCompareStore } from '@/store/compareStore';
import { Product } from '@/types';
import { SectionLoader } from '@/components/ui/Loading';

export type StepKey = 'budget' | 'useCase' | 'camera' | 'gaming' | 'battery';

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
  fallbackReason?: string;
  totalInStockEvaluated: number;
  appliedBudgetRange: { min: number; max?: number };
  recommendations: RecommendedDevice[];
}

const DEFAULT_ANSWERS: Record<StepKey, string> = {
  budget: '50k-90k',
  useCase: 'everyday',
  camera: 'balanced',
  gaming: 'moderate',
  battery: 'all-day',
};

function stepIcon(stepKey: StepKey) {
  switch (stepKey) {
    case 'budget':
      return Wallet;
    case 'useCase':
      return Sparkles;
    case 'camera':
      return Camera;
    case 'gaming':
      return Gamepad2;
    case 'battery':
      return BatteryCharging;
  }
}

export default function HelpMeChoosePage() {
  const [questions, setQuestions] = useState<WizardQuestion[]>([]);
  const [configLoading, setConfigLoading] = useState(true);
  const [stepIndex, setStepIndex] = useState(0);

  const [answers, setAnswers] = useState<Record<StepKey, string>>(DEFAULT_ANSWERS);
  const [categoryScope, setCategoryScope] = useState<'smartphones' | 'all'>('smartphones');
  const [customBudgetEnabled, setCustomBudgetEnabled] = useState(false);
  const [customBudgetMax, setCustomBudgetMax] = useState(95000);

  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<RecommendationResponse | null>(null);

  const navigate = useNavigate();
  const authUser = useAuthStore((state) => state.user);
  const setPendingAction = useAuthStore((state) => state.setPendingAction);
  const addItem = useCartStore((state) => state.addItem);
  const toggleCompare = useCompareStore((state) => state.toggleProduct);
  const compareSlugs = useCompareStore((state) => state.slugs);

  useEffect(() => {
    document.title = 'Help Me Choose | Saitronics Device Advisor';
    let active = true;
    void apiRequest<{ questions: WizardQuestion[] }>('/recommendations/config')
      .then((res) => {
        if (!active) return;
        const activeQs = (res.data.questions || []).filter((q) => q.isActive);
        setQuestions(activeQs);
        const initial: Record<StepKey, string> = { ...DEFAULT_ANSWERS };
        activeQs.forEach((q) => {
          if (q.options.length > 0 && !q.options.some((o) => o.value === initial[q.stepKey])) {
            initial[q.stepKey] = q.options[0].value;
          }
        });
        setAnswers(initial);
      })
      .catch(() => {
        toast.error('Unable to load recommendation wizard questions');
      })
      .finally(() => {
        if (active) setConfigLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const currentQuestion = questions[stepIndex];
  const progressPercent = useMemo(() => {
    if (result) return 100;
    if (questions.length === 0) return 0;
    return Math.round(((stepIndex + 1) / questions.length) * 100);
  }, [questions.length, stepIndex, result]);

  const handleSelectOption = (stepKey: StepKey, value: string) => {
    setAnswers((prev) => ({ ...prev, [stepKey]: value }));
    if (stepKey === 'budget') {
      setCustomBudgetEnabled(false);
    }
  };

  const handleSubmitWizard = async () => {
    setSubmitting(true);
    try {
      const res = await apiRequest<RecommendationResponse>('/recommendations', {
        method: 'POST',
        body: JSON.stringify({
          budgetPreset: customBudgetEnabled ? undefined : answers.budget,
          budgetMin: customBudgetEnabled ? 0 : undefined,
          budgetMax: customBudgetEnabled ? Number(customBudgetMax) : undefined,
          category: categoryScope === 'smartphones' ? 'smartphones' : 'all',
          useCase: answers.useCase,
          camera: answers.camera,
          gaming: answers.gaming,
          battery: answers.battery,
        }),
      });
      setResult(res.data);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not compute recommendations');
    } finally {
      setSubmitting(false);
    }
  };

  const handleNext = () => {
    if (stepIndex < questions.length - 1) {
      setStepIndex((i) => i + 1);
    } else {
      void handleSubmitWizard();
    }
  };

  const handleRestart = () => {
    setResult(null);
    setStepIndex(0);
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
        returnTo: '/help-me-choose',
      });
      toast('Please sign in with your email OTP to add items to your bag');
      navigate('/login?redirect=%2Fhelp-me-choose');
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
      toast.success(`${prod.name} added to shopping bag`);
    }
  };

  return (
    <div className="min-h-screen bg-[#FFFFFF] text-[#252525] py-10 sm:py-14 px-4">
      <div className="container-custom max-w-5xl">
        {/* Header Banner */}
        <div className="mb-8 pb-6 border-b border-[#E9E9E9] flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.18em] text-[#B5122A] mb-2">
              <Sparkles className="w-3.5 h-3.5" /> Interactive Device Advisor
            </span>
            <h1 className="font-heading text-3xl sm:text-4xl font-black text-[#252525] tracking-tight">
              Help Me Choose
            </h1>
            <p className="text-xs sm:text-sm text-[#666666] mt-1.5 max-w-xl">
              Answer a few quick questions on your budget, camera, gaming, and battery priorities. We score only verified in-stock hardware with transparent reasons.
            </p>
          </div>

          {/* Scope selector */}
          <div className="inline-flex items-center p-1 rounded-[8px] bg-[#F7F7F7] border border-[#E9E9E9] text-xs font-semibold shrink-0 self-start sm:self-auto">
            <button
              type="button"
              onClick={() => {
                setCategoryScope('smartphones');
                if (result) void handleSubmitWizard();
              }}
              className={`px-3 py-1.5 rounded-[6px] transition-colors cursor-pointer ${
                categoryScope === 'smartphones'
                  ? 'bg-[#B5122A] text-white'
                  : 'text-[#666666] hover:text-[#252525]'
              }`}
            >
              Smartphones
            </button>
            <button
              type="button"
              onClick={() => {
                setCategoryScope('all');
                if (result) void handleSubmitWizard();
              }}
              className={`px-3 py-1.5 rounded-[6px] transition-colors cursor-pointer ${
                categoryScope === 'all'
                  ? 'bg-[#B5122A] text-white'
                  : 'text-[#666666] hover:text-[#252525]'
              }`}
            >
              All Flagship Tech
            </button>
          </div>
        </div>

        {/* Progress Bar */}
        <div className="mb-8">
          <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-[#666666] mb-2">
            <span>
              {result
                ? 'Personalized Recommendations Ready'
                : questions.length > 0
                ? `Step ${stepIndex + 1} of ${questions.length}`
                : 'Loading Advisor'}
            </span>
            <span className="text-[#B5122A] tabular-nums">{progressPercent}%</span>
          </div>
          <div className="h-2 w-full bg-[#F1F1F1] rounded-full overflow-hidden">
            <div
              className="h-full bg-[#B5122A] transition-all duration-300"
              style={{ width: `${progressPercent}%` }}
            />
          </div>

          {/* Step Pills */}
          {questions.length > 0 && !result && (
            <div className="grid grid-cols-5 gap-2 mt-3">
              {questions.map((q, idx) => {
                const isDone = idx < stepIndex;
                const isCurr = idx === stepIndex;
                return (
                  <button
                    key={q.id}
                    type="button"
                    aria-current={isCurr ? 'step' : undefined}
                    onClick={() => setStepIndex(idx)}
                    className={`py-2 px-2 rounded-[6px] text-[10px] sm:text-xs font-bold uppercase tracking-wider border text-center truncate transition-colors cursor-pointer ${
                      isCurr
                        ? 'bg-[#FFF1F2] text-[#B5122A] border-[#B5122A]/40'
                        : isDone
                        ? 'bg-[#F7F7F7] text-[#252525] border-[#E9E9E9]'
                        : 'bg-white text-[#858585] border-[#EEEEEE]'
                    }`}
                  >
                    {idx + 1}. {q.stepKey === 'useCase' ? 'Use Case' : q.stepKey}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {configLoading ? (
          <div className="p-8 rounded-[12px] bg-[#F7F7F7] border border-[#E9E9E9]">
            <SectionLoader label="Initializing Saitronics recommendation advisor..." />
          </div>
        ) : result ? (
          /* RESULTS VIEW */
          <div className="space-y-6">
            <div className="p-5 rounded-[10px] bg-[#F7F7F7] border border-[#E9E9E9] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded-[5px] bg-[#B5122A] text-white text-[10px] font-bold uppercase tracking-wider">
                    {result.engine === 'ml-service' ? 'Smart ML Match' : 'Rule-Based Match'}
                  </span>
                  <span className="text-xs font-semibold text-[#666666]">
                    Evaluated {result.totalInStockEvaluated} in-stock devices
                  </span>
                </div>
                {result.assistantSummary && (
                  <p className="text-xs text-[#252525] font-medium pt-0.5">
                    {result.assistantSummary}
                  </p>
                )}
                {result.fallbackUsed && (
                  <p className="text-[11px] text-[#666666]">
                    External ML service unavailable; served verified in-stock rule-based matches.
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setResult(null)}
                  className="px-3.5 py-2 rounded-[8px] bg-white hover:bg-[#FFF1F2] border border-[#E9E9E9] text-xs font-semibold text-[#252525] hover:text-[#B5122A] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" /> Adjust Answers
                </button>
                <button
                  type="button"
                  onClick={handleRestart}
                  className="px-3.5 py-2 rounded-[8px] bg-white hover:bg-[#F1F1F1] border border-[#E9E9E9] text-xs font-semibold text-[#666666] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" /> Start Over
                </button>
              </div>
            </div>

            {result.recommendations.length === 0 ? (
              <div className="p-12 rounded-[12px] bg-[#F7F7F7] border border-[#E9E9E9] text-center space-y-3">
                <p className="text-base font-bold text-[#252525]">
                  No in-stock devices matched that filter combination right now.
                </p>
                <p className="text-xs text-[#666666]">
                  Try switching from &ldquo;Smartphones&rdquo; to &ldquo;All Flagship Tech&rdquo; or adjusting your budget ceiling.
                </p>
                <button
                  type="button"
                  onClick={() => setCategoryScope('all')}
                  className="btn-primary px-5 py-2.5 text-xs font-semibold"
                >
                  Search Across All In-Stock Devices
                </button>
              </div>
            ) : (
              <div className="space-y-5">
                {result.recommendations.map((rec, index) => {
                  const prod = rec.product;
                  const compared = compareSlugs.includes(prod.slug.toLowerCase());
                  const primaryImage =
                    prod.images?.[0]?.url || '/products/huawei/mate-70-rs/front.webp';

                  return (
                    <div
                      key={prod.id}
                      className={`rounded-[12px] bg-white border p-5 sm:p-6 transition-all ${
                        index === 0
                          ? 'border-[#B5122A] shadow-[0_8px_28px_rgba(181,18,42,0.08)]'
                          : 'border-[#E9E9E9] shadow-[0_2px_10px_rgba(0,0,0,0.03)]'
                      }`}
                    >
                      <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
                        {/* Image */}
                        <div className="md:col-span-3 flex flex-col items-center">
                          <Link
                            to={`/products/${prod.slug}`}
                            className="relative w-full aspect-square max-w-[180px] rounded-[10px] bg-[#F7F7F7] border border-[#EEEEEE] p-4 flex items-center justify-center overflow-hidden group"
                          >
                            <img
                              src={primaryImage}
                              alt={prod.name}
                              className="w-full h-full object-contain group-hover:scale-105 transition-transform duration-300"
                            />
                            <span
                              className={`absolute top-2.5 left-2.5 px-2 py-0.5 rounded-[5px] text-[10px] font-extrabold uppercase tracking-wider ${
                                index === 0
                                  ? 'bg-[#B5122A] text-white'
                                  : 'bg-[#252525] text-white'
                              }`}
                            >
                              {index === 0 ? '#1 Top Match' : `Rank #${index + 1}`}
                            </span>
                          </Link>
                        </div>

                        {/* Details + Reasons */}
                        <div className="md:col-span-6 space-y-3">
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-[11px] font-bold uppercase tracking-wider text-[#B5122A]">
                                {prod.brand}
                              </span>
                              <span className="px-2 py-0.5 rounded-[5px] bg-[#E8F5EC] text-[#198754] border border-[#198754]/20 text-[10px] font-bold">
                                In Stock ({rec.availableStock})
                              </span>
                              <span className="px-2 py-0.5 rounded-[5px] bg-[#FFF1F2] text-[#B5122A] border border-[#B5122A]/20 text-[10px] font-extrabold tabular-nums">
                                {rec.matchScore}% Match
                              </span>
                            </div>

                            <Link to={`/products/${prod.slug}`}>
                              <h2 className="font-heading text-xl sm:text-2xl font-black text-[#252525] hover:text-[#B5122A] transition-colors mt-1">
                                {prod.name}
                              </h2>
                            </Link>
                            <p className="text-xs text-[#666666] mt-0.5">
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

                          {/* Mini Fit Bars */}
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2">
                            {[
                              { label: 'Budget', val: rec.scoreBreakdown.budgetFit },
                              { label: 'Camera', val: rec.scoreBreakdown.camera },
                              { label: 'Gaming', val: rec.scoreBreakdown.gaming },
                              { label: 'Battery', val: rec.scoreBreakdown.battery },
                            ].map((bar) => (
                              <div key={bar.label} className="bg-[#F7F7F7] rounded-[6px] p-2 border border-[#EEEEEE]">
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
                        </div>

                        {/* Price & Actions */}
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
            )}
          </div>
        ) : currentQuestion ? (
          /* WIZARD STEP VIEW */
          <div className="rounded-[14px] bg-white border border-[#E9E9E9] shadow-[0_8px_28px_rgba(0,0,0,0.04)] p-6 sm:p-10 space-y-7">
            <div className="flex items-start gap-4">
              <div className="w-11 h-11 rounded-[10px] bg-[#FFF1F2] border border-[#B5122A]/20 text-[#B5122A] flex items-center justify-center shrink-0">
                {(() => {
                  const Icon = stepIcon(currentQuestion.stepKey);
                  return <Icon className="w-5 h-5" />;
                })()}
              </div>
              <div>
                <h2 className="font-heading text-xl sm:text-2xl font-black text-[#252525]">
                  {currentQuestion.title}
                </h2>
                {currentQuestion.subtitle && (
                  <p className="text-xs sm:text-sm text-[#666666] mt-1">
                    {currentQuestion.subtitle}
                  </p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {currentQuestion.options.map((opt) => {
                const selected =
                  !customBudgetEnabled && answers[currentQuestion.stepKey] === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => handleSelectOption(currentQuestion.stepKey, opt.value)}
                    className={`p-5 rounded-[10px] border text-left transition-all cursor-pointer ${
                      selected
                        ? 'bg-[#FFF1F2]/70 border-[#B5122A] ring-1 ring-[#B5122A]/30'
                        : 'bg-[#FAFAFA] hover:bg-[#F7F7F7] border-[#E9E9E9] hover:border-[#CCCCCC]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-heading text-sm sm:text-base font-extrabold text-[#252525]">
                        {opt.label}
                      </span>
                      <span
                        className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
                          selected ? 'border-[#B5122A] bg-[#B5122A]' : 'border-[#CCCCCC] bg-white'
                        }`}
                      >
                        {selected && <span className="w-1.5 h-1.5 rounded-full bg-white" />}
                      </span>
                    </div>
                    {opt.description && (
                      <p className="text-xs text-[#666666] mt-1.5 leading-relaxed">
                        {opt.description}
                      </p>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Optional exact slider on budget step */}
            {currentQuestion.stepKey === 'budget' && (
              <div className="p-4 rounded-[10px] bg-[#F7F7F7] border border-[#E9E9E9] space-y-3">
                <label className="flex items-center gap-2 text-xs font-bold text-[#252525] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={customBudgetEnabled}
                    onChange={(e) => setCustomBudgetEnabled(e.target.checked)}
                    className="w-4 h-4 accent-[#B5122A]"
                  />
                  Or set a custom maximum budget ceiling:
                  <span className="font-mono text-[#B5122A]">
                    ₹{customBudgetMax.toLocaleString('en-IN')}
                  </span>
                </label>
                {customBudgetEnabled && (
                  <input
                    type="range"
                    min={15000}
                    max={250000}
                    step={5000}
                    value={customBudgetMax}
                    onChange={(e) => setCustomBudgetMax(Number(e.target.value))}
                    className="w-full accent-[#B5122A]"
                  />
                )}
              </div>
            )}

            {/* Wizard Navigation */}
            <div className="pt-4 border-t border-[#EEEEEE] flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                disabled={stepIndex === 0}
                onClick={() => setStepIndex((i) => Math.max(0, i - 1))}
                className="px-4 py-2.5 rounded-[8px] border border-[#E9E9E9] text-xs font-bold text-[#666666] hover:text-[#252525] disabled:opacity-40 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" /> Previous
              </button>

              <div className="flex items-center gap-2.5">
                {currentQuestion.stepKey !== 'budget' && stepIndex < questions.length - 1 && (
                  <button
                    type="button"
                    onClick={() => setStepIndex((i) => Math.min(questions.length - 1, i + 1))}
                    className="px-3.5 py-2.5 rounded-[8px] text-xs font-semibold text-[#666666] hover:text-[#252525] hover:bg-[#F7F7F7] transition-colors cursor-pointer"
                  >
                    Skip
                  </button>
                )}

                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleNext}
                  className="px-6 py-3 rounded-[8px] bg-[#B5122A] hover:bg-[#8F1024] disabled:opacity-60 text-white text-xs font-bold uppercase tracking-wider inline-flex items-center gap-2 shadow-sm cursor-pointer"
                >
                {submitting ? (
                  <>
                    <Cpu className="w-4 h-4 animate-spin" /> Scoring Hardware...
                  </>
                ) : stepIndex < questions.length - 1 ? (
                  <>
                    Next Step <ArrowRight className="w-4 h-4" />
                  </>
                ) : (
                  <>
                    Find My Device <Sparkles className="w-4 h-4" />
                  </>
                )}
              </button>
              </div>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
