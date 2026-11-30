import React, { useState } from 'react';
import {
  ClipboardList,
  Factory,
  FileBarChart,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  PackageCheck,
  ReceiptIndianRupee,
  Settings2,
  ShoppingCart,
  Sun,
  X,
} from 'lucide-react';
import type { AuthUser, UserRole } from '../types';

export type NavTabId =
  | 'owner'
  | 'salesman'
  | 'orders'
  | 'production'
  | 'inventory'
  | 'costing'
  | 'reports'
  | 'masters';

interface NavItem {
  id: NavTabId;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
  roles: UserRole[];
}

export const NAV_ITEMS: NavItem[] = [
  {
    id: 'owner',
    label: 'Owner Summary',
    shortLabel: 'Summary',
    icon: LayoutDashboard,
    roles: ['owner'],
  },
  {
    id: 'salesman',
    label: 'Field Orders',
    shortLabel: 'Orders',
    icon: ShoppingCart,
    roles: ['salesman', 'owner'],
  },
  {
    id: 'orders',
    label: 'Orders & GST Billing',
    shortLabel: 'Billing',
    icon: ReceiptIndianRupee,
    roles: ['admin', 'owner'],
  },
  {
    id: 'production',
    label: 'Production & BOM',
    shortLabel: 'Production',
    icon: Factory,
    roles: ['production', 'admin', 'owner'],
  },
  {
    id: 'inventory',
    label: 'Inventory & Ledger',
    shortLabel: 'Stock',
    icon: PackageCheck,
    roles: ['production', 'admin', 'auditor', 'owner'],
  },
  {
    id: 'costing',
    label: 'Costing & Margins',
    shortLabel: 'Costing',
    icon: ClipboardList,
    roles: ['production', 'admin', 'auditor', 'owner'],
  },
  {
    id: 'reports',
    label: 'Monthly Reports',
    shortLabel: 'Reports',
    icon: FileBarChart,
    roles: ['admin', 'auditor', 'owner'],
  },
  {
    id: 'masters',
    label: 'Masters & Setup',
    shortLabel: 'Masters',
    icon: Settings2,
    roles: ['admin', 'production', 'owner'],
  },
];

interface LayoutProps {
  user: AuthUser;
  activeTab: NavTabId;
  onSelectTab: (tab: NavTabId) => void;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  onLogout: () => void;
  children: React.ReactNode;
}

export const Layout: React.FC<LayoutProps> = ({
  user,
  activeTab,
  onSelectTab,
  darkMode,
  onToggleDarkMode,
  onLogout,
  children,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const visibleItems = NAV_ITEMS.filter((item) => item.roles.includes(user.role));
  const currentNav = visibleItems.find((i) => i.id === activeTab) || visibleItems[0];

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col lg:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        <div className="h-14 px-5 flex items-center border-b border-slate-200 dark:border-slate-800">
          <span className="font-display font-bold text-base tracking-tight whitespace-nowrap">
            Kaveri Crunch ERP
          </span>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {visibleItems.map((item) => {
            const Icon = item.icon;
            const active = item.id === activeTab;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`w-full min-h-[42px] px-3 py-2 rounded-lg text-sm font-medium flex items-center gap-3 transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
          <div className="text-xs">
            <p className="font-semibold text-slate-900 dark:text-slate-100 truncate">
              {user.fullName}
            </p>
            <p className="text-slate-500 dark:text-slate-400 capitalize mt-0.5">
              {user.role} role {user.role === 'auditor' ? '· Read-only' : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={onLogout}
            className="w-full min-h-[40px] px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center gap-2 transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Switch Role / Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Top Bar (Single Row, Clean) */}
        <header className="sticky top-0 z-30 h-14 bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 min-w-0">
            {visibleItems.length > 1 && (
              <button
                type="button"
                onClick={() => setMobileMenuOpen((v) => !v)}
                aria-label="Open navigation menu"
                className="lg:hidden min-h-[40px] min-w-[40px] rounded-lg border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
              </button>
            )}
            <span className="lg:hidden font-display font-bold text-sm tracking-tight whitespace-nowrap">
              Kaveri Crunch
            </span>
            <span aria-hidden="true" className="lg:hidden text-slate-300 dark:text-slate-700">
              /
            </span>
            <h1 className="font-display text-sm sm:text-base font-semibold truncate">
              {currentNav?.label || 'Workspace'}
            </h1>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {visibleItems.some((i) => i.id === 'masters') && activeTab !== 'masters' && (
              <button
                type="button"
                onClick={() => {
                  onSelectTab('masters');
                  setMobileMenuOpen(false);
                }}
                className="min-h-[40px] px-3 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <Settings2 className="w-3.5 h-3.5" />
                <span>Masters &amp; Setup</span>
              </button>
            )}
            <button
              type="button"
              onClick={onToggleDarkMode}
              aria-label="Toggle theme"
              className="min-h-[40px] min-w-[40px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              <span className="hidden sm:inline">{darkMode ? 'Light' : 'Dark'}</span>
            </button>
            <button
              type="button"
              onClick={onLogout}
              aria-label="Sign out"
              className="lg:hidden min-h-[40px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1.5 whitespace-nowrap"
            >
              <LogOut className="w-4 h-4" />
              <span>Role</span>
            </button>
          </div>
        </header>

        {/* Mobile/Tablet Slide-Down Full Menu */}
        {mobileMenuOpen && visibleItems.length > 1 && (
          <div className="lg:hidden border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3 space-y-1">
            {visibleItems.map((item) => {
              const Icon = item.icon;
              const active = item.id === activeTab;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onSelectTab(item.id);
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full min-h-[42px] px-3 py-2 rounded-lg text-sm font-medium flex items-center gap-3 transition-colors ${
                    active
                      ? 'bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        )}

        {/* Scrollable Workspace */}
        <main className="flex-1 p-4 sm:p-6 pb-24 lg:pb-8 max-w-[1440px] w-full mx-auto">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Tab Bar (Horizontally Scrollable so all tabs including Masters are reachable) */}
      {visibleItems.length > 1 && (
        <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-40 h-16 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 flex items-center overflow-x-auto px-1 gap-0.5">
          {visibleItems.map((item) => {
            const Icon = item.icon;
            const active = item.id === activeTab;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`min-h-[44px] min-w-[66px] flex-1 shrink-0 flex flex-col items-center justify-center gap-0.5 px-1 rounded-md transition-colors ${
                  active
                    ? 'text-amber-700 dark:text-amber-400 font-semibold'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[10px] leading-none truncate max-w-[64px]">
                  {item.shortLabel}
                </span>
              </button>
            );
          })}
        </nav>
      )}
    </div>
  );
};
