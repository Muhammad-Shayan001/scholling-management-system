import { redirect } from 'next/navigation';
import { Metadata } from 'next';
import {
  getMySubscriptionDetails,
  getPlansForCustomer,
  getPaymentMethods,
} from '@/app/_lib/actions/saas/payment';
import { getSupportContacts } from '@/lib/saas/server';
import { SubscriptionPageClient } from './subscription-page';

export const metadata: Metadata = {
  title: 'Subscription & Payment | Skolic',
  description: 'Select your Skolic package, transfer payment, and upload your payment slip.',
};

export default async function SubscriptionPage() {
  const details = await getMySubscriptionDetails();

  if ('error' in details && details.error === 'Unauthorized') {
    redirect('/login');
  }

  if ('error' in details) {
    redirect('/register');
  }

  const [plans, paymentMethods, supportContacts] = await Promise.all([
    getPlansForCustomer(),
    getPaymentMethods(),
    getSupportContacts(),
  ]);

  return (
    <SubscriptionPageClient
      profile={details.profile}
      organization={details.organization}
      currentSubscription={details.currentSubscription}
      payments={details.payments}
      plans={plans}
      paymentMethods={paymentMethods}
      supportContacts={supportContacts}
    />
  );
}
