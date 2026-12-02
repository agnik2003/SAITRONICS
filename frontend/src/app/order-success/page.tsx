'use client';

import { useEffect, useState, Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { CheckCircle2, Package, ArrowRight } from 'lucide-react';
import { Order } from '@/types';

function OrderSuccessContent() {
  const searchParams = useSearchParams();
  const orderId = searchParams.get('id') || 'ST-829410';
  const [order, setOrder] = useState<Order | null>(null);

  useEffect(() => {
    try {
      const stored = sessionStorage.getItem('latest-order');
      if (stored) setOrder(JSON.parse(stored));
    } catch {
      // storage unavailable
    }
  }, []);

  return (
    <div className="max-w-xl w-full bg-white border border-[#E9E9E9] rounded-[10px] p-8 sm:p-12 text-center shadow-[0_8px_24px_rgba(0,0,0,0.05)]">
      <div className="w-16 h-16 bg-[#E8F5EC] border border-[#198754]/20 rounded-[10px] flex items-center justify-center mx-auto mb-6 text-[#198754]">
        <CheckCircle2 className="w-8 h-8" />
      </div>

      <span className="text-xs font-bold uppercase tracking-wider text-[#B5122A]">
        Order Confirmed & Logged
      </span>

      <h1 className="font-heading text-2xl sm:text-3xl font-extrabold text-[#252525] mt-2 mb-3">
        Thank You For Shopping at Saitronics
      </h1>

      <p className="text-xs sm:text-sm text-[#666666] leading-relaxed max-w-md mx-auto font-sans">
        Your order <span className="font-mono text-[#252525] font-bold">{orderId}</span> has been received and routed to our Uttarpara showroom fulfillment team.
      </p>

      {/* Details Box */}
      <div className="mt-8 p-5 rounded-[8px] bg-[#F7F7F7] border border-[#E9E9E9] text-left space-y-2.5 text-xs">
        <div className="flex justify-between text-[#666666]">
          <span className="uppercase tracking-wider text-[10px] font-semibold">Order Reference</span>
          <span className="font-mono font-bold text-[#252525]">{orderId}</span>
        </div>
        {order && (
          <>
            <div className="flex justify-between text-[#666666]">
              <span className="uppercase tracking-wider text-[10px] font-semibold">Customer Name</span>
              <span className="font-semibold text-[#252525]">{order.customerName}</span>
            </div>
            <div className="flex justify-between text-[#666666]">
              <span className="uppercase tracking-wider text-[10px] font-semibold">Total Amount</span>
              <span className="font-heading font-bold text-[#B5122A] tabular-nums">₹{order.grandTotal?.toLocaleString('en-IN')}</span>
            </div>
          </>
        )}
        <div className="flex justify-between text-[#666666] pt-2 border-t border-[#E9E9E9]">
          <span className="uppercase tracking-wider text-[10px] font-semibold">Showroom Pickup / Inquiries</span>
          <a href="tel:09831250575" className="text-[#252525] hover:text-[#B5122A] hover:underline font-bold tabular-nums">09831250575</a>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row gap-3 mt-8">
        <Link
          href="/my-orders"
          className="flex-1 btn-primary py-3.5 text-xs font-semibold flex items-center justify-center gap-2"
        >
          <Package className="w-4 h-4" /> View My Orders
        </Link>
        <Link
          href="/products"
          className="flex-1 btn-secondary py-3.5 text-xs font-semibold flex items-center justify-center gap-2"
        >
          Continue Shopping <ArrowRight className="w-4 h-4" />
        </Link>
      </div>
    </div>
  );
}

export default function OrderSuccessPage() {
  return (
    <div className="bg-[#F7F7F7] text-[#252525] min-h-[80vh] flex items-center justify-center py-16 px-4">
      <Suspense fallback={<div className="text-[#666666] text-xs">Loading order confirmation...</div>}>
        <OrderSuccessContent />
      </Suspense>
    </div>
  );
}
