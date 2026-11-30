import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Circle,
  Play,
  Plus,
  RotateCcw,
  Trash2,
  UserPlus,
} from 'lucide-react';
import { apiFetch } from '../api';
import type {
  AuthUser,
  BomMaster,
  Customer,
  FactorySettings,
  ItemMaster,
  Supplier,
  UserRole,
} from '../types';
import { formatQty, formatRupees } from '../utils/format';

interface BenchmarkCheck {
  label: string;
  expected: string;
  actual: string;
  passed: boolean;
}

interface StaffUser {
  id: number;
  username: string;
  full_name: string;
  role: UserRole;
  created_at: string;
}

export const MastersView: React.FC<{ user: AuthUser }> = ({ user }) => {
  const [subTab, setSubTab] = useState<'items' | 'boms' | 'parties' | 'team' | 'benchmark'>('items');
  const [factory, setFactory] = useState<FactorySettings | null>(null);
  const [items, setItems] = useState<ItemMaster[]>([]);
  const [boms, setBoms] = useState<BomMaster[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [staffUsers, setStaffUsers] = useState<StaffUser[]>([]);
  const [checks, setChecks] = useState<BenchmarkCheck[]>([]);

  const [loading, setLoading] = useState(true);
  const [resetting, setResetting] = useState(false);
  const [runningDemo, setRunningDemo] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);

  // Add Item Form
  const [itemSku, setItemSku] = useState('');
  const [itemName, setItemName] = useState('');
  const [itemType, setItemType] = useState<'raw' | 'packaging' | 'finished'>('raw');
  const [itemUnit, setItemUnit] = useState<'kg' | 'litre' | 'piece' | 'packet'>('kg');
  const [itemHsn, setItemHsn] = useState('21069099');
  const [itemGst, setItemGst] = useState('5');
  const [itemSellPrice, setItemSellPrice] = useState('50');
  const [itemReorder, setItemReorder] = useState('10');
  const [itemOpenQty, setItemOpenQty] = useState('0');
  const [itemOpenRate, setItemOpenRate] = useState('0');

  // Create BOM Form
  const [bomProductId, setBomProductId] = useState<number>(0);
  const [bomName, setBomName] = useState('');
  const [bomYield, setBomYield] = useState('200');
  const [bomDraftLines, setBomDraftLines] = useState<Array<{ materialItemId: number; qtyPerBatch: string }>>([]);

  // Add Customer Form
  const [custName, setCustName] = useState('');
  const [custType, setCustType] = useState<'retailer' | 'distributor'>('retailer');
  const [custGstin, setCustGstin] = useState('');
  const [custStateCode, setCustStateCode] = useState('33');
  const [custStateName, setCustStateName] = useState('Tamil Nadu');
  const [custCity, setCustCity] = useState('');
  const [custPhone, setCustPhone] = useState('');

  // Add Supplier Form
  const [supCode, setSupCode] = useState('');
  const [supName, setSupName] = useState('');
  const [supMaterials, setSupMaterials] = useState('');
  const [supGstin, setSupGstin] = useState('');
  const [supStateCode, setSupStateCode] = useState('33');
  const [supStateName, setSupStateName] = useState('Tamil Nadu');
  const [supPhone, setSupPhone] = useState('');
  const [supAddress, setSupAddress] = useState('');

  // Add Staff User Form
  const [staffFullName, setStaffFullName] = useState('');
  const [staffUsername, setStaffUsername] = useState('');
  const [staffPassword, setStaffPassword] = useState('');
  const [staffRole, setStaffRole] = useState<UserRole>('salesman');

  // Factory Settings Form
  const [facName, setFacName] = useState('');
  const [facGstin, setFacGstin] = useState('');
  const [facStateCode, setFacStateCode] = useState('33');
  const [facStateName, setFacStateName] = useState('Tamil Nadu');
  const [facAddress, setFacAddress] = useState('');

  const loadData = async () => {
    try {
      const [mRes, bRes] = await Promise.all([
        apiFetch<{
          factory: FactorySettings;
          items: ItemMaster[];
          boms: BomMaster[];
          customers: Customer[];
          suppliers: Supplier[];
        }>('/api/masters'),
        apiFetch<{ checks: BenchmarkCheck[] }>('/api/system/benchmark-check'),
      ]);

      setFactory(mRes.factory);
      setFacName(mRes.factory.name);
      setFacGstin(mRes.factory.gstin);
      setFacStateCode(mRes.factory.state_code);
      setFacStateName(mRes.factory.state_name);
      setFacAddress(mRes.factory.address);

      setItems(mRes.items);
      setBoms(mRes.boms);
      setCustomers(mRes.customers);
      setSuppliers(mRes.suppliers);
      setChecks(bRes.checks);

      const fg = mRes.items.filter((i) => i.item_type === 'finished');
      if (fg.length > 0 && bomProductId === 0) {
        setBomProductId(fg[0].id);
      }
      const mats = mRes.items.filter((i) => i.item_type !== 'finished');
      if (mats.length > 0 && bomDraftLines.length === 0) {
        setBomDraftLines([{ materialItemId: mats[0].id, qtyPerBatch: '10' }]);
      }

      try {
        const uRes = await apiFetch<{ users: StaffUser[] }>('/api/users');
        setStaffUsers(uRes.users);
      } catch {
        // Production supervisor won't have /api/users access
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleAddItem = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      await apiFetch('/api/items', {
        method: 'POST',
        body: JSON.stringify({
          sku: itemSku,
          name: itemName,
          item_type: itemType,
          unit: itemUnit,
          hsn_code: itemHsn,
          gst_rate_pct: Number(itemGst || 0),
          selling_price_rupees: itemType === 'finished' ? Number(itemSellPrice || 0) : 0,
          reorder_level: Number(itemReorder || 0),
          opening_stock: Number(itemOpenQty || 0),
          opening_rate_rupees: Number(itemOpenRate || 0),
        }),
      });
      setItemSku('');
      setItemName('');
      setItemOpenQty('0');
      setItemOpenRate('0');
      setFeedback({ type: 'ok', msg: `Added item "${itemName}" to inventory master.` });
      await loadData();
    } catch (err) {
      setFeedback({ type: 'err', msg: err instanceof Error ? err.message : 'Failed to add item' });
    }
  };

  const handleCreateBom = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      await apiFetch('/api/boms', {
        method: 'POST',
        body: JSON.stringify({
          productItemId: bomProductId,
          name: bomName,
          expectedYieldPackets: Number(bomYield),
          lines: bomDraftLines.map((l) => ({
            materialItemId: l.materialItemId,
            qtyPerBatch: Number(l.qtyPerBatch),
          })),
        }),
      });
      setBomName('');
      setFeedback({ type: 'ok', msg: `Created BOM recipe "${bomName}".` });
      await loadData();
    } catch (err) {
      setFeedback({ type: 'err', msg: err instanceof Error ? err.message : 'Failed to create BOM' });
    }
  };

  const handleAddCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      await apiFetch('/api/customers', {
        method: 'POST',
        body: JSON.stringify({
          name: custName,
          customer_type: custType,
          gstin: custGstin,
          state_code: custStateCode,
          state_name: custStateName,
          city: custCity,
          phone: custPhone,
        }),
      });
      setCustName('');
      setCustGstin('');
      setCustCity('');
      setCustPhone('');
      setFeedback({ type: 'ok', msg: `Added customer "${custName}".` });
      await loadData();
    } catch (err) {
      setFeedback({ type: 'err', msg: err instanceof Error ? err.message : 'Failed to add customer' });
    }
  };

  const handleAddSupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      await apiFetch('/api/suppliers', {
        method: 'POST',
        body: JSON.stringify({
          supplier_code: supCode,
          name: supName,
          materials_supplied: supMaterials,
          gstin: supGstin,
          state_code: supStateCode,
          state_name: supStateName,
          phone: supPhone,
          address: supAddress,
        }),
      });
      setSupCode('');
      setSupName('');
      setSupMaterials('');
      setSupGstin('');
      setSupPhone('');
      setSupAddress('');
      setFeedback({ type: 'ok', msg: `Added supplier "${supName}".` });
      await loadData();
    } catch (err) {
      setFeedback({ type: 'err', msg: err instanceof Error ? err.message : 'Failed to add supplier' });
    }
  };

  const handleAddStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      await apiFetch('/api/users', {
        method: 'POST',
        body: JSON.stringify({
          fullName: staffFullName,
          username: staffUsername,
          password: staffPassword,
          role: staffRole,
        }),
      });
      setStaffFullName('');
      setStaffUsername('');
      setStaffPassword('');
      setFeedback({ type: 'ok', msg: `Created ${staffRole} login "${staffUsername}".` });
      await loadData();
    } catch (err) {
      setFeedback({ type: 'err', msg: err instanceof Error ? err.message : 'Failed to create staff user' });
    }
  };

  const handleSaveFactory = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      await apiFetch('/api/factory-settings', {
        method: 'PUT',
        body: JSON.stringify({
          name: facName,
          gstin: facGstin,
          state_code: facStateCode,
          state_name: facStateName,
          address: facAddress,
          phone: factory?.phone || '',
          variance_tolerance_pct: factory?.variance_tolerance_pct || 3.0,
        }),
      });
      setFeedback({ type: 'ok', msg: 'Factory profile updated.' });
      await loadData();
    } catch (err) {
      setFeedback({ type: 'err', msg: err instanceof Error ? err.message : 'Update failed' });
    }
  };

  const handleResetBenchmark = async () => {
    setResetting(true);
    setFeedback(null);
    try {
      const res = await apiFetch<{ message: string }>('/api/system/reset-benchmark', {
        method: 'POST',
      });
      setFeedback({ type: 'ok', msg: res.message });
      await loadData();
    } catch (err) {
      setFeedback({ type: 'err', msg: err instanceof Error ? err.message : 'Failed to load sample data' });
    } finally {
      setResetting(false);
    }
  };

  const handleRunBenchmarkDemo = async () => {
    setRunningDemo(true);
    setFeedback(null);
    try {
      const res = await apiFetch<{ message: string }>('/api/system/run-benchmark-demo', {
        method: 'POST',
      });
      setFeedback({ type: 'ok', msg: res.message });
      await loadData();
    } catch (err) {
      setFeedback({ type: 'err', msg: err instanceof Error ? err.message : 'Verification failed' });
    } finally {
      setRunningDemo(false);
    }
  };

  if (loading) {
    return <div className="h-72 rounded-xl bg-slate-200 dark:bg-slate-800 animate-pulse" />;
  }

  const finishedItems = items.filter((i) => i.item_type === 'finished');
  const materialItems = items.filter((i) => i.item_type !== 'finished');
  const passedCount = checks.filter((c) => c.passed).length;

  return (
    <div className="space-y-6">
      {/* Sub-navigation */}
      <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-800 rounded-lg">
        {(
          [
            ['items', `Items & Products (${items.length})`],
            ['boms', `BOM Recipes (${boms.length})`],
            ['parties', `Suppliers & Customers (${suppliers.length + customers.length})`],
            ...(user.role === 'owner' || user.role === 'admin'
              ? ([['team', 'Factory & Team Users']] as const)
              : []),
            ['benchmark', 'Section 5 Benchmark'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setSubTab(id)}
            className={`min-h-[38px] px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
              subTab === id
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            {label}
          </button>
        ))}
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

      {/* TAB 1: ITEMS & PRODUCTS */}
      {subTab === 'items' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleAddItem}
            className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4 h-fit"
          >
            <h2 className="font-display text-base font-semibold pb-2 border-b border-slate-200 dark:border-slate-800">
              Add Item (Raw Material / Packaging / Finished Good)
            </h2>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">Category</label>
                <select
                  value={itemType}
                  onChange={(e) => {
                    const val = e.target.value as 'raw' | 'packaging' | 'finished';
                    setItemType(val);
                    if (val === 'finished') setItemUnit('packet');
                    else if (val === 'packaging') setItemUnit('piece');
                    else setItemUnit('kg');
                  }}
                  className="w-full min-h-[40px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                >
                  <option value="raw">Raw Material</option>
                  <option value="packaging">Packaging Material</option>
                  <option value="finished">Finished Product</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Base Unit</label>
                <select
                  value={itemUnit}
                  onChange={(e) => setItemUnit(e.target.value as 'kg' | 'litre' | 'piece' | 'packet')}
                  className="w-full min-h-[40px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                >
                  <option value="kg">kg</option>
                  <option value="litre">litre</option>
                  <option value="piece">piece</option>
                  <option value="packet">packet</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">SKU</label>
                <input
                  type="text"
                  value={itemSku}
                  onChange={(e) => setItemSku(e.target.value)}
                  placeholder="RM-FLOUR"
                  required
                  className="w-full min-h-[40px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-xs"
                />
              </div>
              <div className="col-span-2">
                <label className="block text-xs font-medium mb-1">Item Name</label>
                <input
                  type="text"
                  value={itemName}
                  onChange={(e) => setItemName(e.target.value)}
                  placeholder="e.g. Murukku 200 g or Flour"
                  required
                  className="w-full min-h-[40px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">HSN Code</label>
                <input
                  type="text"
                  value={itemHsn}
                  onChange={(e) => setItemHsn(e.target.value)}
                  className="w-full min-h-[40px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">GST %</label>
                <input
                  type="number"
                  step="0.5"
                  value={itemGst}
                  onChange={(e) => setItemGst(e.target.value)}
                  className="w-full min-h-[40px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Reorder Alert</label>
                <input
                  type="number"
                  step="any"
                  value={itemReorder}
                  onChange={(e) => setItemReorder(e.target.value)}
                  className="w-full min-h-[40px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-sm"
                />
              </div>
            </div>

            {itemType === 'finished' && (
              <div>
                <label className="block text-xs font-medium mb-1">Selling Price (₹ before tax)</label>
                <input
                  type="number"
                  step="0.5"
                  min="0"
                  value={itemSellPrice}
                  onChange={(e) => setItemSellPrice(e.target.value)}
                  className="w-full min-h-[40px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-sm"
                />
              </div>
            )}

            <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
              <div>
                <label className="block text-xs font-medium mb-1">Opening Stock ({itemUnit})</label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={itemOpenQty}
                  onChange={(e) => setItemOpenQty(e.target.value)}
                  className="w-full min-h-[40px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Opening Rate (₹/{itemUnit})</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={itemOpenRate}
                  onChange={(e) => setItemOpenRate(e.target.value)}
                  className="w-full min-h-[40px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-sm"
                />
              </div>
            </div>

            <button
              type="submit"
              className="w-full min-h-[42px] rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              <span>Add Item to Master</span>
            </button>
          </form>

          <section className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
            <h3 className="font-display text-sm font-semibold">Registered Items ({items.length})</h3>
            {items.length === 0 ? (
              <p className="text-sm text-slate-500 py-8 text-center">
                No items created yet. Add your raw materials, packaging, and finished products on the left.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                {items.map((it) => (
                  <div key={it.id} className="py-2.5 flex justify-between gap-2">
                    <div>
                      <p className="font-medium">
                        {it.name}{' '}
                        <span className="text-xs text-slate-400 capitalize">· {it.item_type}</span>
                      </p>
                      <p className="text-xs font-mono text-slate-500 dark:text-slate-400">
                        {it.sku} · HSN {it.hsn_code} · GST {(it.gst_rate_bps / 100).toFixed(1)}%
                      </p>
                    </div>
                    <div className="text-right font-mono tabular-nums text-xs">
                      <p className="font-semibold">{formatQty(it.current_stock_milli, it.unit)}</p>
                      {it.selling_price_paisa > 0 && (
                        <p className="text-slate-500">Sell {formatRupees(it.selling_price_paisa)}</p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 2: CREATE BOM RECIPES */}
      {subTab === 'boms' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleCreateBom}
            className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4 h-fit"
          >
            <h2 className="font-display text-base font-semibold pb-2 border-b border-slate-200 dark:border-slate-800">
              Create Bill of Materials (BOM Recipe)
            </h2>

            {finishedItems.length === 0 || materialItems.length === 0 ? (
              <p className="text-sm text-slate-500">
                Add at least one Finished Product and one Raw/Packaging Material under Items first.
              </p>
            ) : (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium mb-1">Finished Product</label>
                    <select
                      value={bomProductId}
                      onChange={(e) => setBomProductId(Number(e.target.value))}
                      className="w-full min-h-[40px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                    >
                      {finishedItems.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">Expected Yield (packets/batch)</label>
                    <input
                      type="number"
                      min="1"
                      value={bomYield}
                      onChange={(e) => setBomYield(e.target.value)}
                      required
                      className="w-full min-h-[40px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-sm"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium mb-1">Recipe Name</label>
                  <input
                    type="text"
                    value={bomName}
                    onChange={(e) => setBomName(e.target.value)}
                    placeholder="e.g. Standard Murukku 200 g Batch"
                    required
                    className="w-full min-h-[40px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                  />
                </div>

                <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold">Raw & Packaging Materials per Batch</span>
                    <button
                      type="button"
                      onClick={() =>
                        setBomDraftLines((prev) => [
                          ...prev,
                          { materialItemId: materialItems[0].id, qtyPerBatch: '1' },
                        ])
                      }
                      className="text-xs font-medium text-amber-700 dark:text-amber-400 hover:underline"
                    >
                      + Add Material Line
                    </button>
                  </div>

                  {bomDraftLines.map((line, idx) => {
                    const mat = materialItems.find((m) => m.id === line.materialItemId);
                    return (
                      <div key={idx} className="flex items-center gap-2">
                        <select
                          value={line.materialItemId}
                          onChange={(e) =>
                            setBomDraftLines((prev) =>
                              prev.map((x, i) =>
                                i === idx ? { ...x, materialItemId: Number(e.target.value) } : x
                              )
                            )
                          }
                          className="flex-1 min-h-[38px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                        >
                          {materialItems.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.name} ({m.unit})
                            </option>
                          ))}
                        </select>
                        <input
                          type="number"
                          step="any"
                          min="0.001"
                          value={line.qtyPerBatch}
                          onChange={(e) =>
                            setBomDraftLines((prev) =>
                              prev.map((x, i) => (i === idx ? { ...x, qtyPerBatch: e.target.value } : x))
                            )
                          }
                          className="w-24 min-h-[38px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-xs text-right"
                        />
                        <span className="text-xs text-slate-500 w-10">{mat?.unit}</span>
                        {bomDraftLines.length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              setBomDraftLines((prev) => prev.filter((_, i) => i !== idx))
                            }
                            className="p-1.5 text-slate-400 hover:text-red-600"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>

                <button
                  type="submit"
                  className="w-full min-h-[42px] rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold"
                >
                  Save BOM Recipe
                </button>
              </>
            )}
          </form>

          <section className="lg:col-span-6 space-y-4">
            {boms.length === 0 ? (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center text-sm text-slate-500">
                No BOM recipes yet. Create a recipe on the left to start logging production runs.
              </div>
            ) : (
              boms.map((b) => (
                <div
                  key={b.id}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2"
                >
                  <div className="flex justify-between font-semibold text-sm">
                    <span>{b.name}</span>
                    <span className="font-mono text-xs text-amber-700 dark:text-amber-400">
                      Yield: {b.expected_yield_packets} pkts
                    </span>
                  </div>
                  <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                    {b.lines.map((l) => (
                      <div key={l.id} className="py-1.5 flex justify-between">
                        <span>{l.material_name}</span>
                        <span className="font-mono">{formatQty(l.qty_per_batch_milli, l.canonical_unit)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ))
            )}
          </section>
        </div>
      )}

      {/* TAB 3: CUSTOMERS & SUPPLIERS */}
      {subTab === 'parties' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
            <h3 className="font-display text-sm font-semibold">Customers ({customers.length})</h3>
            <div className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
              {customers.length === 0 ? (
                <p className="text-xs text-slate-500 py-3">No customers added yet.</p>
              ) : (
                customers.map((c) => (
                  <div key={c.id} className="py-2.5 flex justify-between gap-2">
                    <div>
                      <p className="font-medium">
                        {c.name} <span className="text-xs text-slate-500 capitalize">· {c.customer_type}</span>
                      </p>
                      <p className="text-xs text-slate-500 font-mono">
                        {c.city}, {c.state_name} ({c.state_code}) · {c.gstin || 'Unregistered'}
                      </p>
                    </div>
                    <span className="font-mono tabular-nums text-xs font-semibold">
                      Due {formatRupees(c.outstanding_paisa)}
                    </span>
                  </div>
                ))
              )}
            </div>

            <form onSubmit={handleAddCustomer} className="pt-3 border-t border-slate-200 dark:border-slate-800 grid grid-cols-2 gap-2.5">
              <input
                type="text"
                placeholder="Customer / Shop Name"
                value={custName}
                onChange={(e) => setCustName(e.target.value)}
                required
                className="col-span-2 min-h-[38px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
              />
              <select
                value={custType}
                onChange={(e) => setCustType(e.target.value as 'retailer' | 'distributor')}
                className="min-h-[38px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
              >
                <option value="retailer">Retailer</option>
                <option value="distributor">Distributor</option>
              </select>
              <input
                type="text"
                placeholder="City"
                value={custCity}
                onChange={(e) => setCustCity(e.target.value)}
                required
                className="min-h-[38px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
              />
              <input
                type="text"
                placeholder="GSTIN (optional)"
                value={custGstin}
                onChange={(e) => setCustGstin(e.target.value)}
                className="min-h-[38px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-xs"
              />
              <select
                value={`${custStateCode}:${custStateName}`}
                onChange={(e) => {
                  const [code, name] = e.target.value.split(':');
                  setCustStateCode(code);
                  setCustStateName(name);
                }}
                className="min-h-[38px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
              >
                <option value="33:Tamil Nadu">Tamil Nadu (33)</option>
                <option value="29:Karnataka">Karnataka (29)</option>
                <option value="32:Kerala">Kerala (32)</option>
                <option value="36:Telangana">Telangana (36)</option>
              </select>
              <input
                type="text"
                placeholder="Phone"
                value={custPhone}
                onChange={(e) => setCustPhone(e.target.value)}
                className="min-h-[38px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
              />
              <button
                type="submit"
                className="min-h-[38px] px-3 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold flex items-center justify-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" /> Add Customer
              </button>
            </form>
          </section>

          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-semibold">Suppliers ({suppliers.length})</h3>
              <button
                type="button"
                onClick={() => {
                  const nextNum = suppliers.length + 1;
                  if (!supCode) setSupCode(`SUP${String(nextNum).padStart(3, '0')}`);
                  setSupGstin(`33AAAC${String.fromCharCode(64 + nextNum)}1234F1Z${nextNum % 9 || 1}`);
                  setSupPhone(`+91 98421 0000${nextNum}`);
                  setSupAddress('Industrial Estate, Tiruchirappalli, Tamil Nadu');
                }}
                className="text-xs font-medium text-amber-700 dark:text-amber-400 hover:underline"
              >
                Fill Sample Contact
              </button>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
              {suppliers.length === 0 ? (
                <p className="text-xs text-slate-500 py-3">No suppliers added yet.</p>
              ) : (
                suppliers.map((s) => (
                  <div key={s.id} className="py-2.5 space-y-0.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-medium">
                        {s.supplier_code && (
                          <span className="font-mono text-xs text-amber-700 dark:text-amber-400 mr-1.5">
                            {s.supplier_code}
                          </span>
                        )}
                        {s.name}
                      </p>
                      {s.materials_supplied && (
                        <span className="text-xs text-slate-600 dark:text-slate-300">
                          Supplies: {s.materials_supplied}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 font-mono">
                      {s.state_name} ({s.state_code}) · {s.gstin || 'Unregistered'}
                      {s.phone ? ` · ${s.phone}` : ''}
                    </p>
                    {s.address && (
                      <p className="text-xs text-slate-500 dark:text-slate-400">{s.address}</p>
                    )}
                  </div>
                ))
              )}
            </div>

            <form onSubmit={handleAddSupplier} className="pt-3 border-t border-slate-200 dark:border-slate-800 grid grid-cols-2 gap-2.5">
              <input
                type="text"
                placeholder="Supplier ID (e.g. SUP001)"
                value={supCode}
                onChange={(e) => setSupCode(e.target.value)}
                className="min-h-[38px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-xs"
              />
              <input
                type="text"
                placeholder="Material Supplied (e.g. Flour)"
                value={supMaterials}
                onChange={(e) => setSupMaterials(e.target.value)}
                className="min-h-[38px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
              />
              <input
                type="text"
                placeholder="Supplier Name (e.g. Tamil Flour Traders)"
                value={supName}
                onChange={(e) => setSupName(e.target.value)}
                required
                className="col-span-2 min-h-[38px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
              />
              <input
                type="text"
                placeholder="GSTIN"
                value={supGstin}
                onChange={(e) => setSupGstin(e.target.value)}
                className="min-h-[38px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-xs"
              />
              <select
                value={`${supStateCode}:${supStateName}`}
                onChange={(e) => {
                  const [code, name] = e.target.value.split(':');
                  setSupStateCode(code);
                  setSupStateName(name);
                }}
                className="min-h-[38px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
              >
                <option value="33:Tamil Nadu">Tamil Nadu (33)</option>
                <option value="29:Karnataka">Karnataka (29)</option>
                <option value="32:Kerala">Kerala (32)</option>
              </select>
              <input
                type="text"
                placeholder="Phone"
                value={supPhone}
                onChange={(e) => setSupPhone(e.target.value)}
                className="min-h-[38px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
              />
              <input
                type="text"
                placeholder="Contact Address"
                value={supAddress}
                onChange={(e) => setSupAddress(e.target.value)}
                className="min-h-[38px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
              />
              <button
                type="submit"
                className="col-span-2 min-h-[38px] px-3 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold flex items-center justify-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" /> Add Supplier
              </button>
            </form>
          </section>
        </div>
      )}

      {/* TAB 4: FACTORY PROFILE & STAFF USERS */}
      {subTab === 'team' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <form
            onSubmit={handleSaveFactory}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3 h-fit"
          >
            <h3 className="font-display text-sm font-semibold pb-2 border-b border-slate-200 dark:border-slate-800">
              Factory & GST Profile
            </h3>
            <div>
              <label className="block text-xs font-medium mb-1">Company / Factory Name</label>
              <input
                type="text"
                value={facName}
                onChange={(e) => setFacName(e.target.value)}
                required
                className="w-full min-h-[38px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">GSTIN</label>
                <input
                  type="text"
                  value={facGstin}
                  onChange={(e) => setFacGstin(e.target.value)}
                  required
                  className="w-full min-h-[38px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">State</label>
                <select
                  value={`${facStateCode}:${facStateName}`}
                  onChange={(e) => {
                    const [c, n] = e.target.value.split(':');
                    setFacStateCode(c);
                    setFacStateName(n);
                  }}
                  className="w-full min-h-[38px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                >
                  <option value="33:Tamil Nadu">Tamil Nadu (33)</option>
                  <option value="29:Karnataka">Karnataka (29)</option>
                  <option value="32:Kerala">Kerala (32)</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Factory Address</label>
              <input
                type="text"
                value={facAddress}
                onChange={(e) => setFacAddress(e.target.value)}
                className="w-full min-h-[38px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
              />
            </div>
            <button
              type="submit"
              className="min-h-[38px] px-4 py-2 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold"
            >
              Save Factory Details
            </button>
          </form>

          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
            <h3 className="font-display text-sm font-semibold pb-2 border-b border-slate-200 dark:border-slate-800">
              Team Accounts ({staffUsers.length})
            </h3>
            <div className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
              {staffUsers.map((u) => (
                <div key={u.id} className="py-2 flex justify-between items-center">
                  <div>
                    <p className="font-medium">{u.full_name}</p>
                    <p className="text-xs font-mono text-slate-500">@{u.username}</p>
                  </div>
                  <span className="text-xs font-semibold capitalize text-amber-700 dark:text-amber-400">
                    {u.role}
                  </span>
                </div>
              ))}
            </div>

            <form onSubmit={handleAddStaff} className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
              <p className="text-xs font-semibold">Add Team Member</p>
              <div className="grid grid-cols-2 gap-2.5">
                <input
                  type="text"
                  placeholder="Full Name"
                  value={staffFullName}
                  onChange={(e) => setStaffFullName(e.target.value)}
                  required
                  className="min-h-[38px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                />
                <input
                  type="text"
                  placeholder="Username or Email"
                  value={staffUsername}
                  onChange={(e) => setStaffUsername(e.target.value)}
                  required
                  minLength={3}
                  className="min-h-[38px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                />
                <input
                  type="password"
                  placeholder="Password (min 6 chars)"
                  value={staffPassword}
                  onChange={(e) => setStaffPassword(e.target.value)}
                  required
                  minLength={6}
                  className="min-h-[38px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                />
                <select
                  value={staffRole}
                  onChange={(e) => setStaffRole(e.target.value as UserRole)}
                  className="min-h-[38px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                >
                  <option value="salesman">Salesman</option>
                  <option value="production">Production Supervisor</option>
                  <option value="admin">Factory Admin</option>
                  <option value="auditor">Auditor (Read-Only)</option>
                  {user.role === 'owner' && <option value="owner">Owner</option>}
                </select>
              </div>
              <button
                type="submit"
                className="min-h-[38px] px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold flex items-center gap-1.5"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>Create Team Account</span>
              </button>
            </form>
          </section>
        </div>
      )}

      {/* TAB 5: OPTIONAL BENCHMARK VERIFICATION */}
      {subTab === 'benchmark' && (
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
            <div>
              <h2 className="font-display text-base font-semibold">
                Section 5 Benchmark Verification ({passedCount}/{checks.length} Checks Matched)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Optional: load the Section 5 Murukku 200 g master dataset (your registered user account stays signed in) to run and verify steps 1–9.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleResetBenchmark}
                disabled={resetting || runningDemo}
                className="min-h-[38px] px-3.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1.5 disabled:opacity-50"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{resetting ? 'Resetting...' : 'Reset to Opening Master Data'}</span>
              </button>
              {(user.role === 'owner' || user.role === 'admin') && (
                <button
                  type="button"
                  onClick={handleRunBenchmarkDemo}
                  disabled={runningDemo || resetting}
                  className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold flex items-center gap-1.5 disabled:opacity-50"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>{runningDemo ? 'Running Verification...' : 'Run Full Sample Workflow (Steps 1–9)'}</span>
                </button>
              )}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs sm:text-sm border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-left text-xs text-slate-500">
                  <th className="py-2 pr-3">Benchmark Check</th>
                  <th className="py-2 px-3">Expected</th>
                  <th className="py-2 px-3">Live Database Value</th>
                  <th className="py-2 pl-3 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {checks.map((chk) => (
                  <tr key={chk.label}>
                    <td className="py-2.5 pr-3 font-medium">{chk.label}</td>
                    <td className="py-2.5 px-3 font-mono text-xs text-slate-500 dark:text-slate-400">
                      {chk.expected}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-xs font-semibold">{chk.actual}</td>
                    <td className="py-2.5 pl-3 text-right">
                      {chk.passed ? (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                          <CheckCircle2 className="w-4 h-4" /> Match
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs text-slate-400">
                          <Circle className="w-3.5 h-3.5" /> Pending
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
};
