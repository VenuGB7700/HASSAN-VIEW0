import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  BarChart3,
  Bell,
  Clock,
  CreditCard,
  Film,
  Home,
  LogOut,
  Menu,
  Moon,
  PlusCircle,
  Search,
  Settings,
  Sun,
  User,
  Users,
  X,
} from 'lucide-react';
import type {
  AppBootstrapData,
  NavPageId,
  Promotion,
  UserProfile,
  VideoStatus,
} from './types';
import { apiRequest, setAuthToken } from './lib/api';
import { formatCurrency, isPaymentOverdue } from './lib/format';
import { testFirestoreConnection } from './lib/firebase';
import { BrandLogo } from './components/BrandLogo';
import { LoginView } from './components/LoginView';
import { DashboardView } from './components/DashboardView';
import { PromotionFormView } from './components/PromotionFormView';
import { PromotionsListView } from './components/PromotionsListView';
import { PromotionDetailModal } from './components/PromotionModals';
import { PaymentsView } from './components/PaymentsView';
import { TeamView } from './components/TeamView';
import { ReportsView } from './components/ReportsView';
import { ProfileView } from './components/ProfileView';
import { SettingsView } from './components/SettingsView';
import { AppErrorBoundary, ConfirmDialog, ToastStack } from './components/ToastAndConfirm';
import type { ToastItem } from './components/ToastAndConfirm';

const EMPTY_BOOTSTRAP: AppBootstrapData = {
  promotions: [],
  payments: [],
  videos: [],
  users: [],
  notifications: [],
  activityLogs: [],
  settings: {
    id: 'business',
    businessName: 'HASSAN VIEW',
    ownerName: 'DHARANI H G',
    logoUrl: '/assets/aistudio/WhatsApp_Image__9dff829a.jpeg',
    currencySymbol: '₹',
    defaultDuration: '60 mins',
    themePreference: 'dark',
    duplicateWarningEnabled: true,
    overdueReminderDays: 1,
    updatedAt: '',
    updatedBy: '',
  },
};

function AppContent() {
  const [booting, setBooting] = useState(true);
  const [needsSetup, setNeedsSetup] = useState(false);
  const [ownerEmail, setOwnerEmail] = useState('hassanview@gmail.com');
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [data, setData] = useState<AppBootstrapData>(EMPTY_BOOTSTRAP);
  const [activePage, setActivePage] = useState<NavPageId>('home');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [globalSearch, setGlobalSearch] = useState('');
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    const saved = localStorage.getItem('hv_theme');
    return saved === 'light' ? 'light' : 'dark';
  });

  const [selectedPromo, setSelectedPromo] = useState<Promotion | null>(null);
  const [deleteTargetPromo, setDeleteTargetPromo] = useState<Promotion | null>(null);
  const [deletingPromo, setDeletingPromo] = useState(false);
  const [quickPayPromo, setQuickPayPromo] = useState<Promotion | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const addToast = useCallback((type: 'success' | 'error' | 'info', message: string) => {
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev, { id, type, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4200);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') root.classList.add('dark');
    else root.classList.remove('dark');
    localStorage.setItem('hv_theme', theme);
  }, [theme]);

  const loadBootstrap = useCallback(async () => {
    const payload = await apiRequest<AppBootstrapData>('/api/bootstrap');
    setData(payload);
    setSelectedPromo((prev) =>
      prev ? payload.promotions.find((p) => p.id === prev.id) || null : null,
    );
  }, []);

  useEffect(() => {
    void testFirestoreConnection();
    apiRequest<{
      needsSetup: boolean;
      ownerEmail?: string;
      businessName: string;
      ownerName: string;
      logoUrl: string;
      authenticated: boolean;
      user: UserProfile | null;
    }>('/api/auth/status')
      .then(async (status) => {
        setNeedsSetup(status.needsSetup);
        if (status.ownerEmail) setOwnerEmail(status.ownerEmail);
        setData((prev) => ({
          ...prev,
          settings: {
            ...prev.settings,
            businessName: status.businessName || prev.settings.businessName,
            ownerName: status.ownerName || prev.settings.ownerName,
            logoUrl: status.logoUrl || prev.settings.logoUrl,
          },
        }));
        if (status.authenticated && status.user) {
          setCurrentUser(status.user);
          await loadBootstrap();
        }
      })
      .catch(() => {
        addToast('error', 'Could not reach server. Please refresh.');
      })
      .finally(() => setBooting(false));
  }, [loadBootstrap, addToast]);

  // Real-time Server-Sent Events sync across open tabs
  useEffect(() => {
    if (!currentUser) return;
    const es = new EventSource('/api/events', { withCredentials: true });
    es.addEventListener('sync', () => {
      void loadBootstrap();
    });
    return () => {
      es.close();
    };
  }, [currentUser, loadBootstrap]);

  const handleLoginSuccess = async (user: UserProfile) => {
    setNeedsSetup(false);
    setCurrentUser(user);
    setActivePage('home');
    try {
      await loadBootstrap();
      addToast('success', `Welcome to HASSAN VIEW, ${user.name}.`);
    } catch {
      addToast('error', 'Signed in, but could not load workspace data.');
    }
  };

  const handleLogout = async () => {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // Clear local session regardless
    }
    setAuthToken(null);
    setCurrentUser(null);
    setData((prev) => ({ ...EMPTY_BOOTSTRAP, settings: prev.settings }));
    setDrawerOpen(false);
    setNotifOpen(false);
  };

  const navigate = (page: NavPageId) => {
    setActivePage(page);
    setDrawerOpen(false);
    setNotifOpen(false);
  };

  const handleSavePromotion = async (id: string, payload: Partial<Promotion>) => {
    await apiRequest(`/api/promotions/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
    await loadBootstrap();
    addToast('success', 'Promotion updated.');
  };

  const handleDeletePromotionConfirm = async () => {
    if (!deleteTargetPromo) return;
    setDeletingPromo(true);
    try {
      await apiRequest(`/api/promotions/${deleteTargetPromo.id}`, { method: 'DELETE' });
      setDeleteTargetPromo(null);
      setSelectedPromo(null);
      await loadBootstrap();
      addToast('success', 'Promotion deleted.');
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Unable to delete promotion.');
    } finally {
      setDeletingPromo(false);
    }
  };

  const unreadCount = useMemo(() => {
    if (!currentUser) return 0;
    return data.notifications.filter((n) => !n.readBy.includes(currentUser.id)).length;
  }, [data.notifications, currentUser]);

  const overduePromotions = useMemo(() => {
    return data.promotions.filter((p) =>
      isPaymentOverdue(p, data.settings.overdueReminderDays),
    );
  }, [data.promotions, data.settings.overdueReminderDays]);

  const handleUpdateVideoStatus = async (promo: Promotion, status: VideoStatus) => {
    try {
      await apiRequest(`/api/promotions/${promo.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ videoStatus: status }),
      });
      await loadBootstrap();
      addToast(
        'success',
        status === 'Uploaded'
          ? `${promo.shopName} marked as Video Uploaded.`
          : `${promo.shopName} moved back to Pending Video.`,
      );
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Unable to update video status.');
    }
  };

  const pendingVideosCount = useMemo(
    () =>
      data.promotions.filter(
        (p) =>
          p.promotionStatus !== 'Cancelled' &&
          p.videoStatus !== 'Uploaded' &&
          p.videoStatus !== 'Approved',
      ).length,
    [data.promotions],
  );

  const handleMarkAllRead = async () => {
    try {
      await apiRequest('/api/notifications/read-all', { method: 'POST' });
      await loadBootstrap();
    } catch {
      // silent
    }
  };

  const navItems: { id: NavPageId; label: string; icon: React.ComponentType<{ className?: string }>; count?: number }[] = [
    { id: 'home', label: 'Home', icon: Home },
    { id: 'payments', label: 'Payments', icon: CreditCard },
    { id: 'promotions', label: 'Promotions', icon: Clock },
    { id: 'add-promotion', label: 'Add New Promotion', icon: PlusCircle },
    { id: 'pending-promotions', label: 'Pending Promotions', icon: AlertCircle },
    { id: 'pending-videos', label: 'Pending Videos', icon: Film, count: pendingVideosCount },
    { id: 'pending-payments', label: 'Pending Payments', icon: CreditCard, count: overduePromotions.length },
    { id: 'team', label: 'Team Members', icon: Users },
    { id: 'reports', label: 'Reports & Export', icon: BarChart3 },
    { id: 'profile', label: 'Profile', icon: User },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  if (booting) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#08080A] text-[#F5F5F2]">
        <BrandLogo src={data.settings.logoUrl} size={64} />
        <p className="mt-4 font-display text-lg font-bold tracking-[0.1em] text-[#E5C158]">
          HASSAN VIEW
        </p>
        <p className="mt-2 text-xs text-neutral-400">Loading workspace...</p>
      </div>
    );
  }

  if (!currentUser) {
    return (
      <>
        <LoginView
          needsSetup={needsSetup}
          ownerEmail={ownerEmail}
          businessName={data.settings.businessName}
          ownerName={data.settings.ownerName}
          logoUrl={data.settings.logoUrl}
          onSuccess={(user) => void handleLoginSuccess(user)}
        />
        <ToastStack toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  const canEditPromo = currentUser.role === 'OWNER' || currentUser.permissions.canEditPromotions;
  const canDeletePromo = currentUser.role === 'OWNER' || currentUser.permissions.canDeletePromotions;
  const canManagePayments = currentUser.role === 'OWNER' || currentUser.permissions.canManagePayments;

  const sidebarContent = (
    <div className="flex h-full flex-col bg-[#0C0C10] text-neutral-200">
      <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
        <button
          type="button"
          onClick={() => navigate('home')}
          className="flex items-center gap-3 text-left"
        >
          <BrandLogo src={data.settings.logoUrl} size={40} />
          <div className="min-w-0">
            <p className="truncate font-display text-sm font-bold tracking-[0.07em] text-[#E5C158]">
              {data.settings.businessName}
            </p>
            <p className="truncate text-[11px] text-neutral-400">
              {data.settings.ownerName}
            </p>
          </div>
        </button>
        <button
          type="button"
          onClick={() => setDrawerOpen(false)}
          className="rounded-lg p-1 text-neutral-400 hover:text-white lg:hidden"
          aria-label="Close menu"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav className="flex-1 space-y-0.5 overflow-y-auto px-3 py-4">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activePage === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => navigate(item.id)}
              className={`flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-left text-xs font-medium whitespace-nowrap transition-colors ${
                active
                  ? 'bg-[#C9A227]/15 text-[#E5C158]'
                  : 'text-neutral-400 hover:bg-white/5 hover:text-white'
              }`}
            >
              <span className="flex items-center gap-3 truncate">
                <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-[#E5C158]' : 'text-neutral-500'}`} />
                <span className="truncate">{item.label}</span>
              </span>
              {typeof item.count === 'number' && item.count > 0 && (
                <span className="font-mono text-[11px] font-semibold tabular-nums text-[#E5C158]">
                  {item.count}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="border-t border-white/10 p-3">
        <button
          type="button"
          onClick={() => void handleLogout()}
          className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-xs font-medium text-neutral-400 hover:bg-red-500/10 hover:text-red-400"
        >
          <LogOut className="h-4 w-4 shrink-0" />
          Logout
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#F6F5F2] text-[#141418] dark:bg-[#08080A] dark:text-[#F5F5F2]">
      {/* Fixed Desktop Sidebar */}
      <aside className="no-print fixed inset-y-0 left-0 z-30 hidden w-[252px] border-r border-white/10 lg:block">
        {sidebarContent}
      </aside>

      {/* Mobile Three-Line Slide-Out Drawer */}
      {drawerOpen && (
        <div className="no-print fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-xs"
            onClick={() => setDrawerOpen(false)}
          />
          <aside className="relative z-10 h-full w-72 max-w-[82vw] border-r border-white/10">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex min-h-screen flex-1 flex-col lg:pl-[252px]">
        {/* Top Bar */}
        <header className="no-print sticky top-0 z-20 flex h-16 items-center justify-between gap-4 border-b border-neutral-200 bg-white/95 px-4 backdrop-blur-xs dark:border-[#1E1E25] dark:bg-[#0A0A0D]/95 sm:px-6">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open navigation menu"
              className="rounded-lg border border-neutral-200 p-2 text-neutral-700 hover:border-[#C9A227] dark:border-[#26262F] dark:text-neutral-200 lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="relative w-full max-w-sm">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
              <input
                type="search"
                value={globalSearch}
                onChange={(e) => setGlobalSearch(e.target.value)}
                placeholder="Global search by shop name..."
                className="w-full rounded-lg border border-neutral-200 bg-neutral-50 py-2 pl-9 pr-3 text-xs text-neutral-900 placeholder:text-neutral-400 focus:border-[#C9A227] focus:outline-none dark:border-[#26262F] dark:bg-[#111116] dark:text-[#F5F5F2]"
              />
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
              aria-label="Toggle color theme"
              className="rounded-lg border border-neutral-200 p-2 text-neutral-600 hover:border-[#C9A227] hover:text-neutral-900 dark:border-[#26262F] dark:text-neutral-300 dark:hover:text-[#E5C158]"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((prev) => !prev)}
                aria-label="Notifications"
                className="relative rounded-lg border border-neutral-200 p-2 text-neutral-600 hover:border-[#C9A227] hover:text-neutral-900 dark:border-[#26262F] dark:text-neutral-300 dark:hover:text-[#E5C158]"
              >
                <Bell className="h-4 w-4" />
                {(unreadCount > 0 || overduePromotions.length > 0) && (
                  <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#C9A227] px-1 font-mono text-[10px] font-bold text-[#0B0B0E]">
                    {unreadCount + (overduePromotions.length > 0 && unreadCount === 0 ? overduePromotions.length : 0)}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 max-w-[90vw] rounded-xl border border-neutral-200 bg-white shadow-xl dark:border-[#2A2A32] dark:bg-[#111116]">
                  <div className="flex items-center justify-between border-b border-neutral-200 px-4 py-3 dark:border-[#222229]">
                    <span className="text-xs font-semibold text-neutral-900 dark:text-[#F5F5F2]">
                      Notifications & Reminders
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleMarkAllRead()}
                      className="text-[11px] font-medium text-[#A68218] hover:text-[#C9A227] dark:text-[#E5C158]"
                    >
                      Mark all read
                    </button>
                  </div>
                  <div className="max-h-80 divide-y divide-neutral-100 overflow-y-auto dark:divide-[#1E1E25]">
                    {overduePromotions.slice(0, 4).map((p) => (
                      <button
                        key={`od_${p.id}`}
                        type="button"
                        onClick={() => {
                          setSelectedPromo(p);
                          setNotifOpen(false);
                        }}
                        className="block w-full bg-red-500/5 px-4 py-3 text-left text-xs hover:bg-red-500/10"
                      >
                        <p className="font-semibold text-red-600 dark:text-red-400">
                          Overdue Payment · {p.shopName}
                        </p>
                        <p className="mt-0.5 text-neutral-600 dark:text-neutral-400">
                          {formatCurrency(p.amountPending, data.settings.currencySymbol)} pending from {p.promotionDate}
                        </p>
                      </button>
                    ))}
                    {data.notifications.length === 0 && overduePromotions.length === 0 && (
                      <p className="px-4 py-8 text-center text-xs text-neutral-500">
                        You are all caught up.
                      </p>
                    )}
                    {data.notifications.slice(0, 20).map((n) => {
                      const isRead = n.readBy.includes(currentUser.id);
                      return (
                        <div
                          key={n.id}
                          className={`px-4 py-3 text-xs ${isRead ? 'opacity-65' : ''}`}
                        >
                          <p className="font-medium text-neutral-900 dark:text-[#F5F5F2]">
                            {n.title}
                          </p>
                          <p className="mt-0.5 text-neutral-600 dark:text-neutral-400">
                            {n.message}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => navigate('profile')}
              className="flex items-center gap-2 rounded-lg border border-neutral-200 px-2.5 py-1.5 text-xs font-medium text-neutral-700 hover:border-[#C9A227] dark:border-[#26262F] dark:text-neutral-200"
            >
              {currentUser.avatarUrl ? (
                <img
                  src={currentUser.avatarUrl}
                  alt={currentUser.name}
                  referrerPolicy="no-referrer"
                  className="h-5 w-5 rounded-full object-cover"
                />
              ) : (
                <User className="h-4 w-4 text-[#C9A227]" />
              )}
              <span className="hidden max-w-[110px] truncate sm:inline">{currentUser.name}</span>
            </button>
          </div>
        </header>

        {/* Active View Content */}
        <main className="mx-auto w-full max-w-[1380px] flex-1 p-4 sm:p-6">
          {activePage === 'home' && (
            <DashboardView
              currentUser={currentUser}
              ownerName={data.settings.ownerName}
              businessName={data.settings.businessName}
              logoUrl={data.settings.logoUrl}
              currencySymbol={data.settings.currencySymbol}
              overdueReminderDays={data.settings.overdueReminderDays}
              promotions={data.promotions}
              globalSearch={globalSearch}
              onNavigate={navigate}
              onSelectPromotion={setSelectedPromo}
            />
          )}

          {activePage === 'add-promotion' && (
            <PromotionFormView
              currentUser={currentUser}
              users={data.users}
              currencySymbol={data.settings.currencySymbol}
              defaultDuration={data.settings.defaultDuration}
              onCreated={loadBootstrap}
              onNavigate={navigate}
              onToast={addToast}
            />
          )}

          {(activePage === 'promotions' ||
            activePage === 'pending-promotions' ||
            activePage === 'pending-videos') && (
            <PromotionsListView
              mode={
                activePage === 'pending-videos'
                  ? 'pending-videos'
                  : activePage === 'pending-promotions'
                    ? 'pending'
                    : 'all'
              }
              currentUser={currentUser}
              promotions={data.promotions}
              currencySymbol={data.settings.currencySymbol}
              globalSearch={globalSearch}
              onNavigate={navigate}
              onSelectPromotion={setSelectedPromo}
              onDeletePromotion={setDeleteTargetPromo}
              onUpdateVideoStatus={handleUpdateVideoStatus}
            />
          )}

          {(activePage === 'payments' || activePage === 'pending-payments') && (
            <PaymentsView
              mode={activePage === 'pending-payments' ? 'pending' : 'all'}
              currentUser={currentUser}
              promotions={data.promotions}
              payments={data.payments}
              currencySymbol={data.settings.currencySymbol}
              overdueReminderDays={data.settings.overdueReminderDays}
              globalSearch={globalSearch}
              initialPaymentPromo={quickPayPromo}
              onClearInitialPromo={() => setQuickPayPromo(null)}
              onChanged={loadBootstrap}
              onToast={addToast}
            />
          )}

          {activePage === 'team' && (
            <TeamView
              currentUser={currentUser}
              users={data.users}
              promotions={data.promotions}
              payments={data.payments}
              currencySymbol={data.settings.currencySymbol}
              onChanged={loadBootstrap}
              onToast={addToast}
            />
          )}

          {activePage === 'reports' && (
            <ReportsView
              currentUser={currentUser}
              ownerName={data.settings.ownerName}
              currencySymbol={data.settings.currencySymbol}
              promotions={data.promotions}
              payments={data.payments}
              users={data.users}
              onToast={addToast}
            />
          )}

          {activePage === 'profile' && (
            <ProfileView
              currentUser={currentUser}
              settings={data.settings}
              onChanged={loadBootstrap}
              onUserUpdate={setCurrentUser}
              onToast={addToast}
            />
          )}

          {activePage === 'settings' && (
            <SettingsView
              currentUser={currentUser}
              settings={data.settings}
              activityLogs={data.activityLogs}
              theme={theme}
              onThemeChange={(next) => {
                setTheme(next);
                addToast('info', `Switched to ${next === 'dark' ? 'Dark' : 'Light'} theme.`);
              }}
              onChanged={loadBootstrap}
              onToast={addToast}
            />
          )}
        </main>
      </div>

      {/* Promotion Detail / Edit / Reschedule Modal */}
      <PromotionDetailModal
        promotion={selectedPromo}
        payments={data.payments}
        users={data.users}
        currencySymbol={data.settings.currencySymbol}
        canEdit={canEditPromo}
        canDelete={canDeletePromo}
        canManagePayments={canManagePayments}
        onClose={() => setSelectedPromo(null)}
        onSave={handleSavePromotion}
        onDelete={(promo) => setDeleteTargetPromo(promo)}
        onRecordPayment={(promo) => {
          setSelectedPromo(null);
          setQuickPayPromo(promo);
          setActivePage('payments');
        }}
      />

      {/* Delete Promotion Confirmation */}
      <ConfirmDialog
        open={Boolean(deleteTargetPromo)}
        title="Delete Promotion?"
        description={`Are you sure you want to delete the promotion for "${deleteTargetPromo?.shopName || ''}"? Any linked payments and video submissions will also be removed.`}
        confirmLabel="Delete Promotion"
        destructive
        loading={deletingPromo}
        onCancel={() => setDeleteTargetPromo(null)}
        onConfirm={() => void handleDeletePromotionConfirm()}
      />

      <ToastStack toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}

export default function App() {
  return (
    <AppErrorBoundary>
      <AppContent />
    </AppErrorBoundary>
  );
}
