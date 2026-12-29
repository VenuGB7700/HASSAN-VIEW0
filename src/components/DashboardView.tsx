import React, { useEffect, useMemo, useState } from 'react';
import { CalendarDays, Plus, Search } from 'lucide-react';
import type { NavPageId, Promotion, UserProfile } from '../types';
import {
  formatCurrency,
  formatDisplayDate,
  formatDisplayTime,
  getDateRangeBounds,
  isPaymentOverdue,
  todayISO,
} from '../lib/format';
import { BrandLogo } from './BrandLogo';
import { formatVideoStatusLabel, paymentStatusClass, videoStatusClass } from './PromotionModals';

interface DashboardViewProps {
  currentUser: UserProfile;
  ownerName: string;
  businessName: string;
  logoUrl: string;
  currencySymbol: string;
  overdueReminderDays: number;
  promotions: Promotion[];
  globalSearch: string;
  onNavigate: (page: NavPageId) => void;
  onSelectPromotion: (promo: Promotion) => void;
}

type DateFilterKey = 'today' | 'tomorrow' | 'week' | 'month' | 'custom' | 'all';

export const DashboardView: React.FC<DashboardViewProps> = ({
  currentUser,
  ownerName,
  businessName,
  logoUrl,
  currencySymbol,
  overdueReminderDays,
  promotions,
  globalSearch,
  onNavigate,
  onSelectPromotion,
}) => {
  const [dateFilter, setDateFilter] = useState<DateFilterKey>('today');
  const [customDate, setCustomDate] = useState(todayISO());
  const [shopSearch, setShopSearch] = useState('');
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(id);
  }, []);

  const today = todayISO();

  const metrics = useMemo(() => {
    const active = promotions.filter((p) => p.promotionStatus !== 'Cancelled');
    const totalPromotions = promotions.length;
    const todaysCount = active.filter((p) => p.promotionDate === today).length;
    const upcomingCount = active.filter(
      (p) => p.promotionDate > today && p.promotionStatus !== 'Completed',
    ).length;
    const completedCount = promotions.filter((p) => p.promotionStatus === 'Completed').length;
    const totalPaymentAmount = active.reduce((s, p) => s + p.promotionAmount, 0);
    const amountReceived = active.reduce((s, p) => s + p.amountReceived, 0);
    const pendingAmount = active.reduce((s, p) => s + p.amountPending, 0);
    const partialCount = active.filter((p) => p.paymentStatus === 'Partially Received').length;
    return {
      totalPromotions,
      todaysCount,
      upcomingCount,
      completedCount,
      totalPaymentAmount,
      amountReceived,
      pendingAmount,
      partialCount,
    };
  }, [promotions, today]);

  const effectiveSearch = (shopSearch || globalSearch).trim().toLowerCase();

  const filteredSchedule = useMemo(() => {
    const bounds = getDateRangeBounds(dateFilter, customDate);
    return promotions
      .filter((p) => {
        if (bounds && (p.promotionDate < bounds.start || p.promotionDate > bounds.end)) {
          return false;
        }
        if (effectiveSearch && !p.shopName.toLowerCase().includes(effectiveSearch)) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        const dCmp = a.promotionDate.localeCompare(b.promotionDate);
        if (dCmp !== 0) return dCmp;
        return a.promotionTime.localeCompare(b.promotionTime);
      });
  }, [promotions, dateFilter, customDate, effectiveSearch]);

  const kpis = [
    { label: 'Total Promotions', value: String(metrics.totalPromotions), mono: true },
    { label: "Today's Promotions", value: String(metrics.todaysCount), mono: true },
    { label: 'Upcoming Promotions', value: String(metrics.upcomingCount), mono: true },
    { label: 'Completed Promotions', value: String(metrics.completedCount), mono: true },
    {
      label: 'Total Payment Amount',
      value: formatCurrency(metrics.totalPaymentAmount, currencySymbol),
      mono: true,
    },
    {
      label: 'Amount Received',
      value: formatCurrency(metrics.amountReceived, currencySymbol),
      mono: true,
      accent: 'text-emerald-600 dark:text-emerald-400',
    },
    {
      label: 'Pending Amount',
      value: formatCurrency(metrics.pendingAmount, currencySymbol),
      mono: true,
      accent: metrics.pendingAmount > 0 ? 'text-red-600 dark:text-red-400' : undefined,
    },
    {
      label: 'Partially Received',
      value: String(metrics.partialCount),
      mono: true,
      accent: metrics.partialCount > 0 ? 'text-amber-600 dark:text-[#E5C158]' : undefined,
    },
  ];

  const filterTabs: { id: DateFilterKey; label: string; mobileVisible: boolean }[] = [
    { id: 'today', label: 'Today', mobileVisible: true },
    { id: 'tomorrow', label: 'Tomorrow', mobileVisible: true },
    { id: 'week', label: 'This Week', mobileVisible: true },
    { id: 'month', label: 'This Month', mobileVisible: false },
    { id: 'custom', label: 'Custom Date', mobileVisible: false },
    { id: 'all', label: 'All', mobileVisible: false },
  ];

  return (
    <div className="space-y-6">
      {/* Executive Welcome Header */}
      <section className="flex flex-col justify-between gap-5 rounded-2xl border border-[#C9A227]/30 bg-white p-6 dark:bg-[#101014] md:flex-row md:items-center">
        <div className="flex items-center gap-4">
          <BrandLogo src={logoUrl} size={56} />
          <div>
            <p className="text-xs font-medium tracking-wide text-[#A68218] dark:text-[#E5C158]">
              Welcome back, {currentUser.name}
            </p>
            <h1 className="font-display text-2xl font-bold tracking-[0.06em] text-neutral-900 dark:text-white">
              {businessName}
            </h1>
            <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-neutral-500 dark:text-neutral-400">
              <span>Owner · {ownerName}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                {now.toLocaleDateString('en-IN', {
                  weekday: 'short',
                  day: '2-digit',
                  month: 'short',
                  year: 'numeric',
                })}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                {now.toLocaleTimeString('en-IN', {
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </span>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => onNavigate('promotions')}
            className="flex items-center gap-2 rounded-lg border border-neutral-300 px-4 py-2.5 text-xs font-medium text-neutral-700 hover:border-[#C9A227]/60 hover:text-neutral-900 whitespace-nowrap shrink-0 dark:border-[#2C2C35] dark:text-neutral-200 dark:hover:text-white"
          >
            <CalendarDays className="h-4 w-4 text-[#C9A227]" />
            Calendar View
          </button>
          {(currentUser.role === 'OWNER' || currentUser.permissions.canCreatePromotions) && (
            <button
              type="button"
              onClick={() => onNavigate('add-promotion')}
              className="gold-button flex items-center gap-1.5 rounded-lg px-4 py-2.5 text-xs whitespace-nowrap shrink-0"
            >
              <Plus className="h-4 w-4" />
              Add Promotion
            </button>
          )}
        </div>
      </section>

      {/* 8 Summary Cards (Desktop / Laptop only; mobile goes straight to Promotion Schedule) */}
      <section className="hidden gap-3.5 md:grid md:grid-cols-2 lg:grid-cols-4">
        {kpis.map((item) => (
          <div
            key={item.label}
            className="rounded-xl border border-neutral-200 bg-white px-5 py-4 dark:border-[#23232B] dark:bg-[#101014]"
          >
            <p className="text-xs text-neutral-500 dark:text-neutral-400">{item.label}</p>
            <p
              className={`mt-2 font-mono text-xl font-semibold tabular-nums sm:text-2xl ${
                item.accent || 'text-neutral-900 dark:text-[#F5F5F2]'
              }`}
            >
              {item.value}
            </p>
          </div>
        ))}
      </section>

      {/* Schedule Controls & Table */}
      <section className="rounded-2xl border border-neutral-200 bg-white dark:border-[#23232B] dark:bg-[#101014]">
        <div className="flex flex-col gap-4 border-b border-neutral-200 p-5 dark:border-[#222229] xl:flex-row xl:items-center xl:justify-between">
          <div>
            <h2 className="text-base font-semibold text-neutral-900 dark:text-[#F5F5F2]">
              Promotion Schedule
            </h2>
            <p className="mt-0.5 text-xs text-neutral-500 dark:text-neutral-400">
              {filteredSchedule.length} {filteredSchedule.length === 1 ? 'promotion' : 'promotions'} matching selected date & search
            </p>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
            <div className="flex items-center gap-1 rounded-lg bg-neutral-100 p-1 md:flex-wrap dark:bg-[#09090C]">
              {filterTabs.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setDateFilter(tab.id)}
                  className={`${
                    tab.mobileVisible ? 'flex-1 text-center md:flex-none' : 'hidden md:inline-flex'
                  } rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                    dateFilter === tab.id
                      ? 'bg-white text-neutral-900 shadow-xs dark:bg-[#1C1C23] dark:text-[#E5C158]'
                      : 'text-neutral-600 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-neutral-100'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {dateFilter === 'custom' && (
              <input
                type="date"
                value={customDate}
                onChange={(e) => setCustomDate(e.target.value)}
                className="hidden rounded-lg border border-neutral-300 bg-white px-3 py-1.5 font-mono text-xs md:block dark:border-[#2C2C35] dark:bg-[#0B0B0E]"
              />
            )}

            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-neutral-400" />
              <input
                type="search"
                value={shopSearch}
                onChange={(e) => setShopSearch(e.target.value)}
                placeholder="Search shop name..."
                className="w-full rounded-lg border border-neutral-300 bg-white py-2 pl-8 pr-3 text-xs text-neutral-900 placeholder:text-neutral-400 focus:border-[#C9A227] focus:outline-none md:w-48 md:py-1.5 dark:border-[#2C2C35] dark:bg-[#0B0B0E] dark:text-[#F5F5F2]"
              />
            </div>
          </div>
        </div>

        {filteredSchedule.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
            <CalendarDays className="h-9 w-9 text-neutral-400 dark:text-neutral-600" />
            <p className="mt-3 text-sm font-medium text-neutral-900 dark:text-neutral-200">
              No promotions scheduled for this view
            </p>
            <p className="mt-1 max-w-sm text-xs text-neutral-500 dark:text-neutral-400">
              Switch the date filter or add a new shop promotion to see it automatically appear on the schedule.
            </p>
            {(currentUser.role === 'OWNER' || currentUser.permissions.canCreatePromotions) && (
              <button
                type="button"
                onClick={() => onNavigate('add-promotion')}
                className="gold-button mt-5 rounded-lg px-4 py-2 text-xs"
              >
                Add New Promotion
              </button>
            )}
          </div>
        ) : (
          <>
            {/* Desktop table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-neutral-200 text-xs font-medium text-neutral-500 dark:border-[#222229] dark:text-neutral-400">
                    <th className="px-5 py-3.5">Shop Name</th>
                    <th className="px-4 py-3.5">Date</th>
                    <th className="px-4 py-3.5">Time Slot</th>
                    <th className="px-4 py-3.5 text-right">Amount</th>
                    <th className="px-4 py-3.5">Payment Status</th>
                    <th className="px-4 py-3.5">Video Status</th>
                    <th className="px-5 py-3.5">Assigned Member</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100 dark:divide-[#1D1D24]">
                  {filteredSchedule.map((p) => {
                    const overdue = isPaymentOverdue(p, overdueReminderDays);
                    return (
                      <tr
                        key={p.id}
                        onClick={() => onSelectPromotion(p)}
                        className="cursor-pointer hover:bg-neutral-50 dark:hover:bg-[#16161C]"
                      >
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
                        <td className="px-4 py-3.5 font-mono text-xs tabular-nums text-neutral-600 dark:text-neutral-300">
                          {formatDisplayTime(p.promotionTime)}
                        </td>
                        <td className="px-4 py-3.5 text-right font-mono text-xs font-medium tabular-nums text-neutral-900 dark:text-neutral-100">
                          {formatCurrency(p.promotionAmount, currencySymbol)}
                        </td>
                        <td className={`px-4 py-3.5 text-xs ${paymentStatusClass(p.paymentStatus)}`}>
                          {p.paymentStatus}
                        </td>
                        <td className={`px-4 py-3.5 text-xs ${videoStatusClass(p.videoStatus)}`}>
                          {formatVideoStatusLabel(p.videoStatus)}
                        </td>
                        <td className="px-5 py-3.5 text-xs text-neutral-600 dark:text-neutral-300">
                          {p.assignedMemberName}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile stacked full-width cards */}
            <div className="divide-y divide-neutral-200 dark:divide-[#222229] md:hidden">
              {filteredSchedule.map((p) => {
                const overdue = isPaymentOverdue(p, overdueReminderDays);
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => onSelectPromotion(p)}
                    className="block w-full px-5 py-4 text-left hover:bg-neutral-50 dark:hover:bg-[#16161C]"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-semibold text-neutral-900 dark:text-[#F5F5F2]">
                        {p.shopName}
                      </span>
                      <span className="font-mono text-sm font-semibold tabular-nums text-neutral-900 dark:text-[#E5C158]">
                        {formatCurrency(p.promotionAmount, currencySymbol)}
                      </span>
                    </div>
                    <p className="mt-1 font-mono text-xs tabular-nums text-neutral-500 dark:text-neutral-400">
                      {formatDisplayDate(p.promotionDate)} · {formatDisplayTime(p.promotionTime)} · {p.assignedMemberName}
                    </p>
                    <p className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                      <span className={paymentStatusClass(p.paymentStatus)}>{p.paymentStatus}</span>
                      <span className="text-neutral-400" aria-hidden="true">·</span>
                      <span className={videoStatusClass(p.videoStatus)}>
                        {formatVideoStatusLabel(p.videoStatus)}
                      </span>
                      {overdue && (
                        <>
                          <span className="text-neutral-400" aria-hidden="true">·</span>
                          <span className="font-medium text-red-600 dark:text-red-400">Overdue</span>
                        </>
                      )}
                    </p>
                  </button>
                );
              })}
            </div>
          </>
        )}
      </section>
    </div>
  );
};
