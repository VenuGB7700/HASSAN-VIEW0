import React, { useState } from 'react';
import { Database, Download, Moon, Save, Sun, Upload } from 'lucide-react';
import type { ActivityLog, BusinessSettings, UserProfile } from '../types';
import { apiDownload, apiRequest } from '../lib/api';

interface SettingsViewProps {
  currentUser: UserProfile;
  settings: BusinessSettings;
  activityLogs: ActivityLog[];
  theme: 'dark' | 'light';
  onThemeChange: (next: 'dark' | 'light') => void;
  onChanged: () => Promise<void>;
  onToast: (type: 'success' | 'error' | 'info', message: string) => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  currentUser,
  settings,
  activityLogs,
  theme,
  onThemeChange,
  onChanged,
  onToast,
}) => {
  const isOwner = currentUser.role === 'OWNER';
  const [businessName, setBusinessName] = useState(settings.businessName);
  const [currencySymbol, setCurrencySymbol] = useState(settings.currencySymbol);
  const [defaultDuration, setDefaultDuration] = useState(settings.defaultDuration);
  const [duplicateWarningEnabled, setDuplicateWarningEnabled] = useState(settings.duplicateWarningEnabled);
  const [overdueReminderDays, setOverdueReminderDays] = useState(String(settings.overdueReminderDays));
  const [saving, setSaving] = useState(false);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiRequest('/api/settings', {
        method: 'PATCH',
        body: JSON.stringify({
          businessName: businessName.trim(),
          currencySymbol: currencySymbol.trim() || '₹',
          defaultDuration: defaultDuration.trim() || '60 mins',
          duplicateWarningEnabled,
          overdueReminderDays: Math.max(0, Number(overdueReminderDays) || 1),
          themePreference: theme,
        }),
      });
      await onChanged();
      onToast('success', 'Business settings saved.');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Unable to save settings.');
    } finally {
      setSaving(false);
    }
  };

  const handleBackupDownload = async () => {
    try {
      await apiDownload('/api/backup/export', 'hassan-view-backup.json');
      onToast('success', 'Backup file downloaded.');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Backup download failed.');
    }
  };

  const handleRestoreUpload = async (file: File | undefined) => {
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      await apiRequest('/api/backup/restore', {
        method: 'POST',
        body: JSON.stringify(parsed),
      });
      await onChanged();
      onToast('success', 'Workspace data restored from backup.');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Invalid backup file.');
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-neutral-900 dark:text-[#F5F5F2]">Settings</h1>
        <p className="mt-1 text-sm text-neutral-500 dark:text-neutral-400">
          Appearance, business defaults, data backup & recovery, and workspace activity history.
        </p>
      </div>

      {/* Appearance Switch */}
      <section className="flex flex-col justify-between gap-4 rounded-2xl border border-neutral-200 bg-white p-6 dark:border-[#23232B] dark:bg-[#101014] sm:flex-row sm:items-center">
        <div>
          <h2 className="text-base font-semibold text-neutral-900 dark:text-[#F5F5F2]">
            Appearance Theme
          </h2>
          <p className="mt-0.5 text-xs text-neutral-500 dark:text-neutral-400">
            Switch between Dark Premium (black & gold) and crisp Light mode.
          </p>
        </div>
        <div className="flex items-center gap-1 rounded-lg bg-neutral-100 p-1 dark:bg-[#09090C]">
          <button
            type="button"
            onClick={() => onThemeChange('dark')}
            className={`flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-medium ${
              theme === 'dark'
                ? 'bg-[#1C1C23] text-[#E5C158]'
                : 'text-neutral-600 hover:text-neutral-900 dark:text-neutral-400'
            }`}
          >
            <Moon className="h-3.5 w-3.5" />
            Dark
          </button>
          <button
            type="button"
            onClick={() => onThemeChange('light')}
            className={`flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-medium ${
              theme === 'light'
                ? 'bg-white text-neutral-900 shadow-xs'
                : 'text-neutral-600 hover:text-neutral-900 dark:text-neutral-400'
            }`}
          >
            <Sun className="h-3.5 w-3.5" />
            Light
          </button>
        </div>
      </section>

      {isOwner && (
        <>
          <form
            onSubmit={handleSaveSettings}
            className="space-y-4 rounded-2xl border border-neutral-200 bg-white p-6 dark:border-[#23232B] dark:bg-[#101014]"
          >
            <h2 className="text-base font-semibold text-neutral-900 dark:text-[#F5F5F2]">
              Business Preferences
            </h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium">Business Name</label>
                <input
                  type="text"
                  value={businessName}
                  onChange={(e) => setBusinessName(e.target.value)}
                  className="w-full rounded-lg border border-neutral-300 bg-white px-3.5 py-2 text-sm dark:border-[#2C2C35] dark:bg-[#0B0B0E]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Currency Symbol</label>
                <input
                  type="text"
                  value={currencySymbol}
                  onChange={(e) => setCurrencySymbol(e.target.value)}
                  maxLength={4}
                  className="w-full rounded-lg border border-neutral-300 bg-white px-3.5 py-2 font-mono text-sm dark:border-[#2C2C35] dark:bg-[#0B0B0E]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Default Promotion Duration</label>
                <input
                  type="text"
                  value={defaultDuration}
                  onChange={(e) => setDefaultDuration(e.target.value)}
                  className="w-full rounded-lg border border-neutral-300 bg-white px-3.5 py-2 text-sm dark:border-[#2C2C35] dark:bg-[#0B0B0E]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Overdue Payment Reminder (days)</label>
                <input
                  type="number"
                  min={0}
                  max={90}
                  value={overdueReminderDays}
                  onChange={(e) => setOverdueReminderDays(e.target.value)}
                  className="w-full rounded-lg border border-neutral-300 bg-white px-3.5 py-2 font-mono text-sm dark:border-[#2C2C35] dark:bg-[#0B0B0E]"
                />
              </div>
            </div>
            <label className="flex cursor-pointer items-center gap-2 text-sm text-neutral-700 dark:text-neutral-300">
              <input
                type="checkbox"
                checked={duplicateWarningEnabled}
                onChange={(e) => setDuplicateWarningEnabled(e.target.checked)}
                className="h-4 w-4 accent-[#C9A227]"
              />
              Warn before saving duplicate shop promotion on the same date
            </label>
            <button type="submit" disabled={saving} className="gold-button flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs">
              <Save className="h-3.5 w-3.5" />
              {saving ? 'Saving...' : 'Save Preferences'}
            </button>
          </form>

          {/* Data Backup & Recovery */}
          <section className="rounded-2xl border border-[#C9A227]/30 bg-white p-6 dark:bg-[#101014]">
            <h2 className="flex items-center gap-2 text-base font-semibold text-neutral-900 dark:text-[#F5F5F2]">
              <Database className="h-4 w-4 text-[#C9A227]" />
              Data Backup & Recovery
            </h2>
            <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
              Download a full snapshot of promotions, payments, notifications, and settings or restore from a previous backup.
            </p>
            <div className="mt-4 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => void handleBackupDownload()}
                className="gold-button flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs"
              >
                <Download className="h-3.5 w-3.5" />
                Download Backup JSON
              </button>
              <label className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-neutral-300 px-4 py-2 text-xs font-medium text-neutral-700 hover:border-[#C9A227] dark:border-[#2C2C35] dark:text-neutral-200">
                <Upload className="h-3.5 w-3.5" />
                Restore from Backup
                <input
                  type="file"
                  accept="application/json,.json"
                  className="hidden"
                  onChange={(e) => void handleRestoreUpload(e.target.files?.[0])}
                />
              </label>
            </div>
          </section>
        </>
      )}

      {/* Activity History */}
      <section className="rounded-2xl border border-neutral-200 bg-white dark:border-[#23232B] dark:bg-[#101014]">
        <div className="border-b border-neutral-200 px-6 py-4 dark:border-[#222229]">
          <h2 className="text-base font-semibold text-neutral-900 dark:text-[#F5F5F2]">
            Recent Activity History
          </h2>
        </div>
        {activityLogs.length === 0 ? (
          <p className="px-6 py-10 text-center text-xs text-neutral-500">
            No workspace activity recorded yet.
          </p>
        ) : (
          <div className="max-h-96 divide-y divide-neutral-200 overflow-y-auto dark:divide-[#222229]">
            {activityLogs.slice(0, 50).map((log) => (
              <div key={log.id} className="flex items-start justify-between gap-4 px-6 py-3 text-xs">
                <div>
                  <p className="text-neutral-800 dark:text-neutral-200">{log.summary}</p>
                  <p className="mt-0.5 text-neutral-500 dark:text-neutral-400">
                    {log.actorName} · {log.entityType}
                  </p>
                </div>
                <span className="font-mono tabular-nums text-neutral-400 whitespace-nowrap shrink-0">
                  {new Date(log.createdAt).toLocaleString('en-IN', {
                    day: '2-digit',
                    month: 'short',
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
