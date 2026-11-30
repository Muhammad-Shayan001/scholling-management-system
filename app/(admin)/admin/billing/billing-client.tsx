'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { toast } from 'sonner';
import {
  ArrowLeft,
  CreditCard,
  Download,
  RefreshCw,
  ArrowUpRight,
  Clock,
  AlertTriangle,
  Upload,
  CheckCircle2,
  Loader2,
  FileText,
} from 'lucide-react';
import { submitPaymentSlip } from '@/app/_lib/actions/saas/payment';
import { formatPKR } from '@/lib/saas/subscription';
import { downloadInvoicePdf } from '@/lib/saas/invoice-pdf';
import type { OrganizationSubscriptionContext } from '@/lib/saas/server';
import type {
  PaymentMethodConfig,
  SaasInvoiceRecord,
  SubscriptionPaymentRecord,
  SubscriptionPlan,
  SupportContacts,
} from '@/lib/saas/types';

interface Props {
  organization: any;
  profile: any;
  subContext: OrganizationSubscriptionContext;
  payments: SubscriptionPaymentRecord[];
  invoices: SaasInvoiceRecord[];
  plans: SubscriptionPlan[];
  paymentMethods: PaymentMethodConfig[];
  supportContacts: SupportContacts;
  usage: { campuses: number; students: number; teachers: number };
}

export function BillingClient({
  organization,
  subContext,
  payments,
  invoices,
  plans,
  paymentMethods,
  usage,
}: Props) {
  const router = useRouter();
  const { subscription, effectiveStatus, remainingDays, isDemo, demoLimits } =
    subContext;

  const [showRenewModal, setShowRenewModal] = useState<{
    mode: 'renewal' | 'upgrade';
    plan: SubscriptionPlan;
  } | null>(null);

  const [selectedMethodId, setSelectedMethodId] = useState(
    paymentMethods[0]?.id || ''
  );
  const [transactionId, setTransactionId] = useState('');
  const [transactionDate, setTransactionDate] = useState(
    new Date().toISOString().split('T')[0]
  );
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [customerMessage, setCustomerMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const statusStyles: Record<string, string> = {
    active: 'bg-emerald-100 text-emerald-800',
    lifetime: 'bg-indigo-100 text-indigo-800',
    expiring_soon: 'bg-orange-100 text-orange-800',
    expired: 'bg-red-100 text-red-800',
    pending_payment: 'bg-amber-100 text-amber-800',
    pending_verification: 'bg-amber-100 text-amber-800',
    rejected: 'bg-red-100 text-red-800',
    suspended: 'bg-slate-200 text-slate-800',
  };

  const statusLabel: Record<string, string> = {
    active: 'ACTIVE',
    lifetime: 'LIFETIME',
    expiring_soon: 'EXPIRING SOON',
    expired: 'EXPIRED',
    pending_payment: 'PENDING PAYMENT',
    pending_verification: 'PENDING APPROVAL',
    rejected: 'REJECTED',
    suspended: 'SUSPENDED',
  };

  const upgradeOptions = plans.filter((p) => {
    if (p.billing_interval === 'demo') return false;
    if (isDemo) return p.billing_interval === 'monthly' || p.billing_interval === 'yearly';
    if (subscription?.plan?.billing_interval === 'monthly') {
      return p.billing_interval === 'yearly';
    }
    return false;
  });

  const currentPlan = subscription?.plan || plans.find((p) => p.slug === 'monthly');

  const handlePaymentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!showRenewModal || !receiptFile) {
      toast.error('Please attach your payment receipt.');
      return;
    }

    const methodObj = paymentMethods.find((m) => m.id === selectedMethodId);
    const methodName = methodObj
      ? `${methodObj.provider_name} (${methodObj.type})`
      : 'Bank Transfer';

    const fd = new FormData();
    fd.append('planId', showRenewModal.plan.id);
    fd.append('amountPaid', String(showRenewModal.plan.final_price_pkr));
    fd.append('paymentMethodId', selectedMethodId);
    fd.append('paymentMethodName', methodName);
    fd.append('transactionId', transactionId.trim());
    fd.append('transactionDate', transactionDate);
    fd.append('customerMessage', customerMessage);
    fd.append('receipt', receiptFile);
    fd.append('paymentType', showRenewModal.mode);

    setSubmitting(true);
    try {
      const res = await submitPaymentSlip(fd);
      if (!res.success) {
        toast.error(res.error || 'Submission failed.');
        return;
      }
      toast.success(`Payment submitted! Ref: ${res.paymentReference}`);
      setShowRenewModal(null);
      setTransactionId('');
      setReceiptFile(null);
      router.refresh();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 py-8 px-4 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-5xl space-y-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <Link
              href="/admin"
              className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
            >
              <ArrowLeft className="h-4 w-4" /> Back to School Dashboard
            </Link>
            <h1 className="mt-2 text-2xl font-bold text-slate-900">
              Subscription &amp; Billing — {organization.name}
            </h1>
          </div>
          <span
            className={`rounded-full px-3.5 py-1 text-xs font-bold ${
              statusStyles[effectiveStatus] || 'bg-slate-100 text-slate-700'
            }`}
          >
            {statusLabel[effectiveStatus] || effectiveStatus.toUpperCase()}
          </span>
        </div>

        {/* Expired Alert */}
        {effectiveStatus === 'expired' && (
          <div className="rounded-2xl border-2 border-red-300 bg-red-50 p-5 flex items-start gap-3">
            <AlertTriangle className="h-6 w-6 shrink-0 text-red-600" />
            <div>
              <h2 className="font-bold text-red-900">
                Your Subscription Has Expired
              </h2>
              <p className="mt-1 text-sm text-red-800">
                All your school data (students, teachers, fees, exams) is safely preserved. Submit a renewal payment below to restore full dashboard access.
              </p>
            </div>
          </div>
        )}

        {/* Current Subscription Summary */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <p className="text-xs text-slate-500">Current Package</p>
              <p className="mt-1 text-lg font-bold text-slate-900">
                {subscription?.plan?.name || 'No Active Plan'}
              </p>
              {isDemo && (
                <span className="mt-1 inline-block rounded bg-blue-100 px-2 py-0.5 text-[10px] font-bold text-blue-700">
                  DEMO ACCOUNT
                </span>
              )}
            </div>
            <div>
              <p className="text-xs text-slate-500">Start Date</p>
              <p className="mt-1 text-base font-semibold text-slate-900">
                {subscription?.starts_at
                  ? new Date(subscription.starts_at).toLocaleDateString('en-PK')
                  : '—'}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Expiry Date</p>
              <p className="mt-1 text-base font-semibold text-slate-900">
                {subscription?.is_lifetime
                  ? 'Lifetime (Never Expires)'
                  : subscription?.expires_at
                  ? new Date(subscription.expires_at).toLocaleDateString('en-PK')
                  : '—'}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Remaining Days</p>
              <p className="mt-1 text-lg font-extrabold text-blue-600">
                {subscription?.is_lifetime
                  ? '∞'
                  : remainingDays !== null
                  ? `${remainingDays} days`
                  : '—'}
              </p>
            </div>
          </div>

          {/* Demo Limits Meter */}
          {isDemo && (
            <div className="mt-6 rounded-xl border border-blue-200 bg-blue-50/70 p-4">
              <p className="text-xs font-bold uppercase tracking-wider text-blue-800">
                Demo Plan Usage Limits
              </p>
              <div className="mt-3 grid gap-4 sm:grid-cols-3 text-xs">
                <div>
                  <span className="text-slate-600">Campuses:</span>{' '}
                  <strong>
                    {usage.campuses} / {demoLimits.maxCampuses ?? 1}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-600">Students:</span>{' '}
                  <strong>
                    {usage.students} / {demoLimits.maxStudents ?? 50}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-600">Teachers:</span>{' '}
                  <strong>
                    {usage.teachers} / {demoLimits.maxTeachers ?? 5}
                  </strong>
                </div>
              </div>
            </div>
          )}

          {/* Action Buttons */}
          {!subscription?.is_lifetime && (
            <div className="mt-6 flex flex-wrap gap-3 border-t border-slate-100 pt-5">
              {currentPlan && currentPlan.billing_interval !== 'demo' && (
                <button
                  onClick={() =>
                    setShowRenewModal({ mode: 'renewal', plan: currentPlan })
                  }
                  className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-700"
                >
                  <RefreshCw className="h-4 w-4" /> Renew {currentPlan.name} (
                  {formatPKR(currentPlan.final_price_pkr)})
                </button>
              )}

              {upgradeOptions.map((up) => (
                <button
                  key={up.id}
                  onClick={() => setShowRenewModal({ mode: 'upgrade', plan: up })}
                  className="inline-flex items-center gap-2 rounded-xl border border-blue-300 bg-blue-50 px-4 py-2.5 text-xs font-semibold text-blue-700 hover:bg-blue-100"
                >
                  <ArrowUpRight className="h-4 w-4" /> Upgrade to {up.name} (
                  {formatPKR(up.final_price_pkr)})
                </button>
              ))}
            </div>
          )}
        </section>

        {/* Invoices */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-lg font-bold text-slate-900">
            Verified Invoices (PDF Download)
          </h2>
          {invoices.length === 0 ? (
            <p className="mt-3 text-sm text-slate-500">
              Invoices are generated automatically once a payment is verified by Super Admin.
            </p>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="py-3 pr-4">Invoice #</th>
                    <th className="py-3 pr-4">Package</th>
                    <th className="py-3 pr-4">Amount</th>
                    <th className="py-3 pr-4">Approved Date</th>
                    <th className="py-3 pr-4">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {invoices.map((inv) => (
                    <tr key={inv.id}>
                      <td className="py-3 pr-4 font-mono text-xs font-semibold">
                        {inv.invoice_number}
                      </td>
                      <td className="py-3 pr-4">{inv.plan_name}</td>
                      <td className="py-3 pr-4 font-bold">
                        {formatPKR(inv.final_amount_pkr)}
                      </td>
                      <td className="py-3 pr-4 text-xs text-slate-500">
                        {new Date(inv.approved_at).toLocaleDateString('en-PK')}
                      </td>
                      <td className="py-3 pr-4">
                        <button
                          onClick={() => downloadInvoicePdf(inv)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
                        >
                          <Download className="h-3.5 w-3.5" /> Download PDF
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Payment History */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-lg font-bold text-slate-900">Payment History</h2>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 text-xs uppercase text-slate-500">
                <tr>
                  <th className="py-3 pr-4">Reference</th>
                  <th className="py-3 pr-4">Type</th>
                  <th className="py-3 pr-4">Package</th>
                  <th className="py-3 pr-4">Amount</th>
                  <th className="py-3 pr-4">Status</th>
                  <th className="py-3 pr-4">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {payments.map((p) => (
                  <tr key={p.id}>
                    <td className="py-3 pr-4 font-mono text-xs font-semibold">
                      {p.payment_reference}
                    </td>
                    <td className="py-3 pr-4 text-xs uppercase">{p.payment_type}</td>
                    <td className="py-3 pr-4">{p.plan?.name || 'Plan'}</td>
                    <td className="py-3 pr-4 font-semibold">
                      {formatPKR(p.amount_pkr)}
                    </td>
                    <td className="py-3 pr-4">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          statusStyles[p.status] || 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {p.status.replace(/_/g, ' ').toUpperCase()}
                      </span>
                    </td>
                    <td className="py-3 pr-4 text-xs text-slate-500">
                      {new Date(p.created_at).toLocaleDateString('en-PK')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {/* Renewal / Upgrade Modal */}
      {showRenewModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl max-h-[90vh] overflow-y-auto">
            <h3 className="text-lg font-bold text-slate-900">
              {showRenewModal.mode === 'upgrade' ? 'Upgrade' : 'Renew'} —{' '}
              {showRenewModal.plan.name}
            </h3>
            <p className="mt-1 text-xs text-slate-600">
              Payable Amount:{' '}
              <strong className="text-blue-600">
                {formatPKR(showRenewModal.plan.final_price_pkr)}
              </strong>
              . If renewing before expiry, remaining paid days are preserved.
            </p>

            <div className="mt-4 space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs">
              {paymentMethods.map((m) => (
                <div key={m.id}>
                  <strong>{m.provider_name}:</strong> {m.account_holder_name} —{' '}
                  <span className="font-mono">{m.account_number}</span>
                </div>
              ))}
            </div>

            <form onSubmit={handlePaymentSubmit} className="mt-4 space-y-3">
              <select
                value={selectedMethodId}
                onChange={(e) => setSelectedMethodId(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              >
                {paymentMethods.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.provider_name}
                  </option>
                ))}
              </select>
              <input
                required
                placeholder="Transaction ID (TID) *"
                value={transactionId}
                onChange={(e) => setTransactionId(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                type="date"
                required
                value={transactionDate}
                onChange={(e) => setTransactionDate(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
              <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-dashed border-blue-300 bg-blue-50/40 px-3 py-2.5 text-xs">
                <FileText className="h-4 w-4 text-blue-600" />
                <span>
                  {receiptFile ? receiptFile.name : 'Upload Receipt (JPG/PNG/PDF, max 5MB)'}
                </span>
                <input
                  type="file"
                  accept=".jpg,.jpeg,.png,.pdf"
                  className="hidden"
                  onChange={(e) => setReceiptFile(e.target.files?.[0] || null)}
                />
              </label>
              <textarea
                rows={2}
                placeholder="Optional note..."
                value={customerMessage}
                onChange={(e) => setCustomerMessage(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowRenewModal(null)}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
                >
                  {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Submit Payment Slip
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
