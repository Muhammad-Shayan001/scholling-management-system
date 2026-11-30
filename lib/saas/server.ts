import { createAdminClient } from '@/lib/supabase/admin';
import {
  computeRemainingDays,
  isOperationalAccessAllowed,
  resolveEffectiveStatus,
} from './subscription';
import type {
  PaymentMethodConfig,
  PlatformBranding,
  RegistrationConfig,
  SubscriptionPlan,
  SubscriptionRecord,
  SubscriptionStatus,
  SupportContacts,
} from './types';

export interface OrganizationSubscriptionContext {
  subscription: SubscriptionRecord | null;
  effectiveStatus: SubscriptionStatus;
  remainingDays: number | null;
  isDemo: boolean;
  isOperationalAllowed: boolean;
  demoLimits: {
    maxCampuses: number | null;
    maxStudents: number | null;
    maxTeachers: number | null;
  };
}

/**
 * Resolves the authoritative server-side subscription state for an organization.
 * Automatically transitions expired subscriptions to 'expired' in the database.
 */
export async function getOrganizationSubscriptionContext(
  organizationId: string
): Promise<OrganizationSubscriptionContext> {
  const admin = createAdminClient();
  const now = new Date();

  const { data: org } = await admin
    .from('organizations')
    .select('id, status, subscription_status, is_demo')
    .eq('id', organizationId)
    .single();

  const { data: subs } = await admin
    .from('subscriptions')
    .select('*, plan:subscription_plans(*)')
    .eq('organization_id', organizationId)
    .order('created_at', { ascending: false })
    .limit(1);

  const latestSub = (subs?.[0] as SubscriptionRecord | undefined) ?? null;

  if (!latestSub) {
    const fallbackStatus = (org?.subscription_status || org?.status || 'pending_payment') as SubscriptionStatus;
    return {
      subscription: null,
      effectiveStatus: fallbackStatus,
      remainingDays: null,
      isDemo: Boolean(org?.is_demo),
      isOperationalAllowed: isOperationalAccessAllowed(fallbackStatus),
      demoLimits: {
        maxCampuses: null,
        maxStudents: null,
        maxTeachers: null,
      },
    };
  }

  const effectiveStatus = resolveEffectiveStatus(latestSub, now);
  const remainingDays = latestSub.is_lifetime
    ? null
    : computeRemainingDays(latestSub.expires_at, now);

  // Persist automatic expiration on server if expired
  if (
    effectiveStatus === 'expired' &&
    latestSub.status !== 'expired'
  ) {
    await admin
      .from('subscriptions')
      .update({ status: 'expired', updated_at: now.toISOString() })
      .eq('id', latestSub.id);

    await admin
      .from('organizations')
      .update({
        status: 'expired',
        subscription_status: 'expired',
        updated_at: now.toISOString(),
      })
      .eq('id', organizationId);

    latestSub.status = 'expired';
  }

  return {
    subscription: latestSub,
    effectiveStatus,
    remainingDays,
    isDemo: latestSub.is_demo,
    isOperationalAllowed: isOperationalAccessAllowed(effectiveStatus),
    demoLimits: {
      maxCampuses: latestSub.plan?.max_campuses ?? (latestSub.is_demo ? 1 : null),
      maxStudents: latestSub.plan?.max_students ?? (latestSub.is_demo ? 50 : null),
      maxTeachers: latestSub.plan?.max_teachers ?? (latestSub.is_demo ? 5 : null),
    },
  };
}

/**
 * Enforces subscription validity and Demo plan resource limits on mutations.
 */
export async function checkResourceCreationAllowed(
  organizationId: string,
  resource: 'campuses' | 'students' | 'teachers'
): Promise<{ allowed: boolean; reason?: string }> {
  const ctx = await getOrganizationSubscriptionContext(organizationId);

  if (!ctx.isOperationalAllowed) {
    return {
      allowed: false,
      reason:
        ctx.effectiveStatus === 'expired'
          ? 'Your Skolic subscription has expired. Please renew your plan to continue.'
          : 'Your Skolic subscription is not active yet. Please complete payment verification.',
    };
  }

  const limitMap = {
    campuses: ctx.demoLimits.maxCampuses,
    students: ctx.demoLimits.maxStudents,
    teachers: ctx.demoLimits.maxTeachers,
  };

  const maxAllowed = limitMap[resource];
  if (maxAllowed === null || maxAllowed === undefined) {
    return { allowed: true };
  }

  const admin = createAdminClient();
  const { count } = await admin
    .from(resource)
    .select('*', { count: 'exact', head: true })
    .eq('organization_id', organizationId);

  if ((count ?? 0) >= maxAllowed) {
    return {
      allowed: false,
      reason: `Demo Plan limit reached: maximum ${maxAllowed} ${resource} allowed. Upgrade to Monthly or Yearly to add more.`,
    };
  }

  return { allowed: true };
}

export async function getActivePlans(): Promise<SubscriptionPlan[]> {
  const admin = createAdminClient();
  const { data } = await admin
    .from('subscription_plans')
    .select('*')
    .eq('is_active', true)
    .order('display_order', { ascending: true });
  return (data as SubscriptionPlan[] | null) ?? [];
}

export async function getActivePaymentMethods(): Promise<PaymentMethodConfig[]> {
  const admin = createAdminClient();
  const { data } = await admin
    .from('payment_methods')
    .select('*')
    .eq('is_active', true)
    .order('display_order', { ascending: true });
  return (data as PaymentMethodConfig[] | null) ?? [];
}

export async function getPlatformSetting<T>(key: string, fallback: T): Promise<T> {
  try {
    const admin = createAdminClient();
    const { data } = await admin
      .from('platform_settings')
      .select('value')
      .eq('key', key)
      .single();
    return (data?.value as T) ?? fallback;
  } catch {
    return fallback;
  }
}

export async function getSupportContacts(): Promise<SupportContacts> {
  return getPlatformSetting<SupportContacts>('support_contacts', {
    whatsapp: '[SUPER ADMIN WHATSAPP NUMBER]',
    phone: '[SUPER ADMIN CONTACT NUMBER]',
    email: '[OFFICIAL SKOLIC SUPPORT EMAIL]',
    instructions: 'Include your Payment Reference Number when contacting support.',
  });
}

export async function getPlatformBranding(): Promise<PlatformBranding> {
  return getPlatformSetting<PlatformBranding>('branding', {
    product_name: 'Skolic',
    tagline: 'Manage Your Entire School. One Powerful Platform.',
    logo_url: '',
    website_url: 'https://skolic.pk',
    currency: 'PKR',
  });
}

export async function getRegistrationConfig(): Promise<RegistrationConfig> {
  return getPlatformSetting<RegistrationConfig>('registration_config', {
    registration_enabled: true,
    demo_enabled: true,
    review_sla_hours: 24,
  });
}
