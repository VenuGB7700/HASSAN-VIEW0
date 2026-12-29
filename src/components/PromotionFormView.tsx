import React, { useMemo, useState } from 'react';
import { Calendar, Clock, Save } from 'lucide-react';
import type { NavPageId, PaymentStatus, PromotionStatus, UserProfile } from '../types';
import { apiRequest } from '../lib/api';
import type { ApiError } from '../lib/api';
import { formatCurrency, todayISO } from '../lib/format';
import { ConfirmDialog } from './ToastAndConfirm';

interface PromotionFormViewProps {
  currentUser: UserProfile;
  users: UserProfile[];
  currencySymbol: string;
  defaultDuration: string;
  onCreated: () => Promise<void>;
  onNavigate: (page: NavPageId) => void;
  onToast: (type: 'success' | 'error' | 'info', message: string) => void;
}

export const PromotionFormView: React.FC<PromotionFormViewProps> = ({
  currentUser,
  users,
  currencySymbol,
  defaultDuration,
  onCreated,
  onNavigate,
  onToast,
}) => {
  const [shopName, setShopName] = useState('');
  const [promotionDate, setPromotionDate] = useState(todayISO());
  const [promotionTime, setPromotionTime] = useState('10:00');
  const [duration, setDuration] = useState(defaultDuration || '60 mins');
  const [promotionAmount, setPromotionAmount] = useState('');
  const [amountReceived, setAmountReceived] = useState('0');
  const [paymentMethod, setPaymentMethod] = useState('UPI');
  const [promotionStatus, setPromotionStatus] = useState<PromotionStatus>('Scheduled');
  const [assignedMemberId, setAssignedMemberId] = useState(currentUser.id);
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [duplicateMsg, setDuplicateMsg] = useState<string | null>(null);

  const calc = useMemo(() => {
    const total = Math.max(0, Number(promotionAmount) || 0);
    const recv = Math.max(0, Number(amountReceived) || 0);
    const pending = Math.max(0, Math.round((total - recv) * 100) / 100);
    let status: PaymentStatus = 'Pending';
    if (total > 0 && recv >= total) status = 'Received';
    else if (recv > 0) status = 'Partially Received';
    return { total, recv, pending, status };
  }, [promotionAmount, amountReceived]);

  const submitPayload = async (confirmDuplicate = false) => {
    setError('');
    if (!shopName.trim()) {
      setError('Shop Name is required.');
      return;
    }
    if (calc.total < 0 || calc.recv > calc.total) {
      setError('Amount received cannot be greater than total promotion amount.');
      return;
    }
    setSubmitting(true);
    try {
      await apiRequest('/api/promotions', {
        method: 'POST',
        body: JSON.stringify({
          shopName: shopName.trim(),
          promotionDate,
          promotionTime,
          duration: duration.trim() || '60 mins',
          promotionAmount: calc.total,
          amountReceived: calc.recv,
          paymentMethod,
          promotionStatus,
          assignedMemberId: assignedMemberId || currentUser.id,
          notes: notes.trim(),
          confirmDuplicate,
        }),
      });
      await onCreated();
      onToast('success', `Promotion for ${shopName.trim()} saved to ${promotionDate}.`);
      setShopName('');
      setPromotionAmount('');
      setAmountReceived('0');
      setNotes('');
      setDuplicateMsg(null);
      onNavigate('home');
    } catch (err) {
      const apiErr = err as ApiError;
      if (apiErr.status === 409 && apiErr.data?.duplicate) {
        setDuplicateMsg(apiErr.message);
      } else {
        setError(apiErr.message || 'Unable to save promotion.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void submitPayload(false);
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-neutral-900 dark:text-[#F5F5F2]">
          Add New Promotion
        </h1>
        <p className="mt-1 text-sm text-neutral-500 dark:text-neutral-400">
          Pending balance and payment status calculate automatically and update the dashboard schedule immediately.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="space-y-6 rounded-2xl border border-neutral-200 bg-white p-6 dark:border-[#23232B] dark:bg-[#101014] sm:p-8"
      >
        {error && (
          <div className="rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-600 dark:text-red-300">
            {error}
          </div>
        )}

        <div className="grid gap-5 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="mb-1.5 block text-xs font-medium text-neutral-700 dark:text-neutral-300">
              Shop Name *
            </label>
            <input
              type="text"
              value={shopName}
              onChange={(e) => setShopName(e.target.value)}
              placeholder="e.g., Sri Lakshmi Silks"
              required
              className="w-full rounded-lg border border-neutral-300 bg-white px-3.5 py-2.5 text-sm text-neutral-900 focus:border-[#C9A227] focus:outline-none dark:border-[#2C2C35] dark:bg-[#0B0B0E] dark:text-[#F5F5F2]"
            />
          </div>

          <div>
            <label className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-neutral-700 dark:text-neutral-300">
              <Calendar className="h-3.5 w-3.5 text-[#C9A227]" />
              Promotion Date *
            </label>
            <input
              type="date"
              value={promotionDate}
              onChange={(e) => setPromotionDate(e.target.value)}
              required
              className="w-full rounded-lg border border-neutral-300 bg-white px-3.5 py-2.5 font-mono text-sm dark:border-[#2C2C35] dark:bg-[#0B0B0E]"
            />
          </div>

          <div>
            <label className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-neutral-700 dark:text-neutral-300">
              <Clock className="h-3.5 w-3.5 text-[#C9A227]" />
              Promotion Time *
            </label>
            <input
              type="time"
              value={promotionTime}
              onChange={(e) => setPromotionTime(e.target.value)}
              required
              className="w-full rounded-lg border border-neutral-300 bg-white px-3.5 py-2.5 font-mono text-sm dark:border-[#2C2C35] dark:bg-[#0B0B0E]"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-neutral-700 dark:text-neutral-300">
              Promotion Duration
            </label>
            <select
              value={duration}
              onChange={(e) => setDuration(e.target.value)}
              className="w-full rounded-lg border border-neutral-300 bg-white px-3.5 py-2.5 text-sm dark:border-[#2C2C35] dark:bg-[#0B0B0E]"
            >
              <option value="30 mins">30 mins</option>
              <option value="45 mins">45 mins</option>
              <option value="60 mins">60 mins</option>
              <option value="90 mins">90 mins</option>
              <option value="2 hours">2 hours</option>
              <option value="Half Day">Half Day</option>
              <option value="Full Day">Full Day</option>
            </select>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-neutral-700 dark:text-neutral-300">
              Promotion Status
            </label>
            <select
              value={promotionStatus}
              onChange={(e) => setPromotionStatus(e.target.value as PromotionStatus)}
              className="w-full rounded-lg border border-neutral-300 bg-white px-3.5 py-2.5 text-sm dark:border-[#2C2C35] dark:bg-[#0B0B0E]"
            >
              <option value="Scheduled">Scheduled</option>
              <option value="In Progress">In Progress</option>
              <option value="Completed">Completed</option>
              <option value="Rescheduled">Rescheduled</option>
              <option value="Cancelled">Cancelled</option>
            </select>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-neutral-700 dark:text-neutral-300">
              Promotion Amount ({currencySymbol}) *
            </label>
            <input
              type="number"
              min="0"
              step="any"
              value={promotionAmount}
              onChange={(e) => setPromotionAmount(e.target.value)}
              placeholder="2000"
              required
              className="w-full rounded-lg border border-neutral-300 bg-white px-3.5 py-2.5 font-mono text-sm tabular-nums dark:border-[#2C2C35] dark:bg-[#0B0B0E]"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-neutral-700 dark:text-neutral-300">
              Amount Received ({currencySymbol})
            </label>
            <input
              type="number"
              min="0"
              step="any"
              value={amountReceived}
              onChange={(e) => setAmountReceived(e.target.value)}
              placeholder="0"
              className="w-full rounded-lg border border-neutral-300 bg-white px-3.5 py-2.5 font-mono text-sm tabular-nums dark:border-[#2C2C35] dark:bg-[#0B0B0E]"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-neutral-700 dark:text-neutral-300">
              Assigned Team Member
            </label>
            <select
              value={assignedMemberId}
              onChange={(e) => setAssignedMemberId(e.target.value)}
              className="w-full rounded-lg border border-neutral-300 bg-white px-3.5 py-2.5 text-sm dark:border-[#2C2C35] dark:bg-[#0B0B0E]"
            >
              {users.filter((u) => u.active).map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name} {u.role === 'OWNER' ? '(Owner)' : ''}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-neutral-700 dark:text-neutral-300">
              Initial Payment Method
            </label>
            <select
              value={paymentMethod}
              onChange={(e) => setPaymentMethod(e.target.value)}
              className="w-full rounded-lg border border-neutral-300 bg-white px-3.5 py-2.5 text-sm dark:border-[#2C2C35] dark:bg-[#0B0B0E]"
            >
              <option value="UPI">UPI</option>
              <option value="Cash">Cash</option>
              <option value="Bank Transfer">Bank Transfer</option>
              <option value="Card">Card</option>
            </select>
          </div>

          <div className="sm:col-span-2">
            <label className="mb-1.5 block text-xs font-medium text-neutral-700 dark:text-neutral-300">
              Additional Notes
            </label>
            <textarea
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Location notes, special instructions, deliverables..."
              className="w-full rounded-lg border border-neutral-300 bg-white px-3.5 py-2.5 text-sm dark:border-[#2C2C35] dark:bg-[#0B0B0E]"
            />
          </div>
        </div>

        {/* Live Payment Calculation Strip */}
        <div className="grid grid-cols-3 gap-4 border-y border-neutral-200 py-4 dark:border-[#222229]">
          <div>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">Amount Pending</p>
            <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-neutral-900 dark:text-[#F5F5F2]">
              {formatCurrency(calc.pending, currencySymbol)}
            </p>
          </div>
          <div>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">Payment Status</p>
            <p
              className={`mt-1 text-sm font-semibold ${
                calc.status === 'Received'
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : calc.status === 'Partially Received'
                    ? 'text-amber-600 dark:text-[#E5C158]'
                    : 'text-red-600 dark:text-red-400'
              }`}
            >
              {calc.status}
            </p>
          </div>
          <div>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">Total Entered</p>
            <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-[#A68218] dark:text-[#E5C158]">
              {formatCurrency(calc.total, currencySymbol)}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-3">
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className="rounded-lg border border-neutral-300 px-4 py-2.5 text-sm font-medium text-neutral-700 hover:bg-neutral-100 dark:border-[#2C2C35] dark:text-neutral-300 dark:hover:bg-[#1B1B22]"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="gold-button flex items-center gap-2 rounded-lg px-6 py-2.5 text-sm"
          >
            <Save className="h-4 w-4" />
            {submitting ? 'Saving...' : 'Save Promotion'}
          </button>
        </div>
      </form>

      <ConfirmDialog
        open={Boolean(duplicateMsg)}
        title="Duplicate Shop Promotion Detected"
        description={`${duplicateMsg || ''} Do you still want to schedule another promotion for this shop on the same date?`}
        confirmLabel="Save Anyway"
        cancelLabel="Review Details"
        loading={submitting}
        onCancel={() => setDuplicateMsg(null)}
        onConfirm={() => void submitPayload(true)}
      />
    </div>
  );
};
