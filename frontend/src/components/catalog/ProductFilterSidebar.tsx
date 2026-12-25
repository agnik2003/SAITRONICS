import { useState } from 'react';
import {
  BatteryCharging,
  Camera,
  ChevronDown,
  ChevronUp,
  Cpu,
  HardDrive,
  Headphones,
  Monitor,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Star,
  Tag,
  Watch,
  X,
  Zap,
} from 'lucide-react';
import { CatalogFacets } from '@/store/productStore';
import { normalizeSpecCategory } from '@/utils/categorySpecs';
import DualRangeSlider from './DualRangeSlider';

export interface CatalogFilterState {
  brands: string[];
  minPrice?: number;
  maxPrice?: number;
  inStock: boolean;
  minRating?: number;
  minDiscount?: number;
  minCameraMp?: number;
  maxCameraMp?: number;
  minBatteryMah?: number;
  maxBatteryMah?: number;
  minBatteryHours?: number;
  minChargingW?: number;
  minWattage?: number;
  ram: string[];
  storage: string[];
  minRefreshRate?: number;
  processor: string[];
  displayType: string[];
  features: string[];
  audioType: string[];
}

export const EMPTY_CATALOG_FILTERS: CatalogFilterState = {
  brands: [],
  minPrice: undefined,
  maxPrice: undefined,
  inStock: false,
  minRating: undefined,
  minDiscount: undefined,
  minCameraMp: undefined,
  maxCameraMp: undefined,
  minBatteryMah: undefined,
  maxBatteryMah: undefined,
  minBatteryHours: undefined,
  minChargingW: undefined,
  minWattage: undefined,
  ram: [],
  storage: [],
  minRefreshRate: undefined,
  processor: [],
  displayType: [],
  features: [],
  audioType: [],
};

export function parseFilterStateFromSearchParams(sp: URLSearchParams): CatalogFilterState {
  const splitCsv = (key: string) => {
    const raw = sp.get(key) || '';
    return raw
      .split(',')
      .map((s) => s.trim())
      .filter((s) => s && s.toLowerCase() !== 'all');
  };
  const num = (key: string) => {
    const v = sp.get(key);
    if (!v) return undefined;
    const n = Number(v);
    return Number.isFinite(n) && n > 0 ? n : undefined;
  };

  return {
    brands: splitCsv('brand'),
    minPrice: num('minPrice'),
    maxPrice: num('maxPrice'),
    inStock: sp.get('inStock') === 'true',
    minRating: num('minRating'),
    minDiscount: num('minDiscount'),
    minCameraMp: num('minCameraMp'),
    maxCameraMp: num('maxCameraMp'),
    minBatteryMah: num('minBatteryMah'),
    maxBatteryMah: num('maxBatteryMah'),
    minBatteryHours: num('minBatteryHours'),
    minChargingW: num('minChargingW'),
    minWattage: num('minWattage'),
    ram: splitCsv('ram'),
    storage: splitCsv('storage'),
    minRefreshRate: num('minRefreshRate'),
    processor: splitCsv('processor'),
    displayType: splitCsv('displayType'),
    features: splitCsv('features'),
    audioType: splitCsv('audioType'),
  };
}

export function buildActiveFilterLabels(filters: CatalogFilterState): string[] {
  const labels: string[] = [];
  if (filters.minPrice !== undefined || filters.maxPrice !== undefined) {
    const lo = filters.minPrice !== undefined ? `₹${filters.minPrice.toLocaleString('en-IN')}` : 'Min';
    const hi = filters.maxPrice !== undefined ? `₹${filters.maxPrice.toLocaleString('en-IN')}` : 'Max';
    labels.push(`Price: ${lo} – ${hi}`);
  }
  if (filters.brands.length > 0) labels.push(`Brand: ${filters.brands.join(', ')}`);
  if (filters.inStock) labels.push('In Stock Only');
  if (filters.minCameraMp !== undefined || filters.maxCameraMp !== undefined) {
    labels.push(
      filters.maxCameraMp !== undefined
        ? `Camera: ${filters.minCameraMp ?? 0}–${filters.maxCameraMp} MP`
        : `Camera: ${filters.minCameraMp}+ MP`
    );
  }
  if (filters.minBatteryMah !== undefined || filters.maxBatteryMah !== undefined) {
    labels.push(
      filters.maxBatteryMah !== undefined
        ? `Battery: ${filters.minBatteryMah ?? 0}–${filters.maxBatteryMah} mAh`
        : `Battery: ${filters.minBatteryMah}+ mAh`
    );
  }
  if (filters.minBatteryHours !== undefined) labels.push(`Battery Life: ${filters.minBatteryHours}h+`);
  if (filters.minChargingW !== undefined) labels.push(`Charging: ${filters.minChargingW}W+`);
  if (filters.minWattage !== undefined) labels.push(`Power: ${filters.minWattage}W+`);
  if (filters.ram.length > 0) labels.push(`RAM: ${filters.ram.join(', ')}`);
  if (filters.storage.length > 0) labels.push(`Storage: ${filters.storage.join(', ')}`);
  if (filters.minRefreshRate !== undefined) labels.push(`Display: ${filters.minRefreshRate}Hz+`);
  if (filters.displayType.length > 0) labels.push(`Panel: ${filters.displayType.join(', ')}`);
  if (filters.processor.length > 0) labels.push(`Chip: ${filters.processor.join(', ')}`);
  if (filters.audioType.length > 0) labels.push(`Audio: ${filters.audioType.join(', ')}`);
  if (filters.features.length > 0) labels.push(`Features: ${filters.features.join(', ')}`);
  if (filters.minRating !== undefined) labels.push(`${filters.minRating}★ & up`);
  if (filters.minDiscount !== undefined) labels.push(`${filters.minDiscount}%+ OFF`);
  return labels;
}

interface FilterSectionProps {
  title: string;
  icon?: React.ReactNode;
  defaultOpen?: boolean;
  children: React.ReactNode;
  badgeCount?: number;
}

function FilterSection({
  title,
  icon,
  defaultOpen = true,
  children,
  badgeCount,
}: FilterSectionProps) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="py-4 border-b border-[#EEEEEE] last:border-b-0">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="w-full flex items-center justify-between gap-2 text-left cursor-pointer group"
      >
        <span className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-[0.08em] text-[#252525] group-hover:text-[#B5122A] transition-colors">
          {icon}
          {title}
          {badgeCount !== undefined && badgeCount > 0 && (
            <span className="px-1.5 py-0.5 rounded-full bg-[#FFF1F2] text-[#B5122A] text-[10px] font-black">
              {badgeCount}
            </span>
          )}
        </span>
        {open ? (
          <ChevronUp className="w-4 h-4 text-[#858585]" />
        ) : (
          <ChevronDown className="w-4 h-4 text-[#858585]" />
        )}
      </button>
      {open && <div className="mt-3.5">{children}</div>}
    </div>
  );
}

interface ProductFilterSidebarProps {
  categoryScope: string; // 'all' or category slug or detected category
  facets?: CatalogFacets;
  filters: CatalogFilterState;
  onChange: (next: CatalogFilterState) => void;
  onReset: () => void;
  availableBrands: string[];
  className?: string;
  onCloseMobile?: () => void;
  isMobileDrawer?: boolean;
}

export default function ProductFilterSidebar({
  categoryScope,
  facets,
  filters,
  onChange,
  onReset,
  availableBrands,
  className = '',
  onCloseMobile,
  isMobileDrawer = false,
}: ProductFilterSidebarProps) {
  const isAllCategories = !categoryScope || categoryScope.toLowerCase() === 'all';
  const normCategory = isAllCategories ? 'all' : normalizeSpecCategory(categoryScope);

  const minBound = facets?.priceBounds?.minInStock ?? 0;
  const maxBound = facets?.priceBounds?.maxInStock ?? 200000;
  const inStockCount = facets?.priceBounds?.inStockCount;

  const toggleMulti = (
    key: 'brands' | 'ram' | 'storage' | 'processor' | 'displayType' | 'features' | 'audioType',
    value: string
  ) => {
    const current = filters[key];
    const exists = current.some((v) => v.toLowerCase() === value.toLowerCase());
    const nextList = exists
      ? current.filter((v) => v.toLowerCase() !== value.toLowerCase())
      : [...current, value];
    onChange({ ...filters, [key]: nextList });
  };

  const brandItems =
    facets?.brands && facets.brands.length > 0
      ? facets.brands
      : availableBrands.map((b) => ({ name: b, count: undefined as number | undefined }));

  const ramList =
    facets?.ramOptions && facets.ramOptions.length > 0
      ? facets.ramOptions
      : ['8GB', '12GB', '16GB', '18GB', '24GB', '32GB'];

  const storageList =
    facets?.storageOptions && facets.storageOptions.length > 0
      ? facets.storageOptions
      : ['128GB', '256GB', '512GB', '1TB'];

  const processorList =
    facets?.processorOptions && facets.processorOptions.length > 0
      ? facets.processorOptions
      : normCategory === 'laptops'
      ? ['Apple M-Series', 'Intel Core', 'AMD Ryzen', 'NVIDIA RTX']
      : normCategory === 'tablets'
      ? ['Apple M-Series', 'Snapdragon']
      : ['Snapdragon', 'Apple A-Series', 'MediaTek Dimensity', 'Google Tensor', 'Huawei Kirin'];

  const displayList =
    facets?.displayOptions && facets.displayOptions.length > 0
      ? facets.displayOptions
      : normCategory === 'laptops'
      ? ['OLED', 'Liquid Retina XDR', 'IPS']
      : ['AMOLED', 'OLED', 'LTPO', 'Tandem OLED', 'Retina Display'];

  const refreshList =
    facets?.refreshRateOptions && facets.refreshRateOptions.length > 0
      ? facets.refreshRateOptions
      : [120, 144, 165];

  const activeCount = buildActiveFilterLabels(filters).length;

  // Clean Range-wise Camera MP options (no slider)
  const cameraRanges: Array<{ label: string; hint: string; min: number; max?: number }> = [
    { label: '12 – 48 MP', hint: 'Balanced Clarity', min: 12, max: 48 },
    { label: '48 – 64 MP', hint: 'Pro Sensor', min: 48, max: 64 },
    { label: '50 – 108 MP', hint: 'Periscope & Night', min: 50, max: 108 },
    { label: '100 – 200 MP', hint: 'Ultra Resolution', min: 100, max: 200 },
    { label: '200 MP+', hint: 'Space Zoom Flagship', min: 200, max: undefined },
  ];

  // Clean Range-wise Battery mAh options (no slider)
  const batteryRanges: Array<{ label: string; hint: string; min: number; max?: number }> = [
    { label: '4000 – 4500 mAh', hint: 'Slim Everyday', min: 4000, max: 4500 },
    { label: '4500 – 5000 mAh', hint: 'All-Day Flagship', min: 4500, max: 5000 },
    { label: '5000 – 5500 mAh', hint: 'Heavy Endurance', min: 5000, max: 5500 },
    { label: '5500+ mAh', hint: 'Marathon Battery', min: 5500, max: undefined },
  ];

  const showPhoneSpecs = normCategory === 'smartphones' || normCategory === 'all';
  const showLaptopSpecs = normCategory === 'laptops';
  const showTabletSpecs = normCategory === 'tablets';
  const showAudioSpecs = normCategory === 'audio';
  const showWatchSpecs = normCategory === 'smartwatches';
  const showAccessorySpecs = normCategory === 'accessories';

  return (
    <aside
      className={`bg-white ${
        isMobileDrawer
          ? 'h-full flex flex-col'
          : 'rounded-[12px] border border-[#E9E9E9] p-5 shadow-[0_1px_3px_rgba(0,0,0,0.03)] sticky top-24 lg:max-h-[calc(100vh-7rem)] lg:overflow-y-auto custom-scrollbar'
      } ${className}`}
    >
      {/* Header */}
      <div
        className={`flex items-center justify-between gap-2 pb-3.5 border-b border-[#E9E9E9] ${
          isMobileDrawer ? 'px-5 pt-5' : ''
        }`}
      >
        <div className="flex items-center gap-2">
          <SlidersHorizontal className="w-4 h-4 text-[#B5122A]" />
          <h2 className="font-heading text-sm font-black uppercase tracking-[0.08em] text-[#252525]">
            Filters
          </h2>
          {activeCount > 0 && (
            <span className="px-2 py-0.5 rounded-full bg-[#B5122A] text-white text-[10px] font-extrabold">
              {activeCount}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          {activeCount > 0 && (
            <button
              type="button"
              onClick={onReset}
              className="inline-flex items-center gap-1 text-[11px] font-bold text-[#B5122A] hover:underline cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              Clear All
            </button>
          )}
          {isMobileDrawer && onCloseMobile && (
            <button
              type="button"
              onClick={onCloseMobile}
              className="p-1.5 rounded-lg bg-[#F7F7F7] text-[#252525] cursor-pointer"
              aria-label="Close filters"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      <div className={isMobileDrawer ? 'flex-1 overflow-y-auto px-5 pb-6 custom-scrollbar' : ''}>
        {/* 1. PRICE RANGE (Only Slider: Lowest In-Stock to Highest In-Stock, ₹100 Steps) */}
        <FilterSection
          title="Price Range"
          icon={<Tag className="w-3.5 h-3.5 text-[#B5122A]" />}
          badgeCount={filters.minPrice !== undefined || filters.maxPrice !== undefined ? 1 : 0}
        >
          <DualRangeSlider
            minLimit={minBound}
            maxLimit={maxBound}
            step={100}
            valueMin={filters.minPrice}
            valueMax={filters.maxPrice}
            unitPrefix="₹"
            helperText={`In-stock range: ₹${minBound.toLocaleString('en-IN')} – ₹${maxBound.toLocaleString('en-IN')} (₹100 steps${
              inStockCount !== undefined ? ` • ${inStockCount} in stock` : ''
            })`}
            onCommit={(nextMin, nextMax) =>
              onChange({ ...filters, minPrice: nextMin, maxPrice: nextMax })
            }
          />
          <div className="flex flex-wrap gap-1.5 mt-3">
            {[
              { label: 'Under ₹30k', min: undefined, max: 30000 },
              { label: '₹30k – ₹60k', min: 30000, max: 60000 },
              { label: '₹60k – ₹1L', min: 60000, max: 100000 },
              { label: '₹1L+', min: 100000, max: undefined },
            ]
              .filter(
                (p) =>
                  (p.max === undefined || p.max >= minBound) &&
                  (p.min === undefined || p.min <= maxBound)
              )
              .map((preset) => {
                const isSelected =
                  filters.minPrice === preset.min && filters.maxPrice === preset.max;
                return (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() =>
                      onChange({
                        ...filters,
                        minPrice: isSelected ? undefined : preset.min,
                        maxPrice: isSelected ? undefined : preset.max,
                      })
                    }
                    className={`px-2.5 py-1 rounded-[6px] text-[11px] font-bold border transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[#B5122A] text-white border-[#B5122A]'
                        : 'bg-[#F7F7F7] text-[#252525] border-[#E9E9E9] hover:border-[#B5122A]'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
          </div>
        </FilterSection>

        {/* 2. AVAILABILITY */}
        <FilterSection title="Availability" defaultOpen={true}>
          <label className="flex items-center justify-between gap-2 text-xs font-semibold text-[#252525] cursor-pointer select-none">
            <span>In Stock Only (Ready to Ship)</span>
            <input
              type="checkbox"
              checked={filters.inStock}
              onChange={(e) => onChange({ ...filters, inStock: e.target.checked })}
              className="w-4 h-4 accent-[#B5122A] rounded cursor-pointer"
            />
          </label>
        </FilterSection>

        {/* 3. BRANDS */}
        {brandItems.length > 0 && (
          <FilterSection title="Brand" badgeCount={filters.brands.length}>
            <div className="space-y-2 max-h-52 overflow-y-auto pr-1 custom-scrollbar">
              {brandItems.map((b) => {
                const checked = filters.brands.some(
                  (sel) => sel.toLowerCase() === b.name.toLowerCase()
                );
                return (
                  <label
                    key={b.name}
                    className="flex items-center justify-between gap-2 text-xs cursor-pointer group"
                  >
                    <span className="flex items-center gap-2.5">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleMulti('brands', b.name)}
                        className="w-4 h-4 accent-[#B5122A] rounded cursor-pointer"
                      />
                      <span
                        className={`font-semibold transition-colors ${
                          checked ? 'text-[#B5122A]' : 'text-[#252525] group-hover:text-[#B5122A]'
                        }`}
                      >
                        {b.name}
                      </span>
                    </span>
                    {b.count !== undefined && (
                      <span className="text-[11px] font-semibold text-[#858585] tabular-nums">
                        ({b.count})
                      </span>
                    )}
                  </label>
                );
              })}
            </div>
          </FilterSection>
        )}

        {/* 4. SMARTPHONE / GENERAL CAMERA & BATTERY (Clean Range-Wise Options) */}
        {showPhoneSpecs && (
          <>
            <FilterSection
              title="Camera (Megapixels)"
              icon={<Camera className="w-3.5 h-3.5 text-[#B5122A]" />}
              defaultOpen={normCategory === 'smartphones'}
              badgeCount={
                filters.minCameraMp !== undefined || filters.maxCameraMp !== undefined ? 1 : 0
              }
            >
              <div className="space-y-1.5">
                {cameraRanges.map((cp) => {
                  const active =
                    filters.minCameraMp === cp.min && filters.maxCameraMp === cp.max;
                  return (
                    <button
                      key={cp.label}
                      type="button"
                      onClick={() =>
                        onChange({
                          ...filters,
                          minCameraMp: active ? undefined : cp.min,
                          maxCameraMp: active ? undefined : cp.max,
                        })
                      }
                      className={`w-full flex items-center justify-between px-3 py-2 rounded-[8px] text-xs border transition-all cursor-pointer ${
                        active
                          ? 'bg-[#FFF1F2] text-[#B5122A] border-[#B5122A] font-bold'
                          : 'bg-[#FAFAFA] text-[#252525] border-[#E9E9E9] hover:border-[#B5122A]/40 font-semibold'
                      }`}
                    >
                      <span>{cp.label}</span>
                      <span
                        className={`text-[10px] ${
                          active ? 'text-[#B5122A]' : 'text-[#858585]'
                        }`}
                      >
                        {cp.hint}
                      </span>
                    </button>
                  );
                })}
              </div>
            </FilterSection>

            <FilterSection
              title="Battery & Charging"
              icon={<BatteryCharging className="w-3.5 h-3.5 text-[#B5122A]" />}
              defaultOpen={normCategory === 'smartphones'}
              badgeCount={
                (filters.minBatteryMah !== undefined || filters.maxBatteryMah !== undefined
                  ? 1
                  : 0) + (filters.minChargingW !== undefined ? 1 : 0)
              }
            >
              <div className="space-y-1.5">
                {batteryRanges.map((bp) => {
                  const active =
                    filters.minBatteryMah === bp.min && filters.maxBatteryMah === bp.max;
                  return (
                    <button
                      key={bp.label}
                      type="button"
                      onClick={() =>
                        onChange({
                          ...filters,
                          minBatteryMah: active ? undefined : bp.min,
                          maxBatteryMah: active ? undefined : bp.max,
                        })
                      }
                      className={`w-full flex items-center justify-between px-3 py-2 rounded-[8px] text-xs border transition-all cursor-pointer ${
                        active
                          ? 'bg-[#FFF1F2] text-[#B5122A] border-[#B5122A] font-bold'
                          : 'bg-[#FAFAFA] text-[#252525] border-[#E9E9E9] hover:border-[#B5122A]/40 font-semibold'
                      }`}
                    >
                      <span>{bp.label}</span>
                      <span
                        className={`text-[10px] ${
                          active ? 'text-[#B5122A]' : 'text-[#858585]'
                        }`}
                      >
                        {bp.hint}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Fast Charging Tiers */}
              <div className="mt-3 pt-3 border-t border-[#F1F1F1]">
                <p className="text-[11px] font-bold text-[#666666] mb-2">Fast Charging Speed</p>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    { label: '30W+ Fast', w: 30 },
                    { label: '45W+ Super', w: 45 },
                    { label: '80W+ Ultra', w: 80 },
                    { label: '100W+ Hyper', w: 100 },
                  ].map((cw) => {
                    const active = filters.minChargingW === cw.w;
                    return (
                      <button
                        key={cw.w}
                        type="button"
                        onClick={() =>
                          onChange({ ...filters, minChargingW: active ? undefined : cw.w })
                        }
                        className={`px-2.5 py-1 rounded-[6px] text-[11px] font-bold border transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#B5122A] text-white border-[#B5122A]'
                            : 'bg-[#F7F7F7] text-[#252525] border-[#E9E9E9] hover:border-[#B5122A]'
                        }`}
                      >
                        {cw.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </FilterSection>
          </>
        )}

        {/* RAM & Storage (Smartphones, Laptops, Tablets, All) */}
        {(showPhoneSpecs || showLaptopSpecs || showTabletSpecs) && (
          <FilterSection
            title={showLaptopSpecs ? 'RAM & SSD Storage' : 'RAM & Storage'}
            icon={<HardDrive className="w-3.5 h-3.5 text-[#B5122A]" />}
            defaultOpen={normCategory === 'smartphones' || showLaptopSpecs || showTabletSpecs}
            badgeCount={filters.ram.length + filters.storage.length}
          >
            {!showTabletSpecs && ramList.length > 0 && (
              <div className="mb-3">
                <p className="text-[11px] font-bold text-[#666666] mb-1.5">RAM</p>
                <div className="flex flex-wrap gap-1.5">
                  {ramList.map((r) => {
                    const active = filters.ram.includes(r);
                    return (
                      <button
                        key={r}
                        type="button"
                        onClick={() => toggleMulti('ram', r)}
                        className={`px-2.5 py-1 rounded-[6px] text-[11px] font-bold border transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#B5122A] text-white border-[#B5122A]'
                            : 'bg-[#F7F7F7] text-[#252525] border-[#E9E9E9] hover:border-[#B5122A]'
                        }`}
                      >
                        {r}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div>
              <p className="text-[11px] font-bold text-[#666666] mb-1.5">Internal Storage</p>
              <div className="flex flex-wrap gap-1.5">
                {storageList.map((s) => {
                  const active = filters.storage.includes(s);
                  return (
                    <button
                      key={s}
                      type="button"
                      onClick={() => toggleMulti('storage', s)}
                      className={`px-2.5 py-1 rounded-[6px] text-[11px] font-bold border transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#B5122A] text-white border-[#B5122A]'
                          : 'bg-[#F7F7F7] text-[#252525] border-[#E9E9E9] hover:border-[#B5122A]'
                      }`}
                    >
                      {s}
                    </button>
                  );
                })}
              </div>
            </div>
          </FilterSection>
        )}

        {/* Display & Processor (Smartphones, Laptops, Tablets) */}
        {(showPhoneSpecs || showLaptopSpecs || showTabletSpecs) && (
          <FilterSection
            title="Processor & Display"
            icon={<Cpu className="w-3.5 h-3.5 text-[#B5122A]" />}
            defaultOpen={normCategory !== 'all'}
            badgeCount={
              filters.processor.length +
              filters.displayType.length +
              (filters.minRefreshRate ? 1 : 0)
            }
          >
            <div className="space-y-3">
              <div>
                <p className="text-[11px] font-bold text-[#666666] mb-1.5">Processor / Chipset</p>
                <div className="flex flex-wrap gap-1.5">
                  {processorList.map((proc) => {
                    const active = filters.processor.includes(proc);
                    return (
                      <button
                        key={proc}
                        type="button"
                        onClick={() => toggleMulti('processor', proc)}
                        className={`px-2.5 py-1 rounded-[6px] text-[11px] font-bold border transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#B5122A] text-white border-[#B5122A]'
                            : 'bg-[#F7F7F7] text-[#252525] border-[#E9E9E9] hover:border-[#B5122A]'
                        }`}
                      >
                        {proc}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <p className="text-[11px] font-bold text-[#666666] mb-1.5 flex items-center gap-1">
                  <Monitor className="w-3 h-3" /> Display Panel &amp; Refresh Rate
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {displayList.map((disp) => {
                    const active = filters.displayType.includes(disp);
                    return (
                      <button
                        key={disp}
                        type="button"
                        onClick={() => toggleMulti('displayType', disp)}
                        className={`px-2.5 py-1 rounded-[6px] text-[11px] font-bold border transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#B5122A] text-white border-[#B5122A]'
                            : 'bg-[#F7F7F7] text-[#252525] border-[#E9E9E9] hover:border-[#B5122A]'
                        }`}
                      >
                        {disp}
                      </button>
                    );
                  })}
                  {refreshList.map((hz) => {
                    const active = filters.minRefreshRate === hz;
                    return (
                      <button
                        key={hz}
                        type="button"
                        onClick={() =>
                          onChange({ ...filters, minRefreshRate: active ? undefined : hz })
                        }
                        className={`px-2.5 py-1 rounded-[6px] text-[11px] font-bold border transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#B5122A] text-white border-[#B5122A]'
                            : 'bg-[#F7F7F7] text-[#252525] border-[#E9E9E9] hover:border-[#B5122A]'
                        }`}
                      >
                        {hz}Hz+
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </FilterSection>
        )}

        {/* Audio-Specific Specs */}
        {showAudioSpecs && (
          <FilterSection
            title="Audio Specifications"
            icon={<Headphones className="w-3.5 h-3.5 text-[#B5122A]" />}
            badgeCount={
              filters.audioType.length +
              (filters.minBatteryHours ? 1 : 0) +
              filters.features.length
            }
          >
            <div className="space-y-3">
              <div>
                <p className="text-[11px] font-bold text-[#666666] mb-1.5">Audio Form Factor</p>
                <div className="flex flex-wrap gap-1.5">
                  {['Headphones', 'Earbuds', 'Speakers'].map((t) => {
                    const active = filters.audioType.includes(t);
                    return (
                      <button
                        key={t}
                        type="button"
                        onClick={() => toggleMulti('audioType', t)}
                        className={`px-2.5 py-1 rounded-[6px] text-[11px] font-bold border transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#B5122A] text-white border-[#B5122A]'
                            : 'bg-[#F7F7F7] text-[#252525] border-[#E9E9E9] hover:border-[#B5122A]'
                        }`}
                      >
                        {t}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <p className="text-[11px] font-bold text-[#666666] mb-1.5">Playtime Range</p>
                <div className="flex flex-wrap gap-1.5">
                  {[20, 30, 40].map((hrs) => {
                    const active = filters.minBatteryHours === hrs;
                    return (
                      <button
                        key={hrs}
                        type="button"
                        onClick={() =>
                          onChange({ ...filters, minBatteryHours: active ? undefined : hrs })
                        }
                        className={`px-2.5 py-1 rounded-[6px] text-[11px] font-bold border transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#B5122A] text-white border-[#B5122A]'
                            : 'bg-[#F7F7F7] text-[#252525] border-[#E9E9E9] hover:border-[#B5122A]'
                        }`}
                      >
                        {hrs}h+ Playtime
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </FilterSection>
        )}

        {/* Smartwatch-Specific Specs */}
        {showWatchSpecs && (
          <FilterSection
            title="Smartwatch Endurance"
            icon={<Watch className="w-3.5 h-3.5 text-[#B5122A]" />}
            badgeCount={filters.minBatteryHours ? 1 : 0}
          >
            <div className="flex flex-wrap gap-1.5">
              {[36, 40, 100].map((hrs) => {
                const active = filters.minBatteryHours === hrs;
                return (
                  <button
                    key={hrs}
                    type="button"
                    onClick={() =>
                      onChange({ ...filters, minBatteryHours: active ? undefined : hrs })
                    }
                    className={`px-2.5 py-1 rounded-[6px] text-[11px] font-bold border transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#B5122A] text-white border-[#B5122A]'
                        : 'bg-[#F7F7F7] text-[#252525] border-[#E9E9E9] hover:border-[#B5122A]'
                    }`}
                  >
                    {hrs}h+ Battery
                  </button>
                );
              })}
            </div>
          </FilterSection>
        )}

        {/* Accessories-Specific Specs */}
        {showAccessorySpecs && (
          <FilterSection
            title="Power Output Range"
            icon={<Zap className="w-3.5 h-3.5 text-[#B5122A]" />}
            badgeCount={filters.minWattage ? 1 : 0}
          >
            <div className="flex flex-wrap gap-1.5">
              {[65, 140, 200].map((w) => {
                const active = filters.minWattage === w;
                return (
                  <button
                    key={w}
                    type="button"
                    onClick={() =>
                      onChange({ ...filters, minWattage: active ? undefined : w })
                    }
                    className={`px-2.5 py-1 rounded-[6px] text-[11px] font-bold border transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#B5122A] text-white border-[#B5122A]'
                        : 'bg-[#F7F7F7] text-[#252525] border-[#E9E9E9] hover:border-[#B5122A]'
                    }`}
                  >
                    {w}W+ Output
                  </button>
                );
              })}
            </div>
          </FilterSection>
        )}

        {/* Laptops Battery Life */}
        {showLaptopSpecs && (
          <FilterSection
            title="Laptop Battery Life"
            icon={<BatteryCharging className="w-3.5 h-3.5 text-[#B5122A]" />}
            badgeCount={filters.minBatteryHours ? 1 : 0}
          >
            <div className="flex flex-wrap gap-1.5">
              {[12, 18, 20].map((hrs) => {
                const active = filters.minBatteryHours === hrs;
                return (
                  <button
                    key={hrs}
                    type="button"
                    onClick={() =>
                      onChange({ ...filters, minBatteryHours: active ? undefined : hrs })
                    }
                    className={`px-2.5 py-1 rounded-[6px] text-[11px] font-bold border transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#B5122A] text-white border-[#B5122A]'
                        : 'bg-[#F7F7F7] text-[#252525] border-[#E9E9E9] hover:border-[#B5122A]'
                    }`}
                  >
                    {hrs}h+ All-Day
                  </button>
                );
              })}
            </div>
          </FilterSection>
        )}

        {/* Essential Features */}
        <FilterSection
          title="Key Essentials"
          icon={<Sparkles className="w-3.5 h-3.5 text-[#B5122A]" />}
          defaultOpen={normCategory !== 'all'}
          badgeCount={filters.features.length}
        >
          <div className="space-y-2">
            {(showAudioSpecs
              ? ['ANC', 'Hi-Res Audio', 'Spatial Audio', 'Water Resistant']
              : showWatchSpecs
              ? ['Titanium Build', 'Sapphire Crystal', 'Water Resistant']
              : showAccessorySpecs
              ? ['GaN Fast Power', 'Fast Charging']
              : showLaptopSpecs
              ? ['Dedicated RTX GPU', 'Fast Charging']
              : [
                  '5G',
                  'Fast Charging',
                  'Wireless Charging',
                  'Water Resistant',
                  'Titanium Build',
                  'Foldable',
                ]
            ).map((feat) => {
              const checked = filters.features.includes(feat);
              return (
                <label
                  key={feat}
                  className="flex items-center gap-2.5 text-xs font-semibold cursor-pointer group"
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleMulti('features', feat)}
                    className="w-4 h-4 accent-[#B5122A] rounded cursor-pointer"
                  />
                  <span
                    className={
                      checked ? 'text-[#B5122A]' : 'text-[#252525] group-hover:text-[#B5122A]'
                    }
                  >
                    {feat}
                  </span>
                </label>
              );
            })}
          </div>
        </FilterSection>

        {/* Rating & Discount */}
        <FilterSection
          title="Rating & Offers"
          icon={<Star className="w-3.5 h-3.5 text-[#B5122A]" />}
          defaultOpen={false}
          badgeCount={(filters.minRating ? 1 : 0) + (filters.minDiscount ? 1 : 0)}
        >
          <div className="space-y-3">
            <div>
              <p className="text-[11px] font-bold text-[#666666] mb-1.5">Customer Rating</p>
              <div className="flex flex-wrap gap-1.5">
                {[4.5, 4.0].map((r) => {
                  const active = filters.minRating === r;
                  return (
                    <button
                      key={r}
                      type="button"
                      onClick={() =>
                        onChange({ ...filters, minRating: active ? undefined : r })
                      }
                      className={`px-2.5 py-1 rounded-[6px] text-[11px] font-bold border transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#B5122A] text-white border-[#B5122A]'
                          : 'bg-[#F7F7F7] text-[#252525] border-[#E9E9E9] hover:border-[#B5122A]'
                      }`}
                    >
                      {r}★ &amp; Above
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <p className="text-[11px] font-bold text-[#666666] mb-1.5">Discount</p>
              <div className="flex flex-wrap gap-1.5">
                {[10, 15, 20].map((d) => {
                  const active = filters.minDiscount === d;
                  return (
                    <button
                      key={d}
                      type="button"
                      onClick={() =>
                        onChange({ ...filters, minDiscount: active ? undefined : d })
                      }
                      className={`px-2.5 py-1 rounded-[6px] text-[11px] font-bold border transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#B5122A] text-white border-[#B5122A]'
                          : 'bg-[#F7F7F7] text-[#252525] border-[#E9E9E9] hover:border-[#B5122A]'
                      }`}
                    >
                      {d}%+ OFF
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </FilterSection>
      </div>

      {isMobileDrawer && onCloseMobile && (
        <div className="p-4 border-t border-[#E9E9E9] bg-white">
          <button
            type="button"
            onClick={onCloseMobile}
            className="w-full btn-primary text-xs font-bold"
          >
            Show Filtered Results
          </button>
        </div>
      )}
    </aside>
  );
}
