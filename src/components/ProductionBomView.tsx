import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Edit3,
  Languages,
  PackagePlus,
  Play,
  Plus,
  X,
} from 'lucide-react';
import { apiFetch } from '../api';
import type {
  BomMaster,
  ItemMaster,
  ProductionRun,
  Supplier,
} from '../types';
import {
  formatDateShort,
  formatPct,
  formatQty,
  formatRupees,
  fromMilli,
} from '../utils/format';
import { FLOOR_COPY, type FloorLang } from '../utils/i18n';
import type { NavTabId } from './Layout';

export const ProductionBomView: React.FC<{ onNavigate?: (tab: NavTabId) => void }> = ({
  onNavigate,
}) => {
  const [lang, setLang] = useState<FloorLang>('en');
  const t = FLOOR_COPY[lang];

  const [boms, setBoms] = useState<BomMaster[]>([]);
  const [items, setItems] = useState<ItemMaster[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [runs, setRuns] = useState<ProductionRun[]>([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);
  const [subTab, setSubTab] = useState<'run' | 'purchase' | 'boms'>('run');

  // Production Run form state
  const [selectedBomId, setSelectedBomId] = useState<number>(0);
  const [batchMultiplier, setBatchMultiplier] = useState<number>(1);
  const [actualOutputPackets, setActualOutputPackets] = useState<number>(200);
  const [issuedQty, setIssuedQty] = useState<Record<number, string>>({});
  const [issuedUnit, setIssuedUnit] = useState<Record<number, string>>({});
  const [wastageQty, setWastageQty] = useState<Record<number, string>>({});
  const [labourRupees, setLabourRupees] = useState<string>('0');
  const [overheadRupees, setOverheadRupees] = useState<string>('0');
  const [runNotes, setRunNotes] = useState<string>('');
  const [savingRun, setSavingRun] = useState(false);

  // Edit overhead modal for existing run (Benchmark Step 8)
  const [editingRun, setEditingRun] = useState<ProductionRun | null>(null);
  const [editLabour, setEditLabour] = useState('1200');
  const [editOverhead, setEditOverhead] = useState('600');

  // Purchase form state
  const [supplierId, setSupplierId] = useState<number>(0);
  const [purchaseItemId, setPurchaseItemId] = useState<number>(0);
  const [purchaseQty, setPurchaseQty] = useState<string>('60');
  const [purchaseUnit, setPurchaseUnit] = useState<string>('kg');
  const [purchaseRate, setPurchaseRate] = useState<string>('45');
  const [purchaseRef, setPurchaseRef] = useState<string>('MILL-INV-2026');
  const [purchaseExpiry, setPurchaseExpiry] = useState<string>('2027-06-30');
  const [savingPurchase, setSavingPurchase] = useState(false);

  // Clone Pack Size modal (e.g. 500 g sharing same BOM)
  const [cloneSourceBom, setCloneSourceBom] = useState<BomMaster | null>(null);
  const [newPackName, setNewPackName] = useState('Murukku 500 g');
  const [newPackSku, setNewPackSku] = useState('FG-MURUKKU-500');
  const [newPackWeight, setNewPackWeight] = useState('500');
  const [newPackPrice, setNewPackPrice] = useState('115');

  const syncBomDefaults = (bom: BomMaster, mult: number) => {
    const q: Record<number, string> = {};
    const u: Record<number, string> = {};
    const w: Record<number, string> = {};
    for (const line of bom.lines) {
      q[line.material_item_id] = String(Number((fromMilli(line.qty_per_batch_milli) * mult).toFixed(3)));
      u[line.material_item_id] = line.canonical_unit;
      w[line.material_item_id] = '0';
    }
    setIssuedQty(q);
    setIssuedUnit(u);
    setWastageQty(w);
    setActualOutputPackets(Math.round(bom.expected_yield_packets * mult));
  };

  const loadData = async () => {
    try {
      const [mastersRes, runsRes] = await Promise.all([
        apiFetch<{ boms: BomMaster[]; items: ItemMaster[]; suppliers: Supplier[] }>('/api/masters'),
        apiFetch<{ runs: ProductionRun[] }>('/api/production-runs'),
      ]);
      setBoms(mastersRes.boms);
      setItems(mastersRes.items);
      setSuppliers(mastersRes.suppliers);
      setRuns(runsRes.runs);

      if (mastersRes.boms.length > 0 && selectedBomId === 0) {
        const firstBom = mastersRes.boms[0];
        setSelectedBomId(firstBom.id);
        syncBomDefaults(firstBom, 1);
      }
      if (mastersRes.suppliers.length > 0 && supplierId === 0) {
        setSupplierId(mastersRes.suppliers[0].id);
      }
      const rawAndPkg = mastersRes.items.filter((i) => i.item_type !== 'finished');
      if (rawAndPkg.length > 0 && purchaseItemId === 0) {
        setPurchaseItemId(rawAndPkg[0].id);
        setPurchaseUnit(rawAndPkg[0].unit);
      }
    } catch (err) {
      setFeedback({
        type: 'err',
        msg: err instanceof Error ? err.message : 'Failed to load production data',
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const activeBom = boms.find((b) => b.id === selectedBomId);

  const handleBomChange = (bomId: number) => {
    setSelectedBomId(bomId);
    const bom = boms.find((b) => b.id === bomId);
    if (bom) syncBomDefaults(bom, batchMultiplier);
  };

  const handleMultiplierChange = (mult: number) => {
    const safeMult = Math.max(0.1, mult);
    setBatchMultiplier(safeMult);
    if (activeBom) syncBomDefaults(activeBom, safeMult);
  };

  const toCanonicalPreview = (val: number, fromU: string, targetU: string): number => {
    if (targetU === 'kg' && fromU === 'g') return val / 1000;
    if (targetU === 'litre' && fromU === 'ml') return val / 1000;
    return val;
  };

  const handleSaveProductionRun = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeBom) return;
    setSavingRun(true);
    setFeedback(null);
    try {
      const consumptions = activeBom.lines.map((line) => ({
        itemId: line.material_item_id,
        actualIssued: Number(issuedQty[line.material_item_id] || 0),
        unit: issuedUnit[line.material_item_id] || line.canonical_unit,
        wastage: Number(wastageQty[line.material_item_id] || 0),
      }));

      const res = await apiFetch<{
        runNumber: string;
        yieldVariancePct: number;
        costPerPacketPaisa: number;
      }>('/api/production-runs', {
        method: 'POST',
        body: JSON.stringify({
          bomId: activeBom.id,
          batchMultiplier,
          actualOutputPackets,
          labourCostRupees: Number(labourRupees || 0),
          overheadCostRupees: Number(overheadRupees || 0),
          notes: runNotes,
          consumptions,
        }),
      });

      setFeedback({
        type: 'ok',
        msg: `Saved ${res.runNumber}. Yield variance: ${formatPct(
          res.yieldVariancePct
        )}. Cost per packet: ${formatRupees(res.costPerPacketPaisa)}. Raw & finished stock updated automatically.`,
      });
      await loadData();
    } catch (err) {
      setFeedback({
        type: 'err',
        msg: err instanceof Error ? err.message : 'Failed to save production run',
      });
    } finally {
      setSavingRun(false);
    }
  };

  const handleUpdateOverheads = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRun) return;
    setFeedback(null);
    try {
      const res = await apiFetch<{ runNumber: string; costPerPacketPaisa: number }>(
        `/api/production-runs/${editingRun.id}`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            labourCostRupees: Number(editLabour || 0),
            overheadCostRupees: Number(editOverhead || 0),
          }),
        }
      );
      setEditingRun(null);
      setFeedback({
        type: 'ok',
        msg: `Updated overheads on ${res.runNumber}. Recalculated cost per packet: ${formatRupees(
          res.costPerPacketPaisa
        )}.`,
      });
      await loadData();
    } catch (err) {
      setFeedback({
        type: 'err',
        msg: err instanceof Error ? err.message : 'Failed to update overheads',
      });
    }
  };

  const handleRecordPurchase = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPurchase(true);
    setFeedback(null);
    try {
      const res = await apiFetch<{ purchaseNumber: string }>('/api/purchases', {
        method: 'POST',
        body: JSON.stringify({
          supplierId,
          invoiceRef: purchaseRef,
          lines: [
            {
              itemId: purchaseItemId,
              quantity: Number(purchaseQty),
              unit: purchaseUnit,
              rateRupees: Number(purchaseRate),
              expiryDate: purchaseExpiry || null,
            },
          ],
        }),
      });
      setFeedback({
        type: 'ok',
        msg: `Purchase ${res.purchaseNumber} recorded. New FIFO stock batch created and ledger updated.`,
      });
      await loadData();
    } catch (err) {
      setFeedback({
        type: 'err',
        msg: err instanceof Error ? err.message : 'Purchase failed',
      });
    } finally {
      setSavingPurchase(false);
    }
  };

  const handleClonePackSize = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cloneSourceBom) return;
    setFeedback(null);
    try {
      const res = await apiFetch<{ expectedYield: number }>('/api/boms/add-pack-size', {
        method: 'POST',
        body: JSON.stringify({
          sourceBomId: cloneSourceBom.id,
          newProductName: newPackName,
          newSku: newPackSku,
          packWeightGrams: Number(newPackWeight),
          sellingPriceRupees: Number(newPackPrice),
        }),
      });
      setCloneSourceBom(null);
      setFeedback({
        type: 'ok',
        msg: `Created ${newPackName} sharing base BOM (expected yield ${res.expectedYield} packets/batch).`,
      });
      await loadData();
    } catch (err) {
      setFeedback({
        type: 'err',
        msg: err instanceof Error ? err.message : 'Failed to clone pack size',
      });
    }
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-12 rounded-xl bg-slate-200 dark:bg-slate-800 animate-pulse" />
        <div className="h-80 rounded-xl bg-slate-200 dark:bg-slate-800 animate-pulse" />
      </div>
    );
  }

  const rawAndPackagingItems = items.filter((i) => i.item_type !== 'finished');

  return (
    <div className="space-y-6">
      {/* Header Controls with Tamil Floor Switch */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-800 rounded-lg overflow-x-auto">
          <button
            type="button"
            onClick={() => setSubTab('run')}
            className={`min-h-[38px] px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
              subTab === 'run'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            {t.logProductionRun}
          </button>
          <button
            type="button"
            onClick={() => setSubTab('purchase')}
            className={`min-h-[38px] px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
              subTab === 'purchase'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            {t.recordPurchase}
          </button>
          <button
            type="button"
            onClick={() => setSubTab('boms')}
            className={`min-h-[38px] px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
              subTab === 'boms'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            {t.bomRecipes} ({boms.length})
          </button>
        </div>

        <button
          type="button"
          onClick={() => setLang((l) => (l === 'en' ? 'ta' : 'en'))}
          className="min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
        >
          <Languages className="w-4 h-4 text-amber-600" />
          <span>{lang === 'en' ? 'தமிழ் (Tamil Floor UI)' : 'Switch to English'}</span>
        </button>
      </div>

      {feedback && (
        <div
          className={`p-3.5 rounded-xl border text-sm flex items-center gap-2 ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900 text-emerald-800 dark:text-emerald-200'
              : 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-900 text-red-800 dark:text-red-200'
          }`}
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{feedback.msg}</span>
        </div>
      )}

      {subTab === 'run' && !activeBom && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center space-y-2">
          <p className="text-sm font-semibold">No BOM Recipes Configured Yet</p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Add your raw materials, packaging, finished products, and BOM recipes in Masters first (or load Section 5 sample master data there).
          </p>
        </div>
      )}

      {subTab === 'run' && activeBom && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
          <form
            onSubmit={handleSaveProductionRun}
            className="xl:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-6 space-y-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
              <h2 className="font-display text-base font-semibold">{t.logProductionRun}</h2>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Tolerance: ±3.0%
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  {t.selectProduct}
                </label>
                <select
                  value={selectedBomId}
                  onChange={(e) => handleBomChange(Number(e.target.value))}
                  className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-medium"
                >
                  {boms.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name} (1 batch = {b.expected_yield_packets} pkts)
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  {t.batches}
                </label>
                <input
                  type="number"
                  step="0.5"
                  min="0.5"
                  value={batchMultiplier}
                  onChange={(e) => handleMultiplierChange(Number(e.target.value) || 1)}
                  className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-sm"
                />
              </div>
            </div>

            {/* BOM Consumption Table */}
            <div className="overflow-x-auto">
              <table className="w-full text-xs sm:text-sm border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-left text-xs text-slate-500 dark:text-slate-400">
                    <th className="py-2 pr-2 font-medium">Material</th>
                    <th className="py-2 px-2 font-medium text-right">{t.planned}</th>
                    <th className="py-2 px-2 font-medium text-right">Used / Issued</th>
                    <th className="py-2 px-2 font-medium text-right">{t.damaged}</th>
                    <th className="py-2 pl-2 font-medium text-right">Variance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {activeBom.lines.map((line) => {
                    const planned = Number((fromMilli(line.qty_per_batch_milli) * batchMultiplier).toFixed(3));
                    const u = issuedUnit[line.material_item_id] || line.canonical_unit;
                    const issued = toCanonicalPreview(
                      Number(issuedQty[line.material_item_id] || 0),
                      u,
                      line.canonical_unit
                    );
                    const waste = toCanonicalPreview(
                      Number(wastageQty[line.material_item_id] || 0),
                      u,
                      line.canonical_unit
                    );
                    const total = issued + waste;
                    const varPct = planned > 0 ? ((total - planned) / planned) * 100 : 0;
                    const flagged = Math.abs(varPct) > 3.0;
                    const stockItem = items.find((i) => i.id === line.material_item_id);

                    return (
                      <tr key={line.id}>
                        <td className="py-2.5 pr-2">
                          <p className="font-medium">{line.material_name}</p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                            Avail: {stockItem ? formatQty(stockItem.current_stock_milli, stockItem.unit) : '—'}
                          </p>
                        </td>
                        <td className="py-2.5 px-2 text-right font-mono tabular-nums">
                          {planned} {line.canonical_unit}
                        </td>
                        <td className="py-2.5 px-2 text-right">
                          <div className="inline-flex items-center gap-1 justify-end">
                            <input
                              type="number"
                              step="any"
                              min="0"
                              value={issuedQty[line.material_item_id] ?? ''}
                              onChange={(e) =>
                                setIssuedQty((prev) => ({
                                  ...prev,
                                  [line.material_item_id]: e.target.value,
                                }))
                              }
                              className="w-20 px-2 py-1.5 text-right font-mono rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                            />
                            {line.canonical_unit === 'kg' || line.canonical_unit === 'litre' ? (
                              <select
                                value={u}
                                onChange={(e) =>
                                  setIssuedUnit((prev) => ({
                                    ...prev,
                                    [line.material_item_id]: e.target.value,
                                  }))
                                }
                                className="px-1.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                              >
                                {line.canonical_unit === 'kg' ? (
                                  <>
                                    <option value="kg">kg</option>
                                    <option value="g">g</option>
                                  </>
                                ) : (
                                  <>
                                    <option value="litre">L</option>
                                    <option value="ml">ml</option>
                                  </>
                                )}
                              </select>
                            ) : (
                              <span className="text-xs text-slate-500 w-8 text-left">{line.canonical_unit}</span>
                            )}
                          </div>
                        </td>
                        <td className="py-2.5 px-2 text-right">
                          <input
                            type="number"
                            step="any"
                            min="0"
                            value={wastageQty[line.material_item_id] ?? '0'}
                            onChange={(e) =>
                              setWastageQty((prev) => ({
                                ...prev,
                                [line.material_item_id]: e.target.value,
                              }))
                            }
                            className="w-16 px-2 py-1.5 text-right font-mono rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                          />
                        </td>
                        <td className="py-2.5 pl-2 text-right font-mono tabular-nums">
                          <span
                            className={
                              flagged
                                ? 'text-red-600 dark:text-red-400 font-semibold'
                                : 'text-slate-600 dark:text-slate-400'
                            }
                          >
                            {formatPct(varPct)}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Output & Overheads */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-3 border-t border-slate-200 dark:border-slate-800">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  {t.actualOutput} (Exp: {Math.round(activeBom.expected_yield_packets * batchMultiplier)})
                </label>
                <input
                  type="number"
                  min="0"
                  value={actualOutputPackets}
                  onChange={(e) => setActualOutputPackets(Number(e.target.value) || 0)}
                  required
                  className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-sm font-semibold"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  {t.labourCost}
                </label>
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={labourRupees}
                  onChange={(e) => setLabourRupees(e.target.value)}
                  className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  {t.gasPowerCost}
                </label>
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={overheadRupees}
                  onChange={(e) => setOverheadRupees(e.target.value)}
                  className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-sm"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <input
                type="text"
                value={runNotes}
                onChange={(e) => setRunNotes(e.target.value)}
                placeholder="Shift notes / Batch remarks (optional)"
                className="flex-1 min-w-[200px] min-h-[42px] px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
              />
              <button
                type="submit"
                disabled={savingRun}
                className="min-h-[44px] px-5 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-sm font-semibold flex items-center gap-2 transition-colors disabled:opacity-50"
              >
                <Play className="w-4 h-4" />
                <span>{savingRun ? 'Saving...' : t.saveRun}</span>
              </button>
            </div>
          </form>

          {/* Production Run History */}
          <div className="xl:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-4">
            <h2 className="font-display text-base font-semibold pb-3 border-b border-slate-200 dark:border-slate-800">
              {t.recentRuns}
            </h2>
            {runs.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400 py-6 text-center">
                No production runs logged yet. Save a run to see planned-vs-actual variance and FIFO cost per packet.
              </p>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {runs.map((run) => (
                  <div key={run.id} className="py-4 first:pt-1 last:pb-1 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold">
                          <span className="font-mono">{run.run_number}</span> · {run.product_name}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          {formatDateShort(run.run_date)} · Yield: {fromMilli(run.actual_output_milli)} /{' '}
                          {fromMilli(run.expected_output_milli)} pkts (
                          <span
                            className={
                              run.yield_flagged
                                ? 'text-red-600 dark:text-red-400 font-semibold'
                                : 'text-emerald-700 dark:text-emerald-400'
                            }
                          >
                            {formatPct(run.yield_variance_pct)}
                          </span>
                          )
                        </p>
                      </div>
                      <div className="text-right font-mono tabular-nums">
                        <p className="text-sm font-bold text-amber-700 dark:text-amber-400">
                          {formatRupees(run.cost_per_packet_paisa)}/pkt
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingRun(run);
                            setEditLabour(String(run.labour_cost_paisa / 100));
                            setEditOverhead(String(run.overhead_cost_paisa / 100));
                          }}
                          className="text-[11px] font-sans text-slate-600 dark:text-slate-300 hover:text-amber-700 inline-flex items-center gap-1 mt-0.5"
                        >
                          <Edit3 className="w-3 h-3" />
                          Edit Overheads
                        </button>
                      </div>
                    </div>

                    <div className="space-y-1 text-xs">
                      {run.consumptions.map((c) => (
                        <div key={c.id} className="flex justify-between gap-2">
                          <span className="text-slate-600 dark:text-slate-400 truncate">
                            {c.material_name}
                            {c.wastage_milli > 0 ? ` (+${fromMilli(c.wastage_milli)} dmg)` : ''}
                          </span>
                          <span className="font-mono tabular-nums shrink-0">
                            {fromMilli(c.total_consumed_milli)} / {fromMilli(c.planned_qty_milli)} {c.canonical_unit}{' '}
                            <span
                              className={
                                c.variance_flagged
                                  ? 'text-red-600 dark:text-red-400 font-semibold'
                                  : 'text-slate-500'
                              }
                            >
                              ({formatPct(c.variance_pct)})
                            </span>
                          </span>
                        </div>
                      ))}
                    </div>

                    <div className="flex items-center justify-between text-xs pt-1.5 border-t border-slate-100 dark:border-slate-800 font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      <span>Mat: {formatRupees(run.material_cost_paisa)}</span>
                      <span>
                        L+O: {formatRupees(run.labour_cost_paisa + run.overhead_cost_paisa)}
                      </span>
                      <span className="font-semibold text-slate-900 dark:text-slate-100">
                        Total: {formatRupees(run.total_cost_paisa)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {subTab === 'purchase' && (
        suppliers.length === 0 || rawAndPackagingItems.length === 0 ? (
          <div className="max-w-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 text-sm text-slate-600 dark:text-slate-300 space-y-3">
            <p className="font-semibold text-slate-900 dark:text-slate-100">
              Add suppliers &amp; raw/packaging items first
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {suppliers.length === 0 && 'No suppliers added yet. '}
              {rawAndPackagingItems.length === 0 && 'No raw or packaging items added yet. '}
              Open Masters &amp; Setup → Suppliers &amp; Customers to add suppliers and items before recording purchases.
            </p>
            {onNavigate && (
              <button
                type="button"
                onClick={() => onNavigate('masters')}
                className="min-h-[38px] px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold"
              >
                Go to Masters &amp; Setup (Add Suppliers / Items)
              </button>
            )}
          </div>
        ) : (
        <form
          onSubmit={handleRecordPurchase}
          className="max-w-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 space-y-4"
        >
          <h2 className="font-display text-base font-semibold pb-3 border-b border-slate-200 dark:border-slate-800">
            {t.recordPurchase}
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium mb-1">Supplier</label>
              <select
                value={supplierId}
                onChange={(e) => setSupplierId(Number(e.target.value))}
                className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
              >
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.gstin})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Supplier Bill / Invoice Ref</label>
              <input
                type="text"
                value={purchaseRef}
                onChange={(e) => setPurchaseRef(e.target.value)}
                className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium mb-1">Raw / Packaging Item</label>
              <select
                value={purchaseItemId}
                onChange={(e) => {
                  const id = Number(e.target.value);
                  setPurchaseItemId(id);
                  const it = rawAndPackagingItems.find((x) => x.id === id);
                  if (it) setPurchaseUnit(it.unit);
                }}
                className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
              >
                {rawAndPackagingItems.map((it) => (
                  <option key={it.id} value={it.id}>
                    {it.name} ({it.unit})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">Quantity & Unit</label>
              <div className="flex gap-1.5">
                <input
                  type="number"
                  step="any"
                  min="0.01"
                  value={purchaseQty}
                  onChange={(e) => setPurchaseQty(e.target.value)}
                  required
                  className="w-full min-h-[42px] px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-sm"
                />
                <select
                  value={purchaseUnit}
                  onChange={(e) => setPurchaseUnit(e.target.value)}
                  className="min-h-[42px] px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                >
                  <option value="kg">kg</option>
                  <option value="g">g</option>
                  <option value="litre">L</option>
                  <option value="ml">ml</option>
                  <option value="piece">piece</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">Rate (₹ / unit)</label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={purchaseRate}
                onChange={(e) => setPurchaseRate(e.target.value)}
                required
                className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium mb-1">Batch Expiry Date (Food safety)</label>
              <input
                type="date"
                value={purchaseExpiry}
                onChange={(e) => setPurchaseExpiry(e.target.value)}
                className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-sm"
              />
            </div>
            <div className="flex items-end justify-end">
              <button
                type="submit"
                disabled={savingPurchase}
                className="w-full sm:w-auto min-h-[44px] px-5 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-sm font-semibold flex items-center justify-center gap-2"
              >
                <PackagePlus className="w-4 h-4" />
                <span>{savingPurchase ? 'Recording...' : 'Record Purchase & Add Batch'}</span>
              </button>
            </div>
          </div>
        </form>
        )
      )}

      {subTab === 'boms' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {boms.length === 0 && (
            <div className="lg:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center text-sm text-slate-500">
              No BOM recipes yet. Create a BOM recipe in Masters.
            </div>
          )}
          {boms.map((bom) => (
            <div
              key={bom.id}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4"
            >
              <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
                <div>
                  <h3 className="font-display text-base font-semibold">{bom.name}</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Expected Yield: <span className="font-mono font-semibold">{bom.expected_yield_packets} packets</span> / batch
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setCloneSourceBom(bom)}
                  className="min-h-[36px] px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{t.addPackSize}</span>
                </button>
              </div>

              <div className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                {bom.lines.map((l) => (
                  <div key={l.id} className="py-2 flex items-center justify-between gap-2">
                    <span>
                      {l.material_name}{' '}
                      <span className="text-xs text-slate-400 capitalize">({l.line_type})</span>
                    </span>
                    <span className="font-mono tabular-nums font-medium">
                      {formatQty(l.qty_per_batch_milli, l.canonical_unit)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Edit Overheads Modal (Step 8) */}
      {editingRun && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleUpdateOverheads}
            className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-semibold">
                Update Overheads · {editingRun.run_number}
              </h3>
              <button
                type="button"
                onClick={() => setEditingRun(null)}
                className="p-1 text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Material cost (FIFO): {formatRupees(editingRun.material_cost_paisa)} · Good output:{' '}
              {fromMilli(editingRun.actual_output_milli)} packets
            </p>
            <div>
              <label className="block text-xs font-medium mb-1">Labour Cost (₹)</label>
              <input
                type="number"
                min="0"
                step="1"
                value={editLabour}
                onChange={(e) => setEditLabour(e.target.value)}
                required
                className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Gas & Power Cost (₹)</label>
              <input
                type="number"
                min="0"
                step="1"
                value={editOverhead}
                onChange={(e) => setEditOverhead(e.target.value)}
                required
                className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-sm"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingRun(null)}
                className="min-h-[40px] px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="min-h-[40px] px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold"
              >
                Recalculate Cost / Packet
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Add Second Pack Size Modal */}
      {cloneSourceBom && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleClonePackSize}
            className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-semibold">Add Pack Size Sharing BOM</h3>
              <button
                type="button"
                onClick={() => setCloneSourceBom(null)}
                className="p-1 text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Scales expected yield and packaging from <span className="font-semibold">{cloneSourceBom.name}</span> while reusing the exact raw material recipe.
            </p>
            <div>
              <label className="block text-xs font-medium mb-1">New Product Name</label>
              <input
                type="text"
                value={newPackName}
                onChange={(e) => setNewPackName(e.target.value)}
                required
                className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
              />
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">SKU</label>
                <input
                  type="text"
                  value={newPackSku}
                  onChange={(e) => setNewPackSku(e.target.value)}
                  required
                  className="w-full min-h-[42px] px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Weight (g)</label>
                <input
                  type="number"
                  min="50"
                  value={newPackWeight}
                  onChange={(e) => setNewPackWeight(e.target.value)}
                  required
                  className="w-full min-h-[42px] px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Price (₹)</label>
                <input
                  type="number"
                  min="1"
                  value={newPackPrice}
                  onChange={(e) => setNewPackPrice(e.target.value)}
                  required
                  className="w-full min-h-[42px] px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-sm"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCloneSourceBom(null)}
                className="min-h-[40px] px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="min-h-[40px] px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold"
              >
                Create Pack Size
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
