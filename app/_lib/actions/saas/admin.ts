'use server';

import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { revalidatePath } from 'next/cache';
import { calculateSubscriptionDates, formatPKR, generateInvoiceNumber } from '@/lib/saas/subscription';
import {
  sendPaymentApprovedActivationEmail,
  sendPaymentRejectedEmail,
} from '@/lib/email';
import { logAuditSafe } from '@/lib/saas/audit';
import type { SubscriptionPlan, SubscriptionPaymentRecord } from '@/lib/saas/types';
import crypto from 'crypto';

async function requireSuperAdmin() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('Unauthorized');

  const { data: profile } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .single();

  if (profile?.role !== 'super_admin') throw new Error('Forbidden: Super Admin only');
  return user;
}

// ── Dashboard Stats ──────────────────────────────────────────────────

export async function getSuperAdminDashboardStats() {
  await requireSuperAdmin();
  const admin = createAdminClient();

  const [
    { count: totalSchools },
    { count: activeSchools },
    { count: pendingPayments },
    { count: expiredSchools },
    { count: demoSchools },
    { count: customRequests },
  ] = await Promise.all([
    admin.from('organizations').select('*', { count: 'exact', head: true }),
    admin.from('organizations').select('*', { count: 'exact', head: true }).eq('subscription_status', 'active'),
    admin.from('subscription_payments').select('*', { count: 'exact', head: true }).eq('status', 'pending_verification'),
    admin.from('organizations').select('*', { count: 'exact', head: true }).eq('subscription_status', 'expired'),
    admin.from('organizations').select('*', { count: 'exact', head: true }).eq('is_demo', true),
    admin.from('custom_software_requests').select('*', { count: 'exact', head: true }).eq('status', 'pending'),
  ]);

  const { data: approvedPayments } = await admin
    .from('subscription_payments')
    .select('amount_pkr, plan:subscription_plans(billing_interval)')
    .eq('status', 'approved');

  let monthlyRevenue = 0;
  let yearlyRevenue = 0;
  let lifetimeRevenue = 0;
  let totalRevenue = 0;

  approvedPayments?.forEach((p: any) => {
    const amount = Number(p.amount_pkr);
    totalRevenue += amount;
    const interval = p.plan?.billing_interval;
    if (interval === 'monthly' || interval === 'demo') monthlyRevenue += amount;
    else if (interval === 'yearly') yearlyRevenue += amount;
    else if (interval === 'lifetime') lifetimeRevenue += amount;
  });

  return {
    totalSchools: totalSchools ?? 0,
    activeSchools: activeSchools ?? 0,
    pendingPayments: pendingPayments ?? 0,
    expiredSchools: expiredSchools ?? 0,
    demoSchools: demoSchools ?? 0,
    customRequests: customRequests ?? 0,
    monthlyRevenue,
    yearlyRevenue,
    lifetimeRevenue,
    totalRevenue,
  };
}

// ── Payment Management ───────────────────────────────────────────────

export async function getPendingPayments() {
  await requireSuperAdmin();
  const admin = createAdminClient();
  const { data } = await admin
    .from('subscription_payments')
    .select(`
      *,
      plan:subscription_plans(name, slug, billing_interval, final_price_pkr),
      organization:organizations(id, name, email, phone, city),
      submitter:profiles!subscription_payments_submitted_by_fkey(id, full_name, email)
    `)
    .order('created_at', { ascending: false });
  return (data ?? []) as SubscriptionPaymentRecord[];
}

export async function getPaymentDetail(paymentId: string) {
  await requireSuperAdmin();
  const admin = createAdminClient();
  const { data } = await admin
    .from('subscription_payments')
    .select(`
      *,
      plan:subscription_plans(*),
      organization:organizations(id, name, email, phone, city, address),
      submitter:profiles!subscription_payments_submitted_by_fkey(id, full_name, email)
    `)
    .eq('id', paymentId)
    .single();
  return data as SubscriptionPaymentRecord | null;
}

export async function getReceiptUrl(receiptPath: string): Promise<string | null> {
  await requireSuperAdmin();
  const admin = createAdminClient();
  const { data } = await admin.storage
    .from('payment-receipts')
    .createSignedUrl(receiptPath, 300); // 5 min signed URL
  return data?.signedUrl ?? null;
}

// ── Approve Payment ──────────────────────────────────────────────────

export async function approvePayment(paymentId: string): Promise<{
  success: boolean;
  error?: string;
}> {
  const superAdmin = await requireSuperAdmin();
  const admin = createAdminClient();
  const now = new Date();

  // 1. Get payment
  const { data: payment } = await admin
    .from('subscription_payments')
    .select('*, plan:subscription_plans(*), organization:organizations(id, name, email)')
    .eq('id', paymentId)
    .single();

  if (!payment) return { success: false, error: 'Payment not found' };
  if (payment.status === 'approved') return { success: false, error: 'Payment already approved' };

  const plan = payment.plan as SubscriptionPlan;
  const orgId = payment.organization_id;

  // 2. Get existing subscription for renewal logic
  const { data: existingSub } = await admin
    .from('subscriptions')
    .select('*')
    .eq('organization_id', orgId)
    .in('status', ['active', 'expiring_soon', 'expired'])
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  // 3. Calculate dates
  const dates = calculateSubscriptionDates(plan, existingSub, now);

  // 4. Update payment → approved
  await admin
    .from('subscription_payments')
    .update({
      status: 'approved',
      reviewed_by: superAdmin.id,
      reviewed_at: now.toISOString(),
      updated_at: now.toISOString(),
    })
    .eq('id', paymentId);

  // 5. Upsert subscription
  const subId = payment.subscription_id;
  const subStatus = dates.isLifetime ? 'lifetime' : 'active';
  const subPayload = {
    organization_id: orgId,
    plan_id: payment.plan_id,
    status: subStatus,
    starts_at: dates.startsAt.toISOString(),
    expires_at: dates.expiresAt?.toISOString() ?? null,
    is_lifetime: dates.isLifetime,
    is_demo: dates.isDemo,
    updated_at: now.toISOString(),
  };

  if (subId) {
    await admin.from('subscriptions').update(subPayload).eq('id', subId);
  } else {
    await admin.from('subscriptions').insert(subPayload);
  }

  // 6. Activate organization
  await admin
    .from('organizations')
    .update({
      status: 'active',
      subscription_status: subStatus,
      is_demo: dates.isDemo,
      demo_expires_at: dates.isDemo ? dates.expiresAt?.toISOString() : null,
      updated_at: now.toISOString(),
    })
    .eq('id', orgId);

  // 7. Generate invoice
  const invoiceNumber = generateInvoiceNumber(now);
  const org = payment.organization as any;
  const { data: submitter } = await admin
    .from('profiles')
    .select('full_name')
    .eq('id', payment.submitted_by)
    .single();

  await admin.from('saas_invoices').insert({
    invoice_number: invoiceNumber,
    organization_id: orgId,
    payment_id: paymentId,
    subscription_id: subId,
    school_name: org?.name || 'N/A',
    admin_name: submitter?.full_name || 'N/A',
    plan_name: plan.name,
    original_price_pkr: plan.original_price_pkr,
    discount_pkr: plan.original_price_pkr - plan.final_price_pkr,
    final_amount_pkr: payment.amount_pkr,
    payment_method: payment.payment_method_name,
    transaction_reference: payment.transaction_id,
    approved_at: now.toISOString(),
    valid_from: dates.startsAt.toISOString(),
    valid_until: dates.expiresAt?.toISOString() ?? null,
  });

  // 8. Generate single-use activation token
  const tokenRaw = crypto.randomBytes(48).toString('hex');
  const tokenHash = crypto.createHash('sha256').update(tokenRaw).digest('hex');
  const tokenExpiry = new Date(now.getTime() + 48 * 60 * 60 * 1000); // 48 hrs

  await admin.from('account_activation_tokens').insert({
    user_id: payment.submitted_by,
    organization_id: orgId,
    token_hash: tokenHash,
    expires_at: tokenExpiry.toISOString(),
  });

  // 9. Send activation email
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';
  const expiryLabel = dates.expiresAt
    ? dates.expiresAt.toLocaleDateString('en-PK', { year: 'numeric', month: 'long', day: 'numeric' })
    : 'Lifetime (No Expiry)';

  sendPaymentApprovedActivationEmail({
    to: org?.email || '',
    adminName: submitter?.full_name || 'Administrator',
    schoolName: org?.name || '',
    packageName: plan.name,
    amountFormatted: formatPKR(payment.amount_pkr),
    activationDate: now.toLocaleDateString('en-PK', { year: 'numeric', month: 'long', day: 'numeric' }),
    expiryDateLabel: expiryLabel,
    dashboardUrl: `${appUrl}/admin`,
    activationSetupUrl: `${appUrl}/activate?token=${tokenRaw}`,
    organizationId: orgId,
    userId: payment.submitted_by,
  }).catch(err => console.error('Activation email failed:', err));

  // 10. Audit log
  await logAuditSafe({
    organization_id: orgId,
    actor_id: superAdmin.id,
    action: 'payment_approved',
    entity_type: 'subscription_payment',
    entity_id: paymentId,
    metadata: {
      payment_reference: payment.payment_reference,
      plan: plan.name,
      amount: payment.amount_pkr,
      invoice: invoiceNumber,
      starts_at: dates.startsAt.toISOString(),
      expires_at: dates.expiresAt?.toISOString(),
    },
  });

  revalidatePath('/super-admin');
  return { success: true };
}

// ── Reject Payment ───────────────────────────────────────────────────

export async function rejectPayment(paymentId: string, reason: string): Promise<{
  success: boolean;
  error?: string;
}> {
  const superAdmin = await requireSuperAdmin();
  if (!reason?.trim()) return { success: false, error: 'Rejection reason is required' };

  const admin = createAdminClient();
  const now = new Date();

  const { data: payment } = await admin
    .from('subscription_payments')
    .select('*, organization:organizations(id, name, email)')
    .eq('id', paymentId)
    .single();

  if (!payment) return { success: false, error: 'Payment not found' };
  if (payment.status === 'approved') return { success: false, error: 'Cannot reject an already approved payment' };

  await admin
    .from('subscription_payments')
    .update({
      status: 'rejected',
      rejection_reason: reason,
      reviewed_by: superAdmin.id,
      reviewed_at: now.toISOString(),
      updated_at: now.toISOString(),
    })
    .eq('id', paymentId);

  // Update org and subscription status
  await admin
    .from('organizations')
    .update({ subscription_status: 'rejected', updated_at: now.toISOString() })
    .eq('id', payment.organization_id);

  if (payment.subscription_id) {
    await admin
      .from('subscriptions')
      .update({ status: 'rejected', updated_at: now.toISOString() })
      .eq('id', payment.subscription_id);
  }

  // Send rejection email
  const org = payment.organization as any;
  const { data: submitter } = await admin
    .from('profiles')
    .select('full_name, email')
    .eq('id', payment.submitted_by)
    .single();

  const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';

  if (submitter) {
    sendPaymentRejectedEmail({
      to: submitter.email,
      adminName: submitter.full_name,
      schoolName: org?.name || '',
      paymentReference: payment.payment_reference,
      reason,
      resubmitUrl: `${appUrl}/subscription`,
      organizationId: payment.organization_id,
      userId: payment.submitted_by,
    }).catch(err => console.error('Rejection email failed:', err));
  }

  // Audit log
  await logAuditSafe({
    organization_id: payment.organization_id,
    actor_id: superAdmin.id,
    action: 'payment_rejected',
    entity_type: 'subscription_payment',
    entity_id: paymentId,
    metadata: { payment_reference: payment.payment_reference, reason },
  });

  revalidatePath('/super-admin');
  return { success: true };
}

// ── School Management ────────────────────────────────────────────────

export async function getAllSchools() {
  await requireSuperAdmin();
  const admin = createAdminClient();
  const { data } = await admin
    .from('organizations')
    .select('*, subscriptions(id, status, plan_id, starts_at, expires_at, is_lifetime, is_demo, plan:subscription_plans(name, slug))')
    .order('created_at', { ascending: false });
  return data ?? [];
}

export async function suspendSchool(orgId: string): Promise<{ success: boolean; error?: string }> {
  const superAdmin = await requireSuperAdmin();
  const admin = createAdminClient();
  await admin
    .from('organizations')
    .update({ status: 'suspended', subscription_status: 'suspended', updated_at: new Date().toISOString() })
    .eq('id', orgId);
  await admin
    .from('subscriptions')
    .update({ status: 'suspended', updated_at: new Date().toISOString() })
    .eq('organization_id', orgId)
    .in('status', ['active', 'expiring_soon']);

  await logAuditSafe({
    organization_id: orgId,
    actor_id: superAdmin.id,
    action: 'school_suspended',
    entity_type: 'organization',
    entity_id: orgId,
  });

  revalidatePath('/super-admin');
  return { success: true };
}

export async function reactivateSchool(orgId: string): Promise<{ success: boolean; error?: string }> {
  const superAdmin = await requireSuperAdmin();
  const admin = createAdminClient();
  await admin
    .from('organizations')
    .update({ status: 'active', subscription_status: 'active', updated_at: new Date().toISOString() })
    .eq('id', orgId);
  await admin
    .from('subscriptions')
    .update({ status: 'active', updated_at: new Date().toISOString() })
    .eq('organization_id', orgId)
    .eq('status', 'suspended');

  await logAuditSafe({
    organization_id: orgId,
    actor_id: superAdmin.id,
    action: 'school_reactivated',
    entity_type: 'organization',
    entity_id: orgId,
  });

  revalidatePath('/super-admin');
  return { success: true };
}

// ── Package & Payment Config Management ──────────────────────────────

export async function updatePlan(planId: string, updates: Partial<SubscriptionPlan>): Promise<{
  success: boolean; error?: string;
}> {
  await requireSuperAdmin();
  const admin = createAdminClient();
  const { error } = await admin
    .from('subscription_plans')
    .update({ ...updates, updated_at: new Date().toISOString() })
    .eq('id', planId);
  if (error) return { success: false, error: error.message };
  revalidatePath('/super-admin');
  return { success: true };
}

export async function updatePaymentMethod(id: string, updates: Record<string, unknown>): Promise<{
  success: boolean; error?: string;
}> {
  await requireSuperAdmin();
  const admin = createAdminClient();
  const { error } = await admin
    .from('payment_methods')
    .update({ ...updates, updated_at: new Date().toISOString() })
    .eq('id', id);
  if (error) return { success: false, error: error.message };
  revalidatePath('/super-admin');
  return { success: true };
}

export async function updatePlatformSetting(key: string, value: unknown): Promise<{
  success: boolean; error?: string;
}> {
  const superAdmin = await requireSuperAdmin();
  const admin = createAdminClient();
  const { error } = await admin
    .from('platform_settings')
    .update({
      value: value as any,
      updated_by: superAdmin.id,
      updated_at: new Date().toISOString(),
    })
    .eq('key', key);
  if (error) return { success: false, error: error.message };
  revalidatePath('/super-admin');
  return { success: true };
}

// ── Custom Software Requests ─────────────────────────────────────────

export async function getCustomSoftwareRequests() {
  await requireSuperAdmin();
  const admin = createAdminClient();
  const { data } = await admin
    .from('custom_software_requests')
    .select('*')
    .order('created_at', { ascending: false });
  return data ?? [];
}

export async function submitCustomSoftwareRequest(input: {
  schoolName: string;
  contactPerson: string;
  phone: string;
  email: string;
  studentCount?: number;
  campusCount?: number;
  requiredCustomizations: string;
  additionalRequirements?: string;
  organizationId?: string;
}): Promise<{ success: boolean; error?: string }> {
  const admin = createAdminClient();
  const { error } = await admin.from('custom_software_requests').insert({
    organization_id: input.organizationId || null,
    school_name: input.schoolName,
    contact_person: input.contactPerson,
    phone: input.phone,
    email: input.email,
    student_count: input.studentCount,
    campus_count: input.campusCount,
    required_customizations: input.requiredCustomizations,
    additional_requirements: input.additionalRequirements,
  });
  if (error) return { success: false, error: error.message };
  return { success: true };
}

export async function requestPaymentInfo(paymentId: string, notes: string): Promise<{
  success: boolean;
  error?: string;
}> {
  const superAdmin = await requireSuperAdmin();
  if (!notes?.trim()) return { success: false, error: 'Message is required' };
  const admin = createAdminClient();

  const { error } = await admin
    .from('subscription_payments')
    .update({
      status: 'info_requested',
      admin_notes: notes,
      reviewed_by: superAdmin.id,
      reviewed_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq('id', paymentId);

  if (error) return { success: false, error: error.message };

  await logAuditSafe({
    actor_id: superAdmin.id,
    action: 'payment_info_requested',
    entity_type: 'subscription_payment',
    entity_id: paymentId,
    metadata: { notes },
  });

  revalidatePath('/super-admin');
  return { success: true };
}

export async function createPlan(input: {
  slug: string;
  name: string;
  tagline?: string;
  description?: string;
  billing_interval: 'demo' | 'monthly' | 'yearly' | 'lifetime' | 'custom';
  duration_days?: number | null;
  duration_months?: number | null;
  original_price_pkr: number;
  discount_percent: number;
  final_price_pkr: number;
  features: string[];
  is_recommended?: boolean;
  display_order?: number;
}): Promise<{ success: boolean; error?: string }> {
  const superAdmin = await requireSuperAdmin();
  const admin = createAdminClient();
  const { error } = await admin.from('subscription_plans').insert({
    ...input,
    is_active: true,
  });
  if (error) return { success: false, error: error.message };

  await logAuditSafe({
    actor_id: superAdmin.id,
    action: 'plan_created',
    entity_type: 'subscription_plan',
    entity_id: input.slug,
    metadata: { name: input.name, price: input.final_price_pkr },
  });

  revalidatePath('/super-admin');
  return { success: true };
}

export async function createPaymentMethod(input: {
  type: 'bank_transfer' | 'easypaisa' | 'jazzcash' | 'other';
  provider_name: string;
  account_holder_name: string;
  account_number: string;
  iban?: string;
  mobile_number?: string;
  instructions?: string;
}): Promise<{ success: boolean; error?: string }> {
  const superAdmin = await requireSuperAdmin();
  const admin = createAdminClient();
  const { error } = await admin.from('payment_methods').insert({
    ...input,
    is_active: true,
  });
  if (error) return { success: false, error: error.message };

  await logAuditSafe({
    actor_id: superAdmin.id,
    action: 'payment_method_created',
    entity_type: 'payment_method',
    entity_id: input.provider_name,
  });

  revalidatePath('/super-admin');
  return { success: true };
}

export async function updateCustomSoftwareRequest(
  id: string,
  updates: { status: string; quoted_price_pkr?: number | null; admin_notes?: string }
): Promise<{ success: boolean; error?: string }> {
  const superAdmin = await requireSuperAdmin();
  const admin = createAdminClient();
  const { error } = await admin
    .from('custom_software_requests')
    .update({ ...updates, updated_at: new Date().toISOString() })
    .eq('id', id);
  if (error) return { success: false, error: error.message };

  await logAuditSafe({
    actor_id: superAdmin.id,
    action: 'custom_request_updated',
    entity_type: 'custom_software_request',
    entity_id: id,
    metadata: updates,
  });

  revalidatePath('/super-admin');
  return { success: true };
}

export async function getAuditLogs(limit = 50) {
  await requireSuperAdmin();
  const admin = createAdminClient();
  const { data } = await admin
    .from('audit_logs')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(limit);
  return data ?? [];
}

export async function getAllPlansForAdmin() {
  await requireSuperAdmin();
  const admin = createAdminClient();
  const { data } = await admin
    .from('subscription_plans')
    .select('*')
    .order('display_order');
  return data ?? [];
}

export async function getAllPaymentMethodsForAdmin() {
  await requireSuperAdmin();
  const admin = createAdminClient();
  const { data } = await admin
    .from('payment_methods')
    .select('*')
    .order('display_order');
  return data ?? [];
}
