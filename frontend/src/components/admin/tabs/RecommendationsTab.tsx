import { useEffect, useState } from 'react';
import { Sparkles, Save, RotateCcw, Sliders, HelpCircle, Cpu } from 'lucide-react';
import toast from 'react-hot-toast';
import { apiRequest } from '@/lib/api';
import { useAdminSessionStore } from '@/store/adminSessionStore';
import { subscribeRealtimeInvalidation } from '@/store/syncEngine';

type StepKey = 'budget' | 'useCase' | 'camera' | 'gaming' | 'battery';

interface OptionConfig {
  value: string;
  label: string;
  description?: string;
  minBudget?: number;
  maxBudget?: number;
}

interface QuestionConfig {
  id: string;
  stepKey: StepKey;
  title: string;
  subtitle?: string;
  isActive: boolean;
  order: number;
  options: OptionConfig[];
}

interface WeightsConfig {
  budgetFit: number;
  useCaseFit: number;
  camera: number;
  gaming: number;
  battery: number;
  ratingBonus: number;
}

interface AdminRecommendationConfigResponse {
  weights: WeightsConfig;
  questions: QuestionConfig[];
  maxResults: number;
  mlTimeoutMs: number;
  mlConfigured: boolean;
  updatedAt: string;
}

const WEIGHT_LABELS: Array<{ key: keyof WeightsConfig; label: string; hint: string }> = [
  { key: 'budgetFit', label: 'Budget Fit Weight', hint: 'Alignment with requested INR bracket' },
  { key: 'useCaseFit', label: 'Primary Use Case Weight', hint: 'Photography, Gaming, Business, Daily, or Audio focus' },
  { key: 'camera', label: 'Camera Optics Weight', hint: 'Optical telephoto, MP sensor, ProRAW & stabilization' },
  { key: 'gaming', label: 'Gaming & Silicon Weight', hint: 'Chipset tier, 120Hz+ LTPO display, cooling' },
  { key: 'battery', label: 'Battery & Charging Weight', hint: 'mAh capacity, endurance, and wattage' },
  { key: 'ratingBonus', label: 'Customer Rating Bonus', hint: 'Approved customer review rating signal' },
];

export default function RecommendationsTab() {
  const staffUser = useAdminSessionStore((state) => state.user);
  const canEdit = staffUser?.role === 'owner' || staffUser?.role === 'manager';

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [weights, setWeights] = useState<WeightsConfig>({
    budgetFit: 30,
    useCaseFit: 25,
    camera: 18,
    gaming: 14,
    battery: 13,
    ratingBonus: 5,
  });
  const [questions, setQuestions] = useState<QuestionConfig[]>([]);
  const [maxResults, setMaxResults] = useState(4);
  const [mlTimeoutMs, setMlTimeoutMs] = useState(2500);
  const [mlConfigured, setMlConfigured] = useState(false);

  useEffect(() => {
    let active = true;
    const loadConfig = (showLoader = true) => {
      if (showLoader) setLoading(true);
      void apiRequest<AdminRecommendationConfigResponse>('/admin/recommendations/config')
        .then((res) => {
          if (!active) return;
          setWeights(res.data.weights);
          setQuestions(res.data.questions);
          setMaxResults(res.data.maxResults);
          setMlTimeoutMs(res.data.mlTimeoutMs);
          setMlConfigured(res.data.mlConfigured);
        })
        .catch((err) => {
          if (active) {
            toast.error(err instanceof Error ? err.message : 'Unable to load recommendation config');
          }
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    };

    loadConfig(true);
    const unsub = subscribeRealtimeInvalidation((event) => {
      if (event.domain === 'recommendations') {
        loadConfig(false);
      }
    });
    return () => {
      active = false;
      unsub();
    };
  }, []);

  const totalWeight =
    weights.budgetFit +
    weights.useCaseFit +
    weights.camera +
    weights.gaming +
    weights.battery +
    weights.ratingBonus;

  const updateQuestionField = (
    idx: number,
    patch: Partial<QuestionConfig>
  ) => {
    setQuestions((prev) => prev.map((q, i) => (i === idx ? { ...q, ...patch } : q)));
  };

  const updateOptionField = (
    qIdx: number,
    optIdx: number,
    patch: Partial<OptionConfig>
  ) => {
    setQuestions((prev) =>
      prev.map((q, i) =>
        i === qIdx
          ? {
              ...q,
              options: q.options.map((opt, j) => (j === optIdx ? { ...opt, ...patch } : opt)),
            }
          : q
      )
    );
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await apiRequest<AdminRecommendationConfigResponse>(
        '/admin/recommendations/config',
        {
          method: 'PATCH',
          body: JSON.stringify({
            weights,
            questions,
            maxResults,
            mlTimeoutMs,
          }),
        }
      );
      setWeights(res.data.weights);
      setQuestions(res.data.questions);
      setMaxResults(res.data.maxResults);
      setMlTimeoutMs(res.data.mlTimeoutMs);
      toast.success('Recommendation scoring weights & questions saved');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save recommendation settings');
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    if (!confirm('Restore default Help Me Choose scoring weights and questions?')) return;
    setSaving(true);
    try {
      const res = await apiRequest<AdminRecommendationConfigResponse>(
        '/admin/recommendations/reset',
        { method: 'POST' }
      );
      setWeights(res.data.weights);
      setQuestions(res.data.questions);
      setMaxResults(res.data.maxResults);
      setMlTimeoutMs(res.data.mlTimeoutMs);
      toast.success('Defaults restored cleanly');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to reset settings');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="p-8 rounded-[10px] bg-white border border-[#E9E9E9] text-center text-xs text-[#666666]">
        Loading Help Me Choose rules and question catalog...
      </div>
    );
  }

  return (
    <form onSubmit={(e) => void handleSave(e)} className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-display font-bold text-[#252525] flex items-center gap-2.5">
            <Sparkles className="w-6 h-6 text-[#B5122A]" />
            &ldquo;Help Me Choose&rdquo; Engine &amp; Controls
          </h1>
          <p className="text-xs text-[#666666] mt-0.5">
            Tune scoring weights, wizard questions, and ML service fallback timeout. Recommends strictly in-stock products.
          </p>
        </div>

        {canEdit && (
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleReset()}
              className="px-4 py-2.5 bg-white hover:bg-[#F7F7F7] border border-[#E9E9E9] text-[#666666] font-semibold rounded-[8px] text-xs inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Reset Defaults
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 bg-[#B5122A] hover:bg-[#8F1024] disabled:opacity-50 text-white font-semibold rounded-[8px] text-xs inline-flex items-center gap-2 shadow-sm cursor-pointer"
            >
              <Save className="w-4 h-4" /> {saving ? 'Saving...' : 'Save Configuration'}
            </button>
          </div>
        )}
      </div>

      {/* Engine Status & Weights */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 p-5 rounded-[10px] bg-white border border-[#E9E9E9] space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-[#EEEEEE]">
            <div className="flex items-center gap-2">
              <Sliders className="w-4 h-4 text-[#B5122A]" />
              <h2 className="text-sm font-bold text-[#252525]">Rule-Based Scoring Weights</h2>
            </div>
            <span className="text-xs font-mono font-bold text-[#B5122A]">
              Total Points: {totalWeight}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {WEIGHT_LABELS.map((item) => (
              <div key={item.key} className="p-3.5 rounded-[8px] bg-[#FAFAFA] border border-[#E9E9E9] space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-[#252525]">{item.label}</label>
                  <span className="font-mono text-xs font-extrabold text-[#B5122A]">
                    {weights[item.key]}
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  disabled={!canEdit}
                  value={weights[item.key]}
                  onChange={(e) =>
                    setWeights((prev) => ({
                      ...prev,
                      [item.key]: Number(e.target.value),
                    }))
                  }
                  className="w-full accent-[#B5122A]"
                />
                <p className="text-[11px] text-[#666666]">{item.hint}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Engine & Limits */}
        <div className="p-5 rounded-[10px] bg-white border border-[#E9E9E9] space-y-4">
          <div className="flex items-center gap-2 pb-3 border-b border-[#EEEEEE]">
            <Cpu className="w-4 h-4 text-[#B5122A]" />
            <h2 className="text-sm font-bold text-[#252525]">ML Integration &amp; Output</h2>
          </div>

          <div className="p-3.5 rounded-[8px] bg-[#F7F7F7] border border-[#E9E9E9] text-xs space-y-1">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-[#666666]">ML_SERVICE_URL Status</span>
              <span
                className={`px-2 py-0.5 rounded-[5px] text-[10px] font-bold uppercase ${
                  mlConfigured
                    ? 'bg-[#E8F5EC] text-[#198754]'
                    : 'bg-[#FFF6E5] text-[#B7791F]'
                }`}
              >
                {mlConfigured ? 'Configured' : 'Rule-Based Active'}
              </span>
            </div>
            <p className="text-[11px] text-[#666666] leading-relaxed">
              Calls <code>ML_SERVICE_URL</code> when set in <code>.env</code> and automatically falls back to rule-based scoring on timeout or error.
            </p>
          </div>

          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#666666] mb-1">
              Max Recommended Devices (1–8)
            </label>
            <input
              type="number"
              min={1}
              max={8}
              disabled={!canEdit}
              value={maxResults}
              onChange={(e) => setMaxResults(Math.min(8, Math.max(1, Number(e.target.value) || 4)))}
              className="w-full px-3 py-2.5 bg-[#F7F7F7] border border-[#E9E9E9] rounded-[8px] text-sm text-[#252525] focus:outline-none focus:border-[#B5122A]"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#666666] mb-1">
              ML Timeout Fallback (ms)
            </label>
            <input
              type="number"
              min={500}
              max={10000}
              step={250}
              disabled={!canEdit}
              value={mlTimeoutMs}
              onChange={(e) =>
                setMlTimeoutMs(Math.min(10000, Math.max(500, Number(e.target.value) || 2500)))
              }
              className="w-full px-3 py-2.5 bg-[#F7F7F7] border border-[#E9E9E9] rounded-[8px] text-sm text-[#252525] focus:outline-none focus:border-[#B5122A]"
            />
          </div>
        </div>
      </div>

      {/* Wizard Questions Editor */}
      <div className="p-5 rounded-[10px] bg-white border border-[#E9E9E9] space-y-5">
        <div className="flex items-center gap-2 pb-3 border-b border-[#EEEEEE]">
          <HelpCircle className="w-4 h-4 text-[#B5122A]" />
          <h2 className="text-sm font-bold text-[#252525]">
            Wizard Steps &amp; Options ({questions.length})
          </h2>
        </div>

        <div className="space-y-5">
          {questions.map((q, qIdx) => (
            <div
              key={q.id}
              className="p-4 rounded-[10px] bg-[#FAFAFA] border border-[#E9E9E9] space-y-4"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded-[5px] bg-[#FFF1F2] text-[#B5122A] text-[10px] font-bold uppercase tracking-wider">
                    Step {qIdx + 1}: {q.stepKey}
                  </span>
                </div>

                <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#252525] cursor-pointer">
                  <input
                    type="checkbox"
                    disabled={!canEdit}
                    checked={q.isActive}
                    onChange={(e) => updateQuestionField(qIdx, { isActive: e.target.checked })}
                    className="w-4 h-4 accent-[#B5122A]"
                  />
                  Show Step in Storefront Wizard
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-bold uppercase text-[#666666] mb-1">
                    Question Title
                  </label>
                  <input
                    type="text"
                    disabled={!canEdit}
                    value={q.title}
                    onChange={(e) => updateQuestionField(qIdx, { title: e.target.value })}
                    className="w-full px-3 py-2 bg-white border border-[#E9E9E9] rounded-[6px] text-xs font-semibold text-[#252525] focus:outline-none focus:border-[#B5122A]"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase text-[#666666] mb-1">
                    Subtitle Hint
                  </label>
                  <input
                    type="text"
                    disabled={!canEdit}
                    value={q.subtitle || ''}
                    onChange={(e) => updateQuestionField(qIdx, { subtitle: e.target.value })}
                    className="w-full px-3 py-2 bg-white border border-[#E9E9E9] rounded-[6px] text-xs text-[#252525] focus:outline-none focus:border-[#B5122A]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {q.options.map((opt, optIdx) => (
                  <div
                    key={opt.value}
                    className="p-3 rounded-[8px] bg-white border border-[#E9E9E9] space-y-2"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-mono font-bold text-[#858585]">
                        key: {opt.value}
                      </span>
                    </div>
                    <input
                      type="text"
                      disabled={!canEdit}
                      value={opt.label}
                      onChange={(e) =>
                        updateOptionField(qIdx, optIdx, { label: e.target.value })
                      }
                      placeholder="Option label"
                      className="w-full px-2.5 py-1.5 bg-[#F7F7F7] border border-[#E9E9E9] rounded-[6px] text-xs font-bold text-[#252525] focus:outline-none focus:border-[#B5122A]"
                    />
                    <input
                      type="text"
                      disabled={!canEdit}
                      value={opt.description || ''}
                      onChange={(e) =>
                        updateOptionField(qIdx, optIdx, { description: e.target.value })
                      }
                      placeholder="Option description"
                      className="w-full px-2.5 py-1.5 bg-[#F7F7F7] border border-[#E9E9E9] rounded-[6px] text-[11px] text-[#666666] focus:outline-none focus:border-[#B5122A]"
                    />
                    {q.stepKey === 'budget' && (
                      <div className="grid grid-cols-2 gap-2 pt-1">
                        <div>
                          <span className="text-[10px] text-[#858585] block">Min ₹</span>
                          <input
                            type="number"
                            disabled={!canEdit}
                            value={opt.minBudget ?? 0}
                            onChange={(e) =>
                              updateOptionField(qIdx, optIdx, {
                                minBudget: Number(e.target.value),
                              })
                            }
                            className="w-full px-2 py-1 bg-[#F7F7F7] border border-[#E9E9E9] rounded text-xs font-mono"
                          />
                        </div>
                        <div>
                          <span className="text-[10px] text-[#858585] block">Max ₹</span>
                          <input
                            type="number"
                            disabled={!canEdit}
                            value={opt.maxBudget ?? 500000}
                            onChange={(e) =>
                              updateOptionField(qIdx, optIdx, {
                                maxBudget: Number(e.target.value),
                              })
                            }
                            className="w-full px-2 py-1 bg-[#F7F7F7] border border-[#E9E9E9] rounded text-xs font-mono"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </form>
  );
}
