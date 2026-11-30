import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  MapPin,
  Minus,
  Plus,
  RefreshCw,
  Send,
  Wifi,
  WifiOff,
} from 'lucide-react';
import {
  apiFetch,
  getOfflineOrderQueue,
  saveOfflineOrderQueue,
} from '../api';
import type {
  AuthUser,
  Customer,
  ItemMaster,
  OfflineQueuedOrder,
  OrderRecord,
} from '../types';
import { formatDateShort, formatQty, formatRupees } from '../utils/format';

interface SalesmanMobileViewProps {
  user: AuthUser;
}

interface VisitRecord {
  id: number;
  customer_name: string;
  city: string;
  latitude: number | null;
  longitude: number | null;
  notes: string;
  visited_at: string;
}

export const SalesmanMobileView: React.FC<SalesmanMobileViewProps> = ({ user }) => {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [products, setProducts] = useState<ItemMaster[]>([]);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [visits, setVisits] = useState<VisitRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const [selectedCustomerId, setSelectedCustomerId] = useState<number>(0);
  const [cartQty, setCartQty] = useState<Record<number, number>>({});
  const [cartUnit, setCartUnit] = useState<Record<number, 'packet' | 'carton'>>({});
  const [notes, setNotes] = useState('');

  const [simulateOffline, setSimulateOffline] = useState(!navigator.onLine);
  const [offlineQueue, setOfflineQueue] = useState<OfflineQueuedOrder[]>(() =>
    getOfflineOrderQueue(user.username)
  );
  const [submitting, setSubmitting] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);
  const [activeSegment, setActiveSegment] = useState<'new' | 'orders' | 'visits'>('new');

  const loadData = async () => {
    try {
      const [mastersRes, ordersRes, visitsRes] = await Promise.all([
        apiFetch<{ items: ItemMaster[]; customers: Customer[] }>('/api/masters'),
        apiFetch<{ orders: OrderRecord[] }>('/api/orders'),
        apiFetch<{ visits: VisitRecord[] }>('/api/visits'),
      ]);
      const fg = mastersRes.items.filter((i) => i.item_type === 'finished');
      setProducts(fg);
      setCustomers(mastersRes.customers);
      if (mastersRes.customers.length > 0 && !selectedCustomerId) {
        setSelectedCustomerId(mastersRes.customers[0].id);
      }
      setOrders(ordersRes.orders);
      setVisits(visitsRes.visits);
    } catch (err) {
      setFeedback({
        type: 'err',
        msg: err instanceof Error ? err.message : 'Failed to load salesman workspace',
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    const onOnline = () => setSimulateOffline(false);
    const onOffline = () => setSimulateOffline(true);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const selectedCustomer = customers.find((c) => c.id === selectedCustomerId);

  const orderLines = products
    .filter((p) => (cartQty[p.id] || 0) > 0)
    .map((p) => {
      const unit = cartUnit[p.id] || 'packet';
      const qty = cartQty[p.id] || 0;
      const packetCount = unit === 'carton' ? qty * p.packets_per_carton : qty;
      const taxablePaisa = packetCount * p.selling_price_paisa;
      const taxPaisa = Math.round((taxablePaisa * p.gst_rate_bps) / 10000);
      return {
        product: p,
        qty,
        unit,
        packetCount,
        taxablePaisa,
        taxPaisa,
        totalPaisa: taxablePaisa + taxPaisa,
      };
    });

  const estTaxable = orderLines.reduce((s, l) => s + l.taxablePaisa, 0);
  const estTax = orderLines.reduce((s, l) => s + l.taxPaisa, 0);
  const estTotal = estTaxable + estTax;

  const updateQty = (productId: number, nextVal: number) => {
    setCartQty((prev) => ({
      ...prev,
      [productId]: Math.max(0, nextVal),
    }));
  };

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCustomerId || orderLines.length === 0) {
      setFeedback({ type: 'err', msg: 'Select a customer and add at least one product quantity.' });
      return;
    }

    const today = new Date().toISOString().slice(0, 10);
    const offlineId = `off-${user.username}-${Date.now()}`;

    if (simulateOffline) {
      const queuedItem: OfflineQueuedOrder = {
        offlineClientId: offlineId,
        customerId: selectedCustomerId,
        customerName: selectedCustomer?.name || 'Customer',
        orderDate: today,
        notes,
        queuedAt: new Date().toISOString(),
        lines: orderLines.map((l) => ({
          productItemId: l.product.id,
          productName: l.product.name,
          quantity: l.qty,
          unit: l.unit,
          unitPriceRupees: l.product.selling_price_paisa / 100,
        })),
      };
      const nextQueue = [queuedItem, ...offlineQueue];
      setOfflineQueue(nextQueue);
      saveOfflineOrderQueue(user.username, nextQueue);
      setCartQty({});
      setNotes('');
      setFeedback({
        type: 'ok',
        msg: 'Saved offline on device. Tap "Sync Queue" when network returns.',
      });
      return;
    }

    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await apiFetch<{ orderNumber: string }>('/api/orders', {
        method: 'POST',
        body: JSON.stringify({
          customerId: selectedCustomerId,
          orderDate: today,
          notes,
          offlineClientId: offlineId,
          lines: orderLines.map((l) => ({
            productItemId: l.product.id,
            quantity: l.qty,
            unit: l.unit,
          })),
        }),
      });
      setCartQty({});
      setNotes('');
      setFeedback({
        type: 'ok',
        msg: `Order ${res.orderNumber} submitted directly to factory admin.`,
      });
      await loadData();
    } catch (err) {
      setFeedback({
        type: 'err',
        msg: err instanceof Error ? err.message : 'Failed to submit order',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleSyncOfflineQueue = async () => {
    if (offlineQueue.length === 0) return;
    if (simulateOffline) {
      setFeedback({ type: 'err', msg: 'Turn off Offline mode first to sync queued orders.' });
      return;
    }
    setSyncing(true);
    setFeedback(null);
    try {
      const res = await apiFetch<{ synced: Array<{ orderNumber: string }> }>(
        '/api/orders/sync-offline',
        {
          method: 'POST',
          body: JSON.stringify({ orders: offlineQueue }),
        }
      );
      saveOfflineOrderQueue(user.username, []);
      setOfflineQueue([]);
      setFeedback({
        type: 'ok',
        msg: `Synced ${res.synced.length} offline order(s) to factory server.`,
      });
      await loadData();
    } catch (err) {
      setFeedback({
        type: 'err',
        msg: err instanceof Error ? err.message : 'Failed to sync offline orders',
      });
    } finally {
      setSyncing(false);
    }
  };

  const handleCheckInVisit = async () => {
    if (!selectedCustomerId) return;
    setFeedback(null);
    const submitVisit = async (lat: number | null, lng: number | null) => {
      try {
        await apiFetch('/api/visits', {
          method: 'POST',
          body: JSON.stringify({
            customerId: selectedCustomerId,
            latitude: lat,
            longitude: lng,
            notes: `Checked in at ${selectedCustomer?.name}`,
          }),
        });
        setFeedback({
          type: 'ok',
          msg: `Visit logged for ${selectedCustomer?.name}${lat ? ` (${lat.toFixed(4)}, ${lng?.toFixed(4)})` : ''}.`,
        });
        await loadData();
      } catch (err) {
        setFeedback({
          type: 'err',
          msg: err instanceof Error ? err.message : 'Visit check-in failed',
        });
      }
    };

    if ('geolocation' in navigator) {
      navigator.geolocation.getCurrentPosition(
        (pos) => submitVisit(pos.coords.latitude, pos.coords.longitude),
        () => submitVisit(10.7905, 78.7047), // Trichy fallback coords when browser denies geolocation
        { timeout: 3000 }
      );
    } else {
      await submitVisit(10.7905, 78.7047);
    }
  };

  // Customer-wise sales summary for this salesman
  const customerSalesMap = new Map<string, { orders: number; valuePaisa: number }>();
  for (const o of orders) {
    if (o.status === 'rejected') continue;
    const prev = customerSalesMap.get(o.customer_name) || { orders: 0, valuePaisa: 0 };
    customerSalesMap.set(o.customer_name, {
      orders: prev.orders + 1,
      valuePaisa: prev.valuePaisa + (o.invoice_total_paisa || o.estimated_total_paisa),
    });
  }

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-14 rounded-xl bg-slate-200 dark:bg-slate-800 animate-pulse" />
        <div className="h-64 rounded-xl bg-slate-200 dark:bg-slate-800 animate-pulse" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Network & Segmented Controls Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3 sm:p-4">
        <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
          <button
            type="button"
            onClick={() => setActiveSegment('new')}
            className={`min-h-[38px] px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
              activeSegment === 'new'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Quick Order
          </button>
          <button
            type="button"
            onClick={() => setActiveSegment('orders')}
            className={`min-h-[38px] px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
              activeSegment === 'orders'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            My Orders ({orders.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveSegment('visits')}
            className={`min-h-[38px] px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
              activeSegment === 'visits'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Route Log ({visits.length})
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSimulateOffline((v) => !v)}
            className={`min-h-[40px] px-3 py-1.5 rounded-lg border text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap ${
              simulateOffline
                ? 'border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300'
                : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            {simulateOffline ? <WifiOff className="w-3.5 h-3.5" /> : <Wifi className="w-3.5 h-3.5" />}
            <span>{simulateOffline ? 'Offline Mode On' : 'Online'}</span>
          </button>

          {offlineQueue.length > 0 && (
            <button
              type="button"
              onClick={handleSyncOfflineQueue}
              disabled={syncing}
              className="min-h-[40px] px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
              <span>Sync Queue ({offlineQueue.length})</span>
            </button>
          )}
        </div>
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

      {activeSegment === 'new' && (
        <form onSubmit={handleSubmitOrder} className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 space-y-4">
            {/* Customer Picker */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  1. Select Retailer / Distributor
                </label>
                <button
                  type="button"
                  onClick={handleCheckInVisit}
                  className="min-h-[36px] px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1.5 whitespace-nowrap"
                >
                  <MapPin className="w-3.5 h-3.5 text-amber-600" />
                  <span>GPS Check-In</span>
                </button>
              </div>

              {customers.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400 py-2">
                  No customers added yet. Add retailers or distributors under Masters → Customers &amp; Suppliers.
                </p>
              ) : (
                <select
                  value={selectedCustomerId}
                  onChange={(e) => setSelectedCustomerId(Number(e.target.value))}
                  className="w-full min-h-[44px] px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-amber-500/40"
                >
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} — {c.city}, {c.state_name} ({c.customer_type})
                    </option>
                  ))}
                </select>
              )}

              {selectedCustomer && (
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 pt-1">
                  <span>State Code: {selectedCustomer.state_code}</span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {selectedCustomer.state_code === '33'
                      ? 'Intra-State (CGST + SGST)'
                      : 'Inter-State (IGST)'}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">
                    Due: {formatRupees(selectedCustomer.outstanding_paisa)}
                  </span>
                </div>
              )}
            </div>

            {/* Product Quantity Stepper Cards */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  2. Add Products & Quantities
                </h2>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  Price list auto-applied
                </span>
              </div>

              {products.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400 py-3">
                  No finished products added yet. Create finished SKUs under Masters → Items &amp; Products.
                </p>
              ) : (
              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {products.map((p) => {
                  const qty = cartQty[p.id] || 0;
                  const unit = cartUnit[p.id] || 'packet';
                  return (
                    <div key={p.id} className="py-3.5 first:pt-1 last:pb-1 space-y-2.5">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                            {p.name}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums mt-0.5">
                            {formatRupees(p.selling_price_paisa)}/pkt · GST {(p.gst_rate_bps / 100).toFixed(1)}% · Stock {formatQty(p.current_stock_milli, p.unit)}
                          </p>
                        </div>

                        <div className="flex items-center gap-1 p-0.5 bg-slate-100 dark:bg-slate-800 rounded-md shrink-0">
                          {(['packet', 'carton'] as const).map((u) => (
                            <button
                              key={u}
                              type="button"
                              onClick={() => setCartUnit((prev) => ({ ...prev, [p.id]: u }))}
                              className={`px-2 py-1 text-[11px] font-medium rounded capitalize transition-colors ${
                                unit === u
                                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                                  : 'text-slate-500 dark:text-slate-400'
                              }`}
                            >
                              {u}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-1.5">
                          {[10, 50, 120, 150].map((preset) => (
                            <button
                              key={preset}
                              type="button"
                              onClick={() => updateQty(p.id, preset)}
                              className="min-h-[36px] px-2.5 rounded-md border border-slate-200 dark:border-slate-700 text-xs font-mono tabular-nums text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                            >
                              {preset}
                            </button>
                          ))}
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => updateQty(p.id, qty - 10)}
                            aria-label="Decrease quantity"
                            className="min-h-[44px] min-w-[44px] rounded-lg border border-slate-200 dark:border-slate-700 flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800"
                          >
                            <Minus className="w-4 h-4" />
                          </button>
                          <input
                            type="number"
                            min={0}
                            value={qty || ''}
                            placeholder="0"
                            onChange={(e) => updateQty(p.id, Number(e.target.value) || 0)}
                            className="w-20 min-h-[44px] text-center font-mono tabular-nums text-sm font-semibold rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 focus:outline-none focus:ring-2 focus:ring-amber-500/40"
                          />
                          <button
                            type="button"
                            onClick={() => updateQty(p.id, qty + 10)}
                            aria-label="Increase quantity"
                            className="min-h-[44px] min-w-[44px] rounded-lg border border-slate-200 dark:border-slate-700 flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800"
                          >
                            <Plus className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
              )}
            </div>
          </div>

          {/* Order Summary & Submit */}
          <div className="lg:col-span-5 space-y-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-4">
              <h2 className="font-display text-base font-semibold">Order Summary</h2>

              {orderLines.length === 0 ? (
                <p className="text-sm text-slate-500 dark:text-slate-400 py-4">
                  Enter product quantities on the left to calculate taxable value and GST.
                </p>
              ) : (
                <div className="space-y-2.5 text-sm">
                  {orderLines.map((l) => (
                    <div key={l.product.id} className="flex justify-between gap-2">
                      <span className="text-slate-700 dark:text-slate-300">
                        {l.product.name} ({l.qty} {l.unit}
                        {l.unit === 'carton' ? ` = ${l.packetCount} pkts` : ''})
                      </span>
                      <span className="font-mono tabular-nums font-medium">
                        {formatRupees(l.taxablePaisa)}
                      </span>
                    </div>
                  ))}
                  <div className="pt-2.5 border-t border-slate-200 dark:border-slate-800 space-y-1 text-xs text-slate-600 dark:text-slate-400">
                    <div className="flex justify-between">
                      <span>Taxable Value</span>
                      <span className="font-mono tabular-nums">{formatRupees(estTaxable)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>
                        {selectedCustomer?.state_code === '33'
                          ? 'Estimated CGST + SGST (5%)'
                          : 'Estimated IGST (5%)'}
                      </span>
                      <span className="font-mono tabular-nums">{formatRupees(estTax)}</span>
                    </div>
                  </div>
                  <div className="pt-2.5 border-t border-slate-200 dark:border-slate-800 flex justify-between items-baseline">
                    <span className="font-semibold">Total Order Value</span>
                    <span className="font-mono tabular-nums text-lg font-bold text-amber-700 dark:text-amber-400">
                      {formatRupees(estTotal)}
                    </span>
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Delivery / Scheme Notes (Optional)
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="e.g. Morning delivery van, shelf display"
                  className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/40"
                />
              </div>

              <button
                type="submit"
                disabled={submitting || orderLines.length === 0}
                className="w-full min-h-[48px] px-4 py-3 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
              >
                <Send className="w-4 h-4" />
                <span>
                  {simulateOffline
                    ? 'Save Order Offline'
                    : submitting
                    ? 'Submitting...'
                    : 'Submit Order to Factory'}
                </span>
              </button>
            </div>

            {offlineQueue.length > 0 && (
              <div className="bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 rounded-xl p-4 space-y-2">
                <p className="text-xs font-semibold text-amber-900 dark:text-amber-200">
                  Queued Offline Orders ({offlineQueue.length})
                </p>
                <div className="divide-y divide-amber-200 dark:divide-amber-900/60">
                  {offlineQueue.map((q) => (
                    <div key={q.offlineClientId} className="py-2 text-xs">
                      <p className="font-semibold">{q.customerName}</p>
                      <p className="text-amber-800 dark:text-amber-300">
                        {q.lines.map((l) => `${l.productName}: ${l.quantity} ${l.unit}`).join(', ')}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </form>
      )}

      {activeSegment === 'orders' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-4 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h2 className="font-display text-sm font-semibold">Submitted Orders & Status</h2>
              <span className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                {orders.length} orders
              </span>
            </div>
            {orders.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                No orders submitted yet. Use Quick Order to send your first field order.
              </div>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {orders.map((o) => (
                  <div key={o.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2 text-sm font-semibold">
                        <span className="font-mono">{o.order_number}</span>
                        <span aria-hidden="true" className="text-slate-400">·</span>
                        <span>{o.customer_name}</span>
                        <span aria-hidden="true" className="text-slate-400">·</span>
                        <span
                          className={`text-xs font-medium capitalize ${
                            o.status === 'dispatched'
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : o.status === 'rejected'
                              ? 'text-red-700 dark:text-red-400'
                              : 'text-amber-700 dark:text-amber-400'
                          }`}
                        >
                          {o.status}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                        {formatDateShort(o.order_date)} ·{' '}
                        {o.lines.map((l) => `${l.product_name}: ${formatQty(l.qty_milli, l.unit)}`).join(', ')}
                        {o.invoice_number ? ` · Invoice ${o.invoice_number}` : ''}
                      </p>
                    </div>
                    <div className="text-left sm:text-right font-mono tabular-nums text-sm font-semibold">
                      {formatRupees(o.invoice_total_paisa || o.estimated_total_paisa)}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 h-fit">
            <h2 className="font-display text-sm font-semibold pb-3 border-b border-slate-200 dark:border-slate-800">
              Customer-Wise Sales
            </h2>
            {customerSalesMap.size === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 pt-3">
                No active sales recorded yet.
              </p>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {Array.from(customerSalesMap.entries()).map(([name, stats]) => (
                  <div key={name} className="py-3 flex items-center justify-between text-sm">
                    <div>
                      <p className="font-medium">{name}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {stats.orders} order{stats.orders > 1 ? 's' : ''}
                      </p>
                    </div>
                    <span className="font-mono tabular-nums font-semibold">
                      {formatRupees(stats.valuePaisa)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {activeSegment === 'visits' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-4 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <h2 className="font-display text-sm font-semibold">Field Route & GPS Visit Log</h2>
            <button
              type="button"
              onClick={handleCheckInVisit}
              className="min-h-[36px] px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold flex items-center gap-1.5"
            >
              <MapPin className="w-3.5 h-3.5" />
              <span>Log Current Visit</span>
            </button>
          </div>
          {visits.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
              No visits checked in yet. Tap GPS Check-In when visiting a retailer or distributor.
            </div>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {visits.map((v) => (
                <div key={v.id} className="p-4 flex items-center justify-between gap-4 text-sm">
                  <div>
                    <p className="font-semibold">
                      {v.customer_name} · <span className="font-normal text-slate-500">{v.city}</span>
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {v.notes} · {new Date(v.visited_at).toLocaleString('en-IN')}
                    </p>
                  </div>
                  <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
                    {v.latitude && v.longitude
                      ? `${v.latitude.toFixed(4)}, ${v.longitude.toFixed(4)}`
                      : 'No GPS'}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
