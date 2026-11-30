import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  FileDown,
  IndianRupee,
  MessageCircle,
  Truck,
  X,
  Ban,
} from 'lucide-react';
import { apiFetch } from '../api';
import type { FactorySettings, InvoiceRecord, OrderRecord } from '../types';
import { formatDateShort, formatQty, formatRupees, fromMilli } from '../utils/format';
import { buildWhatsAppInvoiceShareUrl, downloadGstInvoicePdf } from '../utils/export';
import type { NavTabId } from './Layout';

export const AdminOrdersBillingView: React.FC<{ onNavigate?: (tab: NavTabId) => void }> = ({
  onNavigate,
}) => {
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [invoices, setInvoices] = useState<InvoiceRecord[]>([]);
  const [factory, setFactory] = useState<FactorySettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);
  const [tab, setTab] = useState<'orders' | 'invoices'>('orders');
  const [busyOrderId, setBusyOrderId] = useState<number | null>(null);

  // Inline order line edit state
  const [editingOrderId, setEditingOrderId] = useState<number | null>(null);
  const [editQtyMap, setEditQtyMap] = useState<Record<number, number>>({});
  const [editPriceMap, setEditPriceMap] = useState<Record<number, number>>({});

  // Payment modal state
  const [payingInvoice, setPayingInvoice] = useState<InvoiceRecord | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payMode, setPayMode] = useState('UPI / NEFT');
  const [payRef, setPayRef] = useState('');

  const loadData = async () => {
    try {
      const [mastersRes, ordersRes, invRes] = await Promise.all([
        apiFetch<{ factory: FactorySettings }>('/api/masters'),
        apiFetch<{ orders: OrderRecord[] }>('/api/orders'),
        apiFetch<{ invoices: InvoiceRecord[] }>('/api/invoices'),
      ]);
      setFactory(mastersRes.factory);
      setOrders(ordersRes.orders);
      setInvoices(invRes.invoices);
    } catch (err) {
      setFeedback({
        type: 'err',
        msg: err instanceof Error ? err.message : 'Failed to load orders and invoices',
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const startEditOrder = (order: OrderRecord) => {
    setEditingOrderId(order.id);
    const q: Record<number, number> = {};
    const p: Record<number, number> = {};
    for (const l of order.lines) {
      q[l.id] = fromMilli(l.qty_milli);
      p[l.id] = l.unit_price_paisa / 100;
    }
    setEditQtyMap(q);
    setEditPriceMap(p);
  };

  const handleSaveOrderEdits = async (order: OrderRecord) => {
    setFeedback(null);
    try {
      await apiFetch(`/api/orders/${order.id}/verify`, {
        method: 'PATCH',
        body: JSON.stringify({
          action: 'update',
          lines: order.lines.map((l) => ({
            id: l.id,
            quantity: editQtyMap[l.id] ?? fromMilli(l.qty_milli),
            unitPriceRupees: editPriceMap[l.id] ?? l.unit_price_paisa / 100,
          })),
        }),
      });
      setEditingOrderId(null);
      setFeedback({ type: 'ok', msg: `Updated quantities/prices for ${order.order_number}.` });
      await loadData();
    } catch (err) {
      setFeedback({ type: 'err', msg: err instanceof Error ? err.message : 'Update failed' });
    }
  };

  const handleInvoiceAndDispatch = async (order: OrderRecord, dispatchNow: boolean) => {
    if (busyOrderId === order.id) return;
    setFeedback(null);
    setBusyOrderId(order.id);
    try {
      const res = await apiFetch<{ invoiceNumber: string; status: string }>(
        `/api/invoices/from-order/${order.id}`,
        {
          method: 'POST',
          body: JSON.stringify({ dispatchNow }),
        }
      );
      setFeedback({
        type: 'ok',
        msg: `Invoice ${res.invoiceNumber} raised (${res.status}). Finished-goods stock updated.`,
      });
      setTab('invoices');
      await loadData();
    } catch (err) {
      setFeedback({
        type: 'err',
        msg: err instanceof Error ? err.message : 'Cannot raise invoice',
      });
    } finally {
      setBusyOrderId(null);
    }
  };

  const handleRejectOrder = async (order: OrderRecord) => {
    if (busyOrderId === order.id) return;
    setFeedback(null);
    setBusyOrderId(order.id);
    try {
      await apiFetch(`/api/orders/${order.id}/verify`, {
        method: 'PATCH',
        body: JSON.stringify({ action: 'reject' }),
      });
      setFeedback({ type: 'ok', msg: `Order ${order.order_number} rejected.` });
      await loadData();
    } catch (err) {
      setFeedback({ type: 'err', msg: err instanceof Error ? err.message : 'Reject failed' });
    } finally {
      setBusyOrderId(null);
    }
  };

  const handleDispatchInvoice = async (inv: InvoiceRecord) => {
    setFeedback(null);
    try {
      await apiFetch(`/api/invoices/${inv.id}/dispatch`, { method: 'POST' });
      setFeedback({
        type: 'ok',
        msg: `Invoice ${inv.invoice_number} dispatched. Finished-goods stock deducted via FEFO.`,
      });
      await loadData();
    } catch (err) {
      setFeedback({ type: 'err', msg: err instanceof Error ? err.message : 'Dispatch failed' });
    }
  };

  const handleCreditNote = async (inv: InvoiceRecord) => {
    setFeedback(null);
    try {
      const res = await apiFetch<{ creditNoteNumber: string }>(
        `/api/invoices/${inv.id}/credit-note`,
        {
          method: 'POST',
          body: JSON.stringify({ reason: 'Cancelled by factory admin via credit note' }),
        }
      );
      setFeedback({
        type: 'ok',
        msg: `Issued Credit Note ${res.creditNoteNumber} against ${inv.invoice_number}.`,
      });
      await loadData();
    } catch (err) {
      setFeedback({ type: 'err', msg: err instanceof Error ? err.message : 'Credit note failed' });
    }
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payingInvoice) return;
    setFeedback(null);
    try {
      const res = await apiFetch<{ receiptNumber: string; newOutstandingPaisa: number }>(
        '/api/payments',
        {
          method: 'POST',
          body: JSON.stringify({
            invoiceId: payingInvoice.id,
            amountRupees: Number(payAmount),
            paymentMode: payMode,
            referenceNo: payRef,
          }),
        }
      );
      setPayingInvoice(null);
      setPayAmount('');
      setPayRef('');
      setFeedback({
        type: 'ok',
        msg: `Payment receipt ${res.receiptNumber} saved. Remaining balance: ${formatRupees(
          res.newOutstandingPaisa
        )}.`,
      });
      await loadData();
    } catch (err) {
      setFeedback({ type: 'err', msg: err instanceof Error ? err.message : 'Payment failed' });
    }
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-12 rounded-xl bg-slate-200 dark:bg-slate-800 animate-pulse" />
        <div className="h-72 rounded-xl bg-slate-200 dark:bg-slate-800 animate-pulse" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-800 rounded-lg">
          <button
            type="button"
            onClick={() => setTab('orders')}
            className={`min-h-[38px] px-4 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
              tab === 'orders'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Incoming Orders ({orders.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('invoices')}
            className={`min-h-[38px] px-4 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
              tab === 'invoices'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            GST Invoices & Payments ({invoices.length})
          </button>
        </div>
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

      {tab === 'orders' && (
        <div className="space-y-4">
          {orders.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center text-sm text-slate-500 dark:text-slate-400 space-y-3">
              <p>No incoming field orders yet. Orders placed by salesmen appear here automatically.</p>
              {onNavigate && (
                <button
                  type="button"
                  onClick={() => onNavigate('masters')}
                  className="min-h-[38px] px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold"
                >
                  Open Masters &amp; Setup (Add Staff, Suppliers, Items &amp; BOM)
                </button>
              )}
            </div>
          ) : (
            orders.map((order) => {
              const isPending = order.status === 'submitted' || order.status === 'approved';
              const isEditing = editingOrderId === order.id;

              return (
                <div
                  key={order.id}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2 text-sm font-semibold">
                        <span className="font-mono">{order.order_number}</span>
                        <span aria-hidden="true" className="text-slate-400">·</span>
                        <span>{order.customer_name}</span>
                        <span aria-hidden="true" className="text-slate-400">·</span>
                        <span className="text-slate-600 dark:text-slate-400 font-normal">
                          {order.state_name} ({order.state_code === '33' ? 'CGST + SGST' : 'IGST'})
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                        Salesman: {order.salesman_name} · Date: {formatDateShort(order.order_date)} · Status:{' '}
                        <span className="font-semibold capitalize text-slate-800 dark:text-slate-200">
                          {order.status}
                        </span>
                        {order.invoice_number ? ` · Invoice ${order.invoice_number}` : ''}
                      </p>
                    </div>

                    <div className="text-right">
                      <p className="font-mono tabular-nums text-base font-bold">
                        {formatRupees(order.estimated_total_paisa)}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Incl. GST
                      </p>
                    </div>
                  </div>

                  {/* Line Items + Live Stock Check */}
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs sm:text-sm border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 dark:border-slate-800 text-left text-xs text-slate-500 dark:text-slate-400">
                          <th className="py-2 pr-3 font-medium">Product</th>
                          <th className="py-2 px-3 font-medium text-right">Requested</th>
                          <th className="py-2 px-3 font-medium text-right">Available FG</th>
                          <th className="py-2 px-3 font-medium text-right">Rate (₹)</th>
                          <th className="py-2 px-3 font-medium text-right">Taxable</th>
                          <th className="py-2 pl-3 font-medium text-right">Stock Coverage</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                        {order.lines.map((line) => (
                          <tr key={line.id}>
                            <td className="py-2.5 pr-3 font-medium">{line.product_name}</td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                              {isEditing ? (
                                <input
                                  type="number"
                                  min={1}
                                  value={editQtyMap[line.id] ?? fromMilli(line.qty_milli)}
                                  onChange={(e) =>
                                    setEditQtyMap((prev) => ({
                                      ...prev,
                                      [line.id]: Number(e.target.value),
                                    }))
                                  }
                                  className="w-20 px-2 py-1 text-right rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                                />
                              ) : (
                                formatQty(line.qty_milli, line.unit)
                              )}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                              {formatQty(line.available_stock_milli, line.unit)}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                              {isEditing ? (
                                <input
                                  type="number"
                                  min={1}
                                  step="0.5"
                                  value={editPriceMap[line.id] ?? line.unit_price_paisa / 100}
                                  onChange={(e) =>
                                    setEditPriceMap((prev) => ({
                                      ...prev,
                                      [line.id]: Number(e.target.value),
                                    }))
                                  }
                                  className="w-20 px-2 py-1 text-right rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                                />
                              ) : (
                                formatRupees(line.unit_price_paisa)
                              )}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                              {formatRupees(line.taxablePaisa)}
                            </td>
                            <td className="py-2.5 pl-3 text-right">
                              {line.shortage_milli > 0 && isPending ? (
                                <span className="inline-flex items-center gap-1 text-xs font-semibold text-red-600 dark:text-red-400">
                                  <AlertTriangle className="w-3.5 h-3.5" />
                                  Shortage: {formatQty(line.shortage_milli, line.unit)}
                                </span>
                              ) : (
                                <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                                  Covered
                                </span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {order.has_shortage && isPending && (
                    <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 text-xs text-red-800 dark:text-red-200 flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                      <span>
                        Insufficient finished-goods stock for full fulfillment. Reduce quantity to available stock or log a new production batch before invoicing.
                        {order.state_code !== '33' ? ' Note: Inter-state IGST (5%) will apply when invoiced.' : ''}
                      </span>
                    </div>
                  )}

                  {isPending && (
                    <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                      {isEditing ? (
                        <>
                          <button
                            type="button"
                            onClick={() => setEditingOrderId(null)}
                            className="min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSaveOrderEdits(order)}
                            className="min-h-[38px] px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold"
                          >
                            Save Edits
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => startEditOrder(order)}
                            className="min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
                          >
                            Edit Qty / Price
                          </button>
                          <button
                            type="button"
                            disabled={busyOrderId === order.id}
                            onClick={() => handleRejectOrder(order)}
                            className="min-h-[38px] px-3 py-1.5 rounded-lg border border-red-200 dark:border-red-900 text-xs font-medium text-red-700 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/40 disabled:opacity-40 flex items-center gap-1"
                          >
                            <X className="w-3.5 h-3.5" />
                            Reject
                          </button>
                          <button
                            type="button"
                            disabled={order.has_shortage || busyOrderId === order.id}
                            onClick={() => handleInvoiceAndDispatch(order, false)}
                            className="min-h-[38px] px-3 py-1.5 rounded-lg border border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-300 text-xs font-semibold hover:bg-amber-50 dark:hover:bg-amber-950/40 disabled:opacity-40 flex items-center gap-1"
                          >
                            <Check className="w-3.5 h-3.5" />
                            Approve & GST Invoice
                          </button>
                          <button
                            type="button"
                            disabled={order.has_shortage || busyOrderId === order.id}
                            onClick={() => handleInvoiceAndDispatch(order, true)}
                            className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold disabled:opacity-40 flex items-center gap-1.5"
                          >
                            <Truck className="w-3.5 h-3.5" />
                            {busyOrderId === order.id ? 'Processing...' : 'Invoice & Dispatch Now'}
                          </button>
                        </>
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {tab === 'invoices' && (
        <div className="space-y-4">
          {invoices.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center text-sm text-slate-500 dark:text-slate-400">
              No GST invoices raised yet. Approve an incoming order to generate a GST tax invoice.
            </div>
          ) : (
            invoices.map((inv) => (
              <div
                key={inv.id}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-sm font-semibold">
                      <span className="font-mono">{inv.invoice_number}</span>
                      <span aria-hidden="true" className="text-slate-400">·</span>
                      <span>{inv.customer_name}</span>
                      <span aria-hidden="true" className="text-slate-400">·</span>
                      <span
                        className={`text-xs font-semibold capitalize ${
                          inv.status === 'dispatched'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : inv.status === 'cancelled'
                            ? 'text-red-600 dark:text-red-400'
                            : 'text-amber-700 dark:text-amber-400'
                        }`}
                      >
                        {inv.status}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                      Date: {inv.invoice_date} · Place of Supply: {inv.place_of_supply_name} ({inv.place_of_supply_code}) ·{' '}
                      {inv.supply_type === 'INTRA_STATE' ? 'CGST + SGST' : 'IGST'}
                      {inv.credit_note_number ? ` · Cancelled via ${inv.credit_note_number}` : ''}
                    </p>
                  </div>

                  <div className="text-right font-mono tabular-nums">
                    <p className="text-base font-bold">{formatRupees(inv.total_paisa)}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Paid {formatRupees(inv.paid_paisa)} · Due{' '}
                      <span className={inv.outstanding_paisa > 0 ? 'text-amber-700 dark:text-amber-400 font-semibold' : ''}>
                        {formatRupees(inv.outstanding_paisa)}
                      </span>
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs font-mono tabular-nums">
                  <div>
                    <span className="text-slate-500 dark:text-slate-400 block font-sans">Taxable Value</span>
                    <span className="font-semibold">{formatRupees(inv.taxable_paisa)}</span>
                  </div>
                  <div>
                    <span className="text-slate-500 dark:text-slate-400 block font-sans">CGST (2.5%)</span>
                    <span className="font-semibold">{formatRupees(inv.cgst_paisa)}</span>
                  </div>
                  <div>
                    <span className="text-slate-500 dark:text-slate-400 block font-sans">SGST (2.5%)</span>
                    <span className="font-semibold">{formatRupees(inv.sgst_paisa)}</span>
                  </div>
                  <div>
                    <span className="text-slate-500 dark:text-slate-400 block font-sans">IGST (5%)</span>
                    <span className="font-semibold">{formatRupees(inv.igst_paisa)}</span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                  {factory && (
                    <>
                      <button
                        type="button"
                        onClick={() => downloadGstInvoicePdf(inv, factory)}
                        className="min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1.5"
                      >
                        <FileDown className="w-3.5 h-3.5" />
                        <span>Download PDF</span>
                      </button>
                      <a
                        href={buildWhatsAppInvoiceShareUrl(inv, factory)}
                        target="_blank"
                        rel="noreferrer"
                        className="min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1.5"
                      >
                        <MessageCircle className="w-3.5 h-3.5 text-emerald-600" />
                        <span>WhatsApp Share</span>
                      </a>
                    </>
                  )}

                  {inv.status === 'invoiced' && (
                    <button
                      type="button"
                      onClick={() => handleDispatchInvoice(inv)}
                      className="min-h-[38px] px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold flex items-center gap-1.5"
                    >
                      <Truck className="w-3.5 h-3.5" />
                      <span>Record Dispatch</span>
                    </button>
                  )}

                  {inv.status !== 'cancelled' && inv.outstanding_paisa > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setPayingInvoice(inv);
                        setPayAmount(String(inv.outstanding_paisa / 100));
                      }}
                      className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold flex items-center gap-1.5"
                    >
                      <IndianRupee className="w-3.5 h-3.5" />
                      <span>Record Payment</span>
                    </button>
                  )}

                  {inv.status !== 'cancelled' && (
                    <button
                      type="button"
                      onClick={() => handleCreditNote(inv)}
                      className="min-h-[38px] px-3 py-1.5 rounded-lg border border-red-200 dark:border-red-900 text-xs font-medium text-red-700 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/40 flex items-center gap-1"
                    >
                      <Ban className="w-3.5 h-3.5" />
                      <span>Cancel (Credit Note)</span>
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Record Payment Modal */}
      {payingInvoice && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleRecordPayment}
            className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-semibold">
                Record Payment · {payingInvoice.invoice_number}
              </h3>
              <button
                type="button"
                onClick={() => setPayingInvoice(null)}
                className="p-1 text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Customer: {payingInvoice.customer_name} · Outstanding:{' '}
              <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                {formatRupees(payingInvoice.outstanding_paisa)}
              </span>
            </p>
            <div>
              <label className="block text-xs font-medium mb-1">Amount Received (₹)</label>
              <input
                type="number"
                step="0.01"
                min="1"
                max={payingInvoice.outstanding_paisa / 100}
                value={payAmount}
                onChange={(e) => setPayAmount(e.target.value)}
                required
                className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">Payment Mode</label>
                <select
                  value={payMode}
                  onChange={(e) => setPayMode(e.target.value)}
                  className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                >
                  <option>UPI / NEFT</option>
                  <option>Cheque</option>
                  <option>Cash</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Reference No.</label>
                <input
                  type="text"
                  value={payRef}
                  onChange={(e) => setPayRef(e.target.value)}
                  placeholder="UTR / Chq #"
                  className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setPayingInvoice(null)}
                className="min-h-[40px] px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="min-h-[40px] px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold"
              >
                Save Receipt
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
