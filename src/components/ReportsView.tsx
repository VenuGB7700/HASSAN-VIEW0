import React, { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Download, FileSpreadsheet, FileText, Printer } from 'lucide-react';
import type { PaymentTransaction, Promotion, UserProfile } from '../types';
import {
  exportAllReportsExcel,
  exportPaymentsCsv,
  exportPaymentsExcel,
  exportPromotionsCsv,
  exportPromotionsExcel,
  exportReportPdf,
  formatCurrency,
  todayISO,
} from '../lib/format';

interface ReportsViewProps {
  currentUser: UserProfile;
  ownerName: string;
  currencySymbol: string;
  promotions: Promotion[];
  payments: PaymentTransaction[];
  users: UserProfile[];
  onToast: (type: 'success' | 'error' | 'info', message: string) => void;
}

export const ReportsView: React.FC<ReportsViewProps> = ({
  currentUser,
  ownerName,
  currencySymbol,
  promotions,
  payments,
  users,
  onToast,
}) => {
  const canExport = currentUser.role === 'OWNER' || currentUser.permissions.canExportReports;
  const today = todayISO();
  const currentMonth = today.slice(0, 7);

  const stats = useMemo(() => {
    const active = promotions.filter((p) => p.promotionStatus !== 'Cancelled');
    const completed = promotions.filter((p) => p.promotionStatus === 'Completed').length;
    const cancelled = promotions.filter((p) => p.promotionStatus === 'Cancelled').length;
    const pendingPromos = active.filter((p) => p.promotionStatus !== 'Completed').length;
    const monthlyPromos = promotions.filter((p) => p.promotionDate.startsWith(currentMonth)).length;

    const totalAmount = active.reduce((s, p) => s + p.promotionAmount, 0);
    const received = active.reduce((s, p) => s + p.amountReceived, 0);
    const pending = active.reduce((s, p) => s + p.amountPending, 0);
    const partial = active
      .filter((p) => p.paymentStatus === 'Partially Received')
      .reduce((s, p) => s + p.amountReceived, 0);

    const monthlyCollection = payments
      .filter((tx) => tx.paymentDate.startsWith(currentMonth))
      .reduce((s, tx) => s + tx.amount, 0);
    const dailyCollection = payments
      .filter((tx) => tx.paymentDate === today)
      .reduce((s, tx) => s + tx.amount, 0);

    return {
      totalPromos: promotions.length,
      completed,
      cancelled,
      pendingPromos,
      monthlyPromos,
      totalAmount,
      received,
      pending,
      partial,
      monthlyCollection,
      dailyCollection,
    };
  }, [promotions, payments, today, currentMonth]);

  const monthlyChartData = useMemo(() => {
    const map = new Map<string, number>();
    for (const tx of payments) {
      const m = tx.paymentDate.slice(0, 7);
      map.set(m, (map.get(m) || 0) + tx.amount);
    }
    return Array.from(map.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-12)
      .map(([month, amount]) => ({ month, amount }));
  }, [payments]);

  const receivedVsPendingData = useMemo(() => {
    const rows = [
      { name: 'Received', value: stats.received, color: '#22C55E' },
      { name: 'Pending', value: stats.pending, color: '#EF4444' },
    ].filter((r) => r.value > 0);
    return rows;
  }, [stats.received, stats.pending]);

  const statusBreakdown = useMemo(() => {
    const statuses = ['Scheduled', 'In Progress', 'Completed', 'Rescheduled', 'Cancelled'];
    return statuses
      .map((name) => ({
        name,
        count: promotions.filter((p) => p.promotionStatus === name).length,
      }))
      .filter((s) => s.count > 0);
  }, [promotions]);

  const memberPerformance = useMemo(() => {
    return users
      .map((u) => ({
        name: u.name.split(' ')[0],
        promotions: promotions.filter((p) => p.assignedMemberId === u.id).length,
        collected: payments
          .filter((tx) => tx.recordedBy === u.id)
          .reduce((s, tx) => s + tx.amount, 0),
      }))
      .filter((m) => m.promotions > 0 || m.collected > 0);
  }, [users, promotions, payments]);

  const handleExport = (action: () => void, label: string) => {
    try {
      action();
      onToast('success', `${label} exported.`);
    } catch {
      onToast('error', `Unable to export ${label}.`);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-2xl font-semibold text-neutral-900 dark:text-[#F5F5F2]">
            Reports & Export
          </h1>
          <p className="mt-1 text-sm text-neutral-500 dark:text-neutral-400">
            Live analytics calculated from your actual promotion and payment records.
          </p>
        </div>
      </div>

      {/* Summary Grid */}
      <section className="grid grid-cols-2 gap-3.5 md:grid-cols-4">
        {[
          { label: 'Total Promotions', value: String(stats.totalPromos) },
          { label: 'Completed', value: String(stats.completed) },
          { label: 'Pending Promotions', value: String(stats.pendingPromos) },
          { label: 'Cancelled', value: String(stats.cancelled) },
          { label: 'Monthly Promotions', value: String(stats.monthlyPromos) },
          { label: 'Total Value', value: formatCurrency(stats.totalAmount, currencySymbol) },
          { label: 'Monthly Collection', value: formatCurrency(stats.monthlyCollection, currencySymbol) },
          { label: 'Daily Collection', value: formatCurrency(stats.dailyCollection, currencySymbol) },
        ].map((item) => (
          <div
            key={item.label}
            className="rounded-xl border border-neutral-200 bg-white px-5 py-4 dark:border-[#23232B] dark:bg-[#101014]"
          >
            <p className="text-xs text-neutral-500 dark:text-neutral-400">{item.label}</p>
            <p className="mt-2 font-mono text-xl font-semibold tabular-nums text-neutral-900 dark:text-[#F5F5F2]">
              {item.value}
            </p>
          </div>
        ))}
      </section>

      {/* Export Controls */}
      {canExport && (
        <section className="no-print rounded-2xl border border-[#C9A227]/30 bg-white p-5 dark:bg-[#101014]">
          <h2 className="text-sm font-semibold text-neutral-900 dark:text-[#F5F5F2]">
            Export & Print Center
          </h2>
          <div className="mt-3 flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={() => handleExport(() => exportPromotionsExcel(promotions, currencySymbol), 'Promotions Excel')}
              className="gold-button flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              Promotions Excel
            </button>
            <button
              type="button"
              onClick={() => handleExport(() => exportPaymentsExcel(payments, currencySymbol), 'Payments Excel')}
              className="flex items-center gap-1.5 rounded-lg border border-[#C9A227]/45 px-3.5 py-2 text-xs font-medium text-[#A68218] hover:bg-[#C9A227]/10 dark:text-[#E5C158]"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              Payments Excel
            </button>
            <button
              type="button"
              onClick={() => handleExport(() => exportAllReportsExcel(promotions, payments, currencySymbol), 'All Reports Excel')}
              className="flex items-center gap-1.5 rounded-lg border border-[#C9A227]/45 px-3.5 py-2 text-xs font-medium text-[#A68218] hover:bg-[#C9A227]/10 dark:text-[#E5C158]"
            >
              <Download className="h-3.5 w-3.5" />
              All Reports Excel
            </button>
            <button
              type="button"
              onClick={() => handleExport(() => exportPromotionsCsv(promotions), 'Promotions CSV')}
              className="flex items-center gap-1.5 rounded-lg border border-neutral-300 px-3.5 py-2 text-xs font-medium text-neutral-700 hover:border-[#C9A227] dark:border-[#2C2C35] dark:text-neutral-200"
            >
              <FileText className="h-3.5 w-3.5" />
              Promotions CSV
            </button>
            <button
              type="button"
              onClick={() => handleExport(() => exportPaymentsCsv(payments), 'Payments CSV')}
              className="flex items-center gap-1.5 rounded-lg border border-neutral-300 px-3.5 py-2 text-xs font-medium text-neutral-700 hover:border-[#C9A227] dark:border-[#2C2C35] dark:text-neutral-200"
            >
              <FileText className="h-3.5 w-3.5" />
              Payments CSV
            </button>
            <button
              type="button"
              onClick={() => handleExport(() => exportReportPdf(promotions, payments, ownerName, currencySymbol), 'PDF Report')}
              className="flex items-center gap-1.5 rounded-lg border border-neutral-300 px-3.5 py-2 text-xs font-medium text-neutral-700 hover:border-[#C9A227] dark:border-[#2C2C35] dark:text-neutral-200"
            >
              <Download className="h-3.5 w-3.5" />
              Download PDF
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="flex items-center gap-1.5 rounded-lg border border-neutral-300 px-3.5 py-2 text-xs font-medium text-neutral-700 hover:border-[#C9A227] dark:border-[#2C2C35] dark:text-neutral-200"
            >
              <Printer className="h-3.5 w-3.5" />
              Print Report
            </button>
          </div>
        </section>
      )}

      {/* Charts */}
      <section className="grid gap-5 lg:grid-cols-2">
        <div className="rounded-2xl border border-neutral-200 bg-white p-5 dark:border-[#23232B] dark:bg-[#101014]">
          <h3 className="text-sm font-semibold text-neutral-900 dark:text-[#F5F5F2]">
            Monthly Payment Collection
          </h3>
          {monthlyChartData.length === 0 ? (
            <p className="py-16 text-center text-xs text-neutral-500">
              Record payments to populate monthly collection charts.
            </p>
          ) : (
            <div className="mt-4 h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={monthlyChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(160,160,170,0.2)" />
                  <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#9CA3AF' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#9CA3AF' }} />
                  <Tooltip
                    formatter={(val) => formatCurrency(Number(val), currencySymbol)}
                    contentStyle={{ background: '#111115', border: '1px solid #2A2A32', borderRadius: 8, fontSize: 12 }}
                  />
                  <Bar dataKey="amount" fill="#C9A227" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-neutral-200 bg-white p-5 dark:border-[#23232B] dark:bg-[#101014]">
          <h3 className="text-sm font-semibold text-neutral-900 dark:text-[#F5F5F2]">
            Received vs Pending Payments
          </h3>
          {receivedVsPendingData.length === 0 ? (
            <p className="py-16 text-center text-xs text-neutral-500">
              Add promotions with payment amounts to see the balance split.
            </p>
          ) : (
            <div className="mt-4 h-64">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={receivedVsPendingData}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={56}
                    outerRadius={88}
                    paddingAngle={3}
                  >
                    {receivedVsPendingData.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(val) => formatCurrency(Number(val), currencySymbol)}
                    contentStyle={{ background: '#111115', border: '1px solid #2A2A32', borderRadius: 8, fontSize: 12 }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-neutral-200 bg-white p-5 dark:border-[#23232B] dark:bg-[#101014]">
          <h3 className="text-sm font-semibold text-neutral-900 dark:text-[#F5F5F2]">
            Promotion Status Breakdown
          </h3>
          {statusBreakdown.length === 0 ? (
            <p className="py-16 text-center text-xs text-neutral-500">
              No promotions recorded yet.
            </p>
          ) : (
            <div className="mt-4 h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={statusBreakdown}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(160,160,170,0.2)" />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#9CA3AF' }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#9CA3AF' }} />
                  <Tooltip
                    contentStyle={{ background: '#111115', border: '1px solid #2A2A32', borderRadius: 8, fontSize: 12 }}
                  />
                  <Bar dataKey="count" fill="#E5C158" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-neutral-200 bg-white p-5 dark:border-[#23232B] dark:bg-[#101014]">
          <h3 className="text-sm font-semibold text-neutral-900 dark:text-[#F5F5F2]">
            Member-wise Promotions
          </h3>
          {memberPerformance.length === 0 ? (
            <p className="py-16 text-center text-xs text-neutral-500">
              Assign promotions to team members to compare workload.
            </p>
          ) : (
            <div className="mt-4 h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={memberPerformance}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(160,160,170,0.2)" />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#9CA3AF' }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#9CA3AF' }} />
                  <Tooltip
                    contentStyle={{ background: '#111115', border: '1px solid #2A2A32', borderRadius: 8, fontSize: 12 }}
                  />
                  <Bar dataKey="promotions" fill="#C9A227" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
