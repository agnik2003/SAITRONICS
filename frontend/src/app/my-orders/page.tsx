'use client';

import Link from 'next/link';
import Image from 'next/image';
import { Package, ArrowLeft, Phone, Truck, AlertTriangle } from 'lucide-react';
import { useOrderStore } from '@/store/orderStore';
import { useStoreSettingsStore } from '@/store/storeSettingsStore';
import { CartItem } from '@/types';

export default function MyOrdersPage() {
  const orders = useOrderStore((state) => state.orders);
  const settings = useStoreSettingsStore((state) => state.settings);

  return (
    <div className="bg-[#FFFFFF] text-[#252525] min-h-screen py-10 px-4">
      <div className="container-custom max-w-4xl">

        {/* Header */}
        <div className="flex items-center gap-3 mb-8 pb-4 border-b border-[#E9E9E9]">
          <Link href="/account" className="p-2 bg-[#F7F7F7] border border-[#E9E9E9] rounded-[6px] text-[#252525] hover:text-[#B5122A] transition-colors">
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div>
            <h1 className="font-heading text-2xl sm:text-3xl font-extrabold text-[#252525]">
              My Orders & History
            </h1>
            <p className="text-xs text-[#666666] mt-0.5 font-sans">
              Real-time synchronization with {settings.storeName} showroom dispatch terminal
            </p>
          </div>
        </div>

        {orders.length === 0 ? (
          <div className="bg-[#F7F7F7] border border-[#E9E9E9] rounded-[10px] p-12 text-center">
            <Package className="w-12 h-12 text-[#B5122A] mx-auto mb-4 opacity-70" />
            <h2 className="font-heading text-lg font-bold text-[#252525] mb-2">No Past Orders Found</h2>
            <p className="text-xs text-[#666666] mb-6 font-sans">You haven&apos;t placed any orders yet.</p>
            <Link href="/products" className="btn-primary text-xs font-semibold px-6 py-3 uppercase tracking-wider inline-block">
              Browse Collection
            </Link>
          </div>
        ) : (
          <div className="space-y-6">
            {orders.map(order => {
              const statusStep =
                order.status === 'placed' ? 1 :
                order.status === 'processing' ? 2 :
                order.status === 'shipped' ? 3 :
                order.status === 'delivered' ? 4 : 0;

              return (
                <div key={order.id} className="bg-white border border-[#E9E9E9] rounded-[10px] p-6 sm:p-7 space-y-6 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">

                  {/* Header row */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#EEEEEE]">
                    <div>
                      <div className="flex items-center gap-3">
                        <span className="font-mono text-sm font-bold text-[#252525] bg-[#F7F7F7] px-2.5 py-1 rounded-[6px] border border-[#E9E9E9]">
                          {order.id}
                        </span>
                        <span className={`px-2.5 py-0.5 rounded-[5px] text-[10px] font-bold uppercase tracking-wider border ${
                          order.status === 'shipped' ? 'bg-[#EAF3FA] text-[#2874A6] border-[#2874A6]/20' :
                          order.status === 'delivered' ? 'bg-[#E8F5EC] text-[#198754] border-[#198754]/20' :
                          order.status === 'cancelled' ? 'bg-[#FDECEC] text-[#C62828] border-[#C62828]/20' :
                          'bg-[#FFF6E5] text-[#B7791F] border-[#B7791F]/20'
                        }`}>
                          {order.status}
                        </span>
                      </div>
                      <p className="text-xs text-[#666666] mt-1.5 font-sans">
                        Placed on {order.date} • Paid via {order.paymentMethod?.toUpperCase()}
                        {order.couponCode && <span className="text-[#198754] ml-2 font-mono font-semibold">({order.couponCode} applied)</span>}
                      </p>
                    </div>

                    <div className="text-left sm:text-right">
                      <span className="text-[10px] text-[#666666] uppercase tracking-wider font-semibold block">Total Amount</span>
                      <span className="font-heading text-xl font-extrabold text-[#B5122A] tabular-nums">
                        ₹{order.grandTotal?.toLocaleString('en-IN')}
                      </span>
                    </div>
                  </div>

                  {/* Tracking Number Callout */}
                  {order.trackingNumber && (
                    <div className="p-3 bg-[#EAF3FA] border border-[#2874A6]/20 rounded-[6px] flex items-center justify-between text-xs text-[#2874A6]">
                      <span className="flex items-center gap-2">
                        <Truck className="w-4 h-4" />
                        Courier Consignment: <strong className="font-mono text-[#252525]">{order.trackingNumber}</strong>
                      </span>
                      <span className="text-[10px] uppercase tracking-wider font-bold">Trackable</span>
                    </div>
                  )}

                  {/* Items */}
                  <div className="space-y-3">
                    {order.items?.map((item: CartItem, i: number) => (
                      <div key={i} className="flex items-center gap-4 bg-[#F7F7F7] p-3 rounded-[8px] border border-[#EEEEEE]">
                        <div className="relative w-16 h-16 rounded-[6px] overflow-hidden bg-white border border-[#E9E9E9] flex-shrink-0 p-1">
                          <Image
                            src={item.product?.images?.[0]?.url || '/products/apple/iphone-15-pro-max/front.webp'}
                            alt={item.product?.name || 'Product'}
                            fill
                            className="object-contain"
                            unoptimized
                          />
                        </div>
                        <div className="flex-1 min-w-0">
                          <h4 className="font-heading font-bold text-sm text-[#252525] truncate">
                            {item.product?.name}
                          </h4>
                          <p className="text-xs text-[#666666] font-sans">
                            Qty: {item.quantity}
                            {item.selectedStorage ? ` • ${item.selectedStorage}` : ''}
                            {item.selectedColor ? ` • ${item.selectedColor}` : ''}
                          </p>
                        </div>
                        <span className="font-heading font-bold text-sm text-[#252525] tabular-nums">
                          ₹{(item.product?.price * item.quantity).toLocaleString('en-IN')}
                        </span>
                      </div>
                    ))}
                  </div>

                  {/* Progress Bar */}
                  {order.status !== 'cancelled' ? (
                    <div className="pt-2">
                      <div className="grid grid-cols-4 text-center text-[10px] font-semibold uppercase tracking-wider mb-2">
                        <span className={statusStep >= 1 ? 'text-[#B5122A]' : 'text-[#858585]'}>1. Placed</span>
                        <span className={statusStep >= 2 ? 'text-[#B5122A]' : 'text-[#858585]'}>2. Processing</span>
                        <span className={statusStep >= 3 ? 'text-[#B5122A]' : 'text-[#858585]'}>3. Dispatched</span>
                        <span className={statusStep >= 4 ? 'text-[#198754]' : 'text-[#858585]'}>4. Delivered</span>
                      </div>
                      <div className="w-full h-1.5 bg-[#E9E9E9] rounded-full overflow-hidden">
                        <div
                          className="h-full bg-[#B5122A] transition-all duration-500"
                          style={{ width: `${(statusStep / 4) * 100}%` }}
                        />
                      </div>
                    </div>
                  ) : (
                    <div className="p-3 bg-[#FDECEC] border border-[#C62828]/20 rounded-[6px] text-xs text-[#C62828] flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4" />
                      This order was cancelled and inventory was returned to stock.
                    </div>
                  )}

                  {/* Timeline Log */}
                  {order.timeline && order.timeline.length > 0 && (
                    <div className="pt-3 border-t border-[#EEEEEE]">
                      <p className="text-[10px] uppercase font-bold tracking-wider text-[#666666] mb-2">
                        Fulfillment History:
                      </p>
                      <div className="space-y-2 border-l-2 border-[#E9E9E9] ml-2 pl-3">
                        {order.timeline.map(event => (
                          <div key={event.id} className="text-xs">
                            <span className="text-[#252525] font-semibold">{event.title}</span>
                            <span className="text-[#858585] text-[10px] font-mono ml-2">({event.date} • {event.time})</span>
                            <p className="text-[#666666] text-[11px] mt-0.5">{event.description}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Footer Help */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-4 border-t border-[#EEEEEE] text-xs text-[#666666]">
                    <span className="truncate max-w-md">Delivery to: {order.shippingAddress || 'Uttarpara Showroom'}</span>
                    <a href={`tel:${settings.phone}`} className="text-[#B5122A] font-bold hover:underline flex items-center gap-1 text-xs flex-shrink-0">
                      <Phone className="w-3.5 h-3.5" /> Call Store Support ({settings.phone})
                    </a>
                  </div>

                </div>
              );
            })}
          </div>
        )}

      </div>
    </div>
  );
}
