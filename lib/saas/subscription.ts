import type {
  SubscriptionPlan,
  SubscriptionRecord,
  SubscriptionStatus,
} from './types';

export function formatPKR(amount: number | string | null | undefined): string {
  const num = typeof amount === 'string' ? parseFloat(amount) : Number(amount ?? 0);
  if (Number.isNaN(num)) return 'Rs. 0';
  return `Rs. ${num.toLocaleString('en-PK', { maximumFractionDigits: 0 })}`;
}

export function computeRemainingDays(
  expiresAt: string | Date | null | undefined,
  now: Date = new Date()
): number | null {
  if (!expiresAt) return null;
  const expiry = typeof expiresAt === 'string' ? new Date(expiresAt) : expiresAt;
  const diffMs = expiry.getTime() - now.getTime();
  return Math.max(0, Math.ceil(diffMs / (1000 * 60 * 60 * 24)));
}

export function resolveEffectiveStatus(
  sub: Pick<SubscriptionRecord, 'status' | 'expires_at' | 'is_lifetime'>,
  now: Date = new Date()
): SubscriptionStatus {
  if (sub.status === 'suspended' || sub.status === 'canceled') {
    return sub.status;
  }
  if (sub.is_lifetime || sub.status === 'lifetime') {
    return 'lifetime';
  }
  if (
    sub.status === 'pending_payment' ||
    sub.status === 'pending_verification' ||
    sub.status === 'rejected'
  ) {
    return sub.status;
  }
  if (sub.expires_at) {
    const expiry = new Date(sub.expires_at);
    if (expiry.getTime() <= now.getTime()) {
      return 'expired';
    }
    const remainingDays = computeRemainingDays(expiry, now) ?? 0;
    if (remainingDays <= 7) {
      return 'expiring_soon';
    }
  }
  return sub.status;
}

/**
 * Calculates subscription start and expiry dates on payment approval.
 *
 * Rules:
 * - Demo: approvalDate + 7 days
 * - Monthly: baseDate + 30 days
 * - Yearly: baseDate + 12 calendar months
 * - Lifetime: no recurring expiry date (is_lifetime = true)
 * - Early Renewal: if renewing before expiry (existing.expires_at > approvalDate),
 *   add new duration to existing.expires_at so remaining paid time is preserved.
 */
export function calculateSubscriptionDates(
  plan: Pick<SubscriptionPlan, 'billing_interval' | 'duration_days' | 'duration_months'>,
  existingSubscription?: Pick<SubscriptionRecord, 'starts_at' | 'expires_at' | 'status' | 'is_lifetime' | 'is_demo'> | null,
  approvalDate: Date = new Date()
): {
  startsAt: Date;
  expiresAt: Date | null;
  isLifetime: boolean;
  isDemo: boolean;
} {
  if (plan.billing_interval === 'lifetime') {
    return {
      startsAt: approvalDate,
      expiresAt: null,
      isLifetime: true,
      isDemo: false,
    };
  }

  const isDemo = plan.billing_interval === 'demo';
  const existingExpiry = existingSubscription?.expires_at
    ? new Date(existingSubscription.expires_at)
    : null;

  // Preserve remaining paid time if renewing an active non-demo subscription before expiry
  const hasRemainingPaidTime =
    !isDemo &&
    existingSubscription &&
    !existingSubscription.is_demo &&
    existingExpiry !== null &&
    existingExpiry.getTime() > approvalDate.getTime() &&
    ['active', 'expiring_soon'].includes(existingSubscription.status);

  const baseDate = hasRemainingPaidTime && existingExpiry ? new Date(existingExpiry) : new Date(approvalDate);
  const startsAt =
    hasRemainingPaidTime && existingSubscription?.starts_at
      ? new Date(existingSubscription.starts_at)
      : new Date(approvalDate);

  const expiresAt = new Date(baseDate);

  if (plan.billing_interval === 'yearly' || (plan.duration_months && plan.duration_months > 0)) {
    const months = plan.duration_months ?? 12;
    expiresAt.setMonth(expiresAt.getMonth() + months);
  } else {
    const days = plan.duration_days ?? (isDemo ? 7 : 30);
    expiresAt.setDate(expiresAt.getDate() + days);
  }

  return {
    startsAt,
    expiresAt,
    isLifetime: false,
    isDemo,
  };
}

export function isOperationalAccessAllowed(status: SubscriptionStatus): boolean {
  return status === 'active' || status === 'expiring_soon' || status === 'lifetime';
}

export function generatePaymentReference(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const rand = Math.random().toString(36).substring(2, 6).toUpperCase();
  return `SKL-PAY-${y}${m}${d}-${rand}`;
}

export function generateInvoiceNumber(now: Date = new Date()): string {
  const y = now.getFullYear();
  const rand = Math.floor(10000 + Math.random() * 90000);
  return `INV-SKL-${y}-${rand}`;
}
