import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Factory,
  IndianRupee,
  Package,
  ShoppingBag,
} from 'lucide-react';
import { apiFetch } from '../api';
import type { NavTabId } from './Layout';
import { formatPct, formatQty, formatRupees, fromMilli } from '../utils/format';

interface DashboardData {
  ordersStats: {
    total_orders: number;
    today_orders: number;
    pending_verification: number;
  };
  receivables: {
    total_invoiced_paisa: number;
    total_paid_paisa: number;
    total_outstanding_paisa: number;
  };
  stockItems: Array<{
    id: number;
    name: string;
    item_type: string;
    unit: string;
    closing_milli: number;
    reorder_level_milli: number;
  }>;
  lowStockAlerts: Array<{
    id: number;
    name: string;
    unit: string;
    closing_milli: number;
    reorder_level_milli: number;
  }>;
  varianceAlerts: Array<{
    id: number;
    run_number: string;
    run_date: string;
    yield_variance_pct: number;
    product_name: string;
  }>;
  latestCosting: Array<{
    id: number;
    run_number: string;
    product_name: string;
    actual_output_milli: number;
    cost_per_packet_paisa: number;
    selling_price_paisa: number;
  }>;
  productionPlan: Array<{
    productItemId: number;
    productName: string;
    pendingPackets: number;
    availablePackets: number;
    shortagePackets: number;
    batchYield: number;
    recommendedBatches: number;
  }>;
}

interface OwnerDashboardViewProps {
  onNavigate: (tab: NavTabId) => void;
}

export const OwnerDashboardView: React.FC<OwnerDashboardViewProps> = ({ onNavigate }) => {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch<DashboardData>('/api/dashboard')
      .then(setData)
      .finally(() => setLoading(false));
  }, []);

  if (loading || !data) {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="h-28 rounded-xl bg-slate-200 dark:bg-slate-800 animate-pulse" />
        ))}
      </div>
    );
  }

  const latestCost = data.latestCosting[0];
  const fgItems = data.stockItems.filter((i) => i.item_type === 'finished');
  const totalFgPackets = fgItems.reduce((s, i) => s + fromMilli(i.closing_milli), 0);

  return (
    <div className="space-y-6">
      {data.stockItems.length === 0 && (
        <div className="bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 rounded-xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="font-display text-sm font-semibold text-amber-950 dark:text-amber-200">
              Start Here: Set up your Factory Masters
            </p>
            <p className="text-xs text-amber-800 dark:text-amber-300">
              Add your staff users, suppliers, raw materials, finished products, BOM recipes, and customers in Masters &amp; Setup before logging runs or orders.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('masters')}
            className="min-h-[40px] px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
          >
            <span>Open Masters &amp; Setup</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Top 4 KPI Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Orders Today / Pending</span>
            <ShoppingBag className="w-4 h-4 text-amber-600" />
          </div>
          <p className="mt-2 font-mono tabular-nums text-2xl font-bold">
            {data.ordersStats.today_orders || 0}{' '}
            <span className="text-sm font-normal text-slate-500">
              / {data.ordersStats.pending_verification || 0} pending
            </span>
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Finished Goods Ready</span>
            <Package className="w-4 h-4 text-amber-600" />
          </div>
          <p className="mt-2 font-mono tabular-nums text-2xl font-bold">
            {totalFgPackets} <span className="text-sm font-normal text-slate-500">packets</span>
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Latest Cost / Packet</span>
            <Factory className="w-4 h-4 text-amber-600" />
          </div>
          <p className="mt-2 font-mono tabular-nums text-2xl font-bold">
            {latestCost ? formatRupees(latestCost.cost_per_packet_paisa) : '—'}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Outstanding Receivables</span>
            <IndianRupee className="w-4 h-4 text-amber-600" />
          </div>
          <p className="mt-2 font-mono tabular-nums text-2xl font-bold">
            {formatRupees(data.receivables.total_outstanding_paisa || 0)}
          </p>
        </div>
      </div>

      {/* Pending-Order Production Planner & Variance Alerts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
            <h2 className="font-display text-base font-semibold">
              Variance & Reorder Alerts (&gt;3% tolerance)
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('production')}
              className="text-xs font-medium text-amber-700 dark:text-amber-400 hover:underline inline-flex items-center gap-1"
            >
              <span>Floor View</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {data.varianceAlerts.length === 0 && data.lowStockAlerts.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400 py-4">
              All production runs and raw stock levels are within tolerance.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
              {data.varianceAlerts.map((v, idx) => (
                <div key={`${v.run_number}-${idx}`} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
                    <span>{v.product_name}</span>
                  </div>
                  <span className="font-mono tabular-nums font-semibold text-red-600 dark:text-red-400">
                    {formatPct(v.yield_variance_pct)}
                  </span>
                </div>
              ))}
              {data.lowStockAlerts.map((ls) => (
                <div key={ls.id} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                    <span>Low stock: {ls.name}</span>
                  </div>
                  <span className="font-mono tabular-nums text-amber-700 dark:text-amber-400">
                    {formatQty(ls.closing_milli, ls.unit)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
            <h2 className="font-display text-base font-semibold">
              Order-Driven Production Planner
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('orders')}
              className="text-xs font-medium text-amber-700 dark:text-amber-400 hover:underline inline-flex items-center gap-1"
            >
              <span>Orders Queue</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {data.productionPlan.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400 py-4">
              Current finished-goods stock covers all pending orders.
            </p>
          ) : (
            <div className="space-y-3">
              {data.productionPlan.map((plan) => (
                <div
                  key={plan.productItemId}
                  className="p-3.5 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 text-sm space-y-1"
                >
                  <div className="flex justify-between font-semibold">
                    <span>{plan.productName}</span>
                    <span className="text-amber-800 dark:text-amber-300">
                      Run {plan.recommendedBatches} batch{plan.recommendedBatches > 1 ? 'es' : ''}
                    </span>
                  </div>
                  <p className="text-xs text-amber-900/80 dark:text-amber-200/80 font-mono">
                    Pending: {plan.pendingPackets} pkts · Avail: {plan.availablePackets} pkts · Shortage:{' '}
                    {plan.shortagePackets} pkts
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Live Stock Balances */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
        <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800 mb-3">
          <h2 className="font-display text-base font-semibold">Current Factory Stock Snapshot</h2>
          <button
            type="button"
            onClick={() => onNavigate('inventory')}
            className="text-xs font-medium text-amber-700 dark:text-amber-400 hover:underline inline-flex items-center gap-1"
          >
            <span>Full Stock Ledger</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
          {data.stockItems.map((item) => (
            <div key={item.id} className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">{item.name}</p>
              <p className="mt-1 font-mono tabular-nums text-lg font-bold">
                {formatQty(item.closing_milli, item.unit)}
              </p>
              <p className="text-[11px] text-slate-400 capitalize mt-0.5">{item.item_type}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
