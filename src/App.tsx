import { useEffect, useState } from 'react';
import { setAuthToken } from './api';
import { AdminOrdersBillingView } from './components/AdminOrdersBillingView';
import { CostingAnalyticsView } from './components/CostingAnalyticsView';
import { InventoryLedgerView } from './components/InventoryLedgerView';
import { Layout, NAV_ITEMS, type NavTabId } from './components/Layout';
import { LoginView } from './components/LoginView';
import { MastersView } from './components/MastersView';
import { OwnerDashboardView } from './components/OwnerDashboardView';
import { ProductionBomView } from './components/ProductionBomView';
import { ReportsAuditView } from './components/ReportsAuditView';
import { SalesmanMobileView } from './components/SalesmanMobileView';
import type { AuthUser, UserRole } from './types';

function defaultTabForRole(role: UserRole): NavTabId {
  switch (role) {
    case 'salesman':
      return 'salesman';
    case 'admin':
      return 'orders';
    case 'production':
      return 'production';
    case 'auditor':
      return 'reports';
    case 'owner':
      return 'owner';
  }
}

export default function App() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [activeTab, setActiveTab] = useState<NavTabId>('salesman');
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('kaveri_theme');
      if (saved === 'dark') return true;
      if (saved === 'light') return false;
      return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
      localStorage.setItem('kaveri_theme', 'dark');
    } else {
      root.classList.remove('dark');
      localStorage.setItem('kaveri_theme', 'light');
    }
  }, [darkMode]);

  const handleLoginSuccess = (loggedInUser: AuthUser) => {
    setUser(loggedInUser);
    setActiveTab(defaultTabForRole(loggedInUser.role));
  };

  const handleLogout = () => {
    setAuthToken(null);
    setUser(null);
  };

  if (!user) {
    return (
      <LoginView
        darkMode={darkMode}
        onToggleDarkMode={() => setDarkMode((d) => !d)}
        onLoginSuccess={handleLoginSuccess}
      />
    );
  }

  const allowedTabs = NAV_ITEMS.filter((item) => item.roles.includes(user.role)).map((i) => i.id);
  const effectiveTab = allowedTabs.includes(activeTab) ? activeTab : defaultTabForRole(user.role);

  return (
    <Layout
      user={user}
      activeTab={effectiveTab}
      onSelectTab={setActiveTab}
      darkMode={darkMode}
      onToggleDarkMode={() => setDarkMode((d) => !d)}
      onLogout={handleLogout}
    >
      {effectiveTab === 'owner' && <OwnerDashboardView onNavigate={setActiveTab} />}
      {effectiveTab === 'salesman' && <SalesmanMobileView user={user} />}
      {effectiveTab === 'orders' && <AdminOrdersBillingView onNavigate={setActiveTab} />}
      {effectiveTab === 'production' && <ProductionBomView onNavigate={setActiveTab} />}
      {effectiveTab === 'inventory' && <InventoryLedgerView user={user} />}
      {effectiveTab === 'costing' && <CostingAnalyticsView />}
      {effectiveTab === 'reports' && <ReportsAuditView />}
      {effectiveTab === 'masters' && <MastersView user={user} />}
    </Layout>
  );
}
