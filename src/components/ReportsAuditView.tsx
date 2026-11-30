import React, { useEffect, useState } from 'react';
import { FileCode2, FileDown, FileSpreadsheet } from 'lucide-react';
import { apiFetch } from '../api';
import type { FactorySettings } from '../types';
import { formatPct, formatQty, formatRupees, fromMilli } from '../utils/format';
import {
  downloadCsv,
  downloadMonthlyReportPdf,
  downloadTextFile,
} from '../utils/export';

interface MonthlyReportPayload {
  range: { from: string; to: string };
  factory: FactorySettings;
  salesRegister: Array<Record<string, unknown>>;
  customerWiseSales: Array<Record<string, unknown>>;
  productWiseSales: Array<Record<string, unknown>>;
  gstSummary: {
    bySupplyType: Array<Record<string, unknown>>;
    hsnSummary: Array<Record<string, unknown>>;
  };
  purchaseRegister: Array<Record<string, unknown>>;
  stockSummary: Array<Record<string, unknown>>;
  stockLedger: Array<Record<string, unknown>>;
  productionReport: Array<Record<string, unknown>>;
  payments: Array<Record<string, unknown>>;
  receivablesAgeing: Array<Record<string, unknown>>;
  auditTrail: Array<Record<string, unknown>>;
  tallyXml: string;
}

type ReportTab = 'sales' | 'gst' | 'purchases' | 'stock' | 'production' | 'receivables' | 'audit';

export const ReportsAuditView: React.FC = () => {
  const [fromDate, setFromDate] = useState('2026-11-01');
  const [toDate, setToDate] = useState('2026-12-31');
  const [data, setData] = useState<MonthlyReportPayload | null>(null);
  const [activeTab, setActiveTab] = useState<ReportTab>('sales');
  const [loading, setLoading] = useState(true);

  const loadReports = async () => {
    setLoading(true);
    try {
      const res = await apiFetch<MonthlyReportPayload>(
        `/api/reports/monthly?from=${encodeURIComponent(fromDate)}&to=${encodeURIComponent(toDate)}`
      );
      setData(res);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadReports();
  }, [fromDate, toDate]);

  const handleExportActiveCsv = () => {
    if (!data) return;
    if (activeTab === 'sales') {
      downloadCsv(
        `sales_register_${fromDate}_${toDate}.csv`,
        ['Invoice No', 'Date', 'Customer', 'State', 'Supply Type', 'Taxable (Rs)', 'CGST (Rs)', 'SGST (Rs)', 'IGST (Rs)', 'Total (Rs)', 'Paid (Rs)', 'Outstanding (Rs)', 'Status'],
        data.salesRegister.map((r) => [
          String(r.invoice_number),
          String(r.invoice_date),
          String(r.customer_name),
          String(r.place_of_supply_name),
          String(r.supply_type),
          (Number(r.taxable_paisa) / 100).toFixed(2),
          (Number(r.cgst_paisa) / 100).toFixed(2),
          (Number(r.sgst_paisa) / 100).toFixed(2),
          (Number(r.igst_paisa) / 100).toFixed(2),
          (Number(r.total_paisa) / 100).toFixed(2),
          (Number(r.paid_paisa) / 100).toFixed(2),
          (Number(r.outstanding_paisa) / 100).toFixed(2),
          String(r.status),
        ])
      );
    } else if (activeTab === 'gst') {
      downloadCsv(
        `gstr_summary_${fromDate}_${toDate}.csv`,
        ['Supply Type', 'Docs', 'Taxable (Rs)', 'CGST (Rs)', 'SGST (Rs)', 'IGST (Rs)', 'Total (Rs)'],
        data.gstSummary.bySupplyType.map((r) => [
          String(r.supply_type),
          Number(r.doc_count),
          (Number(r.taxable_paisa) / 100).toFixed(2),
          (Number(r.cgst_paisa) / 100).toFixed(2),
          (Number(r.sgst_paisa) / 100).toFixed(2),
          (Number(r.igst_paisa) / 100).toFixed(2),
          (Number(r.total_paisa) / 100).toFixed(2),
        ])
      );
    } else if (activeTab === 'purchases') {
      downloadCsv(
        `purchase_register_${fromDate}_${toDate}.csv`,
        ['PO No', 'Date', 'Supplier', 'Item', 'Qty', 'Unit', 'Rate (Rs)', 'Total (Rs)'],
        data.purchaseRegister.map((r) => [
          String(r.purchase_number),
          String(r.purchase_date),
          String(r.supplier_name),
          String(r.item_name),
          fromMilli(Number(r.qty_milli)),
          String(r.unit),
          (Number(r.rate_paisa) / 100).toFixed(2),
          (Number(r.total_amount_paisa) / 100).toFixed(2),
        ])
      );
    } else if (activeTab === 'stock') {
      downloadCsv(
        `stock_summary_${fromDate}_${toDate}.csv`,
        ['SKU', 'Item', 'Type', 'Unit', 'Opening', 'Receipts', 'Issues/Sales', 'Adjustments', 'Closing'],
        data.stockSummary.map((r) => [
          String(r.sku),
          String(r.name),
          String(r.item_type),
          String(r.unit),
          fromMilli(Number(r.opening_milli)),
          fromMilli(Number(r.receipts_milli)),
          fromMilli(Number(r.issues_sales_milli)),
          fromMilli(Number(r.adjustments_milli)),
          fromMilli(Number(r.closing_milli)),
        ])
      );
    } else if (activeTab === 'production') {
      downloadCsv(
        `production_variance_${fromDate}_${toDate}.csv`,
        ['Run No', 'Date', 'Product', 'Expected Pkts', 'Actual Pkts', 'Yield Variance %', 'Material Cost (Rs)', 'Overheads (Rs)', 'Cost/Pkt (Rs)'],
        data.productionReport.map((r) => [
          String(r.run_number),
          String(r.run_date),
          String(r.product_name),
          fromMilli(Number(r.expected_output_milli)),
          fromMilli(Number(r.actual_output_milli)),
          Number(r.yield_variance_pct).toFixed(2),
          (Number(r.material_cost_paisa) / 100).toFixed(2),
          ((Number(r.labour_cost_paisa) + Number(r.overhead_cost_paisa)) / 100).toFixed(2),
          (Number(r.cost_per_packet_paisa) / 100).toFixed(2),
        ])
      );
    } else if (activeTab === 'receivables') {
      downloadCsv(
        `receivables_ageing_${fromDate}_${toDate}.csv`,
        ['Customer', '0-30 Days (Rs)', '31-60 Days (Rs)', '61-90 Days (Rs)', '90+ Days (Rs)', 'Total Outstanding (Rs)'],
        data.receivablesAgeing.map((r) => [
          String(r.customer_name),
          (Number(r.bucket_0_30) / 100).toFixed(2),
          (Number(r.bucket_31_60) / 100).toFixed(2),
          (Number(r.bucket_61_90) / 100).toFixed(2),
          (Number(r.bucket_90_plus) / 100).toFixed(2),
          (Number(r.total_outstanding) / 100).toFixed(2),
        ])
      );
    }
  };

  const handleExportPdf = () => {
    if (!data) return;
    downloadMonthlyReportPdf('Monthly Auditor Report', data.factory, data.range, [
      {
        heading: '1. Sales Register',
        headers: ['Invoice', 'Date', 'Customer', 'Supply', 'Taxable', 'CGST', 'SGST', 'IGST', 'Total', 'Due'],
        rows: data.salesRegister.map((r) => [
          String(r.invoice_number),
          String(r.invoice_date),
          String(r.customer_name),
          String(r.supply_type),
          (Number(r.taxable_paisa) / 100).toFixed(2),
          (Number(r.cgst_paisa) / 100).toFixed(2),
          (Number(r.sgst_paisa) / 100).toFixed(2),
          (Number(r.igst_paisa) / 100).toFixed(2),
          (Number(r.total_paisa) / 100).toFixed(2),
          (Number(r.outstanding_paisa) / 100).toFixed(2),
        ]),
      },
      {
        heading: '2. Stock Summary (Opening + Receipts - Issues +/- Adj = Closing)',
        headers: ['Item', 'Type', 'Opening', 'Receipts', 'Issues/Sales', 'Closing', 'Unit'],
        rows: data.stockSummary.map((r) => [
          String(r.name),
          String(r.item_type),
          fromMilli(Number(r.opening_milli)),
          fromMilli(Number(r.receipts_milli)),
          fromMilli(Number(r.issues_sales_milli)),
          fromMilli(Number(r.closing_milli)),
          String(r.unit),
        ]),
      },
      {
        heading: '3. Production Variance & Costing',
        headers: ['Run', 'Product', 'Expected', 'Actual', 'Yield Var %', 'Total Cost', 'Cost/Pkt'],
        rows: data.productionReport.map((r) => [
          String(r.run_number),
          String(r.product_name),
          fromMilli(Number(r.expected_output_milli)),
          fromMilli(Number(r.actual_output_milli)),
          `${Number(r.yield_variance_pct).toFixed(2)}%`,
          (Number(r.total_cost_paisa) / 100).toFixed(2),
          (Number(r.cost_per_packet_paisa) / 100).toFixed(2),
        ]),
      },
      {
        heading: '4. Receivables Ageing',
        headers: ['Customer', '0-30d', '31-60d', '61-90d', '90+d', 'Total Outstanding'],
        rows: data.receivablesAgeing.map((r) => [
          String(r.customer_name),
          (Number(r.bucket_0_30) / 100).toFixed(2),
          (Number(r.bucket_31_60) / 100).toFixed(2),
          (Number(r.bucket_61_90) / 100).toFixed(2),
          (Number(r.bucket_90_plus) / 100).toFixed(2),
          (Number(r.total_outstanding) / 100).toFixed(2),
        ]),
      },
    ]);
  };

  return (
    <div className="space-y-6">
      {/* Filter & Export Toolbar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <label className="flex items-center gap-2">
            <span className="text-slate-500 dark:text-slate-400">From</span>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="min-h-[38px] px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
            />
          </label>
          <label className="flex items-center gap-2">
            <span className="text-slate-500 dark:text-slate-400">To</span>
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="min-h-[38px] px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
            />
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportActiveCsv}
            disabled={!data}
            className="min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1.5"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
            <span>Export CSV / Excel</span>
          </button>
          <button
            type="button"
            onClick={() =>
              data && downloadTextFile(`tally_vouchers_${fromDate}_${toDate}.xml`, data.tallyXml)
            }
            disabled={!data}
            className="min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1.5"
          >
            <FileCode2 className="w-3.5 h-3.5 text-amber-600" />
            <span>Tally XML</span>
          </button>
          <button
            type="button"
            onClick={handleExportPdf}
            disabled={!data}
            className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold flex items-center gap-1.5"
          >
            <FileDown className="w-3.5 h-3.5" />
            <span>Auditor PDF</span>
          </button>
        </div>
      </div>

      {/* Report Sub-Tabs */}
      <div className="flex items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-800 rounded-lg overflow-x-auto">
        {(
          [
            ['sales', 'Sales Register'],
            ['gst', 'GSTR-1 / 3B Summary'],
            ['purchases', 'Purchase Register'],
            ['stock', 'Stock & Ledger'],
            ['production', 'Production Variance'],
            ['receivables', 'Receivables Ageing'],
            ['audit', 'Audit Trail'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setActiveTab(id)}
            className={`min-h-[36px] px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
              activeTab === id
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {loading || !data ? (
        <div className="h-64 rounded-xl bg-slate-200 dark:bg-slate-800 animate-pulse" />
      ) : (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          {activeTab === 'sales' && (
            <div className="p-5 space-y-6">
              <div>
                <h3 className="font-display text-sm font-semibold mb-3">Sales Register</h3>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs sm:text-sm border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 text-left text-xs text-slate-500">
                        <th className="py-2 pr-3">Invoice</th>
                        <th className="py-2 px-3">Date</th>
                        <th className="py-2 px-3">Customer</th>
                        <th className="py-2 px-3 text-right">Taxable</th>
                        <th className="py-2 px-3 text-right">CGST</th>
                        <th className="py-2 px-3 text-right">SGST</th>
                        <th className="py-2 px-3 text-right">IGST</th>
                        <th className="py-2 px-3 text-right">Total</th>
                        <th className="py-2 pl-3 text-right">Outstanding</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono tabular-nums">
                      {data.salesRegister.length === 0 ? (
                        <tr>
                          <td colSpan={9} className="py-6 text-center font-sans text-slate-500">
                            No sales invoices in this date range.
                          </td>
                        </tr>
                      ) : (
                        data.salesRegister.map((r) => (
                          <tr key={Number(r.id)}>
                            <td className="py-2.5 pr-3 font-semibold">{String(r.invoice_number)}</td>
                            <td className="py-2.5 px-3 font-sans">{String(r.invoice_date)}</td>
                            <td className="py-2.5 px-3 font-sans">{String(r.customer_name)}</td>
                            <td className="py-2.5 px-3 text-right">{formatRupees(Number(r.taxable_paisa))}</td>
                            <td className="py-2.5 px-3 text-right">{formatRupees(Number(r.cgst_paisa))}</td>
                            <td className="py-2.5 px-3 text-right">{formatRupees(Number(r.sgst_paisa))}</td>
                            <td className="py-2.5 px-3 text-right">{formatRupees(Number(r.igst_paisa))}</td>
                            <td className="py-2.5 px-3 text-right font-semibold">{formatRupees(Number(r.total_paisa))}</td>
                            <td className="py-2.5 pl-3 text-right">{formatRupees(Number(r.outstanding_paisa))}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 pt-4 border-t border-slate-200 dark:border-slate-800">
                <div>
                  <h4 className="font-display text-xs font-semibold text-slate-500 mb-2">Customer-Wise Sales</h4>
                  <div className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                    {data.customerWiseSales.map((c) => (
                      <div key={Number(c.customer_id)} className="py-2 flex justify-between">
                        <span>{String(c.customer_name)} ({String(c.state_name)})</span>
                        <span className="font-mono tabular-nums font-semibold">{formatRupees(Number(c.total_paisa))}</span>
                      </div>
                    ))}
                  </div>
                </div>
                <div>
                  <h4 className="font-display text-xs font-semibold text-slate-500 mb-2">Product-Wise Sales</h4>
                  <div className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                    {data.productWiseSales.map((p) => (
                      <div key={Number(p.product_id)} className="py-2 flex justify-between">
                        <span>{String(p.product_name)} ({fromMilli(Number(p.total_qty_milli))} pkts)</span>
                        <span className="font-mono tabular-nums font-semibold">{formatRupees(Number(p.total_paisa))}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'gst' && (
            <div className="p-5 space-y-6">
              <div>
                <h3 className="font-display text-sm font-semibold mb-3">
                  GSTR-3B Outward Supplies Summary (Table 3.1a)
                </h3>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs sm:text-sm border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 text-left text-xs text-slate-500">
                        <th className="py-2 pr-3">Supply Category</th>
                        <th className="py-2 px-3 text-right">Invoices</th>
                        <th className="py-2 px-3 text-right">Taxable Value</th>
                        <th className="py-2 px-3 text-right">CGST</th>
                        <th className="py-2 px-3 text-right">SGST</th>
                        <th className="py-2 px-3 text-right">IGST</th>
                        <th className="py-2 pl-3 text-right">Invoice Total</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono tabular-nums">
                      {data.gstSummary.bySupplyType.map((g) => (
                        <tr key={String(g.supply_type)}>
                          <td className="py-2.5 pr-3 font-sans font-medium">
                            {g.supply_type === 'INTRA_STATE' ? 'Intra-State (Tamil Nadu)' : 'Inter-State (IGST)'}
                          </td>
                          <td className="py-2.5 px-3 text-right">{Number(g.doc_count)}</td>
                          <td className="py-2.5 px-3 text-right">{formatRupees(Number(g.taxable_paisa))}</td>
                          <td className="py-2.5 px-3 text-right">{formatRupees(Number(g.cgst_paisa))}</td>
                          <td className="py-2.5 px-3 text-right">{formatRupees(Number(g.sgst_paisa))}</td>
                          <td className="py-2.5 px-3 text-right">{formatRupees(Number(g.igst_paisa))}</td>
                          <td className="py-2.5 pl-3 text-right font-semibold">{formatRupees(Number(g.total_paisa))}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
                <h3 className="font-display text-sm font-semibold mb-3">
                  GSTR-1 HSN-Wise Summary
                </h3>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs sm:text-sm border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 text-left text-xs text-slate-500">
                        <th className="py-2 pr-3">HSN</th>
                        <th className="py-2 px-3">Description</th>
                        <th className="py-2 px-3 text-right">Qty (Pkts)</th>
                        <th className="py-2 px-3 text-right">Taxable</th>
                        <th className="py-2 px-3 text-right">CGST</th>
                        <th className="py-2 px-3 text-right">SGST</th>
                        <th className="py-2 pl-3 text-right">IGST</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono tabular-nums">
                      {data.gstSummary.hsnSummary.map((h, idx) => (
                        <tr key={idx}>
                          <td className="py-2.5 pr-3">{String(h.hsn_code)}</td>
                          <td className="py-2.5 px-3 font-sans">{String(h.description)}</td>
                          <td className="py-2.5 px-3 text-right">{fromMilli(Number(h.qty_milli))}</td>
                          <td className="py-2.5 px-3 text-right">{formatRupees(Number(h.taxable_paisa))}</td>
                          <td className="py-2.5 px-3 text-right">{formatRupees(Number(h.cgst_paisa))}</td>
                          <td className="py-2.5 px-3 text-right">{formatRupees(Number(h.sgst_paisa))}</td>
                          <td className="py-2.5 pl-3 text-right">{formatRupees(Number(h.igst_paisa))}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'purchases' && (
            <div className="p-5">
              <h3 className="font-display text-sm font-semibold mb-3">Purchase Register</h3>
              <div className="overflow-x-auto">
                <table className="w-full text-xs sm:text-sm border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-left text-xs text-slate-500">
                      <th className="py-2 pr-3">PO No</th>
                      <th className="py-2 px-3">Date</th>
                      <th className="py-2 px-3">Supplier</th>
                      <th className="py-2 px-3">Item</th>
                      <th className="py-2 px-3 text-right">Qty</th>
                      <th className="py-2 px-3 text-right">Rate</th>
                      <th className="py-2 pl-3 text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono tabular-nums">
                    {data.purchaseRegister.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-6 text-center font-sans text-slate-500">
                          No purchases recorded in this period.
                        </td>
                      </tr>
                    ) : (
                      data.purchaseRegister.map((p, i) => (
                        <tr key={i}>
                          <td className="py-2.5 pr-3 font-semibold">{String(p.purchase_number)}</td>
                          <td className="py-2.5 px-3 font-sans">{String(p.purchase_date)}</td>
                          <td className="py-2.5 px-3 font-sans">{String(p.supplier_name)}</td>
                          <td className="py-2.5 px-3 font-sans">{String(p.item_name)}</td>
                          <td className="py-2.5 px-3 text-right">{formatQty(Number(p.qty_milli), String(p.unit))}</td>
                          <td className="py-2.5 px-3 text-right">{formatRupees(Number(p.rate_paisa))}</td>
                          <td className="py-2.5 pl-3 text-right font-semibold">{formatRupees(Number(p.total_amount_paisa))}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeTab === 'stock' && (
            <div className="p-5">
              <h3 className="font-display text-sm font-semibold mb-3">
                Stock Summary (Raw, Packaging & Finished Goods)
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full text-xs sm:text-sm border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-left text-xs text-slate-500">
                      <th className="py-2 pr-3">Item</th>
                      <th className="py-2 px-3">Category</th>
                      <th className="py-2 px-3 text-right">Opening</th>
                      <th className="py-2 px-3 text-right">Receipts</th>
                      <th className="py-2 px-3 text-right">Issues / Sales</th>
                      <th className="py-2 px-3 text-right">Adj.</th>
                      <th className="py-2 pl-3 text-right">Closing</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono tabular-nums">
                    {data.stockSummary.map((s) => (
                      <tr key={Number(s.id)}>
                        <td className="py-2.5 pr-3 font-sans font-medium">{String(s.name)}</td>
                        <td className="py-2.5 px-3 font-sans capitalize text-slate-500">{String(s.item_type)}</td>
                        <td className="py-2.5 px-3 text-right">{fromMilli(Number(s.opening_milli))}</td>
                        <td className="py-2.5 px-3 text-right">{fromMilli(Number(s.receipts_milli))}</td>
                        <td className="py-2.5 px-3 text-right">{fromMilli(Number(s.issues_sales_milli))}</td>
                        <td className="py-2.5 px-3 text-right">{fromMilli(Number(s.adjustments_milli))}</td>
                        <td className="py-2.5 pl-3 text-right font-bold">
                          {formatQty(Number(s.closing_milli), String(s.unit))}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeTab === 'production' && (
            <div className="p-5 space-y-4">
              <h3 className="font-display text-sm font-semibold">
                Production Report (Planned vs Actual Consumption, Yield & Wastage)
              </h3>
              {data.productionReport.length === 0 ? (
                <p className="text-sm text-slate-500 py-4">No production runs in this period.</p>
              ) : (
                data.productionReport.map((r) => (
                  <div key={Number(r.id)} className="border border-slate-200 dark:border-slate-800 rounded-lg p-4 space-y-2 text-sm">
                    <div className="flex flex-wrap justify-between gap-2 font-semibold">
                      <span className="font-mono">{String(r.run_number)} · {String(r.product_name)}</span>
                      <span className="font-mono tabular-nums">
                        Yield: {fromMilli(Number(r.actual_output_milli))} / {fromMilli(Number(r.expected_output_milli))} pkts ({formatPct(Number(r.yield_variance_pct))}) · Cost/Pkt: {formatRupees(Number(r.cost_per_packet_paisa))}
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 text-xs pt-2 border-t border-slate-100 dark:border-slate-800">
                      {(r.consumptions as Array<Record<string, unknown>>).map((c) => (
                        <div key={Number(c.id)} className="flex justify-between font-mono tabular-nums">
                          <span className="font-sans text-slate-600 dark:text-slate-400">{String(c.material_name)}</span>
                          <span className={Number(c.variance_flagged) ? 'text-red-600 font-semibold' : ''}>
                            {fromMilli(Number(c.total_consumed_milli))}/{fromMilli(Number(c.planned_qty_milli))} {String(c.unit)} ({formatPct(Number(c.variance_pct))})
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {activeTab === 'receivables' && (
            <div className="p-5 space-y-6">
              <div>
                <h3 className="font-display text-sm font-semibold mb-3">
                  Customer Outstanding & Ageing Buckets
                </h3>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs sm:text-sm border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 text-left text-xs text-slate-500">
                        <th className="py-2 pr-3">Customer</th>
                        <th className="py-2 px-3 text-right">0–30 Days</th>
                        <th className="py-2 px-3 text-right">31–60 Days</th>
                        <th className="py-2 px-3 text-right">61–90 Days</th>
                        <th className="py-2 px-3 text-right">90+ Days</th>
                        <th className="py-2 pl-3 text-right">Total Due</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono tabular-nums">
                      {data.receivablesAgeing.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="py-6 text-center font-sans text-slate-500">
                            No pending customer receivables.
                          </td>
                        </tr>
                      ) : (
                        data.receivablesAgeing.map((a) => (
                          <tr key={Number(a.customer_id)}>
                            <td className="py-2.5 pr-3 font-sans font-medium">{String(a.customer_name)}</td>
                            <td className="py-2.5 px-3 text-right">{formatRupees(Number(a.bucket_0_30))}</td>
                            <td className="py-2.5 px-3 text-right">{formatRupees(Number(a.bucket_31_60))}</td>
                            <td className="py-2.5 px-3 text-right">{formatRupees(Number(a.bucket_61_90))}</td>
                            <td className="py-2.5 px-3 text-right">{formatRupees(Number(a.bucket_90_plus))}</td>
                            <td className="py-2.5 pl-3 text-right font-bold">{formatRupees(Number(a.total_outstanding))}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
                <h4 className="font-display text-xs font-semibold text-slate-500 mb-2">
                  Collections / Payment Receipts
                </h4>
                <div className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                  {data.payments.map((p) => (
                    <div key={Number(p.id)} className="py-2 flex justify-between font-mono tabular-nums">
                      <span className="font-sans">
                        {String(p.receipt_number)} · {String(p.customer_name)} ({String(p.invoice_number)}) · {String(p.payment_mode)}
                      </span>
                      <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                        {formatRupees(Number(p.amount_paisa))}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'audit' && (
            <div className="p-5">
              <h3 className="font-display text-sm font-semibold mb-3">
                System Audit Trail (User & Timestamped Mutations)
              </h3>
              <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {data.auditTrail.map((log) => (
                  <div key={Number(log.id)} className="py-2.5 flex flex-wrap justify-between gap-2">
                    <div>
                      <span className="font-mono font-semibold">{String(log.action)}</span>
                      <span className="text-slate-500 ml-2">
                        by {String(log.username)} on {String(log.entity_type)} #{String(log.entity_id ?? '')}
                      </span>
                    </div>
                    <span className="font-mono text-slate-400">{String(log.created_at)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
