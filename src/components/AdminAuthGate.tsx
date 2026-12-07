import React, { useState, useEffect } from 'react';
import { Lock, Shield, Eye, EyeOff, ArrowLeft, KeyRound, AlertCircle } from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';

interface AdminAuthGateProps {
  onBackToStore: () => void;
}

export const AdminAuthGate: React.FC<AdminAuthGateProps> = ({ onBackToStore }) => {
  const { authenticateAdmin, setupInitialAdmin } = useAuth();

  const [checkingStatus, setCheckingStatus] = useState(true);
  const [isConfigured, setIsConfigured] = useState(true);

  const [roleType, setRoleType] = useState<'superadmin' | 'admin'>('superadmin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [setupSuperPass, setSetupSuperPass] = useState('');
  const [setupSuperConfirm, setSetupSuperConfirm] = useState('');
  const [setupAdminPass, setSetupAdminPass] = useState('');
  const [setupAdminConfirm, setSetupAdminConfirm] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    api
      .getAdminAuthStatus()
      .then((res) => {
        setIsConfigured(Boolean(res.configured));
      })
      .catch(() => {
        setIsConfigured(true);
      })
      .finally(() => setCheckingStatus(false));
  }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (!password) {
      setErrorMsg('Please enter your password.');
      return;
    }
    setSubmitting(true);
    try {
      await authenticateAdmin(roleType, password, email.trim() || undefined);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Authentication failed. Check your password.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (setupSuperPass.length < 6 || setupAdminPass.length < 6) {
      setErrorMsg('Both passwords must be at least 6 characters long.');
      return;
    }
    if (setupSuperPass !== setupSuperConfirm) {
      setErrorMsg('Super Admin password confirmation does not match.');
      return;
    }
    if (setupAdminPass !== setupAdminConfirm) {
      setErrorMsg('Admin password confirmation does not match.');
      return;
    }
    setSubmitting(true);
    try {
      await setupInitialAdmin(setupSuperPass, setupAdminPass);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to configure admin passwords.');
    } finally {
      setSubmitting(false);
    }
  };

  if (checkingStatus) {
    return (
      <div className="min-h-screen bg-zinc-950 flex items-center justify-center p-4">
        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-8 text-center text-white space-y-3">
          <div className="w-8 h-8 border-2 border-emerald-500 border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-xs text-zinc-400">Verifying Admin Security Status...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-zinc-950 flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white rounded-3xl shadow-2xl border border-zinc-200 overflow-hidden">
        <div className="bg-zinc-900 px-6 py-5 text-white flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-600 flex items-center justify-center">
              <Lock className="w-5 h-5 text-white" />
            </div>
            <div>
              <h1 className="text-base font-bold">
                {isConfigured ? 'Admin Panel Authentication' : 'First-Time Admin Security Setup'}
              </h1>
              <p className="text-[11px] text-zinc-400">
                {isConfigured
                  ? 'Password required for Admin & Super Admin access'
                  : 'Set Super Admin & Admin passwords to lock dashboard'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onBackToStore}
            className="text-xs text-zinc-300 hover:text-white flex items-center gap-1 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Store
          </button>
        </div>

        <div className="p-6 space-y-5">
          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {isConfigured ? (
            <form onSubmit={handleLogin} className="space-y-4">
              <div className="grid grid-cols-2 gap-2 p-1 bg-zinc-100 rounded-xl">
                <button
                  type="button"
                  onClick={() => {
                    setRoleType('superadmin');
                    setErrorMsg('');
                  }}
                  className={`py-2 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
                    roleType === 'superadmin' ? 'bg-zinc-900 text-white shadow-xs' : 'text-zinc-600 hover:text-zinc-900'
                  }`}
                >
                  <Shield className="w-3.5 h-3.5" />
                  Super Admin
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRoleType('admin');
                    setErrorMsg('');
                  }}
                  className={`py-2 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
                    roleType === 'admin' ? 'bg-zinc-900 text-white shadow-xs' : 'text-zinc-600 hover:text-zinc-900'
                  }`}
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  Admin / Staff
                </button>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-zinc-600 uppercase mb-1">
                  Staff Email (Optional)
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={roleType === 'superadmin' ? 'admin@suzitmart.com.bd' : 'nayeem@suzitmart.com.bd'}
                  className="w-full px-3.5 py-2.5 text-sm border border-zinc-200 rounded-xl focus:outline-none focus:border-zinc-900"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-zinc-600 uppercase mb-1">
                  {roleType === 'superadmin' ? 'Super Admin Password' : 'Admin Password'}
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter password to unlock dashboard"
                    className="w-full px-3.5 py-2.5 pr-10 text-sm border border-zinc-200 rounded-xl focus:outline-none focus:border-zinc-900"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700 cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-3 bg-zinc-900 hover:bg-zinc-800 disabled:opacity-50 text-white text-xs font-bold rounded-xl transition-colors cursor-pointer"
              >
                {submitting ? 'Verifying...' : `Unlock as ${roleType === 'superadmin' ? 'Super Admin' : 'Admin'}`}
              </button>
            </form>
          ) : (
            <form onSubmit={handleSetup} className="space-y-4">
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-[11px] leading-relaxed">
                Protect your Admin Dashboard before first use. Create passwords for both <strong>Super Admin</strong> and{' '}
                <strong>Admin / Moderator</strong> roles.
              </div>

              <div className="space-y-2">
                <label className="block text-[11px] font-bold text-zinc-700 uppercase">Super Admin Password</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={setupSuperPass}
                  onChange={(e) => setSetupSuperPass(e.target.value)}
                  placeholder="Min 6 characters"
                  className="w-full px-3.5 py-2 text-sm border border-zinc-200 rounded-xl focus:outline-none focus:border-zinc-900"
                />
                <input
                  type="password"
                  required
                  minLength={6}
                  value={setupSuperConfirm}
                  onChange={(e) => setSetupSuperConfirm(e.target.value)}
                  placeholder="Confirm Super Admin password"
                  className="w-full px-3.5 py-2 text-sm border border-zinc-200 rounded-xl focus:outline-none focus:border-zinc-900"
                />
              </div>

              <div className="space-y-2">
                <label className="block text-[11px] font-bold text-zinc-700 uppercase">Admin / Staff Password</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={setupAdminPass}
                  onChange={(e) => setSetupAdminPass(e.target.value)}
                  placeholder="Min 6 characters"
                  className="w-full px-3.5 py-2 text-sm border border-zinc-200 rounded-xl focus:outline-none focus:border-zinc-900"
                />
                <input
                  type="password"
                  required
                  minLength={6}
                  value={setupAdminConfirm}
                  onChange={(e) => setSetupAdminConfirm(e.target.value)}
                  placeholder="Confirm Admin password"
                  className="w-full px-3.5 py-2 text-sm border border-zinc-200 rounded-xl focus:outline-none focus:border-zinc-900"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-3 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold rounded-xl transition-colors cursor-pointer"
              >
                {submitting ? 'Securing Dashboard...' : 'Save Passwords & Unlock Admin Panel'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
