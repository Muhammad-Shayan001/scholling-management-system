import type { ReactNode } from 'react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { getOrganizationSubscriptionContext } from '@/lib/saas/server';
import { CreditCard, Clock, AlertTriangle } from 'lucide-react';

export default async function AdminLayout({
  children,
}: {
  children: ReactNode;
}) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect('/login');
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select('role, organization_id')
    .eq('id', user.id)
    .single();

  if (profile?.role !== 'admin' || !profile.organization_id) {
    redirect('/login');
  }

  const subCtx = await getOrganizationSubscriptionContext(profile.organization_id);

  // Pending onboarding states must go to /subscription
  if (
    subCtx.effectiveStatus === 'pending_payment' ||
    subCtx.effectiveStatus === 'pending_verification' ||
    subCtx.effectiveStatus === 'rejected'
  ) {
    redirect('/subscription');
  }

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Demo Account Banner */}
      {subCtx.isDemo && subCtx.isOperationalAllowed && (
        <div className="bg-amber-500 px-4 py-2 text-slate-950">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 text-xs font-semibold">
            <span className="flex items-center gap-2">
              <Clock className="h-4 w-4" />
              DEMO ACCOUNT — {subCtx.remainingDays ?? 0} day(s) remaining (Limits: 1 campus, 50 students, 5 teachers)
            </span>
            <Link
              href="/admin/billing"
              className="rounded-lg bg-slate-900 px-3 py-1 text-white hover:bg-slate-800"
            >
              Upgrade Plan
            </Link>
          </div>
        </div>
      )}

      {/* Expiring Soon Banner */}
      {!subCtx.isDemo && subCtx.effectiveStatus === 'expiring_soon' && (
        <div className="bg-orange-600 px-4 py-2 text-white">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 text-xs font-semibold">
            <span className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4" />
              Your Skolic subscription expires in {subCtx.remainingDays ?? 0} day(s). Renew early to preserve remaining time!
            </span>
            <Link
              href="/admin/billing"
              className="rounded-lg bg-white px-3 py-1 text-orange-700 hover:bg-orange-50"
            >
              Renew Now
            </Link>
          </div>
        </div>
      )}

      {/* Quick Billing Bar */}
      <div className="border-b border-slate-200 bg-white px-4 py-2">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 text-xs">
          <nav aria-label="School administration" className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <Link href="/admin" className="font-semibold text-slate-700 hover:text-blue-600">
              Dashboard
            </Link>
            <Link href="/admin/academic" className="text-slate-600 hover:text-blue-600">
              Academic
            </Link>
            <Link href="/admin/attendance" className="text-slate-600 hover:text-blue-600">
              Attendance
            </Link>
            <Link href="/admin/students" className="text-slate-600 hover:text-blue-600">
              Students
            </Link>
            <Link href="/admin/teachers" className="text-slate-600 hover:text-blue-600">
              Teachers
            </Link>
            <Link href="/admin/campuses" className="text-slate-600 hover:text-blue-600">
              Campuses
            </Link>
            <Link href="/admin/finance/fees" className="text-slate-600 hover:text-blue-600">
              Fees
            </Link>
            <Link href="/admin/finance/reports" className="text-slate-600 hover:text-blue-600">
              Reports
            </Link>
            <Link href="/admin/members" className="text-slate-600 hover:text-blue-600">
              Members
            </Link>
            <Link href="/admin/settings" className="text-slate-600 hover:text-blue-600">
              Settings
            </Link>
          </nav>
          <Link
            href="/admin/billing"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1 font-semibold text-slate-700 hover:bg-slate-100"
          >
            <CreditCard className="h-3.5 w-3.5 text-blue-600" />
            Subscription &amp; Billing
          </Link>
        </div>
      </div>

      {children}
    </div>
  );
}
