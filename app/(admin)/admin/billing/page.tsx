import { redirect } from 'next/navigation';
import { Metadata } from 'next';
import {
  getMySubscriptionDetails,
  getPlansForCustomer,
  getPaymentMethods,
} from '@/app/_lib/actions/saas/payment';
import {
  getOrganizationSubscriptionContext,
  getSupportContacts,
} from '@/lib/saas/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { BillingClient } from './billing-client';

export const metadata: Metadata = {
  title: 'Subscription & Billing | Skolic School Admin',
  description: 'Manage your Skolic school subscription, renewals, upgrades, and invoices.',
};

export default async function AdminBillingPage() {
  const details = await getMySubscriptionDetails();
  if ('error' in details) {
    redirect('/login');
  }

  const orgId = details.organization.id;
  const admin = createAdminClient();

  const [subContext, plans, paymentMethods, supportContacts, usageCounts] =
    await Promise.all([
      getOrganizationSubscriptionContext(orgId),
      getPlansForCustomer(),
      getPaymentMethods(),
      getSupportContacts(),
      Promise.all([
        admin
          .from('campuses')
          .select('*', { count: 'exact', head: true })
          .eq('organization_id', orgId),
        admin
          .from('students')
          .select('*', { count: 'exact', head: true })
          .eq('organization_id', orgId),
        admin
          .from('teachers')
          .select('*', { count: 'exact', head: true })
          .eq('organization_id', orgId),
      ]),
    ]);

  return (
    <BillingClient
      organization={details.organization}
      profile={details.profile}
      subContext={subContext}
      payments={details.payments}
      invoices={details.invoices}
      plans={plans}
      paymentMethods={paymentMethods}
      supportContacts={supportContacts}
      usage={{
        campuses: usageCounts[0].count ?? 0,
        students: usageCounts[1].count ?? 0,
        teachers: usageCounts[2].count ?? 0,
      }}
    />
  );
}
