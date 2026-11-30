import React, { useEffect, useState } from 'react';
import { apiFetch } from '../api';
import type { FactorySettings, ProductionRun } from '../types';
import { formatDateShort, formatRupees, fromMilli } from '../utils/format';

export const CostingAnalyticsView: React.FC = () => {
  const [runs, setRuns] = useState<ProductionRun[]>([]);
  const [factory, setFactory] = useState<FactorySettings | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      apiFetch<{ factory: FactorySettings }>('/api/masters'),
      apiFetch<{ runs: ProductionRun[] }>('/api/production-runs'),
    ])
      .then(([m, r]) => {
        setFactory(m.factory);
        setRuns(r.runs);
      })
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return <div className="h-64 rounded-xl bg-slate-200 dark:bg-slate-800 animate-pulse" />;
  }

  return (
    <div className="space-y-6">
      {/* Valuation & Overhead Rule Explanation */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 grid grid-cols-1 md:grid-cols-2 gap-6">
        <div>
          <p className="text-xs font-semibold text-amber-700 dark:text-amber-400">
            Inventory Valuation Method
          </p>
          <h2 className="font-display text-base font-semibold mt-1">
            {factory?.valuation_method || 'FIFO'} (First-In, First-Out)
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-1.5 leading-relaxed">
            Raw and packaging issues consume the oldest open purchase/opening lot first (e.g., 40 kg flour consumed from ₹42/kg opening lot before ₹45/kg purchase lot), preserving exact lot cost traceability for food batches.
          </p>
        </div>
        <div>
          <p className="text-xs font-semibold text-amber-700 dark:text-amber-400">
            Overhead Allocation Rule
          </p>
          <h2 className="font-display text-base font-semibold mt-1">
            Direct Run Assignment (Per Good Packet)
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-1.5 leading-relaxed">
            {factory?.overhead_rule ||
              'Labour and gas/power overheads logged per run are added to FIFO material cost and divided by actual good packets produced.'}
          </p>
        </div>
      </section>

      {/* Run Costing & Margin Table */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <h2 className="font-display text-base font-semibold">
            Cost per Packet & Selling Margin by Production Run
          </h2>
        </div>

        {runs.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
            No production runs recorded yet. Log a production run to compute FIFO material cost, overhead per packet, and margin.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs sm:text-sm border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-left text-xs text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 px-4 font-medium">Run / Date</th>
                  <th className="py-2.5 px-3 font-medium">Product</th>
                  <th className="py-2.5 px-3 font-medium text-right">Good Pkts</th>
                  <th className="py-2.5 px-3 font-medium text-right">FIFO Materials</th>
                  <th className="py-2.5 px-3 font-medium text-right">Labour + Gas/Power</th>
                  <th className="py-2.5 px-3 font-medium text-right">Total Cost</th>
                  <th className="py-2.5 px-3 font-medium text-right">Cost / Pkt</th>
                  <th className="py-2.5 px-3 font-medium text-right">Sell Price</th>
                  <th className="py-2.5 px-4 font-medium text-right">Gross Margin</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {runs.map((r) => {
                  const marginPaisa = r.selling_price_paisa - r.cost_per_packet_paisa;
                  const marginPct =
                    r.selling_price_paisa > 0 ? (marginPaisa / r.selling_price_paisa) * 100 : 0;
                  return (
                    <tr key={r.id}>
                      <td className="py-3 px-4">
                        <span className="font-mono font-semibold">{r.run_number}</span>
                        <span className="block text-xs text-slate-500 dark:text-slate-400">
                          {formatDateShort(r.run_date)}
                        </span>
                      </td>
                      <td className="py-3 px-3 font-medium">{r.product_name}</td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums">
                        {fromMilli(r.actual_output_milli)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums">
                        {formatRupees(r.material_cost_paisa)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums">
                        {formatRupees(r.labour_cost_paisa + r.overhead_cost_paisa)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold">
                        {formatRupees(r.total_cost_paisa)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums font-bold text-amber-700 dark:text-amber-400">
                        {formatRupees(r.cost_per_packet_paisa)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums">
                        {formatRupees(r.selling_price_paisa)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-emerald-700 dark:text-emerald-400">
                        {formatRupees(marginPaisa)} ({marginPct.toFixed(1)}%)
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Detailed Material Cost Breakdown */}
      {runs.length > 0 && (
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
          <h3 className="font-display text-sm font-semibold">
            Latest Run Material FIFO Cost Breakdown ({runs[0].run_number})
          </h3>
          <div className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
            {runs[0].consumptions.map((c) => (
              <div key={c.id} className="py-2 flex items-center justify-between gap-4">
                <span>
                  {c.material_name}{' '}
                  <span className="font-mono text-xs text-slate-500">
                    ({fromMilli(c.total_consumed_milli)} {c.canonical_unit})
                  </span>
                </span>
                <span className="font-mono tabular-nums font-medium">
                  {formatRupees(c.fifo_cost_paisa)}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
