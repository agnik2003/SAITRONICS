'use client';

import { Check } from 'lucide-react';
import { ColorVariant } from '@/types';

interface ColorSwatchProps {
  variants: ColorVariant[];
  selected: string;
  onChange: (name: string) => void;
}

export default function ColorSwatch({ variants, selected, onChange }: ColorSwatchProps) {
  return (
    <div className="flex flex-wrap items-center gap-2.5">
      {variants.map(v => {
        const isSelected = selected === v.name;
        return (
          <button
            key={v.name}
            type="button"
            onClick={() => onChange(v.name)}
            title={v.name}
            className={`group relative flex items-center gap-2 px-3 py-1.5 rounded-[6px] border transition-all duration-200 focus:outline-none cursor-pointer ${
              isSelected
                ? 'border-[#B5122A] bg-[#FFF1F2] ring-1 ring-[#B5122A]/20'
                : 'border-[#E9E9E9] hover:border-[#252525]/30 bg-white'
            }`}
          >
            <span
              className="w-3.5 h-3.5 rounded-full border border-black/20 shadow-inner flex items-center justify-center flex-shrink-0"
              style={{ backgroundColor: v.hex }}
            >
              {isSelected && (
                <Check
                  className="w-2 h-2"
                  style={{ color: parseInt(v.hex.replace('#', ''), 16) > 0x888888 ? '#252525' : '#FFFFFF' }}
                />
              )}
            </span>
            <span
              className={`text-xs font-semibold transition-colors ${
                isSelected ? 'text-[#B5122A]' : 'text-[#666666] group-hover:text-[#252525]'
              }`}
            >
              {v.name}
            </span>
          </button>
        );
      })}
    </div>
  );
}
