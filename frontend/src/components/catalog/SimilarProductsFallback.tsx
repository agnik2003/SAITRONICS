import { Link } from 'react-router-dom';
import { CheckCircle2, Info, RotateCcw, Sparkles, XCircle } from 'lucide-react';
import { SimilarProductMatch } from '@/store/productStore';
import ProductCard from '@/components/ui/ProductCard';

interface SimilarProductsFallbackProps {
  similarProducts: SimilarProductMatch[];
  activeFilterLabels: string[];
  onResetFilters: () => void;
  scopeLabel?: string;
}

export default function SimilarProductsFallback({
  similarProducts,
  activeFilterLabels,
  onResetFilters,
  scopeLabel = 'catalog',
}: SimilarProductsFallbackProps) {
  return (
    <div className="space-y-8">
      {/* Clear "Not Matched" Banner */}
      <div className="p-6 sm:p-8 rounded-[14px] bg-[#FFF8F8] border border-[#B5122A]/25 flex flex-col md:flex-row md:items-center justify-between gap-5">
        <div className="space-y-2 max-w-2xl">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#FFF1F2] text-[#B5122A] border border-[#B5122A]/20 text-[11px] font-extrabold uppercase tracking-wider">
            <Info className="w-3.5 h-3.5" />
            No Exact Match Found
          </div>
          <h2 className="font-heading text-xl sm:text-2xl font-black text-[#252525] tracking-tight">
            No products matched every filter in {scopeLabel}
          </h2>
          <p className="text-xs sm:text-sm text-[#666666] leading-relaxed">
            {similarProducts.length > 0
              ? 'Your exact combination did not match an item, so we found the closest matching electronics below and highlighted exactly which specifications they match.'
              : 'No items matched this combination. Try relaxing one or two filters to explore available models.'}
          </p>

          {activeFilterLabels.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              <span className="text-[11px] font-bold text-[#666666] mr-1">Active criteria:</span>
              {activeFilterLabels.map((lbl) => (
                <span
                  key={lbl}
                  className="px-2 py-0.5 rounded-[5px] bg-white border border-[#E9E9E9] text-[11px] font-semibold text-[#252525]"
                >
                  {lbl}
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onResetFilters}
            className="btn-primary text-xs font-bold"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset All Filters
          </button>
          <Link
            to="/products"
            className="px-4 py-3 rounded-[6px] bg-white border border-[#E9E9E9] hover:border-[#B5122A] text-xs font-bold text-[#252525] hover:text-[#B5122A] transition-colors"
          >
            Browse Full Catalog
          </Link>
        </div>
      </div>

      {/* Similar Products Section with Per-Item Match Breakdown */}
      {similarProducts.length > 0 && (
        <div className="space-y-5">
          <div className="flex items-center justify-between gap-4 border-b border-[#E9E9E9] pb-4">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-[8px] bg-[#FFF1F2] text-[#B5122A] flex items-center justify-center border border-[#B5122A]/20">
                <Sparkles className="w-4 h-4" />
              </div>
              <div>
                <h3 className="font-heading text-lg sm:text-xl font-black text-[#252525]">
                  Similar Products You May Like
                </h3>
                <p className="text-xs text-[#666666]">
                  Sorted by how many of your selected filters each device satisfies
                </p>
              </div>
            </div>
            <span className="text-xs font-bold text-[#666666] tabular-nums">
              {similarProducts.length} Closest Match{similarProducts.length === 1 ? '' : 'es'}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {similarProducts.map((item) => (
              <div
                key={item.product.id}
                className="flex flex-col rounded-[14px] border border-[#E9E9E9] bg-white p-4 shadow-[0_1px_3px_rgba(0,0,0,0.04)] hover:border-[#B5122A]/40 transition-all"
              >
                {/* Match Header */}
                <div className="mb-3 pb-3 border-b border-[#F1F1F1] space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#E8F5EC] text-[#198754] border border-[#198754]/20 text-[11px] font-extrabold tabular-nums">
                      {item.matchPercentage}% Spec Match
                    </span>
                    <span className="text-[11px] font-semibold text-[#666666]">
                      {item.matchedCriteria.length} matched
                    </span>
                  </div>

                  {/* Matched & Unmatched Criteria Badges */}
                  <div className="space-y-1">
                    {item.matchedCriteria.slice(0, 4).map((crit) => (
                      <div
                        key={crit}
                        className="flex items-start gap-1.5 text-[11px] font-semibold text-[#198754]"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                        <span>Matches {crit}</span>
                      </div>
                    ))}
                    {item.unmatchedCriteria.slice(0, 2).map((miss) => (
                      <div
                        key={miss}
                        className="flex items-start gap-1.5 text-[11px] font-medium text-[#858585]"
                      >
                        <XCircle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#C62828]/70" />
                        <span>Differs: {miss}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Standard Product Card */}
                <div className="flex-1">
                  <ProductCard product={item.product} theme="light" />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
