import { Loader2 } from 'lucide-react';

interface SkeletonProps {
  className?: string;
}

/**
 * Base accessible skeleton block honoring prefers-reduced-motion.
 */
export function Skeleton({ className = '' }: SkeletonProps) {
  return (
    <div
      aria-hidden="true"
      className={`bg-[#EFEFEF] rounded-[6px] motion-safe:animate-pulse ${className}`}
    />
  );
}

interface ButtonSpinnerProps {
  className?: string;
}

/**
 * Inline button spinner matching Saitronics typography and icon sizing.
 */
export function ButtonSpinner({ className = 'w-4 h-4' }: ButtonSpinnerProps) {
  return (
    <Loader2
      aria-hidden="true"
      className={`shrink-0 motion-safe:animate-spin ${className}`}
    />
  );
}

interface PageLoaderProps {
  label?: string;
  minHeightClass?: string;
}

/**
 * Full-page or route-level loader for Suspense fallbacks and session verification.
 */
export function PageLoader({
  label = 'Loading...',
  minHeightClass = 'min-h-[60vh]',
}: PageLoaderProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={`${minHeightClass} w-full bg-[#FFFFFF] flex flex-col items-center justify-center gap-3 px-4`}
    >
      <div className="w-11 h-11 rounded-full bg-[#FFF1F2] border border-[#B5122A]/20 flex items-center justify-center text-[#B5122A]">
        <Loader2 aria-hidden="true" className="w-5 h-5 motion-safe:animate-spin" />
      </div>
      <p className="text-xs font-semibold text-[#666666]">{label}</p>
    </div>
  );
}

interface SectionLoaderProps {
  label?: string;
  className?: string;
}

/**
 * Compact loader for individual page sections, drawers, or modals.
 */
export function SectionLoader({
  label = 'Loading content...',
  className = 'py-12',
}: SectionLoaderProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={`w-full flex items-center justify-center gap-2.5 text-xs font-semibold text-[#666666] ${className}`}
    >
      <Loader2 aria-hidden="true" className="w-4 h-4 text-[#B5122A] motion-safe:animate-spin" />
      <span>{label}</span>
    </div>
  );
}

/**
 * Skeleton card matching ProductCard proportions to prevent layout shift.
 */
export function ProductCardSkeleton() {
  return (
    <div className="h-full flex flex-col" aria-hidden="true">
      <Skeleton className="aspect-square w-full rounded-[14px]" />
      <div className="pt-4 pb-3 flex-1 flex flex-col justify-between gap-2.5">
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <Skeleton className="h-3 w-16" />
            <Skeleton className="h-3 w-10" />
          </div>
          <Skeleton className="h-5 w-4/5" />
          <Skeleton className="h-5 w-3/5" />
        </div>
        <div className="flex items-baseline gap-2.5 pt-1">
          <Skeleton className="h-6 w-24" />
          <Skeleton className="h-4 w-16" />
        </div>
      </div>
      <Skeleton className="h-10 w-full rounded-[6px]" />
    </div>
  );
}

export function ProductGridSkeleton({ count = 8 }: { count?: number }) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Loading products"
      className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8"
    >
      {Array.from({ length: count }).map((_, idx) => (
        <ProductCardSkeleton key={idx} />
      ))}
      <span className="sr-only">Loading products...</span>
    </div>
  );
}

/**
 * Skeleton layout matching ProductDetailPage 2-column structure.
 */
export function ProductDetailSkeleton() {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Loading product details"
      className="min-h-screen bg-[#FFFFFF] py-12 px-4"
    >
      <div className="container-custom space-y-8">
        <Skeleton className="h-4 w-56" />
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-10">
          <div className="space-y-4">
            <Skeleton className="aspect-square w-full rounded-[16px]" />
            <div className="grid grid-cols-4 gap-3">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="aspect-square rounded-[10px]" />
              ))}
            </div>
          </div>
          <div className="space-y-5">
            <div className="flex items-center gap-3">
              <Skeleton className="h-5 w-24 rounded-full" />
              <Skeleton className="h-5 w-20 rounded-full" />
            </div>
            <Skeleton className="h-10 w-4/5" />
            <Skeleton className="h-8 w-44" />
            <Skeleton className="h-20 w-full" />
            <div className="space-y-2 pt-2">
              <Skeleton className="h-4 w-28" />
              <div className="flex gap-2">
                <Skeleton className="h-10 w-24 rounded-[6px]" />
                <Skeleton className="h-10 w-24 rounded-[6px]" />
                <Skeleton className="h-10 w-24 rounded-[6px]" />
              </div>
            </div>
            <div className="flex gap-3 pt-4">
              <Skeleton className="h-12 flex-1 rounded-[6px]" />
              <Skeleton className="h-12 flex-1 rounded-[6px]" />
            </div>
          </div>
        </div>
      </div>
      <span className="sr-only">Loading product details...</span>
    </div>
  );
}

/**
 * Skeleton cards matching MyOrdersPage order cards.
 */
export function OrderListSkeleton({ count = 3 }: { count?: number }) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Loading orders"
      className="space-y-6"
    >
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="bg-white border border-[#E9E9E9] rounded-[10px] p-6 sm:p-7 space-y-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)]"
          aria-hidden="true"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#EEEEEE]">
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <Skeleton className="h-6 w-28" />
                <Skeleton className="h-5 w-20" />
              </div>
              <Skeleton className="h-3.5 w-60" />
            </div>
            <div className="space-y-1.5 sm:text-right">
              <Skeleton className="h-3 w-20 sm:ml-auto" />
              <Skeleton className="h-6 w-28 sm:ml-auto" />
            </div>
          </div>
          <div className="flex items-center gap-4 bg-[#F7F7F7] p-3 rounded-[8px]">
            <Skeleton className="w-16 h-16 rounded-[6px] shrink-0" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-4 w-2/3" />
              <Skeleton className="h-3 w-1/3" />
            </div>
          </div>
        </div>
      ))}
      <span className="sr-only">Loading orders...</span>
    </div>
  );
}

interface TableSkeletonProps {
  rows?: number;
  columns?: number;
}

/**
 * Reusable table skeleton rows for admin data tables.
 */
export function TableSkeleton({ rows = 5, columns = 6 }: TableSkeletonProps) {
  return (
    <tbody role="status" aria-live="polite" aria-label="Loading table data">
      {Array.from({ length: rows }).map((_, rIdx) => (
        <tr key={rIdx} className="border-b border-[#EEEEEE]" aria-hidden="true">
          {Array.from({ length: columns }).map((__, cIdx) => (
            <td key={cIdx} className="py-3.5 px-4">
              <Skeleton className={`h-4 ${cIdx === 0 ? 'w-24' : 'w-full max-w-[140px]'}`} />
            </td>
          ))}
        </tr>
      ))}
    </tbody>
  );
}
