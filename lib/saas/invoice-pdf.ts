'use client';

import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { formatPKR } from './subscription';
import { downloadBlobSafely } from './android-webview';
import type { SaasInvoiceRecord } from './types';

export function downloadInvoicePdf(
  invoice: SaasInvoiceRecord,
  paymentReference?: string
): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

  // Header Banner
  doc.setFillColor(15, 23, 42); // slate-900
  doc.rect(0, 0, 210, 36, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(22);
  doc.setFont('helvetica', 'bold');
  doc.text('Skolic', 16, 18);

  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(148, 163, 184);
  doc.text('School Management SaaS Platform', 16, 25);

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(14);
  doc.setFont('helvetica', 'bold');
  doc.text('OFFICIAL PAYMENT INVOICE', 194, 18, { align: 'right' });

  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.text(`Invoice #: ${invoice.invoice_number}`, 194, 25, { align: 'right' });

  // Billing Details
  doc.setTextColor(15, 23, 42);
  doc.setFontSize(11);
  doc.setFont('helvetica', 'bold');
  doc.text('Billed To:', 16, 50);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(`School: ${invoice.school_name}`, 16, 57);
  doc.text(`Administrator: ${invoice.admin_name}`, 16, 63);
  if (paymentReference) {
    doc.text(`Payment Reference: ${paymentReference}`, 16, 69);
  }

  doc.setFont('helvetica', 'bold');
  doc.text('Payment Summary:', 125, 50);
  doc.setFont('helvetica', 'normal');
  doc.text(
    `Approval Date: ${new Date(invoice.approved_at).toLocaleDateString('en-PK')}`,
    125,
    57
  );
  doc.text(`Method: ${invoice.payment_method}`, 125, 63);
  doc.text(`Transaction Ref: ${invoice.transaction_reference}`, 125, 69);
  doc.text(`Status: ${invoice.status.toUpperCase()}`, 125, 75);

  const validFrom = new Date(invoice.valid_from).toLocaleDateString('en-PK');
  const validUntil = invoice.valid_until
    ? new Date(invoice.valid_until).toLocaleDateString('en-PK')
    : 'Lifetime (No Expiry)';

  autoTable(doc, {
    startY: 86,
    head: [['Package', 'Subscription Validity', 'Original Price', 'Discount', 'Final Amount']],
    body: [
      [
        invoice.plan_name,
        `${validFrom} - ${validUntil}`,
        formatPKR(invoice.original_price_pkr),
        formatPKR(invoice.discount_pkr),
        formatPKR(invoice.final_amount_pkr),
      ],
    ],
    headStyles: {
      fillColor: [37, 99, 235],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
    },
    styles: { fontSize: 9, cellPadding: 4 },
  });

  const finalY = (doc as any).lastAutoTable?.finalY || 120;
  doc.setFontSize(11);
  doc.setFont('helvetica', 'bold');
  doc.text(
    `Total Paid: ${formatPKR(invoice.final_amount_pkr)}`,
    194,
    finalY + 14,
    { align: 'right' }
  );

  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(100, 116, 139);
  doc.text(
    'This invoice was generated automatically after manual verification by Skolic Administration.',
    16,
    275
  );

  const blob = doc.output('blob');
  downloadBlobSafely(blob, `${invoice.invoice_number}.pdf`);
}
