import React, { useMemo, useState } from 'react';
import { CalendarDays, Check, ChevronLeft, ChevronRight, Plus, Search, Trash2 } from 'lucide-react';
import type { NavPageId, Promotion, UserProfile, VideoStatus } from '../types';
import {
  formatCurrency,
  formatDisplayDate,
  formatDisplayTime,
  todayISO,
} from '../lib/format';
import {
  formatVideoStatusLabel,
  paymentStatusClass,
  promotionStatusClass,
  videoStatusClass,
} from './PromotionModals';

interface PromotionsListViewProps {
  mode: 'all' | 'pending' | 'pending-videos';
  currentUser: UserProfile;
  promotions: Promotion[];
  currencySymbol: string;
  globalSearch: string;
  onNavigate: (page: NavPageId) => void;
  onSelectPromotion: (promo: Promotion) => void;
  onDeletePromotion: (promo: Promotion) => void;
  onUpdateVideoStatus: (promo: Promotion, status: VideoStatus) => Promise<void>;
}

type SectionTab =
  | 'today'
  | 'upcoming'
  | 'completed'
  | 'pending-video'
  | 'video-uploaded'
  | 'calendar'
  | 'all';

const PAGE_SIZE = 10;

export const PromotionsListView: React.FC<PromotionsListViewProps> = ({
  mode,
  currentUser,
  promotions,
  currencySymbol,
  globalSearch,
  onNavigate,
  onSelectPromotion,
  onDeletePromotion,
  onUpdateVideoStatus,
}) => {
  const [tab, setTab] = useState<SectionTab>('today');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [calendarMonth, setCalendarMonth] = useState(() => {
    const d = new Date();
    return { year: d.getFullYear(), month: d.getMonth() };
  });

  const today = todayISO();
  const queryText = (search || globalSearch).trim().toLowerCase();

  const isUploaded = (status: VideoStatus) => status === 'Uploaded' || status === 'Approved';

  const filtered = useMemo(() => {
    return promotions
      .filter((p) => {
        if (mode === 'pending') {
          if (p.promotionStatus === 'Completed' || p.promotionStatus === 'Cancelled') return false;
        } else if (mode === 'pending-videos') {
          if (p.promotionStatus === 'Cancelled') return false;
          if (isUploaded(p.videoStatus)) return false;
        } else {
          if (tab === 'today' && p.promotionDate !== today) return false;
          if (tab === 'upcoming' && !(p.promotionDate > today && p.promotionStatus !== 'Completed')) {
            return false;
          }
          if (tab === 'completed' && p.promotionStatus !== 'Completed') return false;
          if (tab === 'pending-video' && (p.promotionStatus === 'Cancelled' || isUploaded(p.videoStatus))) {
            return false;
          }
          if (tab === 'video-uploaded' && !isUploaded(p.videoStatus)) return false;
        }
        if (
          queryText &&
          !p.shopName.toLowerCase().includes(queryText) &&
          !p.assignedMemberName.toLowerCase().includes(queryText)
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (tab === 'completed' || tab === 'video-uploaded') {
          return b.promotionDate.localeCompare(a.promotionDate);
        }
        const cmp = a.promotionDate.localeCompare(b.promotionDate);
        return cmp !== 0 ? cmp : a.promotionTime.localeCompare(b.promotionTime);
      });
  }, [promotions, mode, tab, today, queryText]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginated = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  // Calendar grid generation
  const calendarData = useMemo(() => {
    const { year, month } = calendarMonth;
    const firstWeekday = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells: { day: number | null; iso: string | null; items: Promotion[] }[] = [];
    for (let i = 0; i < firstWeekday; i += 1) {
      cells.push({ day: null, iso: null, items: [] });
    }
    for (let d = 1; d <= daysInMonth; d += 1) {
      const iso = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      cells.push({
        day: d,
        iso,
        items: promotions
          .filter((p) => p.promotionDate === iso)
          .sort((a, b) => a.promotionTime.localeCompare(b.promotionTime)),
      });
    }
    return cells;
  }, [calendarMonth, promotions]);

  const shiftMonth = (delta: number) => {
    setCalendarMonth((prev) => {
      const dt = new Date(prev.year, prev.month + delta, 1);
      return { year: dt.getFullYear(), month: dt.getMonth() };
    });
  };

  const monthLabel = new Date(calendarMonth.year, calendarMonth.month, 1).toLocaleDateString('en-IN', {
    month: 'long',
    year: 'numeric',
  });

  const canCreate = currentUser.role === 'OWNER' || currentUser.permissions.canCreatePromotions;
  const canEdit = currentUser.role === 'OWNER' || currentUser.permissions.canEditPromotions;
  const canDelete = currentUser.role === 'OWNER' || currentUser.permissions.canDeletePromotions;

  const tabs: { id: SectionTab; label: string }[] = [
    { id: 'today', label: "Today's" },
    { id: 'upcoming', label: 'Upcoming' },
    { id: 'completed', label: 'Completed' },
    { id: 'pending-video', label: 'Pending Video' },
    { id: 'video-uploaded', label: 'Video Uploaded' },
    { id: 'all', label: 'All' },
    { id: 'calendar', label: 'Calendar' },
  ];

  const handleToggleVideo = async (p: Promotion) => {
    setUpdatingId(p.id);
    try {
      await onUpdateVideoStatus(p, isUploaded(p.videoStatus) ? 'Not Uploaded' : 'Uploaded');
    } finally {
      setUpdatingId(null);
    }
  };

  const heading =
    mode === 'pending-videos'
      ? 'Pending Videos'
      : mode === 'pending'
        ? 'Pending Promotions'
        : 'Promotion Management';

  const subtitle =
    mode === 'pending-videos'
      ? 'Promotions waiting to be marked as video uploaded.'
      : mode === 'pending'
        ? 'Scheduled, rescheduled, and in-progress promotions awaiting completion.'
        : 'Track today, upcoming, completed, pending video, video uploaded, and calendar schedules.';

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-semibold text-neutral-900 dark:text-[#F5F5F2]">
            {heading}
          </h1>
          <p className="mt-1 text-sm text-neutral-500 dark:text-neutral-400">{subtitle}</p>
        </div>
        {canCreate && (
          <button
            type="button"
            onClick={() => onNavigate('add-promotion')}
            className="gold-button flex items-center gap-1.5 self-start rounded-lg px-4 py-2.5 text-xs whitespace-nowrap shrink-0 sm:self-auto"
          >
            <Plus className="h-4 w-4" />
            Add Promotion
          </button>
        )}
      </div>

      <div className="rounded-2xl border border-neutral-200 bg-white dark:border-[#23232B] dark:bg-[#101014]">
        <div className="flex flex-col gap-3 border-b border-neutral-200 p-4 dark:border-[#222229] xl:flex-row xl:items-center xl:justify-between">
          {mode === 'all' ? (
            <div className="flex flex-wrap items-center gap-1 rounded-lg bg-neutral-100 p-1 dark:bg-[#09090C]">
              {tabs.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setTab(t.id);
                    setPage(1);
                  }}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 ${
                    tab === t.id
                      ? 'bg-white text-neutral-900 shadow-xs dark:bg-[#1C1C23] dark:text-[#E5C158]'
                      : 'text-neutral-600 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-white'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          ) : (
            <p className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
              {filtered.length}{' '}
              {mode === 'pending-videos'
                ? filtered.length === 1
                  ? 'promotion pending video upload'
                  : 'promotions pending video upload'
                : filtered.length === 1
                  ? 'open promotion'
                  : 'open promotions'}
            </p>
          )}

          {!(mode === 'all' && tab === 'calendar') && (
            <div className="relative w-full xl:w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-neutral-400" />
              <input
                type="search"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search shop or member..."
                className="w-full rounded-lg border border-neutral-300 bg-white py-1.5 pl-8 pr-3 text-xs focus:border-[#C9A227] focus:outline-none dark:border-[#2C2C35] dark:bg-[#0B0B0E]"
              />
            </div>
          )}
        </div>

        {mode === 'all' && tab === 'calendar' ? (
          <div className="p-4 sm:p-6">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-base font-semibold text-neutral-900 dark:text-[#F5F5F2]">
                {monthLabel}
              </h2>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => shiftMonth(-1)}
                  aria-label="Previous month"
                  className="rounded-lg border border-neutral-300 p-1.5 text-neutral-600 hover:border-[#C9A227] dark:border-[#2C2C35] dark:text-neutral-300"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const d = new Date();
                    setCalendarMonth({ year: d.getFullYear(), month: d.getMonth() });
                  }}
                  className="rounded-lg border border-neutral-300 px-3 py-1.5 text-xs font-medium text-neutral-700 hover:border-[#C9A227] dark:border-[#2C2C35] dark:text-neutral-300"
                >
                  Today
                </button>
                <button
                  type="button"
                  onClick={() => shiftMonth(1)}
                  aria-label="Next month"
                  className="rounded-lg border border-neutral-300 p-1.5 text-neutral-600 hover:border-[#C9A227] dark:border-[#2C2C35] dark:text-neutral-300"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-7 gap-px overflow-hidden rounded-xl border border-neutral-200 bg-neutral-200 text-xs dark:border-[#26262F] dark:bg-[#26262F]">
              {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
                <div
                  key={d}
                  className="bg-neutral-50 px-2 py-2 text-center font-medium text-neutral-500 dark:bg-[#131318] dark:text-neutral-400"
                >
                  {d}
                </div>
              ))}
              {calendarData.map((cell, idx) => (
                <div
                  key={idx}
                  className={`min-h-[86px] bg-white p-1.5 dark:bg-[#0E0E12] ${
                    cell.iso === today ? 'ring-1 ring-inset ring-[#C9A227]/70' : ''
                  }`}
                >
                  {cell.day !== null && (
                    <>
                      <span
                        className={`font-mono text-[11px] tabular-nums ${
                          cell.iso === today
                            ? 'font-semibold text-[#A68218] dark:text-[#E5C158]'
                            : 'text-neutral-500 dark:text-neutral-400'
                        }`}
                      >
                        {cell.day}
                      </span>
                      <div className="mt-1 space-y-1">
                        {cell.items.slice(0, 3).map((item) => (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => onSelectPromotion(item)}
                            className="block w-full truncate rounded bg-neutral-100 px-1.5 py-0.5 text-left text-[11px] font-medium text-neutral-800 hover:bg-[#C9A227]/20 dark:bg-[#191920] dark:text-neutral-200"
                          >
                            {item.promotionTime} {item.shopName}
                          </button>
                        ))}
                        {cell.items.length > 3 && (
                          <span className="block px-1 text-[10px] text-neutral-500">
                            +{cell.items.length - 3} more
                          </span>
                        )}
                      </div>
                    </>
                  )}
                </div>
              ))}
            </div>
          </div>
        ) : paginated.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
            <CalendarDays className="h-9 w-9 text-neutral-400 dark:text-neutral-600" />
            <p className="mt-3 text-sm font-medium text-neutral-900 dark:text-neutral-200">
              {mode === 'pending-videos'
                ? 'All videos are marked uploaded'
                : 'No promotions found'}
            </p>
            <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
              {mode === 'pending-videos'
                ? 'Every active promotion has its video uploaded.'
                : 'Try a different tab or create a new promotion.'}
            </p>
          </div>
        ) : (
          <>
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-neutral-200 text-xs font-medium text-neutral-500 dark:border-[#222229] dark:text-neutral-400">
                    <th className="px-5 py-3.5">Shop Name</th>
                    <th className="px-4 py-3.5">Date & Time</th>
                    <th className="px-4 py-3.5 text-right">Amount</th>
                    <th className="px-4 py-3.5">Payment</th>
                    <th className="px-4 py-3.5">Video</th>
                    <th className="px-4 py-3.5">Status</th>
                    <th className="px-4 py-3.5">Assigned</th>
                    <th className="px-5 py-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100 dark:divide-[#1D1D24]">
                  {paginated.map((p) => {
                    const uploaded = isUploaded(p.videoStatus);
                    return (
                      <tr key={p.id} className="hover:bg-neutral-50 dark:hover:bg-[#16161C]">
                        <td className="px-5 py-3.5 font-medium text-neutral-900 dark:text-[#F5F5F2]">
                          <button
                            type="button"
                            onClick={() => onSelectPromotion(p)}
                            className="text-left hover:text-[#A68218] dark:hover:text-[#E5C158]"
                          >
                            {p.shopName}
                          </button>
                        </td>
                        <td className="px-4 py-3.5 font-mono text-xs tabular-nums text-neutral-600 dark:text-neutral-300">
                          {formatDisplayDate(p.promotionDate)} · {formatDisplayTime(p.promotionTime)}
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
                        <td className={`px-4 py-3.5 text-xs ${promotionStatusClass(p.promotionStatus)}`}>
                          {p.promotionStatus}
                        </td>
                        <td className="px-4 py-3.5 text-xs text-neutral-600 dark:text-neutral-300">
                          {p.assignedMemberName}
                        </td>
                        <td className="px-5 py-3.5 text-right">
                          <div className="flex items-center justify-end gap-2.5">
                            {canEdit && (
                              <button
                                type="button"
                                disabled={updatingId === p.id}
                                onClick={() => void handleToggleVideo(p)}
                                className="flex items-center gap-1 text-xs font-semibold text-[#A68218] hover:text-[#C9A227] whitespace-nowrap disabled:opacity-50 dark:text-[#E5C158]"
                              >
                                <Check className="h-3.5 w-3.5" />
                                {updatingId === p.id
                                  ? 'Saving...'
                                  : uploaded
                                    ? 'Mark Pending'
                                    : 'Mark Uploaded'}
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => onSelectPromotion(p)}
                              className="text-xs font-medium text-neutral-600 hover:text-neutral-900 dark:text-neutral-300 dark:hover:text-white"
                            >
                              Manage
                            </button>
                            {canDelete && (
                              <button
                                type="button"
                                onClick={() => onDeletePromotion(p)}
                                aria-label={`Delete ${p.shopName}`}
                                className="text-neutral-400 hover:text-red-500"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile stacked full-width cards */}
            <div className="divide-y divide-neutral-200 dark:divide-[#222229] md:hidden">
              {paginated.map((p) => {
                const uploaded = isUploaded(p.videoStatus);
                return (
                  <div key={p.id} className="px-5 py-4">
                    <button
                      type="button"
                      onClick={() => onSelectPromotion(p)}
                      className="block w-full text-left"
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
                        <span className={promotionStatusClass(p.promotionStatus)}>{p.promotionStatus}</span>
                        <span className="text-neutral-400" aria-hidden="true">·</span>
                        <span className={paymentStatusClass(p.paymentStatus)}>{p.paymentStatus}</span>
                        <span className="text-neutral-400" aria-hidden="true">·</span>
                        <span className={videoStatusClass(p.videoStatus)}>
                          {formatVideoStatusLabel(p.videoStatus)}
                        </span>
                      </p>
                    </button>
                    {canEdit && (
                      <div className="mt-3 flex items-center gap-3">
                        <button
                          type="button"
                          disabled={updatingId === p.id}
                          onClick={() => void handleToggleVideo(p)}
                          className="flex items-center gap-1.5 rounded-lg border border-[#C9A227]/45 px-3 py-1.5 text-xs font-semibold text-[#A68218] hover:bg-[#C9A227]/10 disabled:opacity-50 dark:text-[#E5C158]"
                        >
                          <Check className="h-3.5 w-3.5" />
                          {updatingId === p.id
                            ? 'Saving...'
                            : uploaded
                              ? 'Mark Pending Video'
                              : 'Mark Video Uploaded'}
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {totalPages > 1 && (
              <div className="flex items-center justify-between border-t border-neutral-200 px-5 py-3 text-xs text-neutral-500 dark:border-[#222229] dark:text-neutral-400">
                <span className="font-mono tabular-nums">
                  Page {safePage} of {totalPages} ({filtered.length} total)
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
          </>
        )}
      </div>
    </div>
  );
};
