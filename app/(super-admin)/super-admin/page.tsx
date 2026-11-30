import { createClient } from '@/lib/supabase/server';
import { redirect } from 'next/navigation';
import { Metadata } from 'next';
import {
  getSuperAdminDashboardStats,
  getPendingPayments,
  getAllSchools,
  getAllPlansForAdmin,
  getAllPaymentMethodsForAdmin,
  getCustomSoftwareRequests,
  getAuditLogs,
} from '@/app/_lib/actions/saas/admin';
import {
  getSupportContacts,
  getPlatformBranding,
  getRegistrationConfig,
} from '@/lib/saas/server';
import { isEmailConfigured } from '@/lib/email';
import { SuperAdminDashboardClient } from './dashboard-client';

export const metadata: Metadata = {
  title: 'Super Admin Dashboard | Skolic SaaS',
  description: 'Platform administration, payment verification, plans, and school management',
};

export default async function SuperAdminDashboard() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect('/login');
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select('role, full_name, email')
    .eq('id', user.id)
    .single();

  if (profile?.role !== 'super_admin') {
    redirect('/login');
  }

  const [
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
  ] = await Promise.all([
    getSuperAdminDashboardStats(),
    getPendingPayments(),
    getAllSchools(),
    getAllPlansForAdmin(),
    getAllPaymentMethodsForAdmin(),
    getCustomSoftwareRequests(),
    getAuditLogs(50),
    getSupportContacts(),
    getPlatformBranding(),
    getRegistrationConfig(),
  ]);

  return (
    <SuperAdminDashboardClient
      adminProfile={profile}
      stats={stats}
      payments={payments}
      schools={schools}
      plans={plans}
      paymentMethods={paymentMethods}
      customRequests={customRequests}
      auditLogs={auditLogs}
      supportContacts={supportContacts}
      branding={branding}
      registrationConfig={registrationConfig}
      emailConfigured={isEmailConfigured()}
    />
  );
}
