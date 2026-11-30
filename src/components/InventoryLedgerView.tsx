import React, { useEffect, useState } from 'react';
import { AlertTriangle, ChevronDown, ChevronRight, SlidersHorizontal, X } from 'lucide-react';
import { apiFetch } from '../api';
import type { AuthUser, StockLedgerRow, StockSummaryItem } from '../types';
import { formatDateShort, formatQty, formatRupees, fromMilli } from '../utils/format';

interface InventoryLedgerViewProps {
  user: AuthUser;
}

export const InventoryLedgerView: React.FC<InventoryLedgerViewProps> = ({ user }) => {
  const [summary, setSummary] = useState<StockSummaryItem[]>([]);
  const [ledger, setLedger] = useState<StockLedgerRow[]>([]);
  const [filterType, setFilterType] = useState<'all' | 'raw' | 'packaging' | 'finished'>('all');
  const [selectedItemId, setSelectedItemId] = useState<string>('');
  const [expandedBatches, setExpandedBatches] = useState<Record<number, boolean>>({});
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);

  // Stock adjustment modal
  const [adjustItem, setAdjustItem] = useState<StockSummaryItem | null>(null);
  const [adjustDelta, setAdjustDelta] = useState('');
  const [adjustReason, setAdjustReason] = useState('Physical stock verification');

  const canAdjust = user.role !== 'auditor' && user.role !== 'salesman';

  const loadData = async () => {
    try {
      const qs = new URLSearchParams();
      if (filterType !== 'all') qs.set('itemType', filterType);
      if (selectedItemId) qs.set('itemId', selectedItemId);

      const [sumRes, ledRes] = await Promise.all([
        apiFetch<{ summary: StockSummaryItem[] }>('/api/inventory/summary'),
        apiFetch<{ ledger: StockLedgerRow[] }>(`/api/inventory/ledger?${qs.toString()}`),
      ]);
      setSummary(sumRes.summary);
      setLedger(ledRes.ledger);
    } catch (err) {
      setFeedback({
        type: 'err',
        msg: err instanceof Error ? err.message : 'Failed to load inventory',
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [filterType, selectedItemId]);

  const handleAdjustStock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustItem) return;
    setFeedback(null);
    try {
      await apiFetch('/api/inventory/adjust', {
        method: 'POST',
        body: JSON.stringify({
          itemId: adjustItem.id,
          deltaQty: Number(adjustDelta),
          unit: adjustItem.unit,
          reason: adjustReason,
        }),
      });
      setAdjustItem(null);
      setAdjustDelta('');
      setFeedback({ type: 'ok', msg: `Stock adjusted for ${adjustItem.name}.` });
      await loadData();
    } catch (err) {
      setFeedback({ type: 'err', msg: err instanceof Error ? err.message : 'Adjustment failed' });
    }
  };

  const filteredSummary =
    filterType === 'all' ? summary : summary.filter((s) => s.item_type === filterType);

  if (loading) {
    return <div className="h-72 rounded-xl bg-slate-200 dark:bg-slate-800 animate-pulse" />;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-800 rounded-lg overflow-x-auto">
          {(['all', 'raw', 'packaging', 'finished'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setFilterType(t)}
              className={`min-h-[36px] px-3 py-1.5 text-xs font-semibold rounded-md capitalize transition-colors whitespace-nowrap ${
                filterType === t
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {t === 'all' ? 'All Items' : `${t} Goods`}
            </button>
          ))}
        </div>

        <select
          value={selectedItemId}
          onChange={(e) => setSelectedItemId(e.target.value)}
          className="min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium"
        >
          <option value="">Filter ledger: All items</option>
          {summary.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      </div>

      {feedback && (
        <div
          className={`p-3.5 rounded-xl border text-sm ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900 text-emerald-800 dark:text-emerald-200'
              : 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-900 text-red-800 dark:text-red-200'
          }`}
        >
          {feedback.msg}
        </div>
      )}

      {/* Ledger-Derived Stock Summary */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-4 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-sm font-semibold">
            Stock Balances (Opening + Receipts − Issues/Sales ± Adjustments = Closing)
          </h2>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            FIFO / FEFO Batch Tracked
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs sm:text-sm border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-left text-xs text-slate-500 dark:text-slate-400">
                <th className="py-2.5 px-4 font-medium">Item / SKU</th>
                <th className="py-2.5 px-3 font-medium">Type</th>
                <th className="py-2.5 px-3 font-medium text-right">Opening</th>
                <th className="py-2.5 px-3 font-medium text-right">Receipts</th>
                <th className="py-2.5 px-3 font-medium text-right">Issues / Sales</th>
                <th className="py-2.5 px-3 font-medium text-right">Adj.</th>
                <th className="py-2.5 px-3 font-medium text-right">Closing Balance</th>
                <th className="py-2.5 px-3 font-medium text-right">FIFO Value</th>
                {canAdjust && <th className="py-2.5 px-4 font-medium text-right">Action</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredSummary.map((item) => {
                const isOpen = !!expandedBatches[item.id];
                return (
                  <React.Fragment key={item.id}>
                    <tr className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="py-3 px-4">
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedBatches((p) => ({ ...p, [item.id]: !p[item.id] }))
                          }
                          className="flex items-center gap-1.5 text-left font-medium hover:text-amber-700"
                        >
                          {isOpen ? (
                            <ChevronDown className="w-3.5 h-3.5 shrink-0" />
                          ) : (
                            <ChevronRight className="w-3.5 h-3.5 shrink-0" />
                          )}
                          <span>{item.name}</span>
                        </button>
                        <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 pl-5">
                          {item.sku} · {item.batches.length} active lot{item.batches.length === 1 ? '' : 's'}
                        </p>
                      </td>
                      <td className="py-3 px-3 capitalize text-slate-600 dark:text-slate-400">
                        {item.item_type}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums">
                        {fromMilli(item.opening_milli)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                        +{fromMilli(item.receipts_milli)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                        -{fromMilli(item.issues_sales_milli)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums">
                        {fromMilli(item.adjustments_milli)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums font-bold">
                        <span>{formatQty(item.closing_milli, item.unit)}</span>
                        {item.low_stock && (
                          <span className="block text-[11px] font-sans font-semibold text-red-600 dark:text-red-400 inline-flex items-center gap-1 justify-end">
                            <AlertTriangle className="w-3 h-3" /> Low Stock
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums">
                        {formatRupees(item.stock_value_paisa)}
                      </td>
                      {canAdjust && (
                        <td className="py-3 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => setAdjustItem(item)}
                            className="min-h-[32px] px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 text-xs hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1"
                          >
                            <SlidersHorizontal className="w-3 h-3" />
                            <span>Adjust</span>
                          </button>
                        </td>
                      )}
                    </tr>
                    {isOpen && (
                      <tr className="bg-slate-50/70 dark:bg-slate-950/60">
                        <td colSpan={canAdjust ? 9 : 8} className="px-6 py-3">
                          <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-2">
                            Active FIFO / FEFO Lots for {item.name}
                          </p>
                          {item.batches.length === 0 ? (
                            <p className="text-xs text-slate-500">Zero remaining batch stock.</p>
                          ) : (
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                              {item.batches.map((b) => (
                                <div
                                  key={b.id}
                                  className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs flex justify-between"
                                >
                                  <div>
                                    <p className="font-mono font-semibold">{b.batch_code}</p>
                                    <p className="text-slate-500 dark:text-slate-400">
                                      {b.source_type} · Exp: {b.expiry_date || 'N/A'}
                                    </p>
                                  </div>
                                  <div className="text-right font-mono tabular-nums">
                                    <p className="font-semibold">
                                      {formatQty(b.remaining_qty_milli, item.unit)}
                                    </p>
                                    <p className="text-slate-500 dark:text-slate-400">
                                      @ {formatRupees(b.unit_cost_paisa)}
                                    </p>
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Traceable Stock Ledger */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-4 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h2 className="font-display text-sm font-semibold">
            Traceable Stock Movement Ledger ({ledger.length} entries)
          </h2>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs sm:text-sm border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-left text-xs text-slate-500 dark:text-slate-400">
                <th className="py-2.5 px-4 font-medium">Date</th>
                <th className="py-2.5 px-3 font-medium">Source Doc</th>
                <th className="py-2.5 px-3 font-medium">Item</th>
                <th className="py-2.5 px-3 font-medium">Batch</th>
                <th className="py-2.5 px-3 font-medium">Movement</th>
                <th className="py-2.5 px-3 font-medium text-right">Qty Change</th>
                <th className="py-2.5 px-4 font-medium text-right">Running Bal</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {ledger.map((row) => (
                <tr key={row.id}>
                  <td className="py-2.5 px-4 text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                    {formatDateShort(row.created_at)}
                  </td>
                  <td className="py-2.5 px-3 font-mono text-xs whitespace-nowrap">
                    {row.source_doc_number}
                  </td>
                  <td className="py-2.5 px-3 font-medium">{row.item_name}</td>
                  <td className="py-2.5 px-3 font-mono text-xs text-slate-500 dark:text-slate-400">
                    {row.batch_code || '—'}
                  </td>
                  <td className="py-2.5 px-3 text-xs">{row.movement_type}</td>
                  <td
                    className={`py-2.5 px-3 text-right font-mono tabular-nums font-semibold ${
                      row.qty_delta_milli >= 0
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-red-600 dark:text-red-400'
                    }`}
                  >
                    {row.qty_delta_milli >= 0 ? '+' : ''}
                    {formatQty(row.qty_delta_milli, row.unit)}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                    {formatQty(row.running_balance_milli, row.unit)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {adjustItem && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleAdjustStock}
            className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-semibold">
                Stock Adjustment · {adjustItem.name}
              </h3>
              <button
                type="button"
                onClick={() => setAdjustItem(null)}
                className="p-1 text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Current closing balance: {formatQty(adjustItem.closing_milli, adjustItem.unit)}. Enter positive or negative delta.
            </p>
            <div>
              <label className="block text-xs font-medium mb-1">
                Quantity Delta ({adjustItem.unit})
              </label>
              <input
                type="number"
                step="any"
                value={adjustDelta}
                onChange={(e) => setAdjustDelta(e.target.value)}
                placeholder="e.g. -2 or +5"
                required
                className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Audit Reason</label>
              <input
                type="text"
                value={adjustReason}
                onChange={(e) => setAdjustReason(e.target.value)}
                required
                className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setAdjustItem(null)}
                className="min-h-[40px] px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="min-h-[40px] px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold"
              >
                Post Adjustment
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
