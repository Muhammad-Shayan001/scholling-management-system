'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { toast } from 'sonner';
import {
  School,
  Check,
  Star,
  Clock,
  Upload,
  CreditCard,
  Building2,
  Phone,
  Mail,
  MessageCircle,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  LogOut,
  ArrowRight,
  Loader2,
  FileText,
  Sparkles,
  X,
} from 'lucide-react';
import { submitPaymentSlip } from '@/app/_lib/actions/saas/payment';
import { submitCustomSoftwareRequest } from '@/app/_lib/actions/saas/admin';
import { formatPKR } from '@/lib/saas/subscription';
import type {
  PaymentMethodConfig,
  SubscriptionPaymentRecord,
  SubscriptionPlan,
  SupportContacts,
} from '@/lib/saas/types';

interface Props {
  profile: any;
  organization: any;
  currentSubscription: any;
  payments: SubscriptionPaymentRecord[];
  plans: SubscriptionPlan[];
  paymentMethods: PaymentMethodConfig[];
  supportContacts: SupportContacts;
}

const ACTIVATION_STEPS = [
  'Select your desired subscription package.',
  'Transfer the exact payable amount to one of the payment accounts listed above.',
  'Take a clear screenshot or photograph of your payment receipt.',
  'Upload the payment receipt using the Upload Payment Slip button.',
  'Submit your payment for verification.',
  'Our administration team will review your payment within 24 hours.',
  'Once your payment is approved, your Skolic account will be activated.',
  'You will receive an email containing your account activation information.',
];

function StatusBadge({ status }: { status: string }) {
  const s = (status || 'pending_payment').toLowerCase();
  const styles: Record<string, string> = {
    active: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    lifetime: 'bg-indigo-100 text-indigo-800 border-indigo-200',
    pending_payment: 'bg-amber-100 text-amber-800 border-amber-200',
    pending_verification: 'bg-amber-100 text-amber-800 border-amber-200',
    approved: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    expiring_soon: 'bg-orange-100 text-orange-800 border-orange-200',
    expired: 'bg-red-100 text-red-800 border-red-200',
    rejected: 'bg-red-100 text-red-800 border-red-200',
    suspended: 'bg-slate-200 text-slate-800 border-slate-300',
  };
  const labelMap: Record<string, string> = {
    pending_payment: 'PENDING PAYMENT',
    pending_verification: 'PENDING APPROVAL',
    expiring_soon: 'EXPIRING SOON',
  };
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
        styles[s] || 'bg-slate-100 text-slate-700 border-slate-200'
      }`}
    >
      {labelMap[s] || s.toUpperCase()}
    </span>
  );
}

function CountdownTimer({ deadlineIso }: { deadlineIso: string }) {
  const [remaining, setRemaining] = useState<{
    overdue: boolean;
    hours: number;
    minutes: number;
    seconds: number;
  }>({ overdue: false, hours: 24, minutes: 0, seconds: 0 });

  useEffect(() => {
    const update = () => {
      const diff = new Date(deadlineIso).getTime() - Date.now();
      if (diff <= 0) {
        setRemaining({ overdue: true, hours: 0, minutes: 0, seconds: 0 });
        return;
      }
      const hours = Math.floor(diff / (1000 * 60 * 60));
      const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
      const seconds = Math.floor((diff % (1000 * 60)) / 1000);
      setRemaining({ overdue: false, hours, minutes, seconds });
    };
    update();
    const timer = setInterval(update, 1000);
    return () => clearInterval(timer);
  }, [deadlineIso]);

  if (remaining.overdue) {
    return (
      <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
        <p className="font-semibold flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 text-amber-600" />
          24-Hour Review Window Exceeded
        </p>
        <p className="mt-1 text-xs text-amber-800">
          Your payment is still pending manual verification by our administration team. Please contact support below with your Payment Reference Number for priority review.
        </p>
      </div>
    );
  }

  return (
    <div className="inline-flex items-center gap-3 rounded-xl border border-blue-200 bg-blue-50 px-5 py-3">
      <Clock className="h-5 w-5 text-blue-600" />
      <div className="text-left">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-blue-600">
          Expected Review Countdown
        </p>
        <p className="font-mono text-2xl font-bold text-slate-900">
          {String(remaining.hours).padStart(2, '0')}h :{' '}
          {String(remaining.minutes).padStart(2, '0')}m :{' '}
          {String(remaining.seconds).padStart(2, '0')}s
        </p>
      </div>
    </div>
  );
}

export function SubscriptionPageClient({
  profile,
  organization,
  currentSubscription,
  payments,
  plans,
  paymentMethods,
  supportContacts,
}: Props) {
  const router = useRouter();
  const pendingPayment = payments.find((p) => p.status === 'pending_verification');
  const latestRejected = payments.find((p) => p.status === 'rejected');

  const defaultPlan =
    plans.find((p) => p.slug === 'yearly') || plans[0] || null;

  const [selectedPlan, setSelectedPlan] = useState<SubscriptionPlan | null>(
    defaultPlan
  );
  const [selectedMethodId, setSelectedMethodId] = useState<string>(
    paymentMethods[0]?.id || ''
  );
  const [transactionId, setTransactionId] = useState('');
  const [transactionDate, setTransactionDate] = useState(
    new Date().toISOString().split('T')[0]
  );
  const [amountPaid, setAmountPaid] = useState<string>(
    defaultPlan ? String(defaultPlan.final_price_pkr) : ''
  );
  const [customerMessage, setCustomerMessage] = useState('');
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Custom Software Request Modal
  const [customModalOpen, setCustomModalOpen] = useState(false);
  const [customSubmitting, setCustomSubmitting] = useState(false);
  const [customForm, setCustomForm] = useState({
    schoolName: organization?.name || '',
    contactPerson: profile?.full_name || '',
    phone: organization?.phone || '',
    email: profile?.email || '',
    studentCount: '',
    campusCount: String(organization?.number_of_campuses || 1),
    requiredCustomizations: '',
    additionalRequirements: '',
  });

  const handleSelectPlan = (plan: SubscriptionPlan) => {
    if (plan.billing_interval === 'lifetime') {
      setSelectedPlan(plan);
      setAmountPaid(String(plan.final_price_pkr));
      return;
    }
    setSelectedPlan(plan);
    setAmountPaid(String(plan.final_price_pkr));
    const el = document.getElementById('payment-upload-section');
    el?.scrollIntoView({ behavior: 'smooth' });
  };

  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPlan) {
      toast.error('Please select a subscription package first.');
      return;
    }
    if (!receiptFile) {
      toast.error('Please attach your payment receipt (JPG, PNG, or PDF).');
      return;
    }
    if (receiptFile.size > 5 * 1024 * 1024) {
      toast.error('File size must be 5 MB or less.');
      return;
    }

    const methodObj = paymentMethods.find((m) => m.id === selectedMethodId);
    const methodName = methodObj
      ? `${methodObj.provider_name} (${methodObj.type})`
      : 'Bank Transfer';

    const fd = new FormData();
    fd.append('planId', selectedPlan.id);
    fd.append('amountPaid', amountPaid);
    fd.append('paymentMethodId', selectedMethodId);
    fd.append('paymentMethodName', methodName);
    fd.append('transactionId', transactionId.trim());
    fd.append('transactionDate', transactionDate);
    fd.append('customerMessage', customerMessage);
    fd.append('receipt', receiptFile);
    fd.append(
      'paymentType',
      latestRejected
        ? 'resubmission'
        : currentSubscription &&
          ['active', 'expiring_soon', 'expired'].includes(
            currentSubscription.status
          )
        ? 'renewal'
        : 'new'
    );

    setSubmitting(true);
    try {
      const res = await submitPaymentSlip(fd);
      if (!res.success) {
        toast.error(res.error || 'Failed to submit payment.');
        return;
      }
      toast.success(
        `Payment submitted! Reference: ${res.paymentReference}`
      );
      setTransactionId('');
      setReceiptFile(null);
      setCustomerMessage('');
      router.refresh();
    } catch {
      toast.error('Unexpected error while uploading payment slip.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCustomRequestSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setCustomSubmitting(true);
    try {
      const res = await submitCustomSoftwareRequest({
        schoolName: customForm.schoolName,
        contactPerson: customForm.contactPerson,
        phone: customForm.phone,
        email: customForm.email,
        studentCount: customForm.studentCount
          ? Number(customForm.studentCount)
          : undefined,
        campusCount: customForm.campusCount
          ? Number(customForm.campusCount)
          : undefined,
        requiredCustomizations: customForm.requiredCustomizations,
        additionalRequirements: customForm.additionalRequirements,
        organizationId: organization?.id,
      });
      if (!res.success) {
        toast.error(res.error || 'Failed to submit request.');
        return;
      }
      toast.success(
        'Custom software request sent to Skolic Administration!'
      );
      setCustomModalOpen(false);
    } finally {
      setCustomSubmitting(false);
    }
  };

  const orgStatus =
    organization?.subscription_status || organization?.status || 'pending_payment';
  const isActive = ['active', 'expiring_soon', 'lifetime'].includes(orgStatus);

  const whatsappDigits = supportContacts.whatsapp.replace(/[^\d]/g, '');

  return (
    <div className="min-h-screen bg-slate-50 pb-16">
      {/* Top Bar */}
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <Link href="/" className="flex items-center gap-2 text-lg font-extrabold text-slate-900">
              <School className="h-6 w-6 text-blue-600" />
              Skolic
            </Link>
            <span className="hidden text-xs text-slate-400 sm:inline">|</span>
            <span className="hidden text-sm font-medium text-slate-600 sm:inline">
              Subscription &amp; Billing Portal
            </span>
          </div>
          <div className="flex items-center gap-3">
            {isActive && (
              <Link
                href="/admin"
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
              >
                Open School Dashboard <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            )}
            <form action="/api/auth/logout" method="POST">
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <LogOut className="h-3.5 w-3.5" /> Sign Out
              </button>
            </form>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-8 px-4 pt-8 sm:px-6">
        {/* Pending Verification Banner (24-hour review screen) */}
        {pendingPayment && (
          <section className="rounded-2xl border-2 border-amber-300 bg-white p-6 shadow-sm sm:p-8">
            <div className="flex flex-col items-start justify-between gap-6 lg:flex-row lg:items-center">
              <div className="space-y-2 max-w-2xl">
                <div className="inline-flex items-center gap-2 rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-800">
                  <Clock className="h-3.5 w-3.5" /> 24-Hour Verification In Progress
                </div>
                <h1 className="text-2xl font-bold text-slate-900">
                  Your Payment Is Under Review
                </h1>
                <p className="text-sm leading-relaxed text-slate-600">
                  Thank you for choosing Skolic. Your payment receipt has been successfully submitted. Our administration team will verify your transaction within 24 hours.
                </p>
              </div>
              <CountdownTimer deadlineIso={pendingPayment.review_deadline_at} />
            </div>

            <div className="mt-6 grid gap-4 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-3 lg:grid-cols-6 text-sm">
              <div>
                <p className="text-xs text-slate-500">Payment Reference</p>
                <p className="font-mono font-semibold text-slate-900">
                  {pendingPayment.payment_reference}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Selected Plan</p>
                <p className="font-semibold text-slate-900">
                  {pendingPayment.plan?.name || 'Subscription'}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Amount Submitted</p>
                <p className="font-semibold text-slate-900">
                  {formatPKR(pendingPayment.amount_pkr)}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Payment Method</p>
                <p className="font-semibold text-slate-900">
                  {pendingPayment.payment_method_name}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Submitted At</p>
                <p className="font-semibold text-slate-900">
                  {new Date(pendingPayment.created_at).toLocaleString('en-PK')}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Status</p>
                <StatusBadge status={pendingPayment.status} />
              </div>
            </div>
          </section>
        )}

        {/* Rejected Payment Alert */}
        {latestRejected && !pendingPayment && !isActive && (
          <section className="rounded-2xl border-2 border-red-300 bg-red-50 p-6">
            <div className="flex items-start gap-3">
              <XCircle className="h-6 w-6 shrink-0 text-red-600 mt-0.5" />
              <div>
                <h2 className="text-lg font-bold text-red-900">
                  Previous Payment Rejected ({latestRejected.payment_reference})
                </h2>
                <p className="mt-1 text-sm text-red-800">
                  <strong>Reason:</strong> {latestRejected.rejection_reason || 'Receipt could not be verified.'}
                </p>
                <p className="mt-2 text-xs text-red-700">
                  Please upload a corrected payment receipt below. Your previous record is preserved in your payment history.
                </p>
              </div>
            </div>
          </section>
        )}

        {/* Section A: Account Information */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4">
            <div className="flex items-center gap-2.5">
              <Building2 className="h-5 w-5 text-blue-600" />
              <h2 className="text-lg font-bold text-slate-900">
                Section A: Account Information
              </h2>
            </div>
            <StatusBadge status={orgStatus} />
          </div>
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 text-sm">
            <div>
              <p className="text-xs text-slate-500">School Name</p>
              <p className="font-semibold text-slate-900">{organization?.name}</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Administrator Name</p>
              <p className="font-semibold text-slate-900">{profile?.full_name}</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Registered Email</p>
              <p className="font-semibold text-slate-900">{profile?.email}</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Account ID</p>
              <p className="font-mono text-xs font-medium text-slate-700">
                {organization?.id}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Registration Date</p>
              <p className="font-semibold text-slate-900">
                {new Date(organization?.created_at).toLocaleDateString('en-PK', {
                  year: 'numeric',
                  month: 'short',
                  day: 'numeric',
                })}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Dashboard Access</p>
              <p className="font-semibold text-slate-900">
                {isActive ? 'Unlocked & Active' : 'Locked until payment approval'}
              </p>
            </div>
          </div>
        </section>

        {/* Section B: Package Selection */}
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-xl font-bold text-slate-900">
                Section B: Select Your Subscription Package
              </h2>
              <p className="text-sm text-slate-600">
                Choose a package below to view exact payment details and upload your slip.
              </p>
            </div>
          </div>

          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {plans.map((plan) => {
              const isSelected = selectedPlan?.id === plan.id;
              const isLifetime = plan.billing_interval === 'lifetime';
              const durationText =
                plan.billing_interval === 'lifetime'
                  ? 'One-time license'
                  : plan.duration_months
                  ? `${plan.duration_months} months`
                  : `${plan.duration_days || 30} days`;

              return (
                <div
                  key={plan.id}
                  onClick={() => handleSelectPlan(plan)}
                  className={`relative flex cursor-pointer flex-col rounded-2xl border-2 bg-white p-5 transition-all ${
                    isSelected
                      ? 'border-blue-600 ring-4 ring-blue-500/10 shadow-md'
                      : plan.is_recommended
                      ? 'border-blue-300 shadow-sm'
                      : 'border-slate-200 hover:border-slate-300'
                  }`}
                >
                  {plan.is_recommended && (
                    <span className="absolute -top-3 right-4 inline-flex items-center gap-1 rounded-full bg-blue-600 px-2.5 py-0.5 text-[11px] font-bold text-white">
                      <Star className="h-3 w-3" /> RECOMMENDED
                    </span>
                  )}
                  {plan.discount_percent > 0 && (
                    <span className="mb-2 inline-block w-fit rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-700">
                      {plan.discount_percent}% OFF
                    </span>
                  )}
                  <h3 className="text-lg font-bold text-slate-900">{plan.name}</h3>
                  <div className="mt-2">
                    {plan.original_price_pkr > plan.final_price_pkr && (
                      <span className="mr-2 text-sm text-slate-400 line-through">
                        {formatPKR(plan.original_price_pkr)}
                      </span>
                    )}
                    <span className="text-2xl font-extrabold text-slate-900">
                      {formatPKR(plan.final_price_pkr)}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs font-medium text-slate-500">
                    {durationText}
                    {plan.price_range_label ? ` • Range: ${plan.price_range_label}` : ''}
                  </p>
                  {plan.savings_label && (
                    <p className="mt-2 text-xs font-semibold text-emerald-600">
                      {plan.savings_label}
                    </p>
                  )}

                  <ul className="mt-4 flex-1 space-y-1.5">
                    {(plan.features || []).slice(0, 6).map((feat) => (
                      <li
                        key={feat}
                        className="flex items-start gap-2 text-xs text-slate-600"
                      >
                        <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>

                  {isLifetime ? (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setCustomModalOpen(true);
                      }}
                      className="mt-5 w-full rounded-xl bg-gradient-to-r from-indigo-600 to-purple-600 px-4 py-2.5 text-xs font-semibold text-white hover:from-indigo-700 hover:to-purple-700"
                    >
                      Request Custom Software
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleSelectPlan(plan)}
                      className={`mt-5 w-full rounded-xl px-4 py-2.5 text-xs font-semibold transition-colors ${
                        isSelected
                          ? 'bg-blue-600 text-white'
                          : 'bg-slate-100 text-slate-800 hover:bg-slate-200'
                      }`}
                    >
                      {isSelected ? 'Selected Package' : 'Select Package'}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* Section C & D: Payment Instructions + Upload Payment Slip */}
        <div
          id="payment-upload-section"
          className="grid gap-8 lg:grid-cols-5"
        >
          {/* Left: Payment Instructions & 8-Step Guide */}
          <div className="space-y-6 lg:col-span-2">
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900">
                <CreditCard className="h-5 w-5 text-blue-600" />
                Section C: Payment Accounts
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                Transfer the exact payable amount to any verified Skolic account below:
              </p>

              <div className="mt-4 space-y-3">
                {paymentMethods.map((method) => (
                  <div
                    key={method.id}
                    className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-900">
                        {method.provider_name}
                      </span>
                      <span className="rounded-md bg-blue-100 px-2 py-0.5 text-[10px] font-semibold uppercase text-blue-700">
                        {method.type.replace('_', ' ')}
                      </span>
                    </div>
                    <div className="mt-2 space-y-1 text-xs text-slate-700">
                      <p>
                        <span className="text-slate-500">Account Title:</span>{' '}
                        <strong>{method.account_holder_name}</strong>
                      </p>
                      <p>
                        <span className="text-slate-500">Account No:</span>{' '}
                        <strong className="font-mono">{method.account_number}</strong>
                      </p>
                      {method.iban && (
                        <p>
                          <span className="text-slate-500">IBAN:</span>{' '}
                          <strong className="font-mono">{method.iban}</strong>
                        </p>
                      )}
                      {method.mobile_number && (
                        <p>
                          <span className="text-slate-500">Mobile No:</span>{' '}
                          <strong className="font-mono">{method.mobile_number}</strong>
                        </p>
                      )}
                      {method.instructions && (
                        <p className="mt-1.5 text-[11px] text-slate-500">
                          {method.instructions}
                        </p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </section>

            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <h3 className="text-base font-bold text-slate-900">
                How to Activate Your Skolic Account
              </h3>
              <ol className="mt-4 space-y-2.5">
                {ACTIVATION_STEPS.map((step, idx) => (
                  <li key={idx} className="flex items-start gap-2.5 text-xs text-slate-600">
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-blue-100 text-[11px] font-bold text-blue-700">
                      {idx + 1}
                    </span>
                    <span className="pt-0.5">{step}</span>
                  </li>
                ))}
              </ol>
            </section>
          </div>

          {/* Right: Upload Payment Slip Form */}
          <div className="lg:col-span-3">
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
              <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                <div>
                  <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900">
                    <Upload className="h-5 w-5 text-blue-600" />
                    Section D: Upload Payment Slip
                  </h2>
                  <p className="mt-1 text-xs text-slate-500">
                    Allowed formats: JPG, JPEG, PNG, PDF (Max 5 MB)
                  </p>
                </div>
                {selectedPlan && (
                  <div className="text-right">
                    <p className="text-xs text-slate-500">Payable Amount</p>
                    <p className="text-lg font-extrabold text-blue-600">
                      {formatPKR(selectedPlan.final_price_pkr)}
                    </p>
                  </div>
                )}
              </div>

              <form onSubmit={handleUploadSubmit} className="mt-6 space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                      Selected Package *
                    </label>
                    <select
                      value={selectedPlan?.id || ''}
                      onChange={(e) => {
                        const found = plans.find((p) => p.id === e.target.value);
                        if (found) handleSelectPlan(found);
                      }}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm focus:border-blue-500 focus:outline-none"
                    >
                      {plans.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} — {formatPKR(p.final_price_pkr)}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                      Amount Paid (PKR) *
                    </label>
                    <input
                      type="number"
                      required
                      min={1}
                      value={amountPaid}
                      onChange={(e) => setAmountPaid(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-blue-500 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                      Payment Method Used *
                    </label>
                    <select
                      value={selectedMethodId}
                      onChange={(e) => setSelectedMethodId(e.target.value)}
                      required
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm focus:border-blue-500 focus:outline-none"
                    >
                      {paymentMethods.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.provider_name} ({m.type.replace('_', ' ')})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                      Transaction ID (TID) / Reference *
                    </label>
                    <input
                      type="text"
                      required
                      value={transactionId}
                      onChange={(e) => setTransactionId(e.target.value)}
                      placeholder="e.g., 1234567890"
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-blue-500 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                      Transaction Date *
                    </label>
                    <input
                      type="date"
                      required
                      value={transactionDate}
                      onChange={(e) => setTransactionDate(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-blue-500 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                      Payment Receipt Attachment *
                    </label>
                    <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-dashed border-blue-300 bg-blue-50/40 px-3.5 py-2.5 text-sm text-slate-700 hover:bg-blue-50">
                      <FileText className="h-4 w-4 shrink-0 text-blue-600" />
                      <span className="truncate text-xs">
                        {receiptFile ? receiptFile.name : 'Choose JPG, PNG, or PDF (max 5MB)'}
                      </span>
                      <input
                        type="file"
                        accept=".jpg,.jpeg,.png,.pdf,image/jpeg,image/png,application/pdf"
                        className="hidden"
                        onChange={(e) => setReceiptFile(e.target.files?.[0] || null)}
                      />
                    </label>
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                    Optional Message / Notes
                  </label>
                  <textarea
                    rows={2}
                    value={customerMessage}
                    onChange={(e) => setCustomerMessage(e.target.value)}
                    placeholder="Sender account title or any helpful details for verification..."
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-blue-500 focus:outline-none"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-6 py-3.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-700 disabled:opacity-60"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" /> Uploading Payment Slip...
                    </>
                  ) : (
                    <>
                      <Upload className="h-4 w-4" /> Upload Payment Slip & Submit for Verification
                    </>
                  )}
                </button>
              </form>
            </section>
          </div>
        </div>

        {/* Payment History */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-lg font-bold text-slate-900">Payment History</h2>
          {payments.length === 0 ? (
            <p className="mt-3 text-sm text-slate-500">
              No payment receipts submitted yet. Select a package above to get started.
            </p>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                    <th className="py-3 pr-4">Reference</th>
                    <th className="py-3 pr-4">Package</th>
                    <th className="py-3 pr-4">Amount</th>
                    <th className="py-3 pr-4">Method</th>
                    <th className="py-3 pr-4">TID</th>
                    <th className="py-3 pr-4">Date</th>
                    <th className="py-3 pr-4">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {payments.map((p) => (
                    <tr key={p.id}>
                      <td className="py-3 pr-4 font-mono text-xs font-semibold">
                        {p.payment_reference}
                      </td>
                      <td className="py-3 pr-4">{p.plan?.name || 'Plan'}</td>
                      <td className="py-3 pr-4 font-semibold">
                        {formatPKR(p.amount_pkr)}
                      </td>
                      <td className="py-3 pr-4 text-xs text-slate-600">
                        {p.payment_method_name}
                      </td>
                      <td className="py-3 pr-4 font-mono text-xs">
                        {p.transaction_id}
                      </td>
                      <td className="py-3 pr-4 text-xs text-slate-500">
                        {new Date(p.created_at).toLocaleDateString('en-PK')}
                      </td>
                      <td className="py-3 pr-4">
                        <StatusBadge status={p.status} />
                        {p.status === 'rejected' && p.rejection_reason && (
                          <p className="mt-1 text-xs text-red-600">
                            {p.rejection_reason}
                          </p>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Contact Support Section */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex flex-col justify-between gap-6 sm:flex-row sm:items-center">
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                Need Help? Contact Skolic Support
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                {supportContacts.instructions ||
                  'Include your Payment Reference Number when contacting support.'}
              </p>
              <div className="mt-3 flex flex-wrap gap-4 text-xs text-slate-500">
                <span>WhatsApp: <strong>{supportContacts.whatsapp}</strong></span>
                <span>Phone: <strong>{supportContacts.phone}</strong></span>
                <span>Email: <strong>{supportContacts.email}</strong></span>
              </div>
            </div>
            <div className="flex flex-wrap gap-2.5">
              <a
                href={whatsappDigits ? `https://wa.me/${whatsappDigits}` : '#'}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-emerald-700"
              >
                <MessageCircle className="h-4 w-4" /> Contact on WhatsApp
              </a>
              <a
                href={`tel:${supportContacts.phone}`}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Phone className="h-4 w-4" /> Call Support
              </a>
              <a
                href={`mailto:${supportContacts.email}`}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Mail className="h-4 w-4" /> Send Email
              </a>
            </div>
          </div>
        </section>
      </main>

      {/* Custom Software Request Modal */}
      {customModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="flex items-center gap-2 text-lg font-bold text-slate-900">
                <Sparkles className="h-5 w-5 text-indigo-600" />
                Request Custom Software (Lifetime)
              </h3>
              <button
                type="button"
                onClick={() => setCustomModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="mt-2 text-xs text-slate-500">
              Starting range: Rs. 250,000 – 300,000 (Standard: Rs. 299,000). Dedicated branded deployment under agreed contract scope.
            </p>
            <form onSubmit={handleCustomRequestSubmit} className="mt-4 space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <input
                  required
                  placeholder="School Name *"
                  value={customForm.schoolName}
                  onChange={(e) => setCustomForm({ ...customForm, schoolName: e.target.value })}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <input
                  required
                  placeholder="Contact Person *"
                  value={customForm.contactPerson}
                  onChange={(e) => setCustomForm({ ...customForm, contactPerson: e.target.value })}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <input
                  required
                  placeholder="Phone Number *"
                  value={customForm.phone}
                  onChange={(e) => setCustomForm({ ...customForm, phone: e.target.value })}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <input
                  required
                  type="email"
                  placeholder="Email Address *"
                  value={customForm.email}
                  onChange={(e) => setCustomForm({ ...customForm, email: e.target.value })}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <input
                  type="number"
                  placeholder="Number of Students"
                  value={customForm.studentCount}
                  onChange={(e) => setCustomForm({ ...customForm, studentCount: e.target.value })}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <input
                  type="number"
                  placeholder="Number of Campuses"
                  value={customForm.campusCount}
                  onChange={(e) => setCustomForm({ ...customForm, campusCount: e.target.value })}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <textarea
                required
                rows={3}
                placeholder="Required Customizations (custom domain, branding, modules) *"
                value={customForm.requiredCustomizations}
                onChange={(e) => setCustomForm({ ...customForm, requiredCustomizations: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <textarea
                rows={2}
                placeholder="Additional Requirements (optional)"
                value={customForm.additionalRequirements}
                onChange={(e) => setCustomForm({ ...customForm, additionalRequirements: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCustomModalOpen(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={customSubmitting}
                  className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
                >
                  {customSubmitting ? 'Submitting...' : 'Submit Custom Request'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
