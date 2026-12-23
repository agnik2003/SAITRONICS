import React, { useEffect, useState } from 'react';
import { Send, CheckCircle2, ShieldCheck } from 'lucide-react';
import toast from 'react-hot-toast';
import { ApiClientError } from '@/lib/api';
import {
  InquiryType,
  SubmitInquiryResponse,
  submitCustomerInquiry,
} from '@/store/inquiryStore';
import { useAuthStore } from '@/store/authStore';
import { normalizeIndianPhone } from '@/utils/phone';
import { ButtonSpinner } from '@/components/ui/Loading';

export interface InquiryProductPrefill {
  id?: string;
  slug?: string;
  name: string;
  price?: number;
}

interface InquiryFormProps {
  defaultType?: InquiryType;
  product?: InquiryProductPrefill;
  sourcePage: string;
  submitLabel?: string;
  onSuccess?: (result: SubmitInquiryResponse) => void;
}

const TYPE_OPTIONS: Array<{ value: InquiryType; label: string }> = [
  { value: 'general_message', label: 'General Message' },
  { value: 'product_inquiry', label: 'Product Inquiry' },
  { value: 'demo_request', label: 'Request Demonstration' },
  { value: 'stock_reservation', label: 'Stock Reservation' },
];

export default function InquiryForm({
  defaultType = 'demo_request',
  product,
  sourcePage,
  submitLabel = 'Submit Showroom Inquiry',
  onSuccess,
}: InquiryFormProps) {
  const authUser = useAuthStore((state) => state.user);

  const [type, setType] = useState<InquiryType>(defaultType);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [message, setMessage] = useState('');
  const [preferredDemoDate, setPreferredDemoDate] = useState('');
  const [preferredDemoTime, setPreferredDemoTime] = useState('');
  const [reservationQuantity, setReservationQuantity] = useState('1');
  const [website, setWebsite] = useState(''); // Honeypot

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submittedResult, setSubmittedResult] = useState<SubmitInquiryResponse | null>(null);

  useEffect(() => {
    setType(defaultType);
  }, [defaultType]);

  useEffect(() => {
    if (!authUser) return;
    setName((prev) => prev || authUser.name || '');
    setEmail((prev) => prev || authUser.email || '');
    setPhone((prev) => prev || normalizeIndianPhone(authUser.phone).digits10 || '');
  }, [authUser]);

  const validate = (): boolean => {
    const errors: Record<string, string> = {};
    if (name.trim().length < 2) {
      errors.name = 'Please enter your full name (at least 2 characters).';
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      errors.email = 'Please enter a valid email address.';
    }
    const phoneCheck = normalizeIndianPhone(phone);
    if (!phoneCheck.valid) {
      errors.phone = 'Enter a valid 10-digit Indian mobile number starting with 6–9.';
    }
    if (message.trim().length < 10) {
      errors.message = 'Please enter a message of at least 10 characters.';
    }
    if (type === 'stock_reservation') {
      const qty = Number(reservationQuantity);
      if (!Number.isInteger(qty) || qty < 1 || qty > 100) {
        errors.reservationQuantity = 'Enter a quantity between 1 and 100.';
      }
    }
    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setSubmitError(null);

    if (!validate()) {
      toast.error('Please check the highlighted fields');
      return;
    }

    const phoneParsed = normalizeIndianPhone(phone);
    setIsSubmitting(true);
    try {
      const res = await submitCustomerInquiry({
        type,
        name: name.trim(),
        email: email.trim().toLowerCase(),
        phone: phoneParsed.digits10 || phone.trim(),
        message: message.trim(),
        productId: product?.id,
        productSlug: product?.slug,
        preferredDemoDate: type === 'demo_request' && preferredDemoDate ? preferredDemoDate : undefined,
        preferredDemoTime: type === 'demo_request' && preferredDemoTime ? preferredDemoTime : undefined,
        reservationQuantity:
          type === 'stock_reservation' ? Number(reservationQuantity) : undefined,
        sourcePage,
        website,
      });

      setSubmittedResult(res);
      toast.success(`Inquiry received! Ref: ${res.referenceNumber}`);
      onSuccess?.(res);
    } catch (err) {
      const msg =
        err instanceof ApiClientError
          ? err.code === 'RATE_LIMIT_EXCEEDED'
            ? 'Too many inquiry attempts. Please wait a few minutes and try again.'
            : err.code === 'DUPLICATE_INQUIRY'
            ? err.message
            : err.message
          : 'Unable to submit your inquiry right now. Please try again.';
      setSubmitError(msg);
      toast.error(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleReset = () => {
    setSubmittedResult(null);
    setMessage('');
    setPreferredDemoDate('');
    setPreferredDemoTime('');
    setReservationQuantity('1');
    setFieldErrors({});
    setSubmitError(null);
  };

  if (submittedResult) {
    return (
      <div className="p-6 bg-white border border-[#198754]/30 rounded-[8px] text-center space-y-3">
        <CheckCircle2 className="w-10 h-10 text-[#198754] mx-auto" />
        <h3 className="font-heading font-bold text-base text-[#252525]">Inquiry Received</h3>
        <div className="inline-block px-3 py-1.5 rounded-[6px] bg-[#FFF1F2] border border-[#B5122A]/25 text-[#B5122A] font-mono text-sm font-bold">
          Ref: {submittedResult.referenceNumber}
        </div>
        <p className="text-xs text-[#666666] font-sans leading-relaxed">
          Thank you, <span className="text-[#252525] font-semibold">{name}</span>. Our showroom team has recorded your request and will contact you at{' '}
          <span className="text-[#252525] font-semibold">{phone}</span> or{' '}
          <span className="text-[#252525] font-semibold">{email}</span> shortly.
        </p>
        <button
          type="button"
          onClick={handleReset}
          className="text-xs text-[#B5122A] hover:underline font-bold pt-2 block mx-auto cursor-pointer"
        >
          Send Another Inquiry
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4" noValidate>
      {/* Hidden Honeypot Field for Bot Protection */}
      <div className="hidden" aria-hidden="true">
        <label htmlFor={`inquiry-website-${sourcePage}`}>Website</label>
        <input
          id={`inquiry-website-${sourcePage}`}
          type="text"
          tabIndex={-1}
          autoComplete="off"
          value={website}
          onChange={(e) => setWebsite(e.target.value)}
        />
      </div>

      {product && (
        <div className="p-3 bg-white border border-[#E9E9E9] rounded-[6px] flex items-center justify-between gap-3 text-xs">
          <div className="min-w-0">
            <span className="text-[10px] uppercase font-bold tracking-wider text-[#B5122A] block">
              Selected Product
            </span>
            <span className="font-bold text-[#252525] block truncate">{product.name}</span>
          </div>
          {typeof product.price === 'number' && (
            <span className="font-bold text-[#252525] tabular-nums shrink-0">
              ₹{product.price.toLocaleString('en-IN')}
            </span>
          )}
        </div>
      )}

      <div>
        <label className="text-[11px] font-bold uppercase tracking-wider text-[#666666] block mb-1">
          Inquiry Type *
        </label>
        <select
          value={type}
          onChange={(e) => {
            setType(e.target.value as InquiryType);
            setFieldErrors((prev) => ({ ...prev, reservationQuantity: '' }));
          }}
          className="w-full px-3.5 py-2.5 bg-white border border-[#E9E9E9] rounded-[6px] text-xs text-[#252525] focus:outline-none focus:border-[#B5122A]"
        >
          {TYPE_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label className="text-[11px] font-bold uppercase tracking-wider text-[#666666] block mb-1">
          Full Name *
        </label>
        <input
          type="text"
          required
          placeholder="e.g. Rahul Sen"
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            if (fieldErrors.name) setFieldErrors((p) => ({ ...p, name: '' }));
          }}
          className={`w-full px-3.5 py-2.5 bg-white border rounded-[6px] text-xs text-[#252525] placeholder-[#858585] focus:outline-none ${
            fieldErrors.name ? 'border-[#C62828]' : 'border-[#E9E9E9] focus:border-[#B5122A]'
          }`}
        />
        {fieldErrors.name && (
          <p className="text-[11px] text-[#C62828] mt-1">{fieldErrors.name}</p>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="text-[11px] font-bold uppercase tracking-wider text-[#666666] block mb-1">
            Email Address *
          </label>
          <input
            type="email"
            required
            placeholder="you@example.com"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              if (fieldErrors.email) setFieldErrors((p) => ({ ...p, email: '' }));
            }}
            className={`w-full px-3.5 py-2.5 bg-white border rounded-[6px] text-xs text-[#252525] placeholder-[#858585] focus:outline-none ${
              fieldErrors.email ? 'border-[#C62828]' : 'border-[#E9E9E9] focus:border-[#B5122A]'
            }`}
          />
          {fieldErrors.email && (
            <p className="text-[11px] text-[#C62828] mt-1">{fieldErrors.email}</p>
          )}
        </div>

        <div>
          <label className="text-[11px] font-bold uppercase tracking-wider text-[#666666] block mb-1">
            Indian Mobile (+91) *
          </label>
          <input
            type="tel"
            required
            placeholder="9831250575"
            value={phone}
            onChange={(e) => {
              setPhone(e.target.value);
              if (fieldErrors.phone) setFieldErrors((p) => ({ ...p, phone: '' }));
            }}
            className={`w-full px-3.5 py-2.5 bg-white border rounded-[6px] text-xs text-[#252525] placeholder-[#858585] focus:outline-none tabular-nums ${
              fieldErrors.phone ? 'border-[#C62828]' : 'border-[#E9E9E9] focus:border-[#B5122A]'
            }`}
          />
          {fieldErrors.phone && (
            <p className="text-[11px] text-[#C62828] mt-1">{fieldErrors.phone}</p>
          )}
        </div>
      </div>

      {type === 'demo_request' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="text-[11px] font-bold uppercase tracking-wider text-[#666666] block mb-1">
              Preferred Demo Date
            </label>
            <input
              type="date"
              value={preferredDemoDate}
              onChange={(e) => setPreferredDemoDate(e.target.value)}
              className="w-full px-3.5 py-2.5 bg-white border border-[#E9E9E9] rounded-[6px] text-xs text-[#252525] focus:outline-none focus:border-[#B5122A]"
            />
          </div>
          <div>
            <label className="text-[11px] font-bold uppercase tracking-wider text-[#666666] block mb-1">
              Preferred Time
            </label>
            <input
              type="text"
              placeholder="e.g. 4:00 PM"
              value={preferredDemoTime}
              onChange={(e) => setPreferredDemoTime(e.target.value)}
              className="w-full px-3.5 py-2.5 bg-white border border-[#E9E9E9] rounded-[6px] text-xs text-[#252525] placeholder-[#858585] focus:outline-none focus:border-[#B5122A]"
            />
          </div>
        </div>
      )}

      {type === 'stock_reservation' && (
        <div>
          <label className="text-[11px] font-bold uppercase tracking-wider text-[#666666] block mb-1">
            Reservation Quantity *
          </label>
          <input
            type="number"
            min={1}
            max={100}
            value={reservationQuantity}
            onChange={(e) => {
              setReservationQuantity(e.target.value);
              if (fieldErrors.reservationQuantity) {
                setFieldErrors((p) => ({ ...p, reservationQuantity: '' }));
              }
            }}
            className={`w-full px-3.5 py-2.5 bg-white border rounded-[6px] text-xs text-[#252525] tabular-nums focus:outline-none ${
              fieldErrors.reservationQuantity
                ? 'border-[#C62828]'
                : 'border-[#E9E9E9] focus:border-[#B5122A]'
            }`}
          />
          {fieldErrors.reservationQuantity && (
            <p className="text-[11px] text-[#C62828] mt-1">{fieldErrors.reservationQuantity}</p>
          )}
        </div>
      )}

      <div>
        <label className="text-[11px] font-bold uppercase tracking-wider text-[#666666] block mb-1">
          Message / Special Request *
        </label>
        <textarea
          rows={3}
          required
          placeholder="Specify color variant, storage, question, or preferred showroom visit details..."
          value={message}
          onChange={(e) => {
            setMessage(e.target.value);
            if (fieldErrors.message) setFieldErrors((p) => ({ ...p, message: '' }));
          }}
          className={`w-full px-3.5 py-2.5 bg-white border rounded-[6px] text-xs text-[#252525] placeholder-[#858585] focus:outline-none ${
            fieldErrors.message ? 'border-[#C62828]' : 'border-[#E9E9E9] focus:border-[#B5122A]'
          }`}
        />
        {fieldErrors.message && (
          <p className="text-[11px] text-[#C62828] mt-1">{fieldErrors.message}</p>
        )}
      </div>

      {submitError && (
        <div
          role="alert"
          className="p-3 rounded-[6px] bg-[#FDECEC] border border-[#C62828]/25 text-[#C62828] text-xs font-medium"
        >
          {submitError}
        </div>
      )}

      <button
        type="submit"
        disabled={isSubmitting}
        className="w-full btn-primary py-3.5 text-xs font-semibold uppercase tracking-wider flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
      >
        {isSubmitting ? (
          <>
            <ButtonSpinner className="w-3.5 h-3.5" /> Submitting Inquiry...
          </>
        ) : (
          <>
            <Send className="w-3.5 h-3.5" /> {submitLabel}
          </>
        )}
      </button>

      <div className="pt-2 border-t border-[#E9E9E9] text-[11px] text-[#666666] flex items-center gap-2">
        <ShieldCheck className="w-4 h-4 text-[#B5122A] flex-shrink-0" />
        <span>Authorized retail warranty &amp; factory sealed inventory guaranteed.</span>
      </div>
    </form>
  );
}
