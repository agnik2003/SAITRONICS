import { X } from 'lucide-react';
import InquiryForm, { InquiryProductPrefill } from './InquiryForm';
import { InquiryType, INQUIRY_TYPE_LABELS } from '@/store/inquiryStore';

interface ProductInquiryModalProps {
  isOpen: boolean;
  defaultType: InquiryType;
  product: InquiryProductPrefill;
  onClose: () => void;
}

export default function ProductInquiryModal({
  isOpen,
  defaultType,
  product,
  onClose,
}: ProductInquiryModalProps) {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-[#252525]/50 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`${INQUIRY_TYPE_LABELS[defaultType]} for ${product.name}`}
    >
      <div className="w-full max-w-lg bg-[#F7F7F7] border border-[#E9E9E9] rounded-[12px] shadow-[0_12px_36px_rgba(0,0,0,0.14)] overflow-hidden max-h-[90vh] flex flex-col">
        <div className="px-5 py-4 bg-white border-b border-[#E9E9E9] flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#B5122A] block">
              {INQUIRY_TYPE_LABELS[defaultType]}
            </span>
            <h2 className="font-heading text-base font-bold text-[#252525] truncate">
              {product.name}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close inquiry modal"
            className="p-2 rounded-[6px] text-[#666666] hover:text-[#252525] hover:bg-[#F7F7F7] transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 sm:p-6 overflow-y-auto">
          <InquiryForm
            defaultType={defaultType}
            product={product}
            sourcePage={`/products/${product.slug || ''}`}
            submitLabel={`Send ${INQUIRY_TYPE_LABELS[defaultType]}`}
          />
        </div>
      </div>
    </div>
  );
}
