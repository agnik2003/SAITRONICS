import React, { useState, useMemo } from 'react';
import {
  Star,
  CheckCircle2,
  EyeOff,
  Trash2,
  Plus,
  Search,
  ShieldCheck,
  MessageSquare,
  X
} from 'lucide-react';
import { useReviewStore } from '@/store/reviewStore';
import { useProductStore } from '@/store/productStore';
import { useAdminSessionStore } from '@/store/adminSessionStore';
import toast from 'react-hot-toast';

export default function ReviewsTab() {
  const { reviews, setReviewStatus, deleteReview, createAdminReview } = useReviewStore();
  const { products } = useProductStore();
  const staffUser = useAdminSessionStore((state) => state.user);
  const canModerate = staffUser?.role === 'owner' || staffUser?.role === 'manager';

  const [statusFilter, setStatusFilter] = useState<'all' | 'approved' | 'pending' | 'hidden'>('all');
  const [ratingFilter, setRatingFilter] = useState<number | 'all'>('all');
  const [search, setSearch] = useState('');

  // Manual Review Modal State
  const [modalOpen, setModalOpen] = useState(false);
  const [productId, setProductId] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [rating, setRating] = useState(5);
  const [title, setTitle] = useState('');
  const [comment, setComment] = useState('');
  const [verifiedPurchase, setVerifiedPurchase] = useState(true);

  const stats = useMemo(() => {
    const total = reviews.length;
    const approved = reviews.filter((r) => r.status === 'approved').length;
    const pending = reviews.filter((r) => r.status === 'pending').length;
    const hidden = reviews.filter((r) => r.status === 'hidden').length;
    const avgRating = total
      ? (reviews.reduce((sum, r) => sum + r.rating, 0) / total).toFixed(1)
      : '0.0';
    return { total, approved, pending, hidden, avgRating };
  }, [reviews]);

  const filteredReviews = useMemo(() => {
    const q = search.trim().toLowerCase();
    return reviews.filter((r) => {
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      if (ratingFilter !== 'all' && r.rating !== ratingFilter) return false;
      if (!q) return true;
      return (
        r.customerName.toLowerCase().includes(q) ||
        r.productName.toLowerCase().includes(q) ||
        r.title.toLowerCase().includes(q) ||
        r.comment.toLowerCase().includes(q)
      );
    });
  }, [reviews, statusFilter, ratingFilter, search]);

  const handleOpenAddModal = () => {
    setProductId(products[0]?.id || '');
    setCustomerName('');
    setRating(5);
    setTitle('');
    setComment('');
    setVerifiedPurchase(true);
    setModalOpen(true);
  };

  const handleCreateReview = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetProduct = products.find((p) => p.id === productId);
    if (!targetProduct) {
      toast.error('Please select a valid product');
      return;
    }
    if (!customerName.trim() || !title.trim() || !comment.trim()) {
      toast.error('Customer name, headline, and review text are required');
      return;
    }

    try {
      await createAdminReview({
        productId: targetProduct.id,
        customerName: customerName.trim(),
        rating,
        title: title.trim(),
        comment: comment.trim(),
        verifiedPurchase,
      });
      toast.success('Showroom review published');
      setModalOpen(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to publish review');
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-display font-bold text-[#252525] flex items-center gap-2.5">
            <MessageSquare className="w-6 h-6 text-[#B5122A]" />
            Reviews &amp; Moderation
          </h1>
          <p className="text-xs text-[#666666] mt-0.5">
            Moderate verified buyer ratings or add in-store showroom feedback.
          </p>
        </div>

        {canModerate && (
          <button
            onClick={handleOpenAddModal}
            className="px-4 py-2.5 bg-[#B5122A] hover:bg-[#8F1024] text-white font-semibold rounded-[8px] text-xs flex items-center gap-2 shadow-sm transition-colors self-start sm:self-auto"
          >
            <Plus className="w-4 h-4" />
            Add Showroom Review
          </button>
        )}
      </div>

      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 rounded-[10px] bg-white border border-[#E9E9E9]">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#666666]">Total Reviews</p>
          <p className="text-2xl font-display font-bold text-[#252525] mt-1">{stats.total}</p>
        </div>
        <div className="p-4 rounded-[10px] bg-white border border-[#E9E9E9]">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#666666]">Approved Live</p>
          <p className="text-2xl font-display font-bold text-[#198754] mt-1">{stats.approved}</p>
        </div>
        <div className="p-4 rounded-[10px] bg-white border border-[#E9E9E9]">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#666666]">Pending Moderation</p>
          <p className="text-2xl font-display font-bold text-[#B7791F] mt-1">{stats.pending}</p>
        </div>
        <div className="p-4 rounded-[10px] bg-white border border-[#E9E9E9]">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#666666]">Average Score</p>
          <div className="flex items-center gap-1.5 mt-1">
            <span className="text-2xl font-display font-bold text-[#252525]">{stats.avgRating}</span>
            <Star className="w-4 h-4 text-amber-500 fill-amber-500" />
          </div>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="p-4 rounded-[10px] bg-white border border-[#E9E9E9] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(['all', 'approved', 'pending', 'hidden'] as const).map((tab) => {
            const count =
              tab === 'all'
                ? stats.total
                : tab === 'approved'
                ? stats.approved
                : tab === 'pending'
                ? stats.pending
                : stats.hidden;
            const active = statusFilter === tab;
            return (
              <button
                key={tab}
                onClick={() => setStatusFilter(tab)}
                className={`px-3 py-1.5 rounded-[6px] text-xs font-semibold capitalize transition-colors border ${
                  active
                    ? 'bg-[#B5122A] text-white border-[#B5122A]'
                    : 'bg-[#F7F7F7] text-[#666666] border-[#E9E9E9] hover:text-[#252525] hover:bg-[#F1F1F1]'
                }`}
              >
                {tab} ({count})
              </button>
            );
          })}
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#858585] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search customer, product or keyword..."
              className="w-full sm:w-64 pl-8 pr-3 py-2 bg-[#F7F7F7] border border-[#E9E9E9] rounded-[8px] text-xs text-[#252525] placeholder:text-[#858585] focus:outline-none focus:border-[#B5122A] focus:bg-white transition-colors"
            />
          </div>

          <select
            value={ratingFilter}
            onChange={(e) => setRatingFilter(e.target.value === 'all' ? 'all' : Number(e.target.value))}
            className="px-3 py-2 bg-[#F7F7F7] border border-[#E9E9E9] rounded-[8px] text-xs font-medium text-[#252525] focus:outline-none focus:border-[#B5122A]"
          >
            <option value="all">All Ratings</option>
            <option value={5}>5 Stars</option>
            <option value={4}>4 Stars</option>
            <option value={3}>3 Stars</option>
            <option value={2}>2 Stars</option>
            <option value={1}>1 Star</option>
          </select>
        </div>
      </div>

      {/* Reviews List */}
      <div className="space-y-3">
        {filteredReviews.length === 0 ? (
          <div className="p-12 rounded-[10px] bg-white border border-[#E9E9E9] text-center">
            <MessageSquare className="w-8 h-8 text-[#CCCCCC] mx-auto mb-2" />
            <p className="text-sm font-semibold text-[#252525]">No reviews match the current filters</p>
            <p className="text-xs text-[#666666] mt-1">Adjust your status tab or search terms to view feedback.</p>
          </div>
        ) : (
          filteredReviews.map((review) => {
            const badgeStyle =
              review.status === 'approved'
                ? 'bg-[#E8F5EC] text-[#198754] border-[#198754]/20'
                : review.status === 'pending'
                ? 'bg-[#FFF6E5] text-[#B7791F] border-[#B7791F]/20'
                : 'bg-[#F1F1F1] text-[#666666] border-[#E9E9E9]';

            return (
              <div
                key={review.id}
                className="p-5 rounded-[10px] bg-white border border-[#E9E9E9] hover:border-[#D5D5D5] transition-colors flex flex-col lg:flex-row lg:items-start justify-between gap-4"
              >
                <div className="space-y-2 flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="flex items-center gap-0.5">
                      {[1, 2, 3, 4, 5].map((star) => (
                        <Star
                          key={star}
                          className={`w-3.5 h-3.5 ${
                            star <= review.rating
                              ? 'text-amber-500 fill-amber-500'
                              : 'text-[#E0E0E0]'
                          }`}
                        />
                      ))}
                    </div>
                    <span className={`px-2 py-0.5 rounded-[6px] text-[10px] font-bold uppercase tracking-wider border ${badgeStyle}`}>
                      {review.status}
                    </span>
                    {review.verifiedPurchase && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#198754]">
                        <ShieldCheck className="w-3.5 h-3.5" /> Verified Buyer
                      </span>
                    )}
                    <span className="text-[11px] text-[#858585]">{review.date}</span>
                  </div>

                  <div>
                    <h3 className="text-sm font-bold text-[#252525]">{review.title}</h3>
                    <p className="text-xs text-[#666666] mt-1 leading-relaxed">{review.comment}</p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px] text-[#666666]">
                    <span className="font-semibold text-[#252525]">{review.customerName}</span>
                    <span>•</span>
                    <span className="text-[#B5122A] font-medium">{review.productName}</span>
                  </div>
                </div>

                {/* Moderation Actions */}
                {canModerate && (
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {review.status !== 'approved' && (
                      <button
                        onClick={() => {
                          void setReviewStatus(review.id, 'approved')
                            .then(() => toast.success('Review approved and published'))
                            .catch((err) => toast.error(err instanceof Error ? err.message : 'Approval failed'));
                        }}
                        className="px-3 py-1.5 rounded-[6px] bg-[#E8F5EC] hover:bg-[#D5ECDC] text-[#198754] border border-[#198754]/20 text-xs font-semibold flex items-center gap-1.5 transition-colors"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Approve
                      </button>
                    )}

                    {review.status !== 'hidden' && (
                      <button
                        onClick={() => {
                          void setReviewStatus(review.id, 'hidden')
                            .then(() => toast.success('Review hidden from storefront'))
                            .catch((err) => toast.error(err instanceof Error ? err.message : 'Hide failed'));
                        }}
                        className="px-3 py-1.5 rounded-[6px] bg-[#F7F7F7] hover:bg-[#EFEFEF] text-[#666666] border border-[#E9E9E9] text-xs font-semibold flex items-center gap-1.5 transition-colors"
                      >
                        <EyeOff className="w-3.5 h-3.5" />
                        Hide
                      </button>
                    )}

                    <button
                      onClick={() => {
                        void deleteReview(review.id)
                          .then(() => toast.success('Review deleted'))
                          .catch((err) => toast.error(err instanceof Error ? err.message : 'Delete failed'));
                      }}
                      className="p-2 rounded-[6px] bg-[#FDECEC] hover:bg-[#FADADA] text-[#C62828] border border-[#C62828]/15 transition-colors"
                      title="Delete review"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Manual Review Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-[12px] bg-white border border-[#E9E9E9] shadow-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E9E9E9] bg-[#F7F7F7] flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold text-[#252525]">Add Showroom Customer Review</h2>
                <p className="text-[11px] text-[#666666]">Publishes immediately to the selected product page</p>
              </div>
              <button
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-[6px] text-[#666666] hover:text-[#252525] hover:bg-white transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateReview} className="p-5 space-y-4">
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#666666] mb-1.5">
                  Product
                </label>
                <select
                  value={productId}
                  onChange={(e) => setProductId(e.target.value)}
                  className="w-full px-3 py-2.5 bg-white border border-[#E9E9E9] rounded-[8px] text-sm text-[#252525] focus:outline-none focus:border-[#B5122A]"
                  required
                >
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.brand})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#666666] mb-1.5">
                    Customer Name
                  </label>
                  <input
                    type="text"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="e.g. Anirban Chatterjee"
                    className="w-full px-3 py-2.5 bg-white border border-[#E9E9E9] rounded-[8px] text-sm text-[#252525] placeholder:text-[#858585] focus:outline-none focus:border-[#B5122A]"
                    required
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#666666] mb-1.5">
                    Rating
                  </label>
                  <div className="flex items-center gap-1.5 h-[42px]">
                    {[1, 2, 3, 4, 5].map((num) => (
                      <button
                        key={num}
                        type="button"
                        onClick={() => setRating(num)}
                        className="p-1.5 rounded-[6px] border border-[#E9E9E9] hover:border-[#B5122A]/40 transition-colors"
                      >
                        <Star
                          className={`w-4 h-4 ${
                            num <= rating ? 'text-amber-500 fill-amber-500' : 'text-[#D5D5D5]'
                          }`}
                        />
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#666666] mb-1.5">
                  Review Headline
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Genuine unit & quick setup at Park Street store"
                  className="w-full px-3 py-2.5 bg-white border border-[#E9E9E9] rounded-[8px] text-sm text-[#252525] placeholder:text-[#858585] focus:outline-none focus:border-[#B5122A]"
                  required
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#666666] mb-1.5">
                  Comment
                </label>
                <textarea
                  rows={3}
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder="Detailed experience with product quality, delivery or showroom team..."
                  className="w-full px-3 py-2.5 bg-white border border-[#E9E9E9] rounded-[8px] text-sm text-[#252525] placeholder:text-[#858585] focus:outline-none focus:border-[#B5122A]"
                  required
                />
              </div>

              <label className="flex items-center gap-2 text-xs text-[#252525] cursor-pointer">
                <input
                  type="checkbox"
                  checked={verifiedPurchase}
                  onChange={(e) => setVerifiedPurchase(e.target.checked)}
                  className="w-4 h-4 accent-[#B5122A] rounded"
                />
                Mark as Verified Showroom Purchase
              </label>

              <div className="pt-2 flex justify-end gap-2 border-t border-[#E9E9E9]">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-[8px] border border-[#E9E9E9] text-xs font-semibold text-[#666666] hover:text-[#252525] hover:bg-[#F7F7F7]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-[8px] bg-[#B5122A] hover:bg-[#8F1024] text-white text-xs font-semibold transition-colors"
                >
                  Publish Review
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
