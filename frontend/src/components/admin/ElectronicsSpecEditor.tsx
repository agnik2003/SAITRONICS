import { useEffect, useMemo, useState } from 'react';
import { Plus, Sparkles, Trash2 } from 'lucide-react';
import {
  CATEGORY_SPEC_SCHEMAS,
  CategorySpecField,
  mapSpecificationsToSchema,
  mergeSchemaToSpecifications,
  normalizeSpecCategory,
} from '@/utils/categorySpecs';

interface ElectronicsSpecEditorProps {
  category: string;
  specifications: Record<string, string>;
  onChange: (nextSpecs: Record<string, string>) => void;
  compact?: boolean;
}

const GROUP_ORDER: CategorySpecField['group'][] = [
  'Core',
  'Display',
  'Camera & Optics',
  'Battery & Power',
  'Build & Connectivity',
];

export default function ElectronicsSpecEditor({
  category,
  specifications,
  onChange,
  compact = false,
}: ElectronicsSpecEditorProps) {
  const normCat = normalizeSpecCategory(category);
  const schema = CATEGORY_SPEC_SCHEMAS[normCat];

  const mapped = useMemo(
    () => mapSpecificationsToSchema(category, specifications || {}),
    [category, specifications]
  );

  const [draftCustomRows, setDraftCustomRows] = useState<Array<{ key: string; value: string }>>(
    mapped.customRows
  );

  useEffect(() => {
    setDraftCustomRows((prev) => {
      // Preserve any unsaved empty-key/empty-value draft rows currently being edited
      const pendingDrafts = prev.filter((r) => !r.key.trim() || !r.value.trim());
      if (pendingDrafts.length === 0) return mapped.customRows;
      const merged = [...mapped.customRows];
      for (const p of pendingDrafts) {
        if (!merged.some((m) => m.key === p.key && m.value === p.value)) {
          merged.push(p);
        }
      }
      return merged;
    });
  }, [mapped.customRows]);

  const groupedFields = useMemo(() => {
    const groups = new Map<CategorySpecField['group'], CategorySpecField[]>();
    for (const g of GROUP_ORDER) groups.set(g, []);
    for (const f of schema) {
      groups.get(f.group)?.push(f);
    }
    return Array.from(groups.entries()).filter(([, fields]) => fields.length > 0);
  }, [schema]);

  const handleStructuredChange = (key: string, val: string) => {
    const nextStructured = { ...mapped.structuredValues, [key]: val };
    onChange(mergeSchemaToSpecifications(nextStructured, draftCustomRows));
  };

  const handleCustomChange = (index: number, field: 'key' | 'value', val: string) => {
    const nextCustom = draftCustomRows.map((row, idx) =>
      idx === index ? { ...row, [field]: val } : row
    );
    setDraftCustomRows(nextCustom);
    onChange(mergeSchemaToSpecifications(mapped.structuredValues, nextCustom));
  };

  const handleAddCustomRow = () => {
    setDraftCustomRows((prev) => [...prev, { key: '', value: '' }]);
  };

  const handleDeleteCustomRow = (index: number) => {
    const nextCustom = draftCustomRows.filter((_, idx) => idx !== index);
    setDraftCustomRows(nextCustom);
    onChange(mergeSchemaToSpecifications(mapped.structuredValues, nextCustom));
  };

  const handleFillRecommendedDefaults = () => {
    const nextStructured = { ...mapped.structuredValues };
    for (const field of schema) {
      if (!nextStructured[field.key]?.trim() && field.suggestions?.[0]) {
        nextStructured[field.key] = field.suggestions[0];
      }
    }
    onChange(mergeSchemaToSpecifications(nextStructured, draftCustomRows));
  };

  const filledCount = schema.filter((f) => Boolean(mapped.structuredValues[f.key]?.trim())).length;

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <div className="p-4 rounded-[10px] bg-white border border-[#E9E9E9] flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="px-2 py-0.5 rounded-[5px] bg-[#FFF1F2] text-[#B5122A] border border-[#B5122A]/20 text-[10px] font-extrabold uppercase tracking-wider">
              {normCat} Spec Sheet
            </span>
            <span className="text-xs font-bold text-[#666666] tabular-nums">
              {filledCount}/{schema.length} standard fields filled
            </span>
          </div>
          <p className="text-[11px] text-[#666666] mt-1">
            Structured electronics specifications power both the product detail table and customer storefront filters (Camera MP, Battery mAh, RAM, Storage, Display).
          </p>
        </div>

        <button
          type="button"
          onClick={handleFillRecommendedDefaults}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] bg-[#F7F7F7] hover:bg-[#FFF1F2] text-[#252525] hover:text-[#B5122A] border border-[#E9E9E9] hover:border-[#B5122A]/30 text-xs font-bold transition-colors cursor-pointer"
        >
          <Sparkles className="w-3.5 h-3.5 text-[#B5122A]" />
          <span>Auto-Fill Missing Defaults</span>
        </button>
      </div>

      {/* Grouped Category-Specific Fields */}
      <div className="space-y-4">
        {groupedFields.map(([groupName, fields]) => (
          <div
            key={groupName}
            className="p-4 rounded-[10px] bg-white border border-[#E9E9E9] space-y-3.5"
          >
            <h4 className="text-[11px] font-extrabold uppercase tracking-[0.1em] text-[#B5122A] border-b border-[#F1F1F1] pb-2">
              {groupName}
            </h4>

            <div className={`grid grid-cols-1 ${compact ? '' : 'md:grid-cols-2'} gap-4`}>
              {fields.map((field) => {
                const value = mapped.structuredValues[field.key] || '';
                return (
                  <div key={field.key} className="space-y-1.5">
                    <label className="block text-xs font-bold text-[#252525]">
                      {field.label}
                    </label>
                    <input
                      type="text"
                      value={value}
                      onChange={(e) => handleStructuredChange(field.key, e.target.value)}
                      placeholder={field.placeholder}
                      className="w-full bg-[#FAFAFA] hover:border-[#D0D0D0] border border-[#E9E9E9] focus:bg-white focus:border-[#B5122A] focus:ring-1 focus:ring-[#B5122A]/25 rounded-[8px] px-3 py-2 text-xs text-[#252525] placeholder:text-[#858585] transition-all focus:outline-none"
                    />
                    {field.hint && (
                      <p className="text-[10px] text-[#666666]">{field.hint}</p>
                    )}
                    {field.suggestions && field.suggestions.length > 0 && (
                      <div className="flex flex-wrap gap-1 pt-0.5">
                        {field.suggestions.map((sug) => (
                          <button
                            key={sug}
                            type="button"
                            onClick={() => handleStructuredChange(field.key, sug)}
                            className={`px-2 py-0.5 rounded-[5px] text-[10px] font-semibold border transition-colors cursor-pointer ${
                              value === sug
                                ? 'bg-[#FFF1F2] text-[#B5122A] border-[#B5122A]/30'
                                : 'bg-[#F7F7F7] text-[#666666] border-[#E9E9E9] hover:text-[#B5122A] hover:border-[#B5122A]/30'
                            }`}
                          >
                            {sug}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      {/* Additional / Custom Specification Rows */}
      <div className="p-4 rounded-[10px] bg-white border border-[#E9E9E9] space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h4 className="text-xs font-extrabold uppercase tracking-wider text-[#252525]">
              Additional Custom Specifications
            </h4>
            <p className="text-[11px] text-[#666666]">
              Optional extra hardware details (e.g. Box Contents, Warranty, SAR Value, Weight)
            </p>
          </div>
          <button
            type="button"
            onClick={handleAddCustomRow}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] bg-[#F7F7F7] hover:bg-[#FFF1F2] text-xs font-bold text-[#252525] hover:text-[#B5122A] border border-[#E9E9E9] cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Custom Row</span>
          </button>
        </div>

        {draftCustomRows.length === 0 ? (
          <p className="text-[11px] text-[#858585] italic">
            No additional custom rows. Use &ldquo;Add Custom Row&rdquo; if you want extra specs beyond the standard schema.
          </p>
        ) : (
          <div className="space-y-2">
            {draftCustomRows.map((row, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <input
                  type="text"
                  value={row.key}
                  onChange={(e) => handleCustomChange(idx, 'key', e.target.value)}
                  placeholder="Spec Name (e.g. In The Box)"
                  className="w-1/3 bg-[#FAFAFA] border border-[#E9E9E9] focus:bg-white focus:border-[#B5122A] rounded-[8px] px-3 py-2 text-xs text-[#252525] focus:outline-none"
                />
                <input
                  type="text"
                  value={row.value}
                  onChange={(e) => handleCustomChange(idx, 'value', e.target.value)}
                  placeholder="Value"
                  className="flex-1 bg-[#FAFAFA] border border-[#E9E9E9] focus:bg-white focus:border-[#B5122A] rounded-[8px] px-3 py-2 text-xs text-[#252525] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => handleDeleteCustomRow(idx)}
                  className="p-2 text-[#858585] hover:text-[#C62828] cursor-pointer"
                  aria-label="Remove spec row"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
