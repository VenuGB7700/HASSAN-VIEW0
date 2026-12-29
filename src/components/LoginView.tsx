import React, { useState } from 'react';
import { Eye, EyeOff, Lock, Mail, ShieldCheck } from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { apiRequest, setAuthToken } from '../lib/api';
import type { UserProfile } from '../types';

interface LoginViewProps {
  needsSetup: boolean;
  ownerEmail: string;
  businessName: string;
  ownerName: string;
  logoUrl: string;
  onSuccess: (user: UserProfile) => void;
}

export const LoginView: React.FC<LoginViewProps> = ({
  needsSetup,
  ownerEmail,
  businessName,
  ownerName,
  logoUrl,
  onSuccess,
}) => {
  const [setupMode, setSetupMode] = useState(needsSetup);
  const [email, setEmail] = useState(needsSetup ? ownerEmail || 'hassanview@gmail.com' : '');
  const [ownerFullName, setOwnerFullName] = useState(ownerName || 'DHARANI H G');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [remember, setRemember] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [showRecoveryInfo, setShowRecoveryInfo] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!email.trim() || !password) {
      setError('Enter both email address and password.');
      return;
    }
    if (setupMode) {
      if (password.length < 6) {
        setError('Password must be at least 6 characters.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }
    }

    setLoading(true);
    try {
      if (setupMode) {
        const res = await apiRequest<{ token: string; user: UserProfile }>('/api/auth/setup', {
          method: 'POST',
          body: JSON.stringify({
            ownerName: ownerFullName.trim() || 'DHARANI H G',
            email: email.trim().toLowerCase(),
            password,
          }),
        });
        setAuthToken(res.token);
        onSuccess(res.user);
      } else {
        const res = await apiRequest<{ token: string; user: UserProfile }>('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify({
            email: email.trim().toLowerCase(),
            password,
            remember,
          }),
        });
        setAuthToken(res.token);
        onSuccess(res.user);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in.');
      if (setupMode && err instanceof Error && err.message.includes('already initialized')) {
        setSetupMode(false);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col justify-center bg-[#F6F5F2] px-4 py-10 dark:bg-[#08080A] sm:px-6">
      <div className="mx-auto grid w-full max-w-5xl items-stretch overflow-hidden rounded-2xl border border-neutral-200 bg-white dark:border-[#24242B] dark:bg-[#101014] lg:grid-cols-12">
        {/* Left editorial brand column */}
        <div className="flex flex-col justify-between border-b border-neutral-200 bg-[#0D0D11] p-8 text-[#F5F5F2] dark:border-[#24242B] lg:col-span-5 lg:border-b-0 lg:border-r lg:p-10">
          <div>
            <div className="flex items-center gap-4">
              <BrandLogo src={logoUrl} size={64} />
              <div>
                <h1 className="font-display text-2xl font-bold tracking-[0.08em] text-[#E5C158]">
                  {businessName}
                </h1>
                <p className="mt-1 text-xs tracking-wide text-neutral-400">
                  Owner · {ownerName}
                </p>
              </div>
            </div>

            <div className="mt-10 space-y-4">
              <h2 className="text-balance text-2xl font-semibold leading-tight text-white">
                Promotion & Payment Operations
              </h2>
              <p className="text-sm leading-relaxed text-neutral-400">
                Manage shop promotions, track partial and full payment ledgers, mark completed video uploads, and coordinate your five-member team in one secure workspace.
              </p>
            </div>
          </div>

          <div className="mt-10 border-t border-white/10 pt-5 text-xs text-neutral-400">
            <div className="flex items-center gap-2 text-[#E5C158]">
              <ShieldCheck className="h-4 w-4 shrink-0" />
              <span>Private Email Sign-In Only</span>
            </div>
            <p className="mt-1.5 text-neutral-500">
              No public sign-up. Only the owner can add team member accounts by email and password.
            </p>
          </div>
        </div>

        {/* Right authentication form column */}
        <div className="flex flex-col justify-center p-8 lg:col-span-7 lg:p-12">
          <div className="mx-auto w-full max-w-md">
            <h2 className="text-2xl font-semibold text-neutral-900 dark:text-[#F5F5F2]">
              {setupMode ? 'Initialize Owner Password' : 'Sign In'}
            </h2>
            <p className="mt-1.5 text-sm text-neutral-600 dark:text-neutral-400">
              {setupMode
                ? 'Set the owner password once to activate your HASSAN VIEW account. Public sign-up is disabled.'
                : 'Enter your email address and password to access the dashboard.'}
            </p>

            {error && (
              <div
                role="alert"
                className="mt-5 rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-700 dark:text-red-300"
              >
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-6 space-y-5">
              {setupMode && (
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-neutral-700 dark:text-neutral-300">
                    Owner Full Name
                  </label>
                  <input
                    type="text"
                    value={ownerFullName}
                    onChange={(e) => setOwnerFullName(e.target.value)}
                    required
                    className="w-full rounded-lg border border-neutral-300 bg-white px-3.5 py-2.5 text-sm text-neutral-900 focus:border-[#C9A227] focus:outline-none dark:border-[#2C2C35] dark:bg-[#0B0B0E] dark:text-[#F5F5F2]"
                  />
                </div>
              )}

              <div>
                <label
                  htmlFor="login-email"
                  className="mb-1.5 block text-xs font-medium text-neutral-700 dark:text-neutral-300"
                >
                  Email Address
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
                  <input
                    id="login-email"
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Enter email address"
                    required
                    className="w-full rounded-lg border border-neutral-300 bg-white py-2.5 pl-10 pr-3.5 text-sm text-neutral-900 placeholder:text-neutral-400 focus:border-[#C9A227] focus:outline-none dark:border-[#2C2C35] dark:bg-[#0B0B0E] dark:text-[#F5F5F2] dark:placeholder:text-neutral-500"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="login-password"
                  className="mb-1.5 block text-xs font-medium text-neutral-700 dark:text-neutral-300"
                >
                  {setupMode ? 'Create Owner Password' : 'Password'}
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={setupMode ? 'new-password' : 'current-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={setupMode ? 'Choose password (6+ characters)' : 'Enter password'}
                    required
                    className="w-full rounded-lg border border-neutral-300 bg-white py-2.5 pl-10 pr-11 text-sm text-neutral-900 placeholder:text-neutral-400 focus:border-[#C9A227] focus:outline-none dark:border-[#2C2C35] dark:bg-[#0B0B0E] dark:text-[#F5F5F2] dark:placeholder:text-neutral-500"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-[#C9A227]"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              {setupMode && (
                <div>
                  <label
                    htmlFor="confirm-password"
                    className="mb-1.5 block text-xs font-medium text-neutral-700 dark:text-neutral-300"
                  >
                    Confirm Password
                  </label>
                  <input
                    id="confirm-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter password"
                    required
                    className="w-full rounded-lg border border-neutral-300 bg-white px-3.5 py-2.5 text-sm text-neutral-900 placeholder:text-neutral-400 focus:border-[#C9A227] focus:outline-none dark:border-[#2C2C35] dark:bg-[#0B0B0E] dark:text-[#F5F5F2] dark:placeholder:text-neutral-500"
                  />
                </div>
              )}

              {!setupMode && (
                <div className="flex items-center justify-between text-xs">
                  <label className="flex cursor-pointer items-center gap-2 text-neutral-600 dark:text-neutral-400">
                    <input
                      type="checkbox"
                      checked={remember}
                      onChange={(e) => setRemember(e.target.checked)}
                      className="h-4 w-4 rounded border-neutral-300 accent-[#C9A227]"
                    />
                    Remember session securely
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowRecoveryInfo((prev) => !prev)}
                    className="font-medium text-[#A68218] hover:text-[#C9A227] dark:text-[#E5C158]"
                  >
                    Forgot password?
                  </button>
                </div>
              )}

              {showRecoveryInfo && !setupMode && (
                <div className="rounded-lg border border-[#C9A227]/35 bg-[#C9A227]/8 p-3.5 text-xs leading-relaxed text-neutral-700 dark:text-neutral-300">
                  Team member accounts and password resets are managed exclusively by the owner ({ownerName}) inside <span className="font-semibold">Team Members</span>. Once signed in, you can also update your password anytime from <span className="font-semibold">Profile</span>.
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="gold-button w-full rounded-lg px-5 py-3 text-sm tracking-wide"
              >
                {loading
                  ? setupMode
                    ? 'Activating Owner Account...'
                    : 'Signing In...'
                  : setupMode
                    ? 'Activate Owner Account & Sign In'
                    : 'Sign In'}
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
};
