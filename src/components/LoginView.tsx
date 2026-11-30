import React, { useEffect, useState } from 'react';
import { ArrowRight, Lock, Moon, Sun, User, UserPlus } from 'lucide-react';
import { apiFetch, setAuthToken } from '../api';
import type { AuthUser, UserRole } from '../types';

interface LoginViewProps {
  darkMode: boolean;
  onToggleDarkMode: () => void;
  onLoginSuccess: (user: AuthUser) => void;
}

export const LoginView: React.FC<LoginViewProps> = ({
  darkMode,
  onToggleDarkMode,
  onLoginSuccess,
}) => {
  const [hasUsers, setHasUsers] = useState<boolean | null>(null);
  const [mode, setMode] = useState<'register' | 'login'>('register');

  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [role, setRole] = useState<UserRole>('owner');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<{ hasUsers: boolean }>('/api/auth/status')
      .then((res) => {
        setHasUsers(res.hasUsers);
        setMode(res.hasUsers ? 'login' : 'register');
        setRole(res.hasUsers ? 'salesman' : 'owner');
      })
      .catch(() => {
        setHasUsers(false);
        setMode('register');
        setRole('owner');
      });
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (mode === 'register') {
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }
      setLoading(true);
      try {
        const res = await apiFetch<{ token: string; user: AuthUser }>('/api/auth/register', {
          method: 'POST',
          body: JSON.stringify({
            fullName,
            username,
            password,
            role,
          }),
        });
        setAuthToken(res.token);
        onLoginSuccess(res.user);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Registration failed');
      } finally {
        setLoading(false);
      }
      return;
    }

    setLoading(true);
    try {
      const res = await apiFetch<{ token: string; user: AuthUser }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ username, password }),
      });
      setAuthToken(res.token);
      onLoginSuccess(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col">
      <header className="h-14 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 sm:px-8 flex items-center justify-between">
        <span className="font-display font-bold text-base tracking-tight whitespace-nowrap">
          Kaveri Crunch ERP
        </span>
        <button
          type="button"
          onClick={onToggleDarkMode}
          aria-label="Toggle color theme"
          className="min-h-[40px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 transition-colors whitespace-nowrap"
        >
          {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          <span>{darkMode ? 'Light' : 'Dark'}</span>
        </button>
      </header>

      <main className="flex-1 flex items-center justify-center p-4 sm:p-8">
        <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 sm:p-8 space-y-6">
          <div>
            <p className="text-xs font-medium text-amber-700 dark:text-amber-400">
              Order-to-Audit Manufacturing System
            </p>
            <h1 className="font-display text-2xl font-bold tracking-tight mt-1 text-balance">
              {mode === 'register'
                ? hasUsers === false
                  ? 'Register Primary Account'
                  : 'Register Staff Account'
                : 'Sign In to Your Factory'}
            </h1>
            <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
              {mode === 'register'
                ? hasUsers === false
                  ? 'Create your first account as Owner (full access across all modules) or Factory Admin. You can add additional team logins inside Masters.'
                  : 'Choose your role to register. Owner and Factory Admin accounts are created inside Masters by a signed-in Owner/Admin.'
                : 'Enter your registered username or email and password.'}
            </p>
          </div>

          {hasUsers && (
            <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError(null);
                }}
                className={`flex-1 min-h-[38px] text-xs font-semibold rounded-md transition-colors ${
                  mode === 'login'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setRole('salesman');
                  setError(null);
                }}
                className={`flex-1 min-h-[38px] text-xs font-semibold rounded-md transition-colors ${
                  mode === 'register'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Register
              </button>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'register' && (
              <>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Full Name
                  </label>
                  <input
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    required
                    minLength={2}
                    placeholder="e.g. Factory Admin"
                    className="w-full min-h-[42px] px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500/40"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Account Role
                  </label>
                  <select
                    value={role}
                    onChange={(e) => setRole(e.target.value as UserRole)}
                    className="w-full min-h-[42px] px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500/40"
                  >
                    {hasUsers === false ? (
                      <>
                        <option value="owner">Owner (Full Access — Recommended)</option>
                        <option value="admin">Factory Admin (Operations, Billing &amp; Masters)</option>
                      </>
                    ) : (
                      <>
                        <option value="salesman">Salesman (Field Orders &amp; Route Log)</option>
                        <option value="production">Production Supervisor (Purchases, BOM &amp; Runs)</option>
                        <option value="auditor">Accountant / Auditor (Read-Only Reports)</option>
                      </>
                    )}
                  </select>
                </div>
              </>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Username or Email
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  required
                  minLength={3}
                  placeholder="e.g. admin@factoryflow.com or owner"
                  className="w-full min-h-[42px] pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500/40"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  minLength={6}
                  placeholder="Minimum 6 characters"
                  className="w-full min-h-[42px] pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500/40"
                />
              </div>
            </div>

            {mode === 'register' && (
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Confirm Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    required
                    minLength={6}
                    placeholder="Re-enter password"
                    className="w-full min-h-[42px] pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500/40"
                  />
                </div>
              </div>
            )}

            {error && (
              <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading || hasUsers === null}
              className="w-full min-h-[44px] py-2.5 px-4 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
            >
              {mode === 'register' ? <UserPlus className="w-4 h-4" /> : <ArrowRight className="w-4 h-4" />}
              <span>
                {loading
                  ? 'Please wait...'
                  : mode === 'register'
                  ? 'Create Account & Enter'
                  : 'Sign In'}
              </span>
            </button>
          </form>

          {mode === 'login' && (
            <div className="border-t border-slate-100 dark:border-slate-800 pt-4 space-y-2.5">
              <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Starter Accounts (Click to Fill Sign In)
              </p>
              <div className="grid grid-cols-2 gap-1.5 text-xs">
                {[
                  { label: 'Owner', user: 'owner', pass: 'Owner@123' },
                  { label: 'Factory Admin', user: 'admin', pass: 'Admin@123' },
                  { label: 'Production Floor', user: 'production', pass: 'Prod@123' },
                  { label: 'Salesman A', user: 'salesman_a', pass: 'Sales@123' },
                  { label: 'Salesman B', user: 'salesman_b', pass: 'Sales@123' },
                  { label: 'Auditor (Read-Only)', user: 'auditor', pass: 'Audit@123' },
                ].map((acc) => (
                  <button
                    key={acc.user}
                    type="button"
                    onClick={() => {
                      setUsername(acc.user);
                      setPassword(acc.pass);
                      setError(null);
                    }}
                    className="text-left px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                  >
                    <p className="font-semibold text-slate-800 dark:text-slate-200 truncate">{acc.label}</p>
                    <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {acc.user} · {acc.pass}
                    </p>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
};
