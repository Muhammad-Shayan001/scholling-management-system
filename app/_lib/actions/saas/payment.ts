'use server';

import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { generatePaymentReference } from '@/lib/saas/subscription';
import { sendPaymentSubmittedEmail } from '@/lib/email';
import { formatPKR } from '@/lib/saas/subscription';
import { logAuditSafe } from '@/lib/saas/audit';
import type { SubscriptionPaymentRecord, SubscriptionPlan, PaymentMethodConfig } from '@/lib/saas/types';

export async function getPlansForCustomer(): Promise<SubscriptionPlan[]> {
  const admin = createAdminClient();
  const { data } = await admin
    .from('subscription_plans')
    .select('*')
    .eq('is_active', true)
    .order('display_order');
  return (data ?? []) as SubscriptionPlan[];
}

export async function getPaymentMethods(): Promise<PaymentMethodConfig[]> {
  const admin = createAdminClient();
  const { data } = await admin
    .from('payment_methods')
    .select('*')
    .eq('is_active', true)
    .order('display_order');
  return (data ?? []) as PaymentMethodConfig[];
}

export async function getMySubscriptionDetails() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: 'Unauthorized' };

  const { data: profile } = await supabase
    .from('profiles')
    .select('id, full_name, email, role, organization_id')
    .eq('id', user.id)
    .single();

  if (!profile?.organization_id) return { error: 'No organization found' };

  const admin = createAdminClient();

  const { data: org } = await admin
    .from('organizations')
    .select('*')
    .eq('id', profile.organization_id)
    .single();

  const { data: subscriptions } = await admin
    .from('subscriptions')
    .select('*, plan:subscription_plans(*)')
    .eq('organization_id', profile.organization_id)
    .order('created_at', { ascending: false });

  const { data: payments } = await admin
    .from('subscription_payments')
    .select('*, plan:subscription_plans(name, slug, billing_interval)')
    .eq('organization_id', profile.organization_id)
    .order('created_at', { ascending: false });

  const { data: invoices } = await admin
    .from('saas_invoices')
    .select('*')
    .eq('organization_id', profile.organization_id)
    .order('created_at', { ascending: false });

  return {
    profile,
    organization: org,
    subscriptions: subscriptions ?? [],
    payments: (payments ?? []) as SubscriptionPaymentRecord[],
    invoices: invoices ?? [],
    currentSubscription: subscriptions?.[0] ?? null,
  };
}

export async function submitPaymentSlip(formData: FormData): Promise<{
  success: boolean;
  paymentReference?: string;
  error?: string;
}> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { success: false, error: 'Unauthorized' };

  const { data: profile } = await supabase
    .from('profiles')
    .select('id, full_name, email, role, organization_id')
    .eq('id', user.id)
    .single();

  if (!profile?.organization_id) return { success: false, error: 'No organization found' };
  if (profile.role !== 'admin') return { success: false, error: 'Only school administrators can submit payments' };

  const admin = createAdminClient();

  const planId = formData.get('planId') as string;
  const amountPaid = parseFloat(formData.get('amountPaid') as string || '0');
  const paymentMethodId = formData.get('paymentMethodId') as string;
  const paymentMethodName = formData.get('paymentMethodName') as string;
  const transactionId = formData.get('transactionId') as string;
  const transactionDate = formData.get('transactionDate') as string;
  const customerMessage = formData.get('customerMessage') as string || null;
  const receiptFile = formData.get('receipt') as File | null;
  const paymentType = (formData.get('paymentType') as string) || 'new';

  if (!planId || !amountPaid || !paymentMethodName || !transactionId || !transactionDate) {
    return { success: false, error: 'All required fields must be filled' };
  }

  if (!receiptFile || receiptFile.size === 0) {
    return { success: false, error: 'Payment receipt is required' };
  }

  if (receiptFile.size > 5 * 1024 * 1024) {
    return { success: false, error: 'Receipt file must be under 5 MB' };
  }

  const allowedTypes = ['image/jpeg', 'image/png', 'application/pdf'];
  if (!allowedTypes.includes(receiptFile.type)) {
    return { success: false, error: 'Only JPG, PNG, and PDF files are allowed' };
  }

  // Check for duplicate transaction
  const { data: existing } = await admin
    .from('subscription_payments')
    .select('id')
    .eq('transaction_id', transactionId)
    .eq('payment_method_name', paymentMethodName)
    .maybeSingle();

  if (existing) {
    return { success: false, error: 'A payment with this transaction ID has already been submitted' };
  }

  // Validate plan
  const { data: plan } = await admin
    .from('subscription_plans')
    .select('*')
    .eq('id', planId)
    .eq('is_active', true)
    .single();

  if (!plan) return { success: false, error: 'Invalid subscription plan' };

  try {
    // Upload receipt to private bucket
    const fileExt = receiptFile.name.split('.').pop()?.toLowerCase() || 'jpg';
    const fileName = `${profile.organization_id}/${Date.now()}-receipt.${fileExt}`;

    const arrayBuffer = await receiptFile.arrayBuffer();
    const fileBuffer = new Uint8Array(arrayBuffer);

    const { error: uploadError } = await admin.storage
      .from('payment-receipts')
      .upload(fileName, fileBuffer, {
        contentType: receiptFile.type,
        upsert: false,
      });

    if (uploadError) {
      return { success: false, error: 'Failed to upload receipt: ' + uploadError.message };
    }

    const paymentRef = generatePaymentReference();
    const reviewDeadline = new Date();
    reviewDeadline.setHours(reviewDeadline.getHours() + 24);

    // Create or find subscription record
    let subscriptionId: string | null = null;
    if (paymentType === 'new') {
      const { data: sub } = await admin
        .from('subscriptions')
        .insert({
          organization_id: profile.organization_id,
          plan_id: planId,
          status: 'pending_payment',
          is_demo: plan.billing_interval === 'demo',
          is_lifetime: plan.billing_interval === 'lifetime',
        })
        .select('id')
        .single();
      subscriptionId = sub?.id ?? null;
    } else {
      const { data: existingSub } = await admin
        .from('subscriptions')
        .select('id')
        .eq('organization_id', profile.organization_id)
        .order('created_at', { ascending: false })
        .limit(1)
        .single();
      subscriptionId = existingSub?.id ?? null;
    }

    // Insert payment record
    const { error: payError } = await admin
      .from('subscription_payments')
      .insert({
        payment_reference: paymentRef,
        organization_id: profile.organization_id,
        subscription_id: subscriptionId,
        plan_id: planId,
        submitted_by: user.id,
        payment_type: paymentType,
        payment_method_id: paymentMethodId || null,
        payment_method_name: paymentMethodName,
        amount_pkr: amountPaid,
        transaction_id: transactionId,
        transaction_date: transactionDate,
        receipt_path: fileName,
        receipt_file_name: receiptFile.name,
        receipt_mime_type: receiptFile.type,
        customer_message: customerMessage,
        status: 'pending_verification',
        review_deadline_at: reviewDeadline.toISOString(),
      });

    if (payError) {
      return { success: false, error: 'Failed to record payment: ' + payError.message };
    }

    // Update org status
    await admin
      .from('organizations')
      .update({
        status: 'pending_verification',
        subscription_status: 'pending_verification',
        updated_at: new Date().toISOString(),
      })
      .eq('id', profile.organization_id);

    if (subscriptionId) {
      await admin
        .from('subscriptions')
        .update({ status: 'pending_verification', updated_at: new Date().toISOString() })
        .eq('id', subscriptionId);
    }

    // Get org for email
    const { data: orgData } = await admin
      .from('organizations')
      .select('name')
      .eq('id', profile.organization_id)
      .single();

    // Send email (non-blocking)
    sendPaymentSubmittedEmail({
      to: profile.email,
      adminName: profile.full_name,
      schoolName: orgData?.name || 'Your School',
      paymentReference: paymentRef,
      packageName: plan.name,
      amountFormatted: formatPKR(amountPaid),
      paymentMethod: paymentMethodName,
      organizationId: profile.organization_id,
      userId: user.id,
    }).catch(err => console.error('Payment submitted email failed:', err));

    // Audit log
    await logAuditSafe({
      organization_id: profile.organization_id,
      actor_id: user.id,
      action: 'payment_submitted',
      entity_type: 'subscription_payment',
      entity_id: paymentRef,
      metadata: {
        plan: plan.name,
        amount: amountPaid,
        method: paymentMethodName,
        transaction_id: transactionId,
      },
    });

    return { success: true, paymentReference: paymentRef };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Payment submission failed';
    return { success: false, error: msg };
  }
}
