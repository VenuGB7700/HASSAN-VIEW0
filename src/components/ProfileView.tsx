import React, { useState } from 'react';
import { Camera, KeyRound, Save } from 'lucide-react';
import type { BusinessSettings, UserProfile } from '../types';
import { apiRequest } from '../lib/api';
import { BrandLogo } from './BrandLogo';

interface ProfileViewProps {
  currentUser: UserProfile;
  settings: BusinessSettings;
  onChanged: () => Promise<void>;
  onUserUpdate: (user: UserProfile) => void;
  onToast: (type: 'success' | 'error' | 'info', message: string) => void;
}

export const ProfileView: React.FC<ProfileViewProps> = ({
  currentUser,
  settings,
  onChanged,
  onUserUpdate,
  onToast,
}) => {
  const [name, setName] = useState(currentUser.name);
  const [contactNumber, setContactNumber] = useState(currentUser.contactNumber || '');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingPass, setSavingPass] = useState(false);

  const isOwner = currentUser.role === 'OWNER';

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const res = await apiRequest<{ user: UserProfile }>('/api/profile', {
        method: 'PATCH',
        body: JSON.stringify({ name: name.trim(), contactNumber: contactNumber.trim() }),
      });
      onUserUpdate(res.user);
      await onChanged();
      onToast('success', 'Profile information updated.');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Unable to save profile.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 6) {
      onToast('error', 'New password must be at least 6 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      onToast('error', 'New passwords do not match.');
      return;
    }
    setSavingPass(true);
    try {
      await apiRequest('/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      onToast('success', 'Password changed successfully.');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Unable to change password.');
    } finally {
      setSavingPass(false);
    }
  };

  const handleUploadImage = async (endpoint: string, file: File | undefined, label: string) => {
    if (!file) return;
    const form = new FormData();
    form.append('image', file);
    try {
      const res = await apiRequest<{ user?: UserProfile }>(endpoint, { method: 'POST', body: form });
      if (res.user) onUserUpdate(res.user);
      await onChanged();
      onToast('success', `${label} updated.`);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : `Unable to upload ${label.toLowerCase()}.`);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-neutral-900 dark:text-[#F5F5F2]">Profile</h1>
        <p className="mt-1 text-sm text-neutral-500 dark:text-neutral-400">
          {settings.businessName} · Owner: {settings.ownerName}
        </p>
      </div>

      {/* Identity Card */}
      <section className="flex flex-col gap-6 rounded-2xl border border-[#C9A227]/30 bg-white p-6 dark:bg-[#101014] sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-4">
          {currentUser.avatarUrl ? (
            <img
              src={currentUser.avatarUrl}
              alt={currentUser.name}
              referrerPolicy="no-referrer"
              className="h-16 w-16 rounded-full border border-[#C9A227]/50 object-cover"
            />
          ) : (
            <BrandLogo src={settings.logoUrl} size={64} />
          )}
          <div>
            <h2 className="font-display text-lg font-bold tracking-[0.05em] text-neutral-900 dark:text-[#E5C158]">
              {settings.businessName}
            </h2>
            <p className="text-sm font-medium text-neutral-800 dark:text-neutral-100">
              {currentUser.name}
            </p>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              {currentUser.email} · {isOwner ? 'Owner / Admin' : 'Team Member'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <label className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-neutral-300 px-3.5 py-2 text-xs font-medium text-neutral-700 hover:border-[#C9A227] dark:border-[#2C2C35] dark:text-neutral-200">
            <Camera className="h-3.5 w-3.5" />
            Upload Photo
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={(e) => void handleUploadImage('/api/profile/avatar', e.target.files?.[0], 'Profile photo')}
            />
          </label>
          {isOwner && (
            <label className="gold-button flex cursor-pointer items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs">
              <Camera className="h-3.5 w-3.5" />
              Update Business Logo
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={(e) => void handleUploadImage('/api/settings/logo', e.target.files?.[0], 'Business logo')}
              />
            </label>
          )}
        </div>
      </section>

      <div className="grid gap-6 md:grid-cols-2">
        <form
          onSubmit={handleSaveProfile}
          className="space-y-4 rounded-2xl border border-neutral-200 bg-white p-6 dark:border-[#23232B] dark:bg-[#101014]"
        >
          <h3 className="text-base font-semibold text-neutral-900 dark:text-[#F5F5F2]">
            Account Details
          </h3>
          <div>
            <label className="mb-1 block text-xs font-medium">Display Name</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              className="w-full rounded-lg border border-neutral-300 bg-white px-3.5 py-2 text-sm dark:border-[#2C2C35] dark:bg-[#0B0B0E]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">Contact Number (optional)</label>
            <input
              type="text"
              value={contactNumber}
              onChange={(e) => setContactNumber(e.target.value)}
              className="w-full rounded-lg border border-neutral-300 bg-white px-3.5 py-2 text-sm dark:border-[#2C2C35] dark:bg-[#0B0B0E]"
            />
          </div>
          <button type="submit" disabled={savingProfile} className="gold-button flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs">
            <Save className="h-3.5 w-3.5" />
            {savingProfile ? 'Saving...' : 'Save Details'}
          </button>
        </form>

        <form
          onSubmit={handleChangePassword}
          className="space-y-4 rounded-2xl border border-neutral-200 bg-white p-6 dark:border-[#23232B] dark:bg-[#101014]"
        >
          <h3 className="flex items-center gap-2 text-base font-semibold text-neutral-900 dark:text-[#F5F5F2]">
            <KeyRound className="h-4 w-4 text-[#C9A227]" />
            Change Password
          </h3>
          <div>
            <label className="mb-1 block text-xs font-medium">Current Password</label>
            <input
              type="password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              required
              className="w-full rounded-lg border border-neutral-300 bg-white px-3.5 py-2 text-sm dark:border-[#2C2C35] dark:bg-[#0B0B0E]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">New Password</label>
            <input
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              minLength={6}
              required
              className="w-full rounded-lg border border-neutral-300 bg-white px-3.5 py-2 text-sm dark:border-[#2C2C35] dark:bg-[#0B0B0E]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">Confirm New Password</label>
            <input
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              minLength={6}
              required
              className="w-full rounded-lg border border-neutral-300 bg-white px-3.5 py-2 text-sm dark:border-[#2C2C35] dark:bg-[#0B0B0E]"
            />
          </div>
          <button type="submit" disabled={savingPass} className="gold-button rounded-lg px-4 py-2 text-xs">
            {savingPass ? 'Updating...' : 'Update Password'}
          </button>
        </form>
      </div>
    </div>
  );
};
