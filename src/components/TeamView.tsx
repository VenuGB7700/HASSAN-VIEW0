import React, { useMemo, useState } from 'react';
import { KeyRound, Plus, Shield, UserCheck, UserX, Users, X } from 'lucide-react';
import type { MemberPermissions, PaymentTransaction, Promotion, UserProfile } from '../types';
import { apiRequest } from '../lib/api';
import { formatCurrency } from '../lib/format';

interface TeamViewProps {
  currentUser: UserProfile;
  users: UserProfile[];
  promotions: Promotion[];
  payments: PaymentTransaction[];
  currencySymbol: string;
  onChanged: () => Promise<void>;
  onToast: (type: 'success' | 'error' | 'info', message: string) => void;
}

const DEFAULT_PERMS: MemberPermissions = {
  canCreatePromotions: true,
  canEditPromotions: true,
  canDeletePromotions: false,
  canManagePayments: true,
  canDeletePayments: false,
  canUploadVideos: true,
  canReviewVideos: false,
  canViewReports: true,
  canExportReports: false,
};

const PERM_LABELS: { key: keyof MemberPermissions; label: string }[] = [
  { key: 'canCreatePromotions', label: 'Add Promotions' },
  { key: 'canEditPromotions', label: 'Edit / Reschedule Promotions' },
  { key: 'canDeletePromotions', label: 'Delete Promotions' },
  { key: 'canManagePayments', label: 'Record & Edit Payments' },
  { key: 'canDeletePayments', label: 'Delete Payment Entries' },
  { key: 'canUploadVideos', label: 'Upload Videos' },
  { key: 'canReviewVideos', label: 'Approve / Reject Videos' },
  { key: 'canViewReports', label: 'View Reports' },
  { key: 'canExportReports', label: 'Export Excel / CSV / PDF' },
];

export const TeamView: React.FC<TeamViewProps> = ({
  currentUser,
  users,
  promotions,
  payments,
  currencySymbol,
  onChanged,
  onToast,
}) => {
  const [modalOpen, setModalOpen] = useState(false);
  const [editingMember, setEditingMember] = useState<UserProfile | null>(null);
  const [resetMember, setResetMember] = useState<UserProfile | null>(null);
  const [newPassword, setNewPassword] = useState('');

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [contactNumber, setContactNumber] = useState('');
  const [active, setActive] = useState(true);
  const [permissions, setPermissions] = useState<MemberPermissions>(DEFAULT_PERMS);
  const [saving, setSaving] = useState(false);

  const isOwner = currentUser.role === 'OWNER';
  const teamMembers = useMemo(() => users.filter((u) => u.role === 'TEAM_MEMBER'), [users]);
  const activeCount = users.filter((u) => u.active).length;
  const inactiveCount = users.filter((u) => !u.active).length;

  const memberStats = useMemo(() => {
    return users.map((u) => {
      const assigned = promotions.filter((p) => p.assignedMemberId === u.id);
      const pendingTasks = assigned.filter(
        (p) => p.promotionStatus !== 'Completed' && p.promotionStatus !== 'Cancelled',
      ).length;
      const collected = payments
        .filter((tx) => tx.recordedBy === u.id)
        .reduce((s, tx) => s + tx.amount, 0);
      return { user: u, handled: assigned.length, pendingTasks, collected };
    });
  }, [users, promotions, payments]);

  const openCreate = () => {
    setEditingMember(null);
    setName('');
    setEmail('');
    setPassword('');
    setContactNumber('');
    setActive(true);
    setPermissions({ ...DEFAULT_PERMS });
    setModalOpen(true);
  };

  const openEdit = (m: UserProfile) => {
    setEditingMember(m);
    setName(m.name);
    setEmail(m.email);
    setPassword('');
    setContactNumber(m.contactNumber || '');
    setActive(m.active);
    setPermissions({ ...m.permissions });
    setModalOpen(true);
  };

  const handleSaveMember = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editingMember) {
        await apiRequest(`/api/team/${editingMember.id}`, {
          method: 'PATCH',
          body: JSON.stringify({
            name: name.trim(),
            email: email.trim().toLowerCase(),
            contactNumber: contactNumber.trim(),
            active,
            permissions,
          }),
        });
        onToast('success', `Updated ${name.trim()}.`);
      } else {
        await apiRequest('/api/team', {
          method: 'POST',
          body: JSON.stringify({
            name: name.trim(),
            email: email.trim().toLowerCase(),
            password,
            contactNumber: contactNumber.trim(),
            active,
            permissions,
          }),
        });
        onToast('success', `Team member ${email.trim().toLowerCase()} added.`);
      }
      await onChanged();
      setModalOpen(false);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Unable to save team member.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (m: UserProfile) => {
    try {
      await apiRequest(`/api/team/${m.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ active: !m.active }),
      });
      await onChanged();
      onToast('success', `${m.name} is now ${!m.active ? 'active' : 'inactive'}.`);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Unable to update status.');
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetMember || newPassword.length < 6) {
      onToast('error', 'New password must be at least 6 characters.');
      return;
    }
    try {
      await apiRequest(`/api/team/${resetMember.id}/reset-password`, {
        method: 'POST',
        body: JSON.stringify({ newPassword }),
      });
      onToast('success', `Password reset for ${resetMember.name}.`);
      setResetMember(null);
      setNewPassword('');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Unable to reset password.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-semibold text-neutral-900 dark:text-[#F5F5F2]">
            Team Members
          </h1>
          <p className="mt-1 text-sm text-neutral-500 dark:text-neutral-400">
            Manage the owner and up to 5 team member accounts with granular permissions.
          </p>
        </div>
        {isOwner && teamMembers.length < 5 && (
          <button
            type="button"
            onClick={openCreate}
            className="gold-button flex items-center gap-1.5 self-start rounded-lg px-4 py-2.5 text-xs whitespace-nowrap shrink-0 sm:self-auto"
          >
            <Plus className="h-4 w-4" />
            Add Team Member ({teamMembers.length}/5)
          </button>
        )}
      </div>

      <section className="grid grid-cols-3 gap-3.5">
        <div className="rounded-xl border border-neutral-200 bg-white px-5 py-4 dark:border-[#23232B] dark:bg-[#101014]">
          <p className="text-xs text-neutral-500 dark:text-neutral-400">Total Members</p>
          <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-neutral-900 dark:text-[#F5F5F2]">
            {users.length}
          </p>
        </div>
        <div className="rounded-xl border border-neutral-200 bg-white px-5 py-4 dark:border-[#23232B] dark:bg-[#101014]">
          <p className="text-xs text-neutral-500 dark:text-neutral-400">Active Accounts</p>
          <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
            {activeCount}
          </p>
        </div>
        <div className="rounded-xl border border-neutral-200 bg-white px-5 py-4 dark:border-[#23232B] dark:bg-[#101014]">
          <p className="text-xs text-neutral-500 dark:text-neutral-400">Inactive Accounts</p>
          <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-neutral-500 dark:text-neutral-400">
            {inactiveCount}
          </p>
        </div>
      </section>

      <section className="rounded-2xl border border-neutral-200 bg-white dark:border-[#23232B] dark:bg-[#101014]">
        <div className="divide-y divide-neutral-200 dark:divide-[#222229]">
          {memberStats.map(({ user, handled, pendingTasks, collected }) => (
            <div
              key={user.id}
              className="flex flex-col justify-between gap-4 px-5 py-4 lg:flex-row lg:items-center"
            >
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-neutral-900 dark:text-[#F5F5F2]">
                    {user.name}
                  </span>
                  <span className="text-neutral-400" aria-hidden="true">·</span>
                  <span className="text-xs text-[#A68218] dark:text-[#E5C158]">
                    {user.email}
                  </span>
                  <span className="text-neutral-400" aria-hidden="true">·</span>
                  <span className="text-xs text-neutral-500 dark:text-neutral-400">
                    {user.role === 'OWNER' ? 'Owner / Admin' : 'Team Member'}
                  </span>
                  <span className="text-neutral-400" aria-hidden="true">·</span>
                  <span
                    className={`text-xs font-medium ${
                      user.active
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-red-600 dark:text-red-400'
                    }`}
                  >
                    {user.active ? 'Active' : 'Inactive'}
                  </span>
                </div>
                <p className="mt-1.5 font-mono text-xs tabular-nums text-neutral-500 dark:text-neutral-400">
                  Promotions handled: {handled} · Pending tasks: {pendingTasks} · Collected:{' '}
                  {formatCurrency(collected, currencySymbol)}
                  {user.contactNumber ? ` · ${user.contactNumber}` : ''}
                </p>
              </div>

              {isOwner && user.role !== 'OWNER' && (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => openEdit(user)}
                    className="flex items-center gap-1.5 rounded-lg border border-neutral-300 px-3 py-1.5 text-xs font-medium text-neutral-700 hover:border-[#C9A227] dark:border-[#2C2C35] dark:text-neutral-200"
                  >
                    <Shield className="h-3.5 w-3.5 text-[#C9A227]" />
                    Edit / Permissions
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setResetMember(user);
                      setNewPassword('');
                    }}
                    className="flex items-center gap-1.5 rounded-lg border border-neutral-300 px-3 py-1.5 text-xs font-medium text-neutral-700 hover:border-[#C9A227] dark:border-[#2C2C35] dark:text-neutral-200"
                  >
                    <KeyRound className="h-3.5 w-3.5" />
                    Reset Password
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleToggleActive(user)}
                    className="flex items-center gap-1.5 rounded-lg border border-neutral-300 px-3 py-1.5 text-xs font-medium text-neutral-700 hover:border-red-500/60 dark:border-[#2C2C35] dark:text-neutral-200"
                  >
                    {user.active ? <UserX className="h-3.5 w-3.5" /> : <UserCheck className="h-3.5 w-3.5" />}
                    {user.active ? 'Deactivate' : 'Activate'}
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
        {teamMembers.length === 0 && (
          <div className="border-t border-neutral-200 px-6 py-10 text-center dark:border-[#222229]">
            <Users className="mx-auto h-8 w-8 text-neutral-400" />
            <p className="mt-2 text-sm text-neutral-500 dark:text-neutral-400">
              No team members added yet. The owner can create up to 5 accounts.
            </p>
          </div>
        )}
      </section>

      {/* Add / Edit Member Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-[75] flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs">
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-neutral-200 bg-white p-6 dark:border-[#282830] dark:bg-[#101014]">
            <div className="flex items-center justify-between border-b border-neutral-200 pb-4 dark:border-[#222229]">
              <h3 className="text-lg font-semibold text-neutral-900 dark:text-[#F5F5F2]">
                {editingMember ? 'Edit Team Member' : 'Add Team Member'}
              </h3>
              <button type="button" onClick={() => setModalOpen(false)} className="text-neutral-400 hover:text-white">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSaveMember} className="mt-4 space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-medium">Member Name *</label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                    className="w-full rounded-lg border border-neutral-300 bg-white px-3.5 py-2 text-sm dark:border-[#2C2C35] dark:bg-[#0B0B0E]"
                  />
                </div>
                <div className={editingMember ? 'sm:col-span-2' : ''}>
                  <label className="mb-1 block text-xs font-medium">Email Address *</label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="member@example.com"
                    required
                    className="w-full rounded-lg border border-neutral-300 bg-white px-3.5 py-2 text-sm dark:border-[#2C2C35] dark:bg-[#0B0B0E]"
                  />
                </div>
                {!editingMember && (
                  <div>
                    <label className="mb-1 block text-xs font-medium">Password *</label>
                    <input
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      minLength={6}
                      required
                      className="w-full rounded-lg border border-neutral-300 bg-white px-3.5 py-2 text-sm dark:border-[#2C2C35] dark:bg-[#0B0B0E]"
                    />
                  </div>
                )}
                <div>
                  <label className="mb-1 block text-xs font-medium">Contact Number (optional)</label>
                  <input
                    type="text"
                    value={contactNumber}
                    onChange={(e) => setContactNumber(e.target.value)}
                    className="w-full rounded-lg border border-neutral-300 bg-white px-3.5 py-2 text-sm dark:border-[#2C2C35] dark:bg-[#0B0B0E]"
                  />
                </div>
                <div className="flex items-end">
                  <label className="flex cursor-pointer items-center gap-2 pb-2 text-sm">
                    <input
                      type="checkbox"
                      checked={active}
                      onChange={(e) => setActive(e.target.checked)}
                      className="h-4 w-4 accent-[#C9A227]"
                    />
                    Account Active
                  </label>
                </div>
              </div>

              <div className="border-t border-neutral-200 pt-4 dark:border-[#222229]">
                <p className="mb-2.5 text-xs font-semibold text-neutral-700 dark:text-neutral-300">
                  Permissions
                </p>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {PERM_LABELS.map((item) => (
                    <label key={item.key} className="flex cursor-pointer items-center gap-2 text-xs text-neutral-700 dark:text-neutral-300">
                      <input
                        type="checkbox"
                        checked={permissions[item.key]}
                        onChange={(e) =>
                          setPermissions((prev) => ({ ...prev, [item.key]: e.target.checked }))
                        }
                        className="h-3.5 w-3.5 accent-[#C9A227]"
                      />
                      {item.label}
                    </label>
                  ))}
                </div>
              </div>

              <div className="flex justify-end gap-2.5 pt-2">
                <button type="button" onClick={() => setModalOpen(false)} className="rounded-lg border border-neutral-300 px-4 py-2 text-xs dark:border-[#2C2C35]">
                  Cancel
                </button>
                <button type="submit" disabled={saving} className="gold-button rounded-lg px-5 py-2 text-xs">
                  {saving ? 'Saving...' : editingMember ? 'Save Member' : 'Create Member'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Reset Password Modal */}
      {resetMember && (
        <div className="fixed inset-0 z-[78] flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-sm rounded-2xl border border-neutral-200 bg-white p-6 dark:border-[#282830] dark:bg-[#101014]">
            <h3 className="text-base font-semibold text-neutral-900 dark:text-[#F5F5F2]">
              Reset Password — {resetMember.name}
            </h3>
            <form onSubmit={handleResetPassword} className="mt-4 space-y-4">
              <input
                type="password"
                minLength={6}
                required
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Enter new password (6+ characters)"
                className="w-full rounded-lg border border-neutral-300 bg-white px-3.5 py-2 text-sm dark:border-[#2C2C35] dark:bg-[#0B0B0E]"
              />
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setResetMember(null)} className="rounded-lg border border-neutral-300 px-3.5 py-1.5 text-xs dark:border-[#2C2C35]">
                  Cancel
                </button>
                <button type="submit" className="gold-button rounded-lg px-4 py-1.5 text-xs">
                  Update Password
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
