import React, { useEffect, useState } from 'react';
import { Calendar, Clock, CreditCard, Trash2, X } from 'lucide-react';
import type {
  PaymentStatus,
  PaymentTransaction,
  Promotion,
  PromotionStatus,
  UserProfile,
  VideoStatus,
} from '../types';
import { formatCurrency, formatDisplayDate, formatDisplayTime } from '../lib/format';

export const paymentStatusClass = (status: PaymentStatus): string => {
  if (status === 'Received') return 'text-emerald-600 dark:text-emerald-400 font-medium';
  if (status === 'Partially Received') return 'text-amber-600 dark:text-[#E5C158] font-medium';
  return 'text-red-600 dark:text-red-400 font-medium';
};

export const formatVideoStatusLabel = (status: VideoStatus): string => {
  if (status === 'Uploaded' || status === 'Approved') return 'Video Uploaded';
  if (status === 'Pending Review') return 'Pending Video';
  if (status === 'Rejected') return 'Re-upload Needed';
  return 'Pending Video';
};

export const videoStatusClass = (status: VideoStatus): string => {
  if (status === 'Uploaded' || status === 'Approved') return 'text-emerald-600 dark:text-emerald-400 font-medium';
  if (status === 'Pending Review') return 'text-amber-600 dark:text-[#E5C158] font-medium';
  if (status === 'Rejected') return 'text-red-600 dark:text-red-400 font-medium';
  return 'text-amber-600 dark:text-[#E5C158] font-medium';
};

export const promotionStatusClass = (status: PromotionStatus): string => {
  if (status === 'Completed') return 'text-emerald-600 dark:text-emerald-400 font-medium';
  if (status === 'In Progress') return 'text-[#A68218] dark:text-[#E5C158] font-medium';
  if (status === 'Cancelled') return 'text-red-600 dark:text-red-400 font-medium';
  if (status === 'Rescheduled') return 'text-amber-600 dark:text-amber-400 font-medium';
  return 'text-neutral-700 dark:text-neutral-200 font-medium';
};

interface PromotionDetailModalProps {
  promotion: Promotion | null;
  payments: PaymentTransaction[];
  users: UserProfile[];
  currencySymbol: string;
  canEdit: boolean;
  canDelete: boolean;
  canManagePayments: boolean;
  onClose: () => void;
  onSave: (id: string, payload: Partial<Promotion>) => Promise<void>;
  onDelete: (promotion: Promotion) => void;
  onRecordPayment: (promotion: Promotion) => void;
}

export const PromotionDetailModal: React.FC<PromotionDetailModalProps> = ({
  promotion,
  payments,
  users,
  currencySymbol,
  canEdit,
  canDelete,
  canManagePayments,
  onClose,
  onSave,
  onDelete,
  onRecordPayment,
}) => {
  const [editing, setEditing] = useState(false);
  const [shopName, setShopName] = useState('');
  const [promotionDate, setPromotionDate] = useState('');
  const [promotionTime, setPromotionTime] = useState('');
  const [duration, setDuration] = useState('60 mins');
  const [promotionAmount, setPromotionAmount] = useState('');
  const [promotionStatus, setPromotionStatus] = useState<PromotionStatus>('Scheduled');
  const [videoStatus, setVideoStatus] = useState<VideoStatus>('Not Uploaded');
  const [assignedMemberId, setAssignedMemberId] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [togglingVideo, setTogglingVideo] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!promotion) return;
    setEditing(false);
    setShopName(promotion.shopName);
    setPromotionDate(promotion.promotionDate);
    setPromotionTime(promotion.promotionTime);
    setDuration(promotion.duration);
    setPromotionAmount(String(promotion.promotionAmount));
    setPromotionStatus(promotion.promotionStatus);
    setVideoStatus(promotion.videoStatus);
    setAssignedMemberId(promotion.assignedMemberId);
    setNotes(promotion.notes || '');
    setError('');
  }, [promotion]);

  if (!promotion) return null;

  const history = payments
    .filter((tx) => tx.promotionId === promotion.id)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const amt = Number(promotionAmount);
    if (!shopName.trim() || Number.isNaN(amt) || amt < promotion.amountReceived) {
      setError(
        `Total amount must be valid and at least already received (${formatCurrency(promotion.amountReceived, currencySymbol)}).`,
      );
      return;
    }
    setSaving(true);
    try {
      await onSave(promotion.id, {
        shopName: shopName.trim(),
        promotionDate,
        promotionTime,
        duration: duration.trim() || '60 mins',
        promotionAmount: amt,
        promotionStatus,
        videoStatus,
        assignedMemberId,
        notes: notes.trim(),
      });
      setEditing(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save changes.');
    } finally {
      setSaving(false);
    }
  };

  const handleQuickVideoToggle = async () => {
    setTogglingVideo(true);
    setError('');
    const isUploaded = promotion.videoStatus === 'Uploaded' || promotion.videoStatus === 'Approved';
    try {
      await onSave(promotion.id, {
        videoStatus: isUploaded ? 'Not Uploaded' : 'Uploaded',
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update video status.');
    } finally {
      setTogglingVideo(false);
    }
  };

  const isVideoUploaded = promotion.videoStatus === 'Uploaded' || promotion.videoStatus === 'Approved';

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs">
      <div
        role="dialog"
        aria-modal="true"
        className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-neutral-200 bg-white dark:border-[#282830] dark:bg-[#101014]"
      >
        <div className="flex items-start justify-between border-b border-neutral-200 px-6 py-5 dark:border-[#222229]">
          <div>
            <h3 className="text-xl font-semibold text-neutral-900 dark:text-[#F5F5F2]">
              {promotion.shopName}
            </h3>
            <p className="mt-1 flex flex-wrap items-center gap-2 font-mono text-xs text-neutral-500 tabular-nums dark:text-neutral-400">
              <span>{formatDisplayDate(promotion.promotionDate)}</span>
              <span aria-hidden="true">·</span>
              <span>{formatDisplayTime(promotion.promotionTime)}</span>
              <span aria-hidden="true">·</span>
              <span>{promotion.duration}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close details"
            className="rounded-lg p-1.5 text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900 dark:hover:bg-[#1B1B22] dark:hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-6">
          {error && (
            <div className="mb-4 rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-2.5 text-sm text-red-600 dark:text-red-300">
              {error}
            </div>
          )}

          {!editing ? (
            <div className="space-y-6">
              <div className="grid grid-cols-2 gap-4 border-b border-neutral-200 pb-6 dark:border-[#222229] sm:grid-cols-3">
                <div>
                  <p className="text-xs text-neutral-500 dark:text-neutral-400">Total Amount</p>
                  <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-neutral-900 dark:text-white">
                    {formatCurrency(promotion.promotionAmount, currencySymbol)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-neutral-500 dark:text-neutral-400">Received</p>
                  <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                    {formatCurrency(promotion.amountReceived, currencySymbol)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-neutral-500 dark:text-neutral-400">Pending</p>
                  <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-red-600 dark:text-red-400">
                    {formatCurrency(promotion.amountPending, currencySymbol)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-neutral-500 dark:text-neutral-400">Payment Status</p>
                  <p className={`mt-1 text-sm ${paymentStatusClass(promotion.paymentStatus)}`}>
                    {promotion.paymentStatus}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-neutral-500 dark:text-neutral-400">Promotion Status</p>
                  <p className={`mt-1 text-sm ${promotionStatusClass(promotion.promotionStatus)}`}>
                    {promotion.promotionStatus}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-neutral-500 dark:text-neutral-400">Video Status</p>
                  <p className={`mt-1 text-sm ${videoStatusClass(promotion.videoStatus)}`}>
                    {formatVideoStatusLabel(promotion.videoStatus)}
                  </p>
                  {canEdit && (
                    <button
                      type="button"
                      disabled={togglingVideo}
                      onClick={() => void handleQuickVideoToggle()}
                      className="mt-1.5 text-xs font-semibold text-[#A68218] hover:text-[#C9A227] disabled:opacity-50 dark:text-[#E5C158]"
                    >
                      {togglingVideo
                        ? 'Updating...'
                        : isVideoUploaded
                          ? 'Mark Pending Video'
                          : 'Mark Video Uploaded'}
                    </button>
                  )}
                </div>
              </div>

              <div className="grid gap-4 text-sm sm:grid-cols-2">
                <div>
                  <p className="text-xs text-neutral-500 dark:text-neutral-400">Assigned Team Member</p>
                  <p className="mt-1 font-medium text-neutral-900 dark:text-neutral-100">
                    {promotion.assignedMemberName}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-neutral-500 dark:text-neutral-400">Created By</p>
                  <p className="mt-1 text-neutral-700 dark:text-neutral-300">
                    {promotion.createdByName}
                  </p>
                </div>
              </div>

              {promotion.notes && (
                <div>
                  <p className="text-xs text-neutral-500 dark:text-neutral-400">Notes</p>
                  <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed text-neutral-700 dark:text-neutral-300">
                    {promotion.notes}
                  </p>
                </div>
              )}

              <div>
                <div className="mb-3 flex items-center justify-between">
                  <h4 className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">
                    Payment History ({history.length})
                  </h4>
                  {canManagePayments && promotion.amountPending > 0 && (
                    <button
                      type="button"
                      onClick={() => onRecordPayment(promotion)}
                      className="flex items-center gap-1.5 text-xs font-semibold text-[#A68218] hover:text-[#C9A227] dark:text-[#E5C158]"
                    >
                      <CreditCard className="h-3.5 w-3.5" />
                      Add Payment
                    </button>
                  )}
                </div>
                {history.length === 0 ? (
                  <p className="text-xs text-neutral-500 dark:text-neutral-400">
                    No payments recorded for this promotion yet.
                  </p>
                ) : (
                  <div className="divide-y divide-neutral-200 border-y border-neutral-200 dark:divide-[#222229] dark:border-[#222229]">
                    {history.map((tx) => (
                      <div key={tx.id} className="flex items-center justify-between py-2.5 text-sm">
                        <div>
                          <p className="font-medium text-neutral-900 dark:text-neutral-100">
                            {tx.method}
                            {tx.note ? ` · ${tx.note}` : ''}
                          </p>
                          <p className="font-mono text-xs text-neutral-500 tabular-nums dark:text-neutral-400">
                            {formatDisplayDate(tx.paymentDate)} · {formatDisplayTime(tx.paymentTime)} · by {tx.recordedByName}
                          </p>
                        </div>
                        <span className="font-mono font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                          {formatCurrency(tx.amount, currencySymbol)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-neutral-200 pt-5 dark:border-[#222229]">
                <div>
                  {canDelete && (
                    <button
                      type="button"
                      onClick={() => onDelete(promotion)}
                      className="flex items-center gap-1.5 rounded-lg border border-red-500/35 px-3.5 py-2 text-xs font-medium text-red-600 hover:bg-red-500/10 dark:text-red-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Delete
                    </button>
                  )}
                </div>
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={onClose}
                    className="rounded-lg border border-neutral-300 px-4 py-2 text-xs font-medium text-neutral-700 hover:bg-neutral-100 dark:border-[#2C2C35] dark:text-neutral-300 dark:hover:bg-[#1B1B22]"
                  >
                    Close
                  </button>
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => setEditing(true)}
                      className="gold-button rounded-lg px-4 py-2 text-xs"
                    >
                      Edit / Reschedule
                    </button>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSave} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-medium text-neutral-700 dark:text-neutral-300">
                    Shop Name
                  </label>
                  <input
                    type="text"
                    value={shopName}
                    onChange={(e) => setShopName(e.target.value)}
                    required
                    className="w-full rounded-lg border border-neutral-300 bg-white px-3.5 py-2 text-sm dark:border-[#2C2C35] dark:bg-[#0B0B0E]"
                  />
                </div>
                <div>
                  <label className="mb-1 flex items-center gap-1.5 text-xs font-medium text-neutral-700 dark:text-neutral-300">
                    <Calendar className="h-3.5 w-3.5 text-[#C9A227]" />
                    Promotion Date
                  </label>
                  <input
                    type="date"
                    value={promotionDate}
                    onChange={(e) => setPromotionDate(e.target.value)}
                    required
                    className="w-full rounded-lg border border-neutral-300 bg-white px-3.5 py-2 font-mono text-sm dark:border-[#2C2C35] dark:bg-[#0B0B0E]"
                  />
                </div>
                <div>
                  <label className="mb-1 flex items-center gap-1.5 text-xs font-medium text-neutral-700 dark:text-neutral-300">
                    <Clock className="h-3.5 w-3.5 text-[#C9A227]" />
                    Time Slot
                  </label>
                  <input
                    type="time"
                    value={promotionTime}
                    onChange={(e) => setPromotionTime(e.target.value)}
                    required
                    className="w-full rounded-lg border border-neutral-300 bg-white px-3.5 py-2 font-mono text-sm dark:border-[#2C2C35] dark:bg-[#0B0B0E]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-neutral-700 dark:text-neutral-300">
                    Duration
                  </label>
                  <input
                    type="text"
                    value={duration}
                    onChange={(e) => setDuration(e.target.value)}
                    className="w-full rounded-lg border border-neutral-300 bg-white px-3.5 py-2 text-sm dark:border-[#2C2C35] dark:bg-[#0B0B0E]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-neutral-700 dark:text-neutral-300">
                    Total Promotion Amount ({currencySymbol})
                  </label>
                  <input
                    type="number"
                    min={promotion.amountReceived}
                    step="any"
                    value={promotionAmount}
                    onChange={(e) => setPromotionAmount(e.target.value)}
                    required
                    className="w-full rounded-lg border border-neutral-300 bg-white px-3.5 py-2 font-mono text-sm tabular-nums dark:border-[#2C2C35] dark:bg-[#0B0B0E]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-neutral-700 dark:text-neutral-300">
                    Promotion Status
                  </label>
                  <select
                    value={promotionStatus}
                    onChange={(e) => setPromotionStatus(e.target.value as PromotionStatus)}
                    className="w-full rounded-lg border border-neutral-300 bg-white px-3.5 py-2 text-sm dark:border-[#2C2C35] dark:bg-[#0B0B0E]"
                  >
                    <option value="Scheduled">Scheduled</option>
                    <option value="In Progress">In Progress</option>
                    <option value="Completed">Completed</option>
                    <option value="Cancelled">Cancelled</option>
                    <option value="Rescheduled">Rescheduled</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-neutral-700 dark:text-neutral-300">
                    Video Status
                  </label>
                  <select
                    value={videoStatus === 'Approved' ? 'Uploaded' : videoStatus === 'Pending Review' ? 'Not Uploaded' : videoStatus}
                    onChange={(e) => setVideoStatus(e.target.value as VideoStatus)}
                    className="w-full rounded-lg border border-neutral-300 bg-white px-3.5 py-2 text-sm dark:border-[#2C2C35] dark:bg-[#0B0B0E]"
                  >
                    <option value="Not Uploaded">Pending Video</option>
                    <option value="Uploaded">Video Uploaded</option>
                  </select>
                </div>
                {promotionStatus === 'Completed' && videoStatus !== 'Uploaded' && videoStatus !== 'Approved' && (
                  <div className="flex items-center justify-between rounded-lg border border-[#C9A227]/35 bg-[#C9A227]/8 px-3.5 py-2.5 text-xs sm:col-span-2">
                    <span className="text-neutral-700 dark:text-neutral-200">
                      Promotion is completed. Mark the video as uploaded once posted.
                    </span>
                    <button
                      type="button"
                      onClick={() => setVideoStatus('Uploaded')}
                      className="font-semibold text-[#A68218] hover:text-[#C9A227] whitespace-nowrap shrink-0 dark:text-[#E5C158]"
                    >
                      Mark Uploaded
                    </button>
                  </div>
                )}
                <div>
                  <label className="mb-1 block text-xs font-medium text-neutral-700 dark:text-neutral-300">
                    Assigned Member
                  </label>
                  <select
                    value={assignedMemberId}
                    onChange={(e) => setAssignedMemberId(e.target.value)}
                    className="w-full rounded-lg border border-neutral-300 bg-white px-3.5 py-2 text-sm dark:border-[#2C2C35] dark:bg-[#0B0B0E]"
                  >
                    {users.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.name} {u.role === 'OWNER' ? '(Owner)' : ''}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-medium text-neutral-700 dark:text-neutral-300">
                    Additional Notes
                  </label>
                  <textarea
                    rows={3}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    className="w-full rounded-lg border border-neutral-300 bg-white px-3.5 py-2 text-sm dark:border-[#2C2C35] dark:bg-[#0B0B0E]"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 border-t border-neutral-200 pt-4 dark:border-[#222229]">
                <button
                  type="button"
                  onClick={() => setEditing(false)}
                  className="rounded-lg border border-neutral-300 px-4 py-2 text-xs font-medium text-neutral-700 dark:border-[#2C2C35] dark:text-neutral-300"
                >
                  Cancel
                </button>
                <button type="submit" disabled={saving} className="gold-button rounded-lg px-5 py-2 text-xs">
                  {saving ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
