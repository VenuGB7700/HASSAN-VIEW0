import React, { useMemo, useState } from 'react';
import { CreditCard, History, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import type { PaymentStatus, PaymentTransaction, Promotion, UserProfile } from '../types';
import { apiRequest } from '../lib/api';
import {
  formatCurrency,
  formatDisplayDate,
  formatDisplayTime,
  isPaymentOverdue,
  todayISO,
} from '../lib/format';
import { paymentStatusClass } from './PromotionModals';
import { ConfirmDialog } from './ToastAndConfirm';

interface PaymentsViewProps {
  mode: 'all' | 'pending';
  currentUser: UserProfile;
  promotions: Promotion[];
  payments: PaymentTransaction[];
  currencySymbol: string;
  overdueReminderDays: number;
  globalSearch: string;
  initialPaymentPromo?: Promotion | null;
  onClearInitialPromo?: () => void;
  onChanged: () => Promise<void>;
  onToast: (type: 'success' | 'error' | 'info', message: string) => void;
}

const PAGE_SIZE = 10;

export const PaymentsView: React.FC<PaymentsViewProps> = ({
  mode,
  currentUser,
  promotions,
  payments,
  currencySymbol,
  overdueReminderDays,
  globalSearch,
  initialPaymentPromo,
  onClearInitialPromo,
  onChanged,
  onToast,
}) => {
  const [statusFilter, setStatusFilter] = useState<'All' | PaymentStatus>(
    mode === 'pending' ? 'Pending' : 'All',
  );
  const [search, setSearch] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [page, setPage] = useState(1);

  const [addPromo, setAddPromo] = useState<Promotion | null>(initialPaymentPromo || null);
  const [payAmount, setPayAmount] = useState('');
  const [payDate, setPayDate] = useState(todayISO());
  const [payTime, setPayTime] = useState(() => {
    const d = new Date();
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  });
  const [payMethod, setPayMethod] = useState('UPI');
  const [payNote, setPayNote] = useState('');
  const [savingPay, setSavingPay] = useState(false);

  const [historyPromo, setHistoryPromo] = useState<Promotion | null>(null);
  const [editingTx, setEditingTx] = useState<PaymentTransaction | null>(null);
  const [editAmount, setEditAmount] = useState('');
  const [editMethod, setEditMethod] = useState('');
  const [editNote, setEditNote] = useState('');
  const [deleteTx, setDeleteTx] = useState<PaymentTransaction | null>(null);
  const [deleting, setDeleting] = useState(false);

  const canManage = currentUser.role === 'OWNER' || currentUser.permissions.canManagePayments;
  const canDelete = currentUser.role === 'OWNER' || currentUser.permissions.canDeletePayments;

  const activePromotions = useMemo(
    () => promotions.filter((p) => p.promotionStatus !== 'Cancelled'),
    [promotions],
  );

  const summary = useMemo(() => {
    const totalValue = activePromotions.reduce((s, p) => s + p.promotionAmount, 0);
    const totalReceived = activePromotions.reduce((s, p) => s + p.amountReceived, 0);
    const totalPending = activePromotions.reduce((s, p) => s + p.amountPending, 0);
    const partialTotal = activePromotions
      .filter((p) => p.paymentStatus === 'Partially Received')
      .reduce((s, p) => s + p.amountReceived, 0);
    const fullyPaidCount = activePromotions.filter((p) => p.paymentStatus === 'Received').length;
    const pendingCount = activePromotions.filter((p) => p.amountPending > 0).length;
    return { totalValue, totalReceived, totalPending, partialTotal, fullyPaidCount, pendingCount };
  }, [activePromotions]);

  const lastPayMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const tx of payments) {
      const existing = map.get(tx.promotionId);
      if (!existing || tx.paymentDate > existing) {
        map.set(tx.promotionId, tx.paymentDate);
      }
    }
    return map;
  }, [payments]);

  const queryText = (search || globalSearch).trim().toLowerCase();

  const filtered = useMemo(() => {
    return activePromotions.filter((p) => {
      if (mode === 'pending' && p.amountPending <= 0) return false;
      if (statusFilter !== 'All' && p.paymentStatus !== statusFilter) return false;
      if (fromDate && p.promotionDate < fromDate) return false;
      if (toDate && p.promotionDate > toDate) return false;
      if (queryText && !p.shopName.toLowerCase().includes(queryText)) return false;
      return true;
    });
  }, [activePromotions, mode, statusFilter, fromDate, toDate, queryText]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginated = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const openAddPayment = (promo: Promotion) => {
    setAddPromo(promo);
    setPayAmount(promo.amountPending > 0 ? String(promo.amountPending) : '');
    setPayDate(todayISO());
    const d = new Date();
    setPayTime(`${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`);
    setPayMethod('UPI');
    setPayNote('');
  };

  const closeAddPayment = () => {
    setAddPromo(null);
    onClearInitialPromo?.();
  };

  const handleAddPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!addPromo) return;
    const amt = Number(payAmount);
    if (!amt || amt <= 0) {
      onToast('error', 'Enter a positive payment amount.');
      return;
    }
    setSavingPay(true);
    try {
      await apiRequest('/api/payments', {
        method: 'POST',
        body: JSON.stringify({
          promotionId: addPromo.id,
          amount: amt,
          paymentDate: payDate,
          paymentTime: payTime,
          method: payMethod,
          note: payNote.trim(),
        }),
      });
      await onChanged();
      onToast('success', `Recorded ${formatCurrency(amt, currencySymbol)} for ${addPromo.shopName}.`);
      closeAddPayment();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Unable to add payment.');
    } finally {
      setSavingPay(false);
    }
  };

  const handleEditTxSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTx) return;
    const amt = Number(editAmount);
    if (!amt || amt <= 0) {
      onToast('error', 'Amount must be greater than zero.');
      return;
    }
    try {
      await apiRequest(`/api/payments/${editingTx.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          amount: amt,
          method: editMethod,
          note: editNote.trim(),
        }),
      });
      await onChanged();
      onToast('success', 'Payment entry updated.');
      setEditingTx(null);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Unable to update payment.');
    }
  };

  const handleDeleteTxConfirm = async () => {
    if (!deleteTx) return;
    setDeleting(true);
    try {
      await apiRequest(`/api/payments/${deleteTx.id}`, { method: 'DELETE' });
      await onChanged();
      onToast('success', 'Payment entry removed and balance recalculated.');
      setDeleteTx(null);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Unable to delete payment.');
    } finally {
      setDeleting(false);
    }
  };

  const historyList = historyPromo
    ? payments
        .filter((tx) => tx.promotionId === historyPromo.id)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    : [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-neutral-900 dark:text-[#F5F5F2]">
          {mode === 'pending' ? 'Pending Payments' : 'Payment Management'}
        </h1>
        <p className="mt-1 text-sm text-neutral-500 dark:text-neutral-400">
          Every partial and full payment is stored as an individual ledger entry linked to its promotion.
        </p>
      </div>

      {/* 6 Summary Cards */}
      <section className="grid grid-cols-2 gap-3.5 lg:grid-cols-3">
        {[
          { label: 'Total Promotion Value', val: formatCurrency(summary.totalValue, currencySymbol) },
          {
            label: 'Total Amount Received',
            val: formatCurrency(summary.totalReceived, currencySymbol),
            cls: 'text-emerald-600 dark:text-emerald-400',
          },
          {
            label: 'Total Pending Amount',
            val: formatCurrency(summary.totalPending, currencySymbol),
            cls: summary.totalPending > 0 ? 'text-red-600 dark:text-red-400' : undefined,
          },
          {
            label: 'Partially Received Amount',
            val: formatCurrency(summary.partialTotal, currencySymbol),
            cls: summary.partialTotal > 0 ? 'text-amber-600 dark:text-[#E5C158]' : undefined,
          },
          { label: 'Fully Paid Promotions', val: String(summary.fullyPaidCount) },
          { label: 'Pending Payments Count', val: String(summary.pendingCount) },
        ].map((card) => (
          <div
            key={card.label}
            className="rounded-xl border border-neutral-200 bg-white px-5 py-4 dark:border-[#23232B] dark:bg-[#101014]"
          >
            <p className="text-xs text-neutral-500 dark:text-neutral-400">{card.label}</p>
            <p
              className={`mt-2 font-mono text-xl font-semibold tabular-nums ${
                card.cls || 'text-neutral-900 dark:text-[#F5F5F2]'
              }`}
            >
              {card.val}
            </p>
          </div>
        ))}
      </section>

      {/* Filter & Payment Table */}
      <section className="rounded-2xl border border-neutral-200 bg-white dark:border-[#23232B] dark:bg-[#101014]">
        <div className="flex flex-col gap-3 border-b border-neutral-200 p-4 dark:border-[#222229] xl:flex-row xl:items-center xl:justify-between">
          <div className="flex flex-wrap items-center gap-1 rounded-lg bg-neutral-100 p-1 dark:bg-[#09090C]">
            {(['All', 'Received', 'Partially Received', 'Pending'] as const).map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => {
                  setStatusFilter(status);
                  setPage(1);
                }}
                className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 ${
                  statusFilter === status
                    ? 'bg-white text-neutral-900 shadow-xs dark:bg-[#1C1C23] dark:text-[#E5C158]'
                    : 'text-neutral-600 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-white'
                }`}
              >
                {status}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              aria-label="From date"
              className="rounded-lg border border-neutral-300 bg-white px-2.5 py-1.5 font-mono text-xs dark:border-[#2C2C35] dark:bg-[#0B0B0E]"
            />
            <span className="text-xs text-neutral-400">to</span>
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              aria-label="To date"
              className="rounded-lg border border-neutral-300 bg-white px-2.5 py-1.5 font-mono text-xs dark:border-[#2C2C35] dark:bg-[#0B0B0E]"
            />
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-neutral-400" />
              <input
                type="search"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search shop..."
                className="w-40 rounded-lg border border-neutral-300 bg-white py-1.5 pl-8 pr-3 text-xs focus:border-[#C9A227] focus:outline-none dark:border-[#2C2C35] dark:bg-[#0B0B0E]"
              />
            </div>
          </div>
        </div>

        {paginated.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
            <CreditCard className="h-9 w-9 text-neutral-400 dark:text-neutral-600" />
            <p className="mt-3 text-sm font-medium text-neutral-900 dark:text-neutral-200">
              No matching payment records
            </p>
            <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
              Adjust your filters or add a promotion to start tracking payments.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-neutral-200 text-xs font-medium text-neutral-500 dark:border-[#222229] dark:text-neutral-400">
                  <th className="px-5 py-3.5">Shop Name</th>
                  <th className="px-4 py-3.5">Promotion Date</th>
                  <th className="px-4 py-3.5 text-right">Total</th>
                  <th className="px-4 py-3.5 text-right">Received</th>
                  <th className="px-4 py-3.5 text-right">Pending</th>
                  <th className="px-4 py-3.5">Status</th>
                  <th className="px-4 py-3.5">Last Payment</th>
                  <th className="px-5 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100 dark:divide-[#1D1D24]">
                {paginated.map((p) => {
                  const overdue = isPaymentOverdue(p, overdueReminderDays);
                  const lastDate = lastPayMap.get(p.id);
                  return (
                    <tr key={p.id} className="hover:bg-neutral-50 dark:hover:bg-[#16161C]">
                      <td className="px-5 py-3.5 font-medium text-neutral-900 dark:text-[#F5F5F2]">
                        {p.shopName}
                        {overdue && (
                          <span className="ml-2 text-xs font-medium text-red-600 dark:text-red-400">
                            Overdue
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3.5 font-mono text-xs tabular-nums text-neutral-600 dark:text-neutral-300">
                        {formatDisplayDate(p.promotionDate)}
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono text-xs tabular-nums text-neutral-900 dark:text-neutral-100">
                        {formatCurrency(p.promotionAmount, currencySymbol)}
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono text-xs tabular-nums text-emerald-600 dark:text-emerald-400">
                        {formatCurrency(p.amountReceived, currencySymbol)}
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono text-xs font-medium tabular-nums text-red-600 dark:text-red-400">
                        {formatCurrency(p.amountPending, currencySymbol)}
                      </td>
                      <td className={`px-4 py-3.5 text-xs ${paymentStatusClass(p.paymentStatus)}`}>
                        {p.paymentStatus}
                      </td>
                      <td className="px-4 py-3.5 font-mono text-xs tabular-nums text-neutral-500 dark:text-neutral-400">
                        {lastDate ? formatDisplayDate(lastDate) : '—'}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <div className="flex items-center justify-end gap-2.5">
                          {canManage && p.amountPending > 0 && (
                            <button
                              type="button"
                              onClick={() => openAddPayment(p)}
                              className="flex items-center gap-1 text-xs font-semibold text-[#A68218] hover:text-[#C9A227] whitespace-nowrap dark:text-[#E5C158]"
                            >
                              <Plus className="h-3.5 w-3.5" />
                              Add
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setHistoryPromo(p)}
                            className="flex items-center gap-1 text-xs font-medium text-neutral-600 hover:text-neutral-900 whitespace-nowrap dark:text-neutral-300 dark:hover:text-white"
                          >
                            <History className="h-3.5 w-3.5" />
                            History
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-neutral-200 px-5 py-3 text-xs text-neutral-500 dark:border-[#222229] dark:text-neutral-400">
            <span className="font-mono tabular-nums">
              Page {safePage} of {totalPages}
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage((x) => Math.max(1, x - 1))}
                className="rounded border border-neutral-300 px-2.5 py-1 disabled:opacity-40 dark:border-[#2C2C35]"
              >
                Prev
              </button>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage((x) => Math.min(totalPages, x + 1))}
                className="rounded border border-neutral-300 px-2.5 py-1 disabled:opacity-40 dark:border-[#2C2C35]"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Add Payment Modal */}
      {addPromo && (
        <div className="fixed inset-0 z-[75] flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-neutral-200 bg-white p-6 dark:border-[#282830] dark:bg-[#101014]">
            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-lg font-semibold text-neutral-900 dark:text-[#F5F5F2]">
                  Record Payment
                </h3>
                <p className="mt-0.5 text-xs text-neutral-500 dark:text-neutral-400">
                  {addPromo.shopName} · Pending:{' '}
                  <span className="font-mono font-semibold text-red-600 dark:text-red-400">
                    {formatCurrency(addPromo.amountPending, currencySymbol)}
                  </span>
                </p>
              </div>
              <button type="button" onClick={closeAddPayment} className="text-neutral-400 hover:text-neutral-800 dark:hover:text-white">
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleAddPayment} className="mt-5 space-y-4">
              <div>
                <label className="mb-1 block text-xs font-medium text-neutral-700 dark:text-neutral-300">
                  Payment Amount ({currencySymbol})
                </label>
                <input
                  type="number"
                  min="0.01"
                  max={addPromo.amountPending}
                  step="any"
                  value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value)}
                  required
                  className="w-full rounded-lg border border-neutral-300 bg-white px-3.5 py-2 font-mono text-sm tabular-nums dark:border-[#2C2C35] dark:bg-[#0B0B0E]"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-neutral-700 dark:text-neutral-300">
                    Date
                  </label>
                  <input
                    type="date"
                    value={payDate}
                    onChange={(e) => setPayDate(e.target.value)}
                    required
                    className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 font-mono text-xs dark:border-[#2C2C35] dark:bg-[#0B0B0E]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-neutral-700 dark:text-neutral-300">
                    Time
                  </label>
                  <input
                    type="time"
                    value={payTime}
                    onChange={(e) => setPayTime(e.target.value)}
                    required
                    className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 font-mono text-xs dark:border-[#2C2C35] dark:bg-[#0B0B0E]"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-neutral-700 dark:text-neutral-300">
                  Method
                </label>
                <select
                  value={payMethod}
                  onChange={(e) => setPayMethod(e.target.value)}
                  className="w-full rounded-lg border border-neutral-300 bg-white px-3.5 py-2 text-sm dark:border-[#2C2C35] dark:bg-[#0B0B0E]"
                >
                  <option value="UPI">UPI</option>
                  <option value="Cash">Cash</option>
                  <option value="Bank Transfer">Bank Transfer</option>
                  <option value="Card">Card</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-neutral-700 dark:text-neutral-300">
                  Note (optional)
                </label>
                <input
                  type="text"
                  value={payNote}
                  onChange={(e) => setPayNote(e.target.value)}
                  placeholder="Reference ID or installment note"
                  className="w-full rounded-lg border border-neutral-300 bg-white px-3.5 py-2 text-sm dark:border-[#2C2C35] dark:bg-[#0B0B0E]"
                />
              </div>
              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={closeAddPayment}
                  className="rounded-lg border border-neutral-300 px-4 py-2 text-xs font-medium dark:border-[#2C2C35]"
                >
                  Cancel
                </button>
                <button type="submit" disabled={savingPay} className="gold-button rounded-lg px-5 py-2 text-xs">
                  {savingPay ? 'Saving...' : 'Save Payment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Payment History Modal */}
      {historyPromo && (
        <div className="fixed inset-0 z-[72] flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs">
          <div className="max-h-[88vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-neutral-200 bg-white p-6 dark:border-[#282830] dark:bg-[#101014]">
            <div className="flex items-start justify-between border-b border-neutral-200 pb-4 dark:border-[#222229]">
              <div>
                <h3 className="text-lg font-semibold text-neutral-900 dark:text-[#F5F5F2]">
                  {historyPromo.shopName} — Payment Ledger
                </h3>
                <p className="mt-1 font-mono text-xs tabular-nums text-neutral-500 dark:text-neutral-400">
                  Total {formatCurrency(historyPromo.promotionAmount, currencySymbol)} · Received{' '}
                  {formatCurrency(historyPromo.amountReceived, currencySymbol)} · Pending{' '}
                  {formatCurrency(historyPromo.amountPending, currencySymbol)}
                </p>
              </div>
              <button type="button" onClick={() => setHistoryPromo(null)} className="text-neutral-400 hover:text-neutral-800 dark:hover:text-white">
                <X className="h-5 w-5" />
              </button>
            </div>

            {historyList.length === 0 ? (
              <p className="py-10 text-center text-sm text-neutral-500 dark:text-neutral-400">
                No payment transactions recorded yet.
              </p>
            ) : (
              <div className="mt-2 divide-y divide-neutral-200 dark:divide-[#222229]">
                {historyList.map((tx) => (
                  <div key={tx.id} className="flex items-center justify-between gap-4 py-3.5 text-sm">
                    <div>
                      <p className="font-medium text-neutral-900 dark:text-[#F5F5F2]">
                        {tx.method}
                        {tx.note ? ` · ${tx.note}` : ''}
                      </p>
                      <p className="mt-0.5 font-mono text-xs tabular-nums text-neutral-500 dark:text-neutral-400">
                        {formatDisplayDate(tx.paymentDate)} · {formatDisplayTime(tx.paymentTime)} · by {tx.recordedByName}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="font-mono font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                        {formatCurrency(tx.amount, currencySymbol)}
                      </span>
                      {canManage && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingTx(tx);
                            setEditAmount(String(tx.amount));
                            setEditMethod(tx.method);
                            setEditNote(tx.note);
                          }}
                          aria-label="Edit payment entry"
                          className="text-neutral-400 hover:text-[#C9A227]"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                      )}
                      {canDelete && (
                        <button
                          type="button"
                          onClick={() => setDeleteTx(tx)}
                          aria-label="Delete payment entry"
                          className="text-neutral-400 hover:text-red-500"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Edit Single Payment Transaction Modal */}
      {editingTx && (
        <div className="fixed inset-0 z-[78] flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-sm rounded-2xl border border-neutral-200 bg-white p-6 dark:border-[#282830] dark:bg-[#101014]">
            <h3 className="text-base font-semibold text-neutral-900 dark:text-[#F5F5F2]">
              Edit Payment Entry
            </h3>
            <form onSubmit={handleEditTxSave} className="mt-4 space-y-3.5">
              <div>
                <label className="mb-1 block text-xs font-medium text-neutral-700 dark:text-neutral-300">
                  Amount ({currencySymbol})
                </label>
                <input
                  type="number"
                  min="0.01"
                  step="any"
                  value={editAmount}
                  onChange={(e) => setEditAmount(e.target.value)}
                  required
                  className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 font-mono text-sm dark:border-[#2C2C35] dark:bg-[#0B0B0E]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-neutral-700 dark:text-neutral-300">
                  Method
                </label>
                <input
                  type="text"
                  value={editMethod}
                  onChange={(e) => setEditMethod(e.target.value)}
                  className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm dark:border-[#2C2C35] dark:bg-[#0B0B0E]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-neutral-700 dark:text-neutral-300">
                  Note
                </label>
                <input
                  type="text"
                  value={editNote}
                  onChange={(e) => setEditNote(e.target.value)}
                  className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm dark:border-[#2C2C35] dark:bg-[#0B0B0E]"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setEditingTx(null)} className="rounded-lg border border-neutral-300 px-3.5 py-1.5 text-xs dark:border-[#2C2C35]">
                  Cancel
                </button>
                <button type="submit" className="gold-button rounded-lg px-4 py-1.5 text-xs">
                  Update
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTx)}
        title="Delete Payment Entry?"
        description={`Remove the ${deleteTx ? formatCurrency(deleteTx.amount, currencySymbol) : ''} entry for ${deleteTx?.shopName || ''}? The promotion pending balance will recalculate automatically.`}
        confirmLabel="Delete Entry"
        destructive
        loading={deleting}
        onCancel={() => setDeleteTx(null)}
        onConfirm={() => void handleDeleteTxConfirm()}
      />
    </div>
  );
};
