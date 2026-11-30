import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient, verifyCronSecret } from '@/lib/supabase/admin';
import { sendSubscriptionReminderEmail } from '@/lib/email';
import { computeRemainingDays } from '@/lib/saas/subscription';

export async function GET(request: NextRequest) {
  if (!verifyCronSecret(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const admin = createAdminClient();
  const now = new Date();
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';

  const { data: subs, error } = await admin
    .from('subscriptions')
    .select(
      '*, plan:subscription_plans(name), organization:organizations(id, name, email)'
    )
    .eq('is_lifetime', false)
    .not('expires_at', 'is', null)
    .in('status', ['active', 'expiring_soon', 'expired']);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  let expiredCount = 0;
  let remindersSent = 0;

  for (const sub of subs ?? []) {
    const expiresAt = new Date(sub.expires_at);
    const diffMs = expiresAt.getTime() - now.getTime();
    const remainingDays = computeRemainingDays(expiresAt, now) ?? 0;

    // 1. Mark expired on server
    if (diffMs <= 0 && sub.status !== 'expired') {
      await admin
        .from('subscriptions')
        .update({ status: 'expired', updated_at: now.toISOString() })
        .eq('id', sub.id);

      await admin
        .from('organizations')
        .update({
          status: 'expired',
          subscription_status: 'expired',
          updated_at: now.toISOString(),
        })
        .eq('id', sub.organization_id);

      expiredCount++;
    } else if (diffMs > 0 && remainingDays <= 7 && sub.status === 'active') {
      await admin
        .from('subscriptions')
        .update({ status: 'expiring_soon', updated_at: now.toISOString() })
        .eq('id', sub.id);

      await admin
        .from('organizations')
        .update({
          subscription_status: 'expiring_soon',
          updated_at: now.toISOString(),
        })
        .eq('id', sub.organization_id);
    }

    // 2. Determine reminder stage (prevent duplicate reminders)
    let stage: '7d' | '3d' | '1d' | '0d' | 'post' | null = null;
    if (diffMs <= 0) {
      const daysPast = Math.floor(Math.abs(diffMs) / (1000 * 60 * 60 * 24));
      stage = daysPast === 0 ? '0d' : 'post';
    } else if (remainingDays <= 1) {
      stage = '1d';
    } else if (remainingDays <= 3) {
      stage = '3d';
    } else if (remainingDays <= 7) {
      stage = '7d';
    }

    if (stage && sub.reminder_stage !== stage && sub.organization?.email) {
      const res = await sendSubscriptionReminderEmail({
        to: sub.organization.email,
        adminName: 'Administrator',
        schoolName: sub.organization.name,
        packageName: sub.plan?.name || 'Subscription',
        expiryDateLabel: expiresAt.toLocaleDateString('en-PK'),
        stage,
        renewUrl: `${appUrl}/admin/billing`,
        organizationId: sub.organization_id,
      });

      if (res.success) {
        remindersSent++;
        await admin
          .from('subscriptions')
          .update({
            reminder_stage: stage,
            last_reminder_sent_at: now.toISOString(),
          })
          .eq('id', sub.id);
      }
    }
  }

  return NextResponse.json({
    success: true,
    processed: subs?.length ?? 0,
    expiredCount,
    remindersSent,
    timestamp: now.toISOString(),
  });
}
