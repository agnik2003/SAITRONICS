import { useCallback, useEffect, useState } from 'react';
import {
  Search,
  Download,
  X,
  Mail,
  Phone,
  MessageCircle,
  Send,
  RefreshCw,
  Trash2,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  AlertCircle,
  CheckCircle2,
  Clock,
  Inbox,
  Loader2,
} from 'lucide-react';
import toast from 'react-hot-toast';
import {
  INQUIRY_TYPE_LABELS,
  InquiryItem,
  InquiryPriority,
  InquiryQueryParams,
  InquiryStatus,
  InquiryType,
  useInquiryStore,
} from '@/store/inquiryStore';
import { useAdminSessionStore } from '@/store/adminSessionStore';
import { TableSkeleton } from '@/components/ui/Loading';
import { normalizeIndianPhone } from '@/utils/phone';

interface InquiriesTabProps {
  searchTerm: string;
  initialInquiryId?: string | null;
  onClearInitialInquiry?: () => void;
}

const STATUS_BADGE_STYLES: Record<InquiryStatus, string> = {
  new: 'bg-[#FFF1F2] text-[#B5122A] border-[#B5122A]/25',
  in_progress: 'bg-[#EAF3FA] text-[#2874A6] border-[#2874A6]/25',
  resolved: 'bg-[#E8F5EC] text-[#198754] border-[#198754]/25',
  closed: 'bg-[#F1F1F1] text-[#666666] border-[#DDDDDD]',
};

const PRIORITY_BADGE_STYLES: Record<InquiryPriority, string> = {
  low: 'bg-[#F7F7F7] text-[#666666] border-[#E9E9E9]',
  normal: 'bg-[#EAF3FA] text-[#2874A6] border-[#2874A6]/20',
  high: 'bg-[#FFF6E5] text-[#B7791F] border-[#B7791F]/25',
  urgent: 'bg-[#FDECEC] text-[#C62828] border-[#C62828]/25',
};

const EMAIL_STATUS_STYLES: Record<string, string> = {
  sent: 'bg-[#E8F5EC] text-[#198754] border-[#198754]/25',
  pending: 'bg-[#FFF6E5] text-[#B7791F] border-[#B7791F]/25',
  failed: 'bg-[#FDECEC] text-[#C62828] border-[#C62828]/25',
  skipped: 'bg-[#F1F1F1] text-[#666666] border-[#DDDDDD]',
  disabled: 'bg-[#F1F1F1] text-[#666666] border-[#DDDDDD]',
};

function formatDateTime(iso?: string): string {
  if (!iso) return '—';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '—';
  return dt.toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

function buildWhatsAppUrl(phone: string, ref: string): string | null {
  const parsed = normalizeIndianPhone(phone);
  const digits = parsed.digits10 ? `91${parsed.digits10}` : phone.replace(/\D/g, '');
  if (!digits || digits.length < 10) return null;
  const text = encodeURIComponent(`Hello, regarding your Saitronics inquiry (${ref}): `);
  return `https://wa.me/${digits}?text=${text}`;
}

export default function InquiriesTab({
  searchTerm: globalSearch,
  initialInquiryId,
  onClearInitialInquiry,
}: InquiriesTabProps) {
  const {
    inquiries,
    counts,
    pagination,
    assignableStaff,
    isLoading,
    error,
    fetchInquiries,
    fetchInquiryDetail,
    fetchAssignableStaff,
    updateInquiry,
    addNote,
    resendEmail,
    archiveInquiry,
    exportCsv,
    sendTestInquiryEmail,
  } = useInquiryStore();
  const currentUser = useAdminSessionStore((state) => state.user);
  const isOwner = currentUser?.role === 'owner';
  const isOwnerOrManager = currentUser?.role === 'owner' || currentUser?.role === 'manager';

  const [localSearch, setLocalSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | InquiryType>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | InquiryStatus>('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [sortBy, setSortBy] = useState<'createdAt' | 'updatedAt' | 'status' | 'priority'>('createdAt');
  const [sortOrder, setSortOrder] = useState<'desc' | 'asc'>('desc');
  const [page, setPage] = useState(1);

  const [selectedInquiry, setSelectedInquiry] = useState<InquiryItem | null>(null);
  const [noteInput, setNoteInput] = useState('');
  const [isSavingMeta, setIsSavingMeta] = useState(false);
  const [isAddingNote, setIsAddingNote] = useState(false);
  const [isResending, setIsResending] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [isTestingEmail, setIsTestingEmail] = useState(false);
  const [isArchiving, setIsArchiving] = useState(false);

  const buildParams = useCallback((): InquiryQueryParams => ({
    page,
    limit: 20,
    search: (localSearch || globalSearch).trim() || undefined,
    type: typeFilter,
    status: statusFilter,
    dateFrom: dateFrom || undefined,
    dateTo: dateTo || undefined,
    sortBy,
    sortOrder,
  }), [page, localSearch, globalSearch, typeFilter, statusFilter, dateFrom, dateTo, sortBy, sortOrder]);

  const loadList = useCallback(() => {
    void fetchInquiries(buildParams()).catch(() => {});
  }, [fetchInquiries, buildParams]);

  useEffect(() => {
    loadList();
  }, [loadList]);

  useEffect(() => {
    void fetchAssignableStaff().catch(() => {});
  }, [fetchAssignableStaff]);

  useEffect(() => {
    setPage(1);
  }, [localSearch, globalSearch, typeFilter, statusFilter, dateFrom, dateTo, sortBy, sortOrder]);

  const handleOpenInquiry = useCallback(async (id: string) => {
    const existing = inquiries.find((it) => it.id === id) || null;
    if (existing) setSelectedInquiry(existing);
    try {
      const fresh = await fetchInquiryDetail(id);
      setSelectedInquiry(fresh);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to load inquiry details');
    }
  }, [inquiries, fetchInquiryDetail]);

  useEffect(() => {
    if (!initialInquiryId) return;
    void handleOpenInquiry(initialInquiryId).finally(() => {
      onClearInitialInquiry?.();
    });
  }, [initialInquiryId, handleOpenInquiry, onClearInitialInquiry]);

  const handleUpdateField = async (updates: {
    status?: InquiryStatus;
    priority?: InquiryPriority;
    assignedTo?: string | null;
    isRead?: boolean;
  }) => {
    if (!selectedInquiry || isSavingMeta) return;
    setIsSavingMeta(true);
    try {
      const updated = await updateInquiry(selectedInquiry.id, updates);
      setSelectedInquiry(updated);
      toast.success('Inquiry updated');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to update inquiry');
    } finally {
      setIsSavingMeta(false);
    }
  };

  const handleAddNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedInquiry || !noteInput.trim() || isAddingNote) return;
    setIsAddingNote(true);
    try {
      const updated = await addNote(selectedInquiry.id, noteInput.trim());
      setSelectedInquiry(updated);
      setNoteInput('');
      toast.success('Internal note added');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to add note');
    } finally {
      setIsAddingNote(false);
    }
  };

  const handleResendEmail = async () => {
    if (!selectedInquiry || isResending) return;
    setIsResending(true);
    try {
      const res = await resendEmail(selectedInquiry.id);
      setSelectedInquiry(res.inquiry);
      const allSent = res.results.every((r) => r.delivered);
      if (allSent) {
        toast.success('Admin notification email resent');
      } else {
        toast.error('One or more email deliveries failed');
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to resend email');
    } finally {
      setIsResending(false);
    }
  };

  const handleArchive = async () => {
    if (!selectedInquiry || !isOwner || isArchiving) return;
    if (!window.confirm(`Archive inquiry ${selectedInquiry.referenceNumber}?`)) return;
    setIsArchiving(true);
    try {
      await archiveInquiry(selectedInquiry.id);
      setSelectedInquiry(null);
      toast.success(`Archived ${selectedInquiry.referenceNumber}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to archive inquiry');
    } finally {
      setIsArchiving(false);
    }
  };

  const handleExportCsv = async () => {
    if (isExporting) return;
    setIsExporting(true);
    try {
      await exportCsv(buildParams());
      toast.success('Inquiries CSV exported');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'CSV export failed');
    } finally {
      setIsExporting(false);
    }
  };

  const handleTestEmail = async () => {
    if (!isOwnerOrManager || isTestingEmail) return;
    setIsTestingEmail(true);
    try {
      const res = await sendTestInquiryEmail();
      toast.success(`Test inquiry email sent to ${res.recipients.length} recipient(s)`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Test inquiry email failed');
    } finally {
      setIsTestingEmail(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Status Summary Row */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        {[
          { key: 'all', label: 'All Inquiries', count: counts.total, color: 'text-[#252525]' },
          { key: 'new', label: 'New', count: counts.new, color: 'text-[#B5122A]' },
          { key: 'in_progress', label: 'In Progress', count: counts.in_progress, color: 'text-[#2874A6]' },
          { key: 'resolved', label: 'Resolved', count: counts.resolved, color: 'text-[#198754]' },
          { key: 'closed', label: 'Closed', count: counts.closed, color: 'text-[#666666]' },
        ].map((card) => {
          const active = statusFilter === card.key;
          return (
            <button
              key={card.key}
              type="button"
              onClick={() => setStatusFilter(card.key as 'all' | InquiryStatus)}
              className={`p-3.5 rounded-[10px] border text-left transition-all cursor-pointer ${
                active
                  ? 'bg-[#FFF1F2] border-[#B5122A]/40 shadow-xs'
                  : 'bg-white border-[#E9E9E9] hover:border-[#CCCCCC]'
              }`}
            >
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#666666] block">
                {card.label}
              </span>
              <span className={`text-2xl font-black tabular-nums mt-0.5 block ${card.color}`}>
                {card.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Filter & Action Toolbar */}
      <div className="bg-white border border-[#E9E9E9] rounded-[10px] p-4 space-y-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-4 h-4 text-[#858585] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={localSearch}
              onChange={(e) => setLocalSearch(e.target.value)}
              placeholder="Search ref, name, email, phone, message..."
              className="w-full pl-9 pr-3 py-2 bg-[#F7F7F7] border border-[#E9E9E9] rounded-[6px] text-xs text-[#252525] focus:bg-white focus:border-[#B5122A] outline-none"
            />
          </div>

          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as 'all' | InquiryType)}
            className="px-3 py-2 bg-[#F7F7F7] border border-[#E9E9E9] rounded-[6px] text-xs text-[#252525] focus:border-[#B5122A] outline-none"
          >
            <option value="all">All Types</option>
            <option value="general_message">General Message</option>
            <option value="product_inquiry">Product Inquiry</option>
            <option value="demo_request">Demo Request</option>
            <option value="stock_reservation">Stock Reservation</option>
            <option value="other">Other</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | InquiryStatus)}
            className="px-3 py-2 bg-[#F7F7F7] border border-[#E9E9E9] rounded-[6px] text-xs text-[#252525] focus:border-[#B5122A] outline-none"
          >
            <option value="all">All Statuses</option>
            <option value="new">New</option>
            <option value="in_progress">In Progress</option>
            <option value="resolved">Resolved</option>
            <option value="closed">Closed</option>
          </select>

          <select
            value={`${sortBy}:${sortOrder}`}
            onChange={(e) => {
              const [field, ord] = e.target.value.split(':');
              setSortBy(field as typeof sortBy);
              setSortOrder(ord as typeof sortOrder);
            }}
            className="px-3 py-2 bg-[#F7F7F7] border border-[#E9E9E9] rounded-[6px] text-xs text-[#252525] focus:border-[#B5122A] outline-none"
          >
            <option value="createdAt:desc">Newest First</option>
            <option value="createdAt:asc">Oldest First</option>
            <option value="priority:desc">Priority</option>
            <option value="status:asc">Status</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2 border-t border-[#F1F1F1]">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <label className="text-[#666666] font-semibold">From:</label>
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="px-2.5 py-1.5 bg-[#F7F7F7] border border-[#E9E9E9] rounded-[6px] text-xs"
            />
            <label className="text-[#666666] font-semibold">To:</label>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="px-2.5 py-1.5 bg-[#F7F7F7] border border-[#E9E9E9] rounded-[6px] text-xs"
            />
            {(dateFrom || dateTo || localSearch || typeFilter !== 'all' || statusFilter !== 'all') && (
              <button
                type="button"
                onClick={() => {
                  setLocalSearch('');
                  setTypeFilter('all');
                  setStatusFilter('all');
                  setDateFrom('');
                  setDateTo('');
                }}
                className="text-xs text-[#B5122A] font-bold hover:underline cursor-pointer"
              >
                Clear Filters
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isOwnerOrManager && (
              <button
                type="button"
                onClick={() => void handleTestEmail()}
                disabled={isTestingEmail}
                className="px-3 py-2 rounded-[6px] bg-[#F7F7F7] hover:bg-[#FFF1F2] border border-[#E9E9E9] hover:border-[#B5122A]/40 text-xs font-bold text-[#252525] hover:text-[#B5122A] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                {isTestingEmail ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Mail className="w-3.5 h-3.5 text-[#B5122A]" />}
                Test Inquiry Email
              </button>
            )}
            <button
              type="button"
              onClick={loadList}
              className="px-3 py-2 rounded-[6px] bg-[#F7F7F7] hover:bg-[#EEEEEE] border border-[#E9E9E9] text-xs font-bold text-[#252525] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Refresh
            </button>
            <button
              type="button"
              onClick={() => void handleExportCsv()}
              disabled={isExporting}
              className="px-3 py-2 rounded-[6px] bg-[#252525] hover:bg-[#B5122A] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              {isExporting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
              Export CSV
            </button>
          </div>
        </div>
      </div>

      {/* Table / List */}
      <div className="bg-white border border-[#E9E9E9] rounded-[10px] overflow-hidden">
        {isLoading ? (
          <div className="p-4">
            <TableSkeleton rows={6} />
          </div>
        ) : error ? (
          <div className="p-10 text-center space-y-3">
            <AlertCircle className="w-8 h-8 text-[#C62828] mx-auto" />
            <p className="text-sm font-bold text-[#252525]">Unable to load inquiries</p>
            <p className="text-xs text-[#666666]">{error}</p>
            <button type="button" onClick={loadList} className="btn-secondary text-xs cursor-pointer">
              Retry
            </button>
          </div>
        ) : inquiries.length === 0 ? (
          <div className="p-12 text-center space-y-2">
            <Inbox className="w-9 h-9 text-[#CCCCCC] mx-auto" />
            <p className="text-sm font-bold text-[#252525]">No inquiries match these filters</p>
            <p className="text-xs text-[#666666]">
              Customer requests from Contact Us and product pages will appear here automatically.
            </p>
          </div>
        ) : (
          <>
            {/* Mobile Cards */}
            <div className="divide-y divide-[#EEEEEE] md:hidden">
              {inquiries.map((inq) => (
                <button
                  key={inq.id}
                  type="button"
                  onClick={() => void handleOpenInquiry(inq.id)}
                  className={`w-full text-left p-4 space-y-2 cursor-pointer transition-colors ${
                    !inq.isRead ? 'bg-[#FFF9FA]' : 'bg-white hover:bg-[#FAFAFA]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-bold text-xs text-[#252525] flex items-center gap-1.5">
                      {!inq.isRead && <span className="w-2 h-2 rounded-full bg-[#B5122A]" />}
                      {inq.referenceNumber}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-[5px] text-[10px] font-bold uppercase border ${
                        STATUS_BADGE_STYLES[inq.status]
                      }`}
                    >
                      {inq.status.replace('_', ' ')}
                    </span>
                  </div>
                  <div className="text-xs font-bold text-[#252525]">{inq.customerName}</div>
                  <div className="text-[11px] text-[#666666] truncate">{inq.customerEmail}</div>
                  <div className="flex items-center justify-between gap-2 text-[11px] text-[#666666]">
                    <span>{INQUIRY_TYPE_LABELS[inq.type]}</span>
                    <span>{formatDateTime(inq.createdAt)}</span>
                  </div>
                </button>
              ))}
            </div>

            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="bg-[#F7F7F7] border-b border-[#E9E9E9] text-[10px] uppercase tracking-wider text-[#666666]">
                    <th className="py-3 px-4 font-bold">Ref</th>
                    <th className="py-3 px-4 font-bold">Type</th>
                    <th className="py-3 px-4 font-bold">Customer</th>
                    <th className="py-3 px-4 font-bold">Product</th>
                    <th className="py-3 px-4 font-bold">Status</th>
                    <th className="py-3 px-4 font-bold">Email</th>
                    <th className="py-3 px-4 font-bold">Submitted</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEEEEE]">
                  {inquiries.map((inq) => (
                    <tr
                      key={inq.id}
                      onClick={() => void handleOpenInquiry(inq.id)}
                      className={`cursor-pointer transition-colors ${
                        !inq.isRead
                          ? 'bg-[#FFF9FA] hover:bg-[#FFF1F2]/70'
                          : 'bg-white hover:bg-[#F7F7F7]'
                      }`}
                    >
                      <td className="py-3 px-4 font-mono font-bold text-[#252525] whitespace-nowrap">
                        <span className="inline-flex items-center gap-2">
                          <span
                            title={inq.isRead ? 'Read' : 'Unread'}
                            className={`w-2 h-2 rounded-full ${
                              inq.isRead ? 'bg-transparent border border-[#CCCCCC]' : 'bg-[#B5122A]'
                            }`}
                          />
                          {inq.referenceNumber}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-semibold text-[#252525] whitespace-nowrap">
                        {INQUIRY_TYPE_LABELS[inq.type]}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-bold text-[#252525]">{inq.customerName}</div>
                        <div className="text-[11px] text-[#666666]">{inq.customerEmail}</div>
                      </td>
                      <td className="py-3 px-4 text-[#555555] max-w-[180px] truncate">
                        {inq.product?.name || '—'}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-[5px] text-[10px] font-bold uppercase border ${
                            STATUS_BADGE_STYLES[inq.status]
                          }`}
                        >
                          {inq.status.replace('_', ' ')}
                        </span>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-[5px] text-[10px] font-bold uppercase border ${
                            EMAIL_STATUS_STYLES[inq.emailTracking.adminNotificationStatus] ||
                            EMAIL_STATUS_STYLES.pending
                          }`}
                        >
                          {inq.emailTracking.adminNotificationStatus}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-[#666666] whitespace-nowrap">
                        {formatDateTime(inq.createdAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Pagination Footer */}
            <div className="px-4 py-3 border-t border-[#E9E9E9] bg-[#FAFAFA] flex items-center justify-between text-xs">
              <span className="text-[#666666]">
                Showing <strong>{inquiries.length}</strong> of <strong>{pagination.total}</strong> inquiries
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={pagination.page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="p-1.5 rounded-[6px] border border-[#E9E9E9] bg-white disabled:opacity-40 cursor-pointer"
                  aria-label="Previous page"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="font-mono font-bold text-[#252525]">
                  {pagination.page} / {pagination.totalPages}
                </span>
                <button
                  type="button"
                  disabled={pagination.page >= pagination.totalPages}
                  onClick={() => setPage((p) => Math.min(pagination.totalPages, p + 1))}
                  className="p-1.5 rounded-[6px] border border-[#E9E9E9] bg-white disabled:opacity-40 cursor-pointer"
                  aria-label="Next page"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </>
        )}
      </div>

      {/* Slide-Over Detail Drawer */}
      {selectedInquiry && (
        <div
          className="fixed inset-0 z-50 bg-[#252525]/40 backdrop-blur-sm flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-label={`Inquiry ${selectedInquiry.referenceNumber}`}
        >
          <div className="w-full max-w-xl bg-white h-full overflow-y-auto border-l border-[#E9E9E9] shadow-2xl flex flex-col">
            {/* Drawer Header */}
            <div className="p-5 border-b border-[#E9E9E9] bg-[#FAFAFA] flex items-start justify-between gap-3 sticky top-0 z-10">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-mono text-base font-black text-[#B5122A]">
                    {selectedInquiry.referenceNumber}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-[5px] text-[10px] font-bold uppercase border ${
                      STATUS_BADGE_STYLES[selectedInquiry.status]
                    }`}
                  >
                    {selectedInquiry.status.replace('_', ' ')}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-[5px] text-[10px] font-bold uppercase border ${
                      PRIORITY_BADGE_STYLES[selectedInquiry.priority]
                    }`}
                  >
                    {selectedInquiry.priority}
                  </span>
                </div>
                <p className="text-xs text-[#666666] mt-1">
                  {INQUIRY_TYPE_LABELS[selectedInquiry.type]} • Submitted {formatDateTime(selectedInquiry.createdAt)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedInquiry(null)}
                className="p-2 rounded-[6px] text-[#666666] hover:text-[#252525] hover:bg-[#EEEEEE] cursor-pointer"
                aria-label="Close detail view"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-6 text-xs flex-1">
              {/* Customer Information */}
              <section className="space-y-2.5">
                <h3 className="font-heading text-xs font-extrabold uppercase tracking-wider text-[#B5122A]">
                  Customer Information
                </h3>
                <div className="p-4 rounded-[8px] bg-[#F7F7F7] border border-[#E9E9E9] space-y-2">
                  <div className="text-sm font-bold text-[#252525]">{selectedInquiry.customerName}</div>
                  <div className="flex flex-wrap gap-2">
                    <a
                      href={`mailto:${selectedInquiry.customerEmail}`}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] bg-white border border-[#E9E9E9] text-[#252525] hover:border-[#B5122A] hover:text-[#B5122A] font-semibold"
                    >
                      <Mail className="w-3.5 h-3.5" /> {selectedInquiry.customerEmail}
                    </a>
                    <a
                      href={`tel:${selectedInquiry.customerPhone}`}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] bg-white border border-[#E9E9E9] text-[#252525] hover:border-[#B5122A] hover:text-[#B5122A] font-semibold tabular-nums"
                    >
                      <Phone className="w-3.5 h-3.5" /> {selectedInquiry.customerPhone}
                    </a>
                    {buildWhatsAppUrl(selectedInquiry.customerPhone, selectedInquiry.referenceNumber) && (
                      <a
                        href={buildWhatsAppUrl(selectedInquiry.customerPhone, selectedInquiry.referenceNumber)!}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] bg-[#E8F5EC] border border-[#198754]/25 text-[#198754] hover:bg-[#198754] hover:text-white font-semibold transition-colors"
                      >
                        <MessageCircle className="w-3.5 h-3.5" /> WhatsApp
                      </a>
                    )}
                  </div>
                </div>
              </section>

              {/* Inquiry Message & Product */}
              <section className="space-y-2.5">
                <h3 className="font-heading text-xs font-extrabold uppercase tracking-wider text-[#B5122A]">
                  Request Details
                </h3>
                <div className="p-4 rounded-[8px] bg-white border border-[#E9E9E9] space-y-3">
                  {selectedInquiry.product && (
                    <div className="p-3 rounded-[6px] bg-[#FAFAFA] border border-[#EEEEEE] flex items-center justify-between gap-2">
                      <div>
                        <span className="text-[10px] uppercase font-bold text-[#666666] block">Product at Inquiry</span>
                        <a
                          href={`/products/${selectedInquiry.product.slug}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-bold text-[#B5122A] hover:underline inline-flex items-center gap-1"
                        >
                          {selectedInquiry.product.name} <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>
                      <span className="font-bold text-[#252525] tabular-nums">
                        ₹{selectedInquiry.product.priceAtInquiry.toLocaleString('en-IN')}
                      </span>
                    </div>
                  )}

                  {(selectedInquiry.preferredDemoDate || selectedInquiry.preferredDemoTime) && (
                    <div className="flex items-center gap-2 text-[#444444]">
                      <Clock className="w-3.5 h-3.5 text-[#B5122A]" />
                      <span>
                        Preferred Demo:{' '}
                        <strong>
                          {[selectedInquiry.preferredDemoDate, selectedInquiry.preferredDemoTime]
                            .filter(Boolean)
                            .join(' at ')}
                        </strong>
                      </span>
                    </div>
                  )}

                  {selectedInquiry.reservationQuantity && (
                    <div className="text-[#444444]">
                      Reservation Quantity: <strong>{selectedInquiry.reservationQuantity}</strong>
                    </div>
                  )}

                  <div className="p-3 rounded-[6px] bg-[#F7F7F7] text-[#252525] whitespace-pre-wrap leading-relaxed">
                    {selectedInquiry.message}
                  </div>

                  <div className="text-[11px] text-[#666666] flex flex-wrap gap-x-4 gap-y-1">
                    <span>Source: <strong>{selectedInquiry.sourcePage || 'Website'}</strong></span>
                    <span>Updated: <strong>{formatDateTime(selectedInquiry.updatedAt)}</strong></span>
                    {selectedInquiry.resolvedAt && (
                      <span>Resolved: <strong>{formatDateTime(selectedInquiry.resolvedAt)}</strong></span>
                    )}
                  </div>
                </div>
              </section>

              {/* Management Controls */}
              <section className="space-y-2.5">
                <h3 className="font-heading text-xs font-extrabold uppercase tracking-wider text-[#B5122A]">
                  Management
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-4 rounded-[8px] bg-[#F7F7F7] border border-[#E9E9E9]">
                  <div>
                    <label className="text-[10px] font-bold uppercase text-[#666666] block mb-1">Status</label>
                    <select
                      disabled={isSavingMeta}
                      value={selectedInquiry.status}
                      onChange={(e) => void handleUpdateField({ status: e.target.value as InquiryStatus })}
                      className="w-full px-2.5 py-2 bg-white border border-[#E9E9E9] rounded-[6px] text-xs font-semibold"
                    >
                      <option value="new">New</option>
                      <option value="in_progress">In Progress</option>
                      <option value="resolved">Resolved</option>
                      <option value="closed">Closed</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-[10px] font-bold uppercase text-[#666666] block mb-1">Priority</label>
                    <select
                      disabled={isSavingMeta}
                      value={selectedInquiry.priority}
                      onChange={(e) => void handleUpdateField({ priority: e.target.value as InquiryPriority })}
                      className="w-full px-2.5 py-2 bg-white border border-[#E9E9E9] rounded-[6px] text-xs font-semibold"
                    >
                      <option value="low">Low</option>
                      <option value="normal">Normal</option>
                      <option value="high">High</option>
                      <option value="urgent">Urgent</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-[10px] font-bold uppercase text-[#666666] block mb-1">Assign Staff</label>
                    <select
                      disabled={isSavingMeta}
                      value={selectedInquiry.assignedTo || ''}
                      onChange={(e) => void handleUpdateField({ assignedTo: e.target.value || null })}
                      className="w-full px-2.5 py-2 bg-white border border-[#E9E9E9] rounded-[6px] text-xs font-semibold"
                    >
                      <option value="">Unassigned</option>
                      {assignableStaff.map((st) => (
                        <option key={st.id} value={st.id}>
                          {st.name} ({st.role.replace('_', ' ')})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </section>

              {/* Email Delivery Status */}
              <section className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="font-heading text-xs font-extrabold uppercase tracking-wider text-[#B5122A]">
                    Email Notifications
                  </h3>
                  <button
                    type="button"
                    onClick={() => void handleResendEmail()}
                    disabled={isResending}
                    className="px-2.5 py-1.5 rounded-[6px] bg-[#FFF1F2] hover:bg-[#B5122A] border border-[#B5122A]/25 text-[#B5122A] hover:text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-60 transition-colors"
                  >
                    {isResending ? <Loader2 className="w-3 h-3 animate-spin" /> : <RefreshCw className="w-3 h-3" />}
                    Resend Admin Email
                  </button>
                </div>
                <div className="p-4 rounded-[8px] bg-white border border-[#E9E9E9] space-y-2 text-[11px]">
                  <div className="flex items-center justify-between">
                    <span className="text-[#666666]">Admin Alert Status</span>
                    <span
                      className={`px-2 py-0.5 rounded-[4px] font-bold uppercase border ${
                        EMAIL_STATUS_STYLES[selectedInquiry.emailTracking.adminNotificationStatus] ||
                        EMAIL_STATUS_STYLES.pending
                      }`}
                    >
                      {selectedInquiry.emailTracking.adminNotificationStatus}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[#666666]">Customer Confirmation</span>
                    <span
                      className={`px-2 py-0.5 rounded-[4px] font-bold uppercase border ${
                        EMAIL_STATUS_STYLES[selectedInquiry.emailTracking.customerConfirmationStatus] ||
                        EMAIL_STATUS_STYLES.pending
                      }`}
                    >
                      {selectedInquiry.emailTracking.customerConfirmationStatus}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[#666666]">Attempts</span>
                    <span className="font-mono font-bold text-[#252525]">
                      {selectedInquiry.emailTracking.attemptCount}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[#666666]">Last Attempt</span>
                    <span className="text-[#252525]">
                      {formatDateTime(selectedInquiry.emailTracking.lastAttemptAt)}
                    </span>
                  </div>
                  {selectedInquiry.emailTracking.lastFailureReason && (
                    <div className="p-2 rounded bg-[#FDECEC] text-[#C62828] border border-[#C62828]/20">
                      {selectedInquiry.emailTracking.lastFailureReason}
                    </div>
                  )}
                </div>
              </section>

              {/* Internal Notes */}
              <section className="space-y-2.5">
                <h3 className="font-heading text-xs font-extrabold uppercase tracking-wider text-[#B5122A]">
                  Internal Notes ({selectedInquiry.internalNotes.length})
                </h3>
                <form onSubmit={(e) => void handleAddNote(e)} className="flex gap-2">
                  <input
                    type="text"
                    value={noteInput}
                    onChange={(e) => setNoteInput(e.target.value)}
                    placeholder="Add an internal follow-up note..."
                    className="flex-1 px-3 py-2 bg-[#F7F7F7] border border-[#E9E9E9] rounded-[6px] text-xs focus:bg-white focus:border-[#B5122A] outline-none"
                  />
                  <button
                    type="submit"
                    disabled={isAddingNote || !noteInput.trim()}
                    className="px-3.5 py-2 bg-[#252525] hover:bg-[#B5122A] text-white rounded-[6px] text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" /> Add
                  </button>
                </form>

                <div className="space-y-2">
                  {selectedInquiry.internalNotes.length === 0 ? (
                    <p className="text-[11px] text-[#858585] italic">No internal notes yet.</p>
                  ) : (
                    [...selectedInquiry.internalNotes].reverse().map((note) => (
                      <div
                        key={note.id}
                        className="p-3 rounded-[6px] bg-[#FAFAFA] border border-[#EEEEEE] space-y-1"
                      >
                        <div className="flex items-center justify-between text-[10px] text-[#666666]">
                          <strong className="text-[#252525]">
                            {note.authorName} ({note.authorRole.replace('_', ' ')})
                          </strong>
                          <span>{formatDateTime(note.createdAt)}</span>
                        </div>
                        <p className="text-xs text-[#444444] whitespace-pre-wrap">{note.content}</p>
                      </div>
                    ))
                  )}
                </div>
              </section>

              {/* Activity History */}
              <section className="space-y-2.5">
                <h3 className="font-heading text-xs font-extrabold uppercase tracking-wider text-[#B5122A]">
                  Activity History
                </h3>
                <div className="space-y-1.5">
                  {[...selectedInquiry.activityHistory].reverse().map((entry) => (
                    <div
                      key={entry.id}
                      className="flex items-start justify-between gap-2 text-[11px] text-[#555555] border-b border-[#F1F1F1] pb-1.5"
                    >
                      <span className="flex items-start gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#198754] shrink-0 mt-0.5" />
                        <span>{entry.description}</span>
                      </span>
                      <span className="text-[10px] text-[#858585] shrink-0">
                        {formatDateTime(entry.createdAt)}
                      </span>
                    </div>
                  ))}
                </div>
              </section>

              {/* Owner-only Archive */}
              {isOwner && (
                <div className="pt-3 border-t border-[#E9E9E9] flex justify-end">
                  <button
                    type="button"
                    onClick={() => void handleArchive()}
                    disabled={isArchiving}
                    className="px-3.5 py-2 rounded-[6px] bg-[#FDECEC] hover:bg-[#C62828] border border-[#C62828]/25 text-[#C62828] hover:text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60 transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Archive Inquiry
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
