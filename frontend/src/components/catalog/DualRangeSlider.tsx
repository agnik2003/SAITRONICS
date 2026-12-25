import { useEffect, useRef, useState } from 'react';

interface DualRangeSliderProps {
  minLimit: number;
  maxLimit: number;
  step?: number;
  valueMin?: number;
  valueMax?: number;
  formatValue?: (val: number) => string;
  unitPrefix?: string;
  unitSuffix?: string;
  onCommit: (nextMin: number | undefined, nextMax: number | undefined) => void;
  showInputs?: boolean;
  helperText?: string;
}

export default function DualRangeSlider({
  minLimit,
  maxLimit,
  step = 100,
  valueMin,
  valueMax,
  formatValue,
  unitPrefix = '₹',
  unitSuffix = '',
  onCommit,
  showInputs = true,
  helperText,
}: DualRangeSliderProps) {
  const safeMaxLimit = maxLimit > minLimit ? maxLimit : minLimit + step;
  const effectiveMin = valueMin !== undefined ? Math.max(minLimit, Math.min(valueMin, safeMaxLimit)) : minLimit;
  const effectiveMax = valueMax !== undefined ? Math.min(safeMaxLimit, Math.max(valueMax, minLimit)) : safeMaxLimit;

  const [localMin, setLocalMin] = useState(effectiveMin);
  const [localMax, setLocalMax] = useState(effectiveMax);
  const [inputMinText, setInputMinText] = useState(String(effectiveMin));
  const [inputMaxText, setInputMaxText] = useState(String(effectiveMax));
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setLocalMin(effectiveMin);
    setLocalMax(effectiveMax);
    setInputMinText(String(effectiveMin));
    setInputMaxText(String(effectiveMax));
  }, [effectiveMin, effectiveMax, minLimit, safeMaxLimit]);

  useEffect(() => {
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, []);

  const snapToStep = (val: number) => {
    const snapped = Math.round((val - minLimit) / step) * step + minLimit;
    return Math.max(minLimit, Math.min(safeMaxLimit, snapped));
  };

  const commitRange = (nextMin: number, nextMax: number) => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    const outMin = nextMin <= minLimit ? undefined : nextMin;
    const outMax = nextMax >= safeMaxLimit ? undefined : nextMax;
    onCommit(outMin, outMax);
  };

  const scheduleCommit = (nextMin: number, nextMax: number) => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      commitRange(nextMin, nextMax);
    }, 180);
  };

  const handleMinSlide = (raw: number) => {
    const snapped = snapToStep(raw);
    const clamped = Math.min(snapped, localMax - (safeMaxLimit - minLimit >= step ? step : 0));
    setLocalMin(clamped);
    setInputMinText(String(clamped));
    scheduleCommit(clamped, localMax);
  };

  const handleMaxSlide = (raw: number) => {
    const snapped = snapToStep(raw);
    const clamped = Math.max(snapped, localMin + (safeMaxLimit - minLimit >= step ? step : 0));
    setLocalMax(clamped);
    setInputMaxText(String(clamped));
    scheduleCommit(localMin, clamped);
  };

  const handleMinInputCommit = () => {
    const parsed = Number(inputMinText);
    if (!Number.isFinite(parsed)) {
      setInputMinText(String(localMin));
      return;
    }
    const snapped = snapToStep(parsed);
    const clamped = Math.min(snapped, localMax - (safeMaxLimit - minLimit >= step ? step : 0));
    setLocalMin(clamped);
    setInputMinText(String(clamped));
    commitRange(clamped, localMax);
  };

  const handleMaxInputCommit = () => {
    const parsed = Number(inputMaxText);
    if (!Number.isFinite(parsed)) {
      setInputMaxText(String(localMax));
      return;
    }
    const snapped = snapToStep(parsed);
    const clamped = Math.max(snapped, localMin + (safeMaxLimit - minLimit >= step ? step : 0));
    setLocalMax(clamped);
    setInputMaxText(String(clamped));
    commitRange(localMin, clamped);
  };

  const span = Math.max(1, safeMaxLimit - minLimit);
  const leftPercent = Math.max(0, Math.min(100, ((localMin - minLimit) / span) * 100));
  const rightPercent = Math.max(0, Math.min(100, 100 - ((localMax - minLimit) / span) * 100));

  const format = (v: number) =>
    formatValue ? formatValue(v) : `${unitPrefix}${v.toLocaleString('en-IN')}${unitSuffix}`;

  // Put the active/closer thumb on top so users can always drag even near endpoints
  const minOnTop = localMin > minLimit + span * 0.7;

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2 text-xs font-extrabold text-[#252525] tabular-nums">
        <span className="px-2.5 py-1 rounded-[6px] bg-[#FFF1F2] text-[#B5122A] border border-[#B5122A]/20">
          {format(localMin)}
        </span>
        <span className="text-[#858585] font-semibold">to</span>
        <span className="px-2.5 py-1 rounded-[6px] bg-[#FFF1F2] text-[#B5122A] border border-[#B5122A]/20">
          {format(localMax)}
        </span>
      </div>

      {/* Dual-Thumb Track */}
      <div className="relative h-7 flex items-center select-none">
        <div className="w-full h-1.5 rounded-full bg-[#E9E9E9] relative overflow-hidden">
          <div
            className="absolute top-0 bottom-0 bg-[#B5122A] rounded-full"
            style={{
              left: `${leftPercent}%`,
              right: `${rightPercent}%`,
            }}
          />
        </div>

        <input
          type="range"
          min={minLimit}
          max={safeMaxLimit}
          step={step}
          value={localMin}
          aria-label="Minimum value"
          onChange={(e) => handleMinSlide(Number(e.target.value))}
          onPointerUp={() => commitRange(localMin, localMax)}
          onMouseUp={() => commitRange(localMin, localMax)}
          onTouchEnd={() => commitRange(localMin, localMax)}
          className="dual-range-input"
          style={{ zIndex: minOnTop ? 4 : 3 }}
        />

        <input
          type="range"
          min={minLimit}
          max={safeMaxLimit}
          step={step}
          value={localMax}
          aria-label="Maximum value"
          onChange={(e) => handleMaxSlide(Number(e.target.value))}
          onPointerUp={() => commitRange(localMin, localMax)}
          onMouseUp={() => commitRange(localMin, localMax)}
          onTouchEnd={() => commitRange(localMin, localMax)}
          className="dual-range-input"
          style={{ zIndex: minOnTop ? 3 : 4 }}
        />
      </div>

      {helperText && (
        <p className="text-[11px] text-[#666666] leading-snug">{helperText}</p>
      )}

      {showInputs && (
        <div className="grid grid-cols-2 gap-2 pt-0.5">
          <div>
            <label className="block text-[10px] font-bold uppercase tracking-wider text-[#858585] mb-1">
              Min {unitPrefix || unitSuffix}
            </label>
            <input
              type="number"
              min={minLimit}
              max={localMax}
              step={step}
              value={inputMinText}
              onChange={(e) => setInputMinText(e.target.value)}
              onBlur={handleMinInputCommit}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleMinInputCommit();
              }}
              className="w-full px-2.5 py-1.5 rounded-[6px] bg-[#F7F7F7] border border-[#E9E9E9] focus:bg-white focus:border-[#B5122A] focus:outline-none text-xs font-bold text-[#252525] tabular-nums"
            />
          </div>
          <div>
            <label className="block text-[10px] font-bold uppercase tracking-wider text-[#858585] mb-1">
              Max {unitPrefix || unitSuffix}
            </label>
            <input
              type="number"
              min={localMin}
              max={safeMaxLimit}
              step={step}
              value={inputMaxText}
              onChange={(e) => setInputMaxText(e.target.value)}
              onBlur={handleMaxInputCommit}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleMaxInputCommit();
              }}
              className="w-full px-2.5 py-1.5 rounded-[6px] bg-[#F7F7F7] border border-[#E9E9E9] focus:bg-white focus:border-[#B5122A] focus:outline-none text-xs font-bold text-[#252525] tabular-nums"
            />
          </div>
        </div>
      )}
    </div>
  );
}
