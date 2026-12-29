import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { PaymentTransaction, Promotion } from '../types';

export function todayISO(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function addDaysISO(baseISO: string, days: number): string {
  const [y, m, d] = baseISO.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + days);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

export function formatCurrency(amount: number, symbol = '₹'): string {
  const num = Number.isFinite(amount) ? amount : 0;
  return `${symbol}${num.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
}

export function formatDisplayDate(iso: string): string {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso || '—';
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatDisplayTime(hhmm: string): string {
  if (!hhmm || !/^\d{2}:\d{2}$/.test(hhmm)) return hhmm || '—';
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr);
  const suffix = h >= 12 ? 'PM' : 'AM';
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return `${hour12}:${mStr} ${suffix}`;
}

export function formatFileSize(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function isPaymentOverdue(promo: Promotion, overdueDays = 1): boolean {
  if (promo.amountPending <= 0) return false;
  if (promo.promotionStatus === 'Cancelled') return false;
  const cutoff = addDaysISO(promo.promotionDate, Math.max(0, overdueDays - 1));
  return todayISO() > cutoff;
}

export function getDateRangeBounds(
  filter: 'today' | 'tomorrow' | 'week' | 'month' | 'custom' | 'all',
  customDate: string,
): { start: string; end: string } | null {
  const today = todayISO();
  if (filter === 'all') return null;
  if (filter === 'today') return { start: today, end: today };
  if (filter === 'tomorrow') {
    const tom = addDaysISO(today, 1);
    return { start: tom, end: tom };
  }
  if (filter === 'week') {
    return { start: today, end: addDaysISO(today, 6) };
  }
  if (filter === 'month') {
    const [y, m] = today.split('-').map(Number);
    const lastDay = new Date(y, m, 0).getDate();
    return {
      start: `${y}-${String(m).padStart(2, '0')}-01`,
      end: `${y}-${String(m).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`,
    };
  }
  if (filter === 'custom' && customDate) {
    return { start: customDate, end: customDate };
  }
  return null;
}

// ---------------------------------------------------------------------------
// Export Helpers (Excel, CSV, PDF)
// ---------------------------------------------------------------------------
function promotionExportRows(promotions: Promotion[]) {
  return promotions.map((p) => ({
    'Shop Name': p.shopName,
    'Promotion Date': p.promotionDate,
    'Promotion Time': p.promotionTime,
    Duration: p.duration,
    'Total Amount': p.promotionAmount,
    'Amount Received': p.amountReceived,
    'Amount Pending': p.amountPending,
    'Payment Status': p.paymentStatus,
    'Promotion Status': p.promotionStatus,
    'Video Status': p.videoStatus,
    'Assigned Member': p.assignedMemberName,
    Notes: p.notes || '',
  }));
}

function paymentExportRows(payments: PaymentTransaction[]) {
  return payments.map((tx) => ({
    'Shop Name': tx.shopName,
    'Payment Date': tx.paymentDate,
    'Payment Time': tx.paymentTime,
    Amount: tx.amount,
    Method: tx.method,
    'Recorded By': tx.recordedByName,
    Note: tx.note || '',
  }));
}

export function exportPromotionsExcel(promotions: Promotion[], currencySymbol: string): void {
  const totalAmount = promotions.reduce((s, p) => s + p.promotionAmount, 0);
  const totalReceived = promotions.reduce((s, p) => s + p.amountReceived, 0);
  const totalPending = promotions.reduce((s, p) => s + p.amountPending, 0);

  const summary = [
    ['HASSAN VIEW — PROMOTIONS REPORT'],
    ['Generated On', new Date().toLocaleString('en-IN')],
    ['Total Promotions', promotions.length],
    [`Total Amount (${currencySymbol})`, totalAmount],
    [`Amount Received (${currencySymbol})`, totalReceived],
    [`Pending Amount (${currencySymbol})`, totalPending],
    [],
  ];

  const ws = XLSX.utils.aoa_to_sheet(summary);
  XLSX.utils.sheet_add_json(ws, promotionExportRows(promotions), { origin: 'A8' });
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Promotions');
  XLSX.writeFile(wb, `hassan-view-promotions-${todayISO()}.xlsx`);
}

export function exportPaymentsExcel(payments: PaymentTransaction[], currencySymbol: string): void {
  const totalCollected = payments.reduce((s, p) => s + p.amount, 0);
  const summary = [
    ['HASSAN VIEW — PAYMENTS REPORT'],
    ['Generated On', new Date().toLocaleString('en-IN')],
    ['Total Transactions', payments.length],
    [`Total Collected (${currencySymbol})`, totalCollected],
    [],
  ];
  const ws = XLSX.utils.aoa_to_sheet(summary);
  XLSX.utils.sheet_add_json(ws, paymentExportRows(payments), { origin: 'A6' });
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Payments');
  XLSX.writeFile(wb, `hassan-view-payments-${todayISO()}.xlsx`);
}

export function exportAllReportsExcel(
  promotions: Promotion[],
  payments: PaymentTransaction[],
  currencySymbol: string,
): void {
  const totalAmount = promotions.reduce((s, p) => s + p.promotionAmount, 0);
  const totalReceived = promotions.reduce((s, p) => s + p.amountReceived, 0);
  const totalPending = promotions.reduce((s, p) => s + p.amountPending, 0);
  const completed = promotions.filter((p) => p.promotionStatus === 'Completed').length;

  const summarySheet = XLSX.utils.aoa_to_sheet([
    ['HASSAN VIEW — EXECUTIVE SUMMARY REPORT'],
    ['Owner', 'DHARANI H G'],
    ['Generated On', new Date().toLocaleString('en-IN')],
    [],
    ['Metric', 'Value'],
    ['Total Promotions', promotions.length],
    ['Completed Promotions', completed],
    [`Total Promotion Value (${currencySymbol})`, totalAmount],
    [`Total Amount Received (${currencySymbol})`, totalReceived],
    [`Total Pending Amount (${currencySymbol})`, totalPending],
    ['Payment Transactions Recorded', payments.length],
  ]);

  const promoSheet = XLSX.utils.json_to_sheet(promotionExportRows(promotions));
  const paySheet = XLSX.utils.json_to_sheet(paymentExportRows(payments));

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, summarySheet, 'Summary');
  XLSX.utils.book_append_sheet(wb, promoSheet, 'Promotions');
  XLSX.utils.book_append_sheet(wb, paySheet, 'Payments');
  XLSX.writeFile(wb, `hassan-view-full-report-${todayISO()}.xlsx`);
}

function downloadCsv(filename: string, rows: Record<string, unknown>[]): void {
  const ws = XLSX.utils.json_to_sheet(rows);
  const csv = XLSX.utils.sheet_to_csv(ws);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function exportPromotionsCsv(promotions: Promotion[]): void {
  downloadCsv(`hassan-view-promotions-${todayISO()}.csv`, promotionExportRows(promotions));
}

export function exportPaymentsCsv(payments: PaymentTransaction[]): void {
  downloadCsv(`hassan-view-payments-${todayISO()}.csv`, paymentExportRows(payments));
}

export function exportReportPdf(
  promotions: Promotion[],
  payments: PaymentTransaction[],
  ownerName: string,
  currencySymbol: string,
): void {
  const pdf = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
  const safeCur = currencySymbol === '₹' ? 'INR ' : `${currencySymbol} `;
  const totalValue = promotions.reduce((s, p) => s + p.promotionAmount, 0);
  const totalReceived = promotions.reduce((s, p) => s + p.amountReceived, 0);
  const totalPending = promotions.reduce((s, p) => s + p.amountPending, 0);

  pdf.setFillColor(12, 12, 15);
  pdf.rect(0, 0, pdf.internal.pageSize.getWidth(), 72, 'F');
  pdf.setTextColor(218, 179, 59);
  pdf.setFontSize(20);
  pdf.text('HASSAN VIEW', 36, 36);
  pdf.setTextColor(235, 235, 230);
  pdf.setFontSize(10);
  pdf.text(`Owner: ${ownerName}  |  Generated: ${new Date().toLocaleString('en-IN')}`, 36, 56);

  pdf.setTextColor(20, 20, 24);
  pdf.setFontSize(11);
  pdf.text(
    `Promotions: ${promotions.length}   |   Total Value: ${safeCur}${totalValue.toLocaleString('en-IN')}   |   Received: ${safeCur}${totalReceived.toLocaleString('en-IN')}   |   Pending: ${safeCur}${totalPending.toLocaleString('en-IN')}`,
    36,
    98,
  );

  autoTable(pdf, {
    startY: 114,
    head: [['Shop Name', 'Date', 'Time', 'Total', 'Received', 'Pending', 'Pay Status', 'Status', 'Member']],
    body: promotions.map((p) => [
      p.shopName,
      p.promotionDate,
      p.promotionTime,
      `${safeCur}${p.promotionAmount.toLocaleString('en-IN')}`,
      `${safeCur}${p.amountReceived.toLocaleString('en-IN')}`,
      `${safeCur}${p.amountPending.toLocaleString('en-IN')}`,
      p.paymentStatus,
      p.promotionStatus,
      p.assignedMemberName,
    ]),
    headStyles: { fillColor: [24, 24, 28], textColor: [218, 179, 59] },
    styles: { fontSize: 8.5, cellPadding: 5 },
    alternateRowStyles: { fillColor: [247, 246, 242] },
  });

  if (payments.length > 0) {
    pdf.addPage();
    pdf.setTextColor(20, 20, 24);
    pdf.setFontSize(14);
    pdf.text('Payment Transaction Ledger', 36, 42);
    autoTable(pdf, {
      startY: 56,
      head: [['Shop Name', 'Date', 'Time', 'Amount', 'Method', 'Recorded By', 'Note']],
      body: payments.map((tx) => [
        tx.shopName,
        tx.paymentDate,
        tx.paymentTime,
        `${safeCur}${tx.amount.toLocaleString('en-IN')}`,
        tx.method,
        tx.recordedByName,
        tx.note || '-',
      ]),
      headStyles: { fillColor: [24, 24, 28], textColor: [218, 179, 59] },
      styles: { fontSize: 8.5, cellPadding: 5 },
    });
  }

  pdf.save(`hassan-view-report-${todayISO()}.pdf`);
}
