'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { toast } from 'sonner';
import {
  LayoutDashboard,
  CreditCard,
  Building2,
  Package,
  Settings,
  Sparkles,
  ShieldAlert,
  LogOut,
  CheckCircle2,
  XCircle,
  Eye,
  Download,
  Search,
  Loader2,
  Mail,
  Plus,
  ExternalLink,
  TrendingUp,
  Clock,
  Ban,
  RefreshCw,
  MessageSquare,
} from 'lucide-react';
import {
  approvePayment,
  rejectPayment,
  requestPaymentInfo,
  getReceiptUrl,
  suspendSchool,
  reactivateSchool,
  updatePlan,
  createPlan,
  updatePaymentMethod,
  createPaymentMethod,
  updatePlatformSetting,
  updateCustomSoftwareRequest,
} from '@/app/_lib/actions/saas/admin';
import { formatPKR } from '@/lib/saas/subscription';
import type {
  PaymentMethodConfig,
  PlatformBranding,
  RegistrationConfig,
  SubscriptionPaymentRecord,
  SubscriptionPlan,
  SupportContacts,
} from '@/lib/saas/types';

type TabKey =
  | 'overview'
  | 'payments'
  | 'schools'
  | 'plans'
  | 'custom_requests'
  | 'settings'
  | 'audit';

interface Props {
  adminProfile: { role: string; full_name: string; email: string };
  stats: {
    totalSchools: number;
    activeSchools: number;
    pendingPayments: number;
    expiredSchools: number;
    demoSchools: number;
    customRequests: number;
    monthlyRevenue: number;
    yearlyRevenue: number;
    lifetimeRevenue: number;
    totalRevenue: number;
  };
  payments: SubscriptionPaymentRecord[];
  schools: any[];
  plans: SubscriptionPlan[];
  paymentMethods: PaymentMethodConfig[];
  customRequests: any[];
  auditLogs: any[];
  supportContacts: SupportContacts;
  branding: PlatformBranding;
  registrationConfig: RegistrationConfig;
  emailConfigured: boolean;
}

function StatusPill({ status }: { status: string }) {
  const s = (status || '').toLowerCase();
  const map: Record<string, string> = {
    active: 'bg-emerald-100 text-emerald-800',
    approved: 'bg-emerald-100 text-emerald-800',
    lifetime: 'bg-indigo-100 text-indigo-800',
    pending_verification: 'bg-amber-100 text-amber-800',
    pending_payment: 'bg-amber-100 text-amber-800',
    pending: 'bg-amber-100 text-amber-800',
    info_requested: 'bg-blue-100 text-blue-800',
    rejected: 'bg-red-100 text-red-800',
    expired: 'bg-red-100 text-red-800',
    suspended: 'bg-slate-200 text-slate-800',
  };
  return (
    <span
      className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${
        map[s] || 'bg-slate-100 text-slate-700'
      }`}
    >
      {s.replace(/_/g, ' ').toUpperCase()}
    </span>
  );
}

export function SuperAdminDashboardClient({
  adminProfile,
  stats,
  payments,
  schools,
  plans,
  paymentMethods,
  customRequests,
  auditLogs,
  supportContacts,
  branding,
  registrationConfig,
  emailConfigured,
}: Props) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<TabKey>('overview');
  const [paymentFilter, setPaymentFilter] = useState<string>('all');
  const [schoolSearch, setSchoolSearch] = useState('');
  const [schoolFilter, setSchoolFilter] = useState('all');
  const [busyId, setBusyId] = useState<string | null>(null);

  // Modals
  const [receiptModal, setReceiptModal] = useState<{
    payment: SubscriptionPaymentRecord;
    url: string | null;
  } | null>(null);
  const [approveConfirm, setApproveConfirm] = useState<SubscriptionPaymentRecord | null>(null);
  const [rejectModal, setRejectModal] = useState<{
    payment: SubscriptionPaymentRecord;
    reason: string;
  } | null>(null);
  const [infoModal, setInfoModal] = useState<{
    payment: SubscriptionPaymentRecord;
    notes: string;
  } | null>(null);

  // Settings local state
  const [supportForm, setSupportForm] = useState<SupportContacts>(supportContacts);
  const [brandingForm, setBrandingForm] = useState<PlatformBranding>(branding);
  const [regForm, setRegForm] = useState<RegistrationConfig>(registrationConfig);
  const [savingSettings, setSavingSettings] = useState(false);

  // New Payment Method form
  const [newMethod, setNewMethod] = useState({
    type: 'bank_transfer' as 'bank_transfer' | 'easypaisa' | 'jazzcash' | 'other',
    provider_name: '',
    account_holder_name: '',
    account_number: '',
    iban: '',
    mobile_number: '',
    instructions: '',
  });

  // Plan edit state
  const [editingPlan, setEditingPlan] = useState<SubscriptionPlan | null>(null);
  const [creatingPlan, setCreatingPlan] = useState(false);
  const [newPlanForm, setNewPlanForm] = useState({
    slug: '',
    name: '',
    billing_interval: 'monthly' as 'demo' | 'monthly' | 'yearly' | 'lifetime' | 'custom',
    duration_days: 30,
    original_price_pkr: 5000,
    discount_percent: 0,
    final_price_pkr: 5000,
    featuresText: '',
  });

  const filteredPayments = payments.filter((p) =>
    paymentFilter === 'all' ? true : p.status === paymentFilter
  );

  const filteredSchools = schools.filter((s) => {
    const matchesSearch =
      !schoolSearch ||
      s.name?.toLowerCase().includes(schoolSearch.toLowerCase()) ||
      s.city?.toLowerCase().includes(schoolSearch.toLowerCase()) ||
      s.email?.toLowerCase().includes(schoolSearch.toLowerCase());
    const subStatus = s.subscription_status || s.status;
    const matchesFilter = schoolFilter === 'all' || subStatus === schoolFilter;
    return matchesSearch && matchesFilter;
  });

  const handleViewReceipt = async (payment: SubscriptionPaymentRecord) => {
    setBusyId(payment.id);
    try {
      const url = await getReceiptUrl(payment.receipt_path);
      setReceiptModal({ payment, url });
    } catch {
      toast.error('Failed to generate signed receipt URL.');
    } finally {
      setBusyId(null);
    }
  };

  const handleApprove = async () => {
    if (!approveConfirm) return;
    setBusyId(approveConfirm.id);
    try {
      const res = await approvePayment(approveConfirm.id);
      if (!res.success) {
        toast.error(res.error || 'Approval failed.');
        return;
      }
      toast.success('Payment approved & school subscription activated!');
      setApproveConfirm(null);
      router.refresh();
    } finally {
      setBusyId(null);
    }
  };

  const handleReject = async () => {
    if (!rejectModal) return;
    if (!rejectModal.reason.trim()) {
      toast.error('Please enter a rejection reason.');
      return;
    }
    setBusyId(rejectModal.payment.id);
    try {
      const res = await rejectPayment(rejectModal.payment.id, rejectModal.reason);
      if (!res.success) {
        toast.error(res.error || 'Rejection failed.');
        return;
      }
      toast.success('Payment rejected and customer notified.');
      setRejectModal(null);
      router.refresh();
    } finally {
      setBusyId(null);
    }
  };

  const handleRequestInfo = async () => {
    if (!infoModal || !infoModal.notes.trim()) return;
    setBusyId(infoModal.payment.id);
    try {
      const res = await requestPaymentInfo(infoModal.payment.id, infoModal.notes);
      if (!res.success) {
        toast.error(res.error || 'Action failed.');
        return;
      }
      toast.success('Additional information requested.');
      setInfoModal(null);
      router.refresh();
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleSchool = async (school: any) => {
    const isSuspended = school.subscription_status === 'suspended' || school.status === 'suspended';
    setBusyId(school.id);
    try {
      const res = isSuspended
        ? await reactivateSchool(school.id)
        : await suspendSchool(school.id);
      if (!res.success) {
        toast.error(res.error || 'Failed to update school.');
        return;
      }
      toast.success(isSuspended ? 'School reactivated.' : 'School suspended.');
      router.refresh();
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveSettings = async () => {
    setSavingSettings(true);
    try {
      await Promise.all([
        updatePlatformSetting('support_contacts', supportForm),
        updatePlatformSetting('branding', brandingForm),
        updatePlatformSetting('registration_config', regForm),
      ]);
      toast.success('Platform settings saved!');
      router.refresh();
    } catch {
      toast.error('Failed to save settings.');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleAddPaymentMethod = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await createPaymentMethod(newMethod);
    if (!res.success) {
      toast.error(res.error || 'Failed to add payment method.');
      return;
    }
    toast.success('Payment account added.');
    setNewMethod({
      type: 'bank_transfer',
      provider_name: '',
      account_holder_name: '',
      account_number: '',
      iban: '',
      mobile_number: '',
      instructions: '',
    });
    router.refresh();
  };

  const handleSavePlanEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPlan) return;
    const res = await updatePlan(editingPlan.id, {
      name: editingPlan.name,
      original_price_pkr: Number(editingPlan.original_price_pkr),
      discount_percent: Number(editingPlan.discount_percent),
      final_price_pkr: Number(editingPlan.final_price_pkr),
      duration_days: editingPlan.duration_days ? Number(editingPlan.duration_days) : null,
      is_active: editingPlan.is_active,
      is_recommended: editingPlan.is_recommended,
    });
    if (!res.success) {
      toast.error(res.error || 'Failed to update plan.');
      return;
    }
    toast.success('Package updated!');
    setEditingPlan(null);
    router.refresh();
  };

  const handleCreatePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await createPlan({
      slug: newPlanForm.slug.toLowerCase().replace(/[^a-z0-9-_]/g, '-'),
      name: newPlanForm.name,
      billing_interval: newPlanForm.billing_interval,
      duration_days: Number(newPlanForm.duration_days),
      original_price_pkr: Number(newPlanForm.original_price_pkr),
      discount_percent: Number(newPlanForm.discount_percent),
      final_price_pkr: Number(newPlanForm.final_price_pkr),
      features: newPlanForm.featuresText
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean),
    });
    if (!res.success) {
      toast.error(res.error || 'Failed to create package.');
      return;
    }
    toast.success('New package created!');
    setCreatingPlan(false);
    router.refresh();
  };

  const navItems: { key: TabKey; label: string; icon: any; badge?: number }[] = [
    { key: 'overview', label: 'Overview', icon: LayoutDashboard },
    {
      key: 'payments',
      label: 'Payments',
      icon: CreditCard,
      badge: stats.pendingPayments,
    },
    { key: 'schools', label: 'Schools', icon: Building2 },
    { key: 'plans', label: 'Packages', icon: Package },
    {
      key: 'custom_requests',
      label: 'Custom Requests',
      icon: Sparkles,
      badge: stats.customRequests,
    },
    { key: 'settings', label: 'Settings', icon: Settings },
    { key: 'audit', label: 'Audit Logs', icon: ShieldAlert },
  ];

  const approvedCount = payments.filter((p) => p.status === 'approved').length;
  const rejectedCount = payments.filter((p) => p.status === 'rejected').length;
  const maxRev = Math.max(
    stats.monthlyRevenue,
    stats.yearlyRevenue,
    stats.lifetimeRevenue,
    1
  );

  return (
    <div className="flex min-h-screen bg-slate-50">
      {/* Sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col bg-slate-900 text-slate-200 lg:flex">
        <div className="flex h-16 items-center justify-between border-b border-slate-800 px-5">
          <span className="text-lg font-extrabold text-white tracking-tight">
            Skolic Admin
          </span>
          <span className="rounded bg-blue-600 px-2 py-0.5 text-[10px] font-bold text-white">
            SUPER
          </span>
        </div>

        <nav className="flex-1 space-y-1 p-3">
          {navItems.map((item) => (
            <button
              key={item.key}
              onClick={() => setActiveTab(item.key)}
              className={`flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors ${
                activeTab === item.key
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-300 hover:bg-slate-800 hover:text-white'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <item.icon className="h-4 w-4" />
                {item.label}
              </span>
              {item.badge !== undefined && item.badge > 0 && (
                <span className="rounded-full bg-amber-400 px-2 py-0.5 text-[11px] font-bold text-slate-900">
                  {item.badge}
                </span>
              )}
            </button>
          ))}
        </nav>

        <div className="border-t border-slate-800 p-4 text-xs">
          <p className="font-semibold text-white truncate">
            {adminProfile.full_name}
          </p>
          <p className="text-slate-400 truncate">{adminProfile.email}</p>
          <div className="mt-3 flex items-center gap-2">
            <Link
              href="/"
              className="flex-1 rounded-lg border border-slate-700 py-1.5 text-center text-slate-300 hover:bg-slate-800"
            >
              Website
            </Link>
            <form action="/api/auth/logout" method="POST" className="flex-1">
              <button
                type="submit"
                className="flex w-full items-center justify-center gap-1 rounded-lg bg-slate-800 py-1.5 text-slate-300 hover:bg-slate-700"
              >
                <LogOut className="h-3.5 w-3.5" /> Logout
              </button>
            </form>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex flex-1 flex-col min-w-0">
        {/* Mobile Top Nav */}
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-3 lg:px-8">
          <div>
            <h1 className="text-lg font-bold text-slate-900">
              {navItems.find((n) => n.key === activeTab)?.label}
            </h1>
            <p className="text-xs text-slate-500">
              Skolic Platform Owner Control Center
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5 lg:hidden">
            {navItems.map((item) => (
              <button
                key={item.key}
                onClick={() => setActiveTab(item.key)}
                className={`rounded-lg px-2.5 py-1.5 text-xs font-medium ${
                  activeTab === item.key
                    ? 'bg-blue-600 text-white'
                    : 'bg-slate-100 text-slate-700'
                }`}
              >
                {item.label}
                {item.badge ? ` (${item.badge})` : ''}
              </button>
            ))}
          </div>
        </header>

        <main className="flex-1 space-y-6 p-4 sm:p-6 lg:p-8">
          {/* ── OVERVIEW TAB ── */}
          {activeTab === 'overview' && (
            <>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
                {[
                  { label: 'Total Schools', val: stats.totalSchools, color: 'text-slate-900' },
                  { label: 'Active Subscriptions', val: stats.activeSchools, color: 'text-emerald-600' },
                  {
                    label: 'Pending Payments',
                    val: stats.pendingPayments,
                    color: stats.pendingPayments > 0 ? 'text-amber-600' : 'text-slate-900',
                    highlight: stats.pendingPayments > 0,
                  },
                  { label: 'Expired Subscriptions', val: stats.expiredSchools, color: 'text-red-600' },
                  { label: 'Demo Accounts', val: stats.demoSchools, color: 'text-blue-600' },
                  { label: 'Monthly Revenue', val: formatPKR(stats.monthlyRevenue), color: 'text-slate-900' },
                  { label: 'Yearly Revenue', val: formatPKR(stats.yearlyRevenue), color: 'text-slate-900' },
                  { label: 'Lifetime Sales', val: formatPKR(stats.lifetimeRevenue), color: 'text-indigo-600' },
                  { label: 'Total Revenue', val: formatPKR(stats.totalRevenue), color: 'text-emerald-700' },
                  { label: 'Custom Requests', val: stats.customRequests, color: 'text-purple-600' },
                ].map((card) => (
                  <div
                    key={card.label}
                    className={`rounded-2xl border bg-white p-5 shadow-sm ${
                      card.highlight ? 'border-amber-300 bg-amber-50/40' : 'border-slate-200'
                    }`}
                  >
                    <p className="text-xs font-medium text-slate-500">{card.label}</p>
                    <p className={`mt-2 text-2xl font-extrabold ${card.color}`}>
                      {card.val}
                    </p>
                  </div>
                ))}
              </div>

              {/* Charts Row */}
              <div className="grid gap-6 lg:grid-cols-2">
                <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                  <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                    <TrendingUp className="h-4 w-4 text-blue-600" />
                    Revenue Breakdown by Package Type
                  </h3>
                  <div className="mt-5 space-y-4">
                    {[
                      { label: 'Monthly & Demo', amount: stats.monthlyRevenue, bar: 'bg-blue-600' },
                      { label: 'Yearly Subscriptions', amount: stats.yearlyRevenue, bar: 'bg-emerald-600' },
                      { label: 'Lifetime / Own Software', amount: stats.lifetimeRevenue, bar: 'bg-indigo-600' },
                    ].map((row) => (
                      <div key={row.label}>
                        <div className="flex justify-between text-xs font-medium text-slate-700 mb-1">
                          <span>{row.label}</span>
                          <span>{formatPKR(row.amount)}</span>
                        </div>
                        <div className="h-3 w-full rounded-full bg-slate-100 overflow-hidden">
                          <div
                            className={`h-full rounded-full ${row.bar}`}
                            style={{ width: `${Math.round((row.amount / maxRev) * 100)}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                  <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                    <Clock className="h-4 w-4 text-amber-600" />
                    Payment Approval Statistics
                  </h3>
                  <div className="mt-5 grid grid-cols-3 gap-4 text-center">
                    <div className="rounded-xl bg-amber-50 p-4">
                      <p className="text-2xl font-extrabold text-amber-700">
                        {stats.pendingPayments}
                      </p>
                      <p className="mt-1 text-xs font-medium text-amber-800">Pending</p>
                    </div>
                    <div className="rounded-xl bg-emerald-50 p-4">
                      <p className="text-2xl font-extrabold text-emerald-700">
                        {approvedCount}
                      </p>
                      <p className="mt-1 text-xs font-medium text-emerald-800">Approved</p>
                    </div>
                    <div className="rounded-xl bg-red-50 p-4">
                      <p className="text-2xl font-extrabold text-red-700">
                        {rejectedCount}
                      </p>
                      <p className="mt-1 text-xs font-medium text-red-800">Rejected</p>
                    </div>
                  </div>
                </div>
              </div>
            </>
          )}

          {/* ── PAYMENTS TAB ── */}
          {activeTab === 'payments' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap gap-2">
                  {['all', 'pending_verification', 'approved', 'rejected', 'info_requested'].map((f) => (
                    <button
                      key={f}
                      onClick={() => setPaymentFilter(f)}
                      className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                        paymentFilter === f
                          ? 'bg-slate-900 text-white'
                          : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {f === 'all' ? 'All' : f.replace(/_/g, ' ').toUpperCase()}
                    </button>
                  ))}
                </div>
              </div>

              <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                      <tr>
                        <th className="px-4 py-3">Payment Ref</th>
                        <th className="px-4 py-3">School</th>
                        <th className="px-4 py-3">Admin</th>
                        <th className="px-4 py-3">Package</th>
                        <th className="px-4 py-3">Amount</th>
                        <th className="px-4 py-3">Method / TID</th>
                        <th className="px-4 py-3">Date</th>
                        <th className="px-4 py-3">Status</th>
                        <th className="px-4 py-3">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredPayments.length === 0 ? (
                        <tr>
                          <td colSpan={9} className="px-4 py-8 text-center text-slate-500">
                            No payment records match the selected filter.
                          </td>
                        </tr>
                      ) : (
                        filteredPayments.map((p) => (
                          <tr key={p.id} className="hover:bg-slate-50/70">
                            <td className="px-4 py-3 font-mono text-xs font-semibold">
                              {p.payment_reference}
                            </td>
                            <td className="px-4 py-3 font-medium text-slate-900">
                              {p.organization?.name || 'N/A'}
                            </td>
                            <td className="px-4 py-3 text-xs text-slate-600">
                              {p.submitter?.full_name || 'Admin'}
                            </td>
                            <td className="px-4 py-3 text-xs font-medium">
                              {p.plan?.name || 'Plan'}
                            </td>
                            <td className="px-4 py-3 font-bold text-slate-900">
                              {formatPKR(p.amount_pkr)}
                            </td>
                            <td className="px-4 py-3 text-xs">
                              <div>{p.payment_method_name}</div>
                              <div className="font-mono text-slate-500">{p.transaction_id}</div>
                            </td>
                            <td className="px-4 py-3 text-xs text-slate-500">
                              {new Date(p.created_at).toLocaleDateString('en-PK')}
                            </td>
                            <td className="px-4 py-3">
                              <StatusPill status={p.status} />
                            </td>
                            <td className="px-4 py-3">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <button
                                  onClick={() => handleViewReceipt(p)}
                                  disabled={busyId === p.id}
                                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                                >
                                  <Eye className="h-3.5 w-3.5" /> Receipt
                                </button>
                                {p.status !== 'approved' && (
                                  <>
                                    <button
                                      onClick={() => setApproveConfirm(p)}
                                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-700"
                                    >
                                      <CheckCircle2 className="h-3.5 w-3.5" /> Approve
                                    </button>
                                    <button
                                      onClick={() =>
                                        setRejectModal({ payment: p, reason: '' })
                                      }
                                      className="inline-flex items-center gap-1 rounded-lg bg-red-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-red-700"
                                    >
                                      <XCircle className="h-3.5 w-3.5" /> Reject
                                    </button>
                                    <button
                                      onClick={() =>
                                        setInfoModal({ payment: p, notes: '' })
                                      }
                                      className="inline-flex items-center gap-1 rounded-lg border border-blue-300 bg-blue-50 px-2 py-1 text-xs font-medium text-blue-700 hover:bg-blue-100"
                                    >
                                      <MessageSquare className="h-3.5 w-3.5" /> Info
                                    </button>
                                  </>
                                )}
                              </div>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* ── SCHOOLS TAB ── */}
          {activeTab === 'schools' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="relative w-full max-w-sm">
                  <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <input
                    value={schoolSearch}
                    onChange={(e) => setSchoolSearch(e.target.value)}
                    placeholder="Search schools by name, city, email..."
                    className="w-full rounded-xl border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <select
                    value={schoolFilter}
                    onChange={(e) => setSchoolFilter(e.target.value)}
                    className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    <option value="all">All Statuses</option>
                    <option value="active">Active</option>
                    <option value="pending_payment">Pending Payment</option>
                    <option value="pending_verification">Pending Verification</option>
                    <option value="expired">Expired</option>
                    <option value="suspended">Suspended</option>
                  </select>
                  <Link
                    href="/super-admin/organizations"
                    className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Manage Orgs <ExternalLink className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </div>

              <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                      <tr>
                        <th className="px-4 py-3">School Name</th>
                        <th className="px-4 py-3">City</th>
                        <th className="px-4 py-3">Current Plan</th>
                        <th className="px-4 py-3">Status</th>
                        <th className="px-4 py-3">Registered</th>
                        <th className="px-4 py-3">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredSchools.map((s) => {
                        const latestSub = s.subscriptions?.[0];
                        const isSuspended =
                          s.subscription_status === 'suspended' || s.status === 'suspended';
                        return (
                          <tr key={s.id} className="hover:bg-slate-50/70">
                            <td className="px-4 py-3">
                              <div className="font-semibold text-slate-900">{s.name}</div>
                              <div className="text-xs text-slate-500">{s.email}</div>
                            </td>
                            <td className="px-4 py-3 text-xs text-slate-600">
                              {s.city || '—'}
                            </td>
                            <td className="px-4 py-3 text-xs font-medium">
                              {latestSub?.plan?.name || 'Not selected'}
                            </td>
                            <td className="px-4 py-3">
                              <StatusPill status={s.subscription_status || s.status} />
                            </td>
                            <td className="px-4 py-3 text-xs text-slate-500">
                              {new Date(s.created_at).toLocaleDateString('en-PK')}
                            </td>
                            <td className="px-4 py-3">
                              <button
                                onClick={() => handleToggleSchool(s)}
                                disabled={busyId === s.id}
                                className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold ${
                                  isSuspended
                                    ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                                    : 'border border-red-300 bg-red-50 text-red-700 hover:bg-red-100'
                                }`}
                              >
                                {isSuspended ? (
                                  <>
                                    <RefreshCw className="h-3.5 w-3.5" /> Reactivate
                                  </>
                                ) : (
                                  <>
                                    <Ban className="h-3.5 w-3.5" /> Suspend
                                  </>
                                )}
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* ── PLANS TAB ── */}
          {activeTab === 'plans' && (
            <div className="space-y-6">
              <div className="flex items-center justify-between">
                <p className="text-sm text-slate-600">
                  Configure subscription package prices, discounts, durations, and visibility without changing code.
                </p>
                <button
                  onClick={() => setCreatingPlan(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                >
                  <Plus className="h-4 w-4" /> Create Package
                </button>
              </div>

              <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
                {plans.map((p) => (
                  <div
                    key={p.id}
                    className="flex flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
                  >
                    <div className="flex items-center justify-between">
                      <h3 className="font-bold text-slate-900">{p.name}</h3>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          p.is_active
                            ? 'bg-emerald-100 text-emerald-700'
                            : 'bg-slate-200 text-slate-600'
                        }`}
                      >
                        {p.is_active ? 'ACTIVE' : 'DISABLED'}
                      </span>
                    </div>
                    <p className="mt-2 text-2xl font-extrabold text-slate-900">
                      {formatPKR(p.final_price_pkr)}
                    </p>
                    {p.discount_percent > 0 && (
                      <p className="text-xs text-emerald-600 font-medium">
                        {p.discount_percent}% off {formatPKR(p.original_price_pkr)}
                      </p>
                    )}
                    <p className="mt-1 text-xs text-slate-500">
                      Interval: {p.billing_interval}
                    </p>
                    <button
                      onClick={() => setEditingPlan(p)}
                      className="mt-4 w-full rounded-xl border border-slate-300 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      Edit Package
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ── CUSTOM REQUESTS TAB ── */}
          {activeTab === 'custom_requests' && (
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                    <tr>
                      <th className="px-4 py-3">School</th>
                      <th className="px-4 py-3">Contact</th>
                      <th className="px-4 py-3">Scale</th>
                      <th className="px-4 py-3">Customizations</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {customRequests.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                          No custom software requests yet.
                        </td>
                      </tr>
                    ) : (
                      customRequests.map((req) => (
                        <tr key={req.id}>
                          <td className="px-4 py-3 font-semibold text-slate-900">
                            {req.school_name}
                          </td>
                          <td className="px-4 py-3 text-xs">
                            <div>{req.contact_person}</div>
                            <div className="text-slate-500">
                              {req.phone} • {req.email}
                            </div>
                          </td>
                          <td className="px-4 py-3 text-xs text-slate-600">
                            {req.student_count || '?'} students • {req.campus_count || 1} campuses
                          </td>
                          <td className="px-4 py-3 text-xs text-slate-600 max-w-xs">
                            {req.required_customizations}
                          </td>
                          <td className="px-4 py-3">
                            <StatusPill status={req.status} />
                          </td>
                          <td className="px-4 py-3">
                            <select
                              value={req.status}
                              onChange={async (e) => {
                                await updateCustomSoftwareRequest(req.id, {
                                  status: e.target.value,
                                });
                                toast.success('Request status updated');
                                router.refresh();
                              }}
                              className="rounded-lg border border-slate-300 px-2 py-1 text-xs"
                            >
                              <option value="pending">Pending</option>
                              <option value="reviewing">Reviewing</option>
                              <option value="quoted">Quoted</option>
                              <option value="accepted">Accepted</option>
                              <option value="declined">Declined</option>
                            </select>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ── SETTINGS TAB ── */}
          {activeTab === 'settings' && (
            <div className="grid gap-6 lg:grid-cols-2">
              {/* Support & Platform Settings */}
              <div className="space-y-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                <h3 className="text-base font-bold text-slate-900">
                  Support Contact Information
                </h3>
                <div className="space-y-3 text-sm">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">
                      Super Admin WhatsApp Number
                    </label>
                    <input
                      value={supportForm.whatsapp}
                      onChange={(e) =>
                        setSupportForm({ ...supportForm, whatsapp: e.target.value })
                      }
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">
                      Super Admin Contact Phone
                    </label>
                    <input
                      value={supportForm.phone}
                      onChange={(e) =>
                        setSupportForm({ ...supportForm, phone: e.target.value })
                      }
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">
                      Official Skolic Support Email
                    </label>
                    <input
                      value={supportForm.email}
                      onChange={(e) =>
                        setSupportForm({ ...supportForm, email: e.target.value })
                      }
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                </div>

                <hr className="border-slate-100" />

                <h3 className="text-base font-bold text-slate-900">
                  Platform & Registration Controls
                </h3>
                <div className="space-y-3 text-sm">
                  <label className="flex items-center justify-between rounded-xl border border-slate-200 p-3">
                    <span className="font-medium text-slate-700">
                      Allow Public School Registration
                    </span>
                    <input
                      type="checkbox"
                      checked={regForm.registration_enabled}
                      onChange={(e) =>
                        setRegForm({
                          ...regForm,
                          registration_enabled: e.target.checked,
                        })
                      }
                      className="h-4 w-4"
                    />
                  </label>
                  <label className="flex items-center justify-between rounded-xl border border-slate-200 p-3">
                    <span className="font-medium text-slate-700">
                      Allow Demo Plan (Rs. 500 / 7 Days)
                    </span>
                    <input
                      type="checkbox"
                      checked={regForm.demo_enabled}
                      onChange={(e) =>
                        setRegForm({ ...regForm, demo_enabled: e.target.checked })
                      }
                      className="h-4 w-4"
                    />
                  </label>
                  <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 p-3">
                    <span className="flex items-center gap-2 text-xs font-medium text-slate-700">
                      <Mail className="h-4 w-4 text-blue-600" />
                      SMTP Email Integration Status
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                        emailConfigured
                          ? 'bg-emerald-100 text-emerald-700'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {emailConfigured ? 'CONFIGURED' : 'NOT CONFIGURED'}
                    </span>
                  </div>
                </div>

                <button
                  onClick={handleSaveSettings}
                  disabled={savingSettings}
                  className="w-full rounded-xl bg-blue-600 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
                >
                  {savingSettings ? 'Saving...' : 'Save Platform Settings'}
                </button>
              </div>

              {/* Payment Accounts Management */}
              <div className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                <h3 className="text-base font-bold text-slate-900">
                  Configured Payment Accounts
                </h3>
                <div className="space-y-3">
                  {paymentMethods.map((m) => (
                    <div
                      key={m.id}
                      className="flex items-start justify-between rounded-xl border border-slate-200 p-3.5 text-xs"
                    >
                      <div>
                        <p className="font-bold text-slate-900">
                          {m.provider_name} ({m.type})
                        </p>
                        <p className="text-slate-600">
                          {m.account_holder_name} • {m.account_number}
                        </p>
                        {m.iban && <p className="text-slate-500">IBAN: {m.iban}</p>}
                      </div>
                      <button
                        onClick={async () => {
                          await updatePaymentMethod(m.id, { is_active: !m.is_active });
                          toast.success('Payment method updated');
                          router.refresh();
                        }}
                        className={`rounded-lg px-2.5 py-1 font-semibold ${
                          m.is_active
                            ? 'bg-emerald-100 text-emerald-700'
                            : 'bg-slate-200 text-slate-600'
                        }`}
                      >
                        {m.is_active ? 'Enabled' : 'Disabled'}
                      </button>
                    </div>
                  ))}
                </div>

                <hr className="border-slate-100" />

                <form onSubmit={handleAddPaymentMethod} className="space-y-3">
                  <h4 className="text-sm font-bold text-slate-800">
                    Add New Payment Account
                  </h4>
                  <div className="grid gap-2.5 sm:grid-cols-2">
                    <select
                      value={newMethod.type}
                      onChange={(e) =>
                        setNewMethod({ ...newMethod, type: e.target.value as any })
                      }
                      className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
                    >
                      <option value="bank_transfer">Bank Transfer</option>
                      <option value="easypaisa">Easypaisa</option>
                      <option value="jazzcash">JazzCash</option>
                    </select>
                    <input
                      required
                      placeholder="Bank / Provider Name"
                      value={newMethod.provider_name}
                      onChange={(e) =>
                        setNewMethod({ ...newMethod, provider_name: e.target.value })
                      }
                      className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
                    />
                    <input
                      required
                      placeholder="Account Holder Name"
                      value={newMethod.account_holder_name}
                      onChange={(e) =>
                        setNewMethod({
                          ...newMethod,
                          account_holder_name: e.target.value,
                        })
                      }
                      className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
                    />
                    <input
                      required
                      placeholder="Account / Mobile Number"
                      value={newMethod.account_number}
                      onChange={(e) =>
                        setNewMethod({ ...newMethod, account_number: e.target.value })
                      }
                      className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
                    />
                    <input
                      placeholder="IBAN (optional)"
                      value={newMethod.iban}
                      onChange={(e) =>
                        setNewMethod({ ...newMethod, iban: e.target.value })
                      }
                      className="rounded-lg border border-slate-300 px-3 py-2 text-xs sm:col-span-2"
                    />
                  </div>
                  <button
                    type="submit"
                    className="w-full rounded-xl bg-slate-900 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                  >
                    Add Payment Account
                  </button>
                </form>
              </div>
            </div>
          )}

          {/* ── AUDIT LOGS TAB ── */}
          {activeTab === 'audit' && (
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50 uppercase text-slate-500">
                    <tr>
                      <th className="px-4 py-3">Timestamp</th>
                      <th className="px-4 py-3">Action</th>
                      <th className="px-4 py-3">Entity</th>
                      <th className="px-4 py-3">Details</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {auditLogs.map((log) => (
                      <tr key={log.id}>
                        <td className="px-4 py-3 text-slate-500">
                          {new Date(log.created_at).toLocaleString('en-PK')}
                        </td>
                        <td className="px-4 py-3 font-semibold text-slate-900">
                          {log.action}
                        </td>
                        <td className="px-4 py-3 font-mono text-slate-600">
                          {log.entity_type} ({log.entity_id})
                        </td>
                        <td className="px-4 py-3 font-mono text-slate-500 max-w-md truncate">
                          {JSON.stringify(log.metadata || {})}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* Receipt Preview Modal */}
      {receiptModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="w-full max-w-2xl rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-bold text-slate-900">
                Payment Receipt — {receiptModal.payment.payment_reference}
              </h3>
              <button
                onClick={() => setReceiptModal(null)}
                className="text-xs font-semibold text-slate-500 hover:text-slate-800"
              >
                Close
              </button>
            </div>
            <div className="mt-4 max-h-[65vh] overflow-auto rounded-xl border border-slate-200 bg-slate-50 p-2 text-center">
              {receiptModal.url ? (
                receiptModal.payment.receipt_mime_type === 'application/pdf' ? (
                  <iframe src={receiptModal.url} className="h-[55vh] w-full" />
                ) : (
                  <img
                    src={receiptModal.url}
                    alt="Payment Receipt"
                    className="mx-auto max-h-[55vh] rounded-lg object-contain"
                  />
                )
              ) : (
                <p className="py-12 text-sm text-slate-500">
                  Unable to load receipt preview.
                </p>
              )}
            </div>
            {receiptModal.url && (
              <div className="mt-4 flex justify-end">
                <a
                  href={receiptModal.url}
                  download={receiptModal.payment.receipt_file_name || 'receipt'}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                >
                  <Download className="h-4 w-4" /> Download Receipt
                </a>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Approve Confirmation Dialog */}
      {approveConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <h3 className="text-lg font-bold text-slate-900">
              Confirm Payment Approval
            </h3>
            <p className="mt-2 text-sm text-slate-600">
              Are you sure you want to approve payment{' '}
              <strong>{approveConfirm.payment_reference}</strong> (
              {formatPKR(approveConfirm.amount_pkr)}) for{' '}
              <strong>{approveConfirm.organization?.name}</strong>? This will
              immediately activate their school subscription and send an
              activation email.
            </p>
            <div className="mt-6 flex justify-end gap-2">
              <button
                onClick={() => setApproveConfirm(null)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
              >
                Cancel
              </button>
              <button
                onClick={handleApprove}
                disabled={busyId === approveConfirm.id}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
              >
                {busyId === approveConfirm.id && (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                )}
                Yes, Approve & Activate
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Reject Modal */}
      {rejectModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <h3 className="text-lg font-bold text-slate-900">Reject Payment</h3>
            <p className="mt-1 text-xs text-slate-500">
              Provide a clear reason for {rejectModal.payment.payment_reference}. The customer will see this reason and can upload a corrected receipt.
            </p>
            <textarea
              rows={3}
              required
              value={rejectModal.reason}
              onChange={(e) =>
                setRejectModal({ ...rejectModal, reason: e.target.value })
              }
              placeholder="e.g., Transaction ID does not match bank statement / blurry receipt"
              className="mt-4 w-full rounded-xl border border-slate-300 p-3 text-sm"
            />
            <div className="mt-4 flex justify-end gap-2">
              <button
                onClick={() => setRejectModal(null)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
              >
                Cancel
              </button>
              <button
                onClick={handleReject}
                disabled={busyId === rejectModal.payment.id}
                className="rounded-xl bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-60"
              >
                Reject Payment
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Request Info Modal */}
      {infoModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <h3 className="text-lg font-bold text-slate-900">
              Request Additional Information
            </h3>
            <textarea
              rows={3}
              value={infoModal.notes}
              onChange={(e) => setInfoModal({ ...infoModal, notes: e.target.value })}
              placeholder="Specify what extra details or receipt image you need..."
              className="mt-4 w-full rounded-xl border border-slate-300 p-3 text-sm"
            />
            <div className="mt-4 flex justify-end gap-2">
              <button
                onClick={() => setInfoModal(null)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
              >
                Cancel
              </button>
              <button
                onClick={handleRequestInfo}
                className="rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
              >
                Send Request
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Plan Modal */}
      {editingPlan && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={handleSavePlanEdit}
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl space-y-3"
          >
            <h3 className="text-lg font-bold text-slate-900">
              Edit Package: {editingPlan.name}
            </h3>
            <div>
              <label className="text-xs font-semibold text-slate-600">Name</label>
              <input
                value={editingPlan.name}
                onChange={(e) => setEditingPlan({ ...editingPlan, name: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="text-xs font-semibold text-slate-600">Original (PKR)</label>
                <input
                  type="number"
                  value={editingPlan.original_price_pkr}
                  onChange={(e) =>
                    setEditingPlan({
                      ...editingPlan,
                      original_price_pkr: Number(e.target.value),
                    })
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-600">Discount %</label>
                <input
                  type="number"
                  value={editingPlan.discount_percent}
                  onChange={(e) =>
                    setEditingPlan({
                      ...editingPlan,
                      discount_percent: Number(e.target.value),
                    })
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-600">Final (PKR)</label>
                <input
                  type="number"
                  value={editingPlan.final_price_pkr}
                  onChange={(e) =>
                    setEditingPlan({
                      ...editingPlan,
                      final_price_pkr: Number(e.target.value),
                    })
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>
            <label className="flex items-center gap-2 text-xs font-medium">
              <input
                type="checkbox"
                checked={editingPlan.is_active}
                onChange={(e) =>
                  setEditingPlan({ ...editingPlan, is_active: e.target.checked })
                }
              />
              Package Enabled
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingPlan(null)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white"
              >
                Save Changes
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Create Plan Modal */}
      {creatingPlan && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={handleCreatePlan}
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl space-y-3"
          >
            <h3 className="text-lg font-bold text-slate-900">Create New Package</h3>
            <input
              required
              placeholder="Slug (e.g., quarterly)"
              value={newPlanForm.slug}
              onChange={(e) => setNewPlanForm({ ...newPlanForm, slug: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              required
              placeholder="Package Name"
              value={newPlanForm.name}
              onChange={(e) => setNewPlanForm({ ...newPlanForm, name: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                placeholder="Duration Days"
                value={newPlanForm.duration_days}
                onChange={(e) =>
                  setNewPlanForm({ ...newPlanForm, duration_days: Number(e.target.value) })
                }
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                type="number"
                placeholder="Final Price PKR"
                value={newPlanForm.final_price_pkr}
                onChange={(e) =>
                  setNewPlanForm({
                    ...newPlanForm,
                    final_price_pkr: Number(e.target.value),
                    original_price_pkr: Number(e.target.value),
                  })
                }
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <textarea
              rows={3}
              placeholder="Features (one per line)"
              value={newPlanForm.featuresText}
              onChange={(e) =>
                setNewPlanForm({ ...newPlanForm, featuresText: e.target.value })
              }
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCreatingPlan(false)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white"
              >
                Create Package
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
