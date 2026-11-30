import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { FactorySettings, InvoiceRecord } from '../types';
import { formatQty } from './format';

function plainRupees(paisa: number): string {
  const sign = paisa < 0 ? '-' : '';
  const abs = Math.abs(paisa) / 100;
  return `${sign}Rs. ${abs.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function downloadCsv(filename: string, headers: string[], rows: Array<Array<string | number>>): void {
  const escape = (val: string | number) => {
    const s = String(val ?? '');
    if (s.includes(',') || s.includes('"') || s.includes('\n')) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };
  const csvContent =
    '\uFEFF' +
    [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))].join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function downloadTextFile(filename: string, content: string, mime = 'application/xml'): void {
  const blob = new Blob([content], { type: `${mime};charset=utf-8;` });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function downloadGstInvoicePdf(invoice: InvoiceRecord, factory: FactorySettings): void {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });

  doc.setFontSize(16);
  doc.setFont('helvetica', 'bold');
  doc.text('TAX INVOICE', 40, 46);

  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.text(`Invoice No: ${invoice.invoice_number}`, 390, 42);
  doc.text(`Date: ${invoice.invoice_date}`, 390, 56);
  doc.text(`FY: ${invoice.financial_year}  |  Status: ${invoice.status.toUpperCase()}`, 390, 70);

  doc.setDrawColor(200);
  doc.line(40, 82, 555, 82);

  // Seller block
  doc.setFont('helvetica', 'bold');
  doc.text(factory.name, 40, 102);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(`GSTIN: ${factory.gstin}   |   State: ${factory.state_name} (${factory.state_code})`, 40, 116);
  doc.text(factory.address, 40, 130, { maxWidth: 250 });

  // Buyer block
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text(`Bill To: ${invoice.customer_name}`, 310, 102);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(`GSTIN: ${invoice.customer_gstin || 'Unregistered'}`, 310, 116);
  doc.text(`Place of Supply: ${invoice.place_of_supply_name} (${invoice.place_of_supply_code})`, 310, 130);
  doc.text(invoice.customer_address || invoice.city, 310, 144, { maxWidth: 245 });

  const tableRows = invoice.lines.map((l, idx) => [
    String(idx + 1),
    l.product_name,
    l.hsn_code,
    formatQty(l.qty_milli, l.unit),
    plainRupees(l.unit_price_paisa),
    `${(l.gst_rate_bps / 100).toFixed(1)}%`,
    plainRupees(l.taxable_paisa),
    plainRupees(l.cgst_paisa),
    plainRupees(l.sgst_paisa),
    plainRupees(l.igst_paisa),
    plainRupees(l.total_paisa),
  ]);

  autoTable(doc, {
    startY: 175,
    head: [['#', 'Item Description', 'HSN', 'Qty', 'Rate', 'GST', 'Taxable', 'CGST', 'SGST', 'IGST', 'Total']],
    body: tableRows,
    styles: { fontSize: 8, cellPadding: 5 },
    headStyles: { fillColor: [30, 41, 59], textColor: 255 },
    columnStyles: {
      3: { halign: 'right' },
      4: { halign: 'right' },
      5: { halign: 'right' },
      6: { halign: 'right' },
      7: { halign: 'right' },
      8: { halign: 'right' },
      9: { halign: 'right' },
      10: { halign: 'right' },
    },
  });

  const finalY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 300;
  let y = finalY + 24;

  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.text(`Supply Type: ${invoice.supply_type === 'INTRA_STATE' ? 'Intra-State (CGST + SGST)' : 'Inter-State (IGST)'}`, 40, y);
  doc.text(`Taxable Value: ${plainRupees(invoice.taxable_paisa)}`, 360, y);
  y += 16;
  if (invoice.supply_type === 'INTRA_STATE') {
    doc.text(`CGST: ${plainRupees(invoice.cgst_paisa)}`, 360, y);
    y += 16;
    doc.text(`SGST: ${plainRupees(invoice.sgst_paisa)}`, 360, y);
  } else {
    doc.text(`IGST: ${plainRupees(invoice.igst_paisa)}`, 360, y);
  }
  y += 18;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text(`Grand Total: ${plainRupees(invoice.total_paisa)}`, 360, y);

  y += 18;
  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.text(`Paid: ${plainRupees(invoice.paid_paisa)}   |   Balance Due: ${plainRupees(invoice.outstanding_paisa)}`, 360, y);

  if (invoice.credit_note_number) {
    y += 24;
    doc.setTextColor(180, 30, 30);
    doc.setFont('helvetica', 'bold');
    doc.text(`CANCELLED VIA CREDIT NOTE: ${invoice.credit_note_number} (${invoice.credit_note_reason || ''})`, 40, y);
    doc.setTextColor(0);
  }

  doc.setFontSize(8);
  doc.text(`Order Ref: ${invoice.order_number}   |   Generated by Kaveri Crunch ERP`, 40, 780);
  doc.save(`${invoice.invoice_number.replace(/\//g, '-')}.pdf`);
}

export function downloadMonthlyReportPdf(
  title: string,
  factory: FactorySettings,
  dateRange: { from: string; to: string },
  sections: Array<{
    heading: string;
    headers: string[];
    rows: Array<Array<string | number>>;
  }>
): void {
  const doc = new jsPDF({ unit: 'pt', format: 'a4', orientation: 'landscape' });
  doc.setFontSize(14);
  doc.setFont('helvetica', 'bold');
  doc.text(`${factory.name} — ${title}`, 40, 36);
  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.text(`GSTIN: ${factory.gstin}   |   Period: ${dateRange.from} to ${dateRange.to}`, 40, 52);

  let startY = 72;
  for (const sec of sections) {
    if (startY > 480) {
      doc.addPage();
      startY = 40;
    }
    doc.setFontSize(11);
    doc.setFont('helvetica', 'bold');
    doc.text(sec.heading, 40, startY);
    autoTable(doc, {
      startY: startY + 8,
      head: [sec.headers],
      body: sec.rows.length > 0 ? sec.rows : [['No records in selected period']],
      styles: { fontSize: 8, cellPadding: 4 },
      headStyles: { fillColor: [30, 41, 59], textColor: 255 },
    });
    startY = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? startY + 60) + 26;
  }

  doc.save(`Auditor_Report_${dateRange.from}_to_${dateRange.to}.pdf`);
}

export function buildWhatsAppInvoiceShareUrl(invoice: InvoiceRecord, factory: FactorySettings): string {
  const text = [
    `*${factory.name}* (GSTIN: ${factory.gstin})`,
    `Tax Invoice: *${invoice.invoice_number}* (${invoice.invoice_date})`,
    `Customer: ${invoice.customer_name}`,
    `Taxable: Rs.${(invoice.taxable_paisa / 100).toFixed(2)}`,
    invoice.supply_type === 'INTRA_STATE'
      ? `CGST: Rs.${(invoice.cgst_paisa / 100).toFixed(2)} | SGST: Rs.${(invoice.sgst_paisa / 100).toFixed(2)}`
      : `IGST: Rs.${(invoice.igst_paisa / 100).toFixed(2)}`,
    `*Total: Rs.${(invoice.total_paisa / 100).toFixed(2)}*`,
    `Balance Due: Rs.${(invoice.outstanding_paisa / 100).toFixed(2)}`,
  ].join('\n');
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}
