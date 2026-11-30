import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import crypto from 'crypto';
import { z } from 'zod';
import { logAuditSafe } from '@/lib/saas/audit';

const activateSchema = z.object({
  token: z.string().min(16, 'Invalid activation token'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
});

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = activateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: parsed.error.issues[0]?.message || 'Validation failed' },
        { status: 400 }
      );
    }

    const tokenHash = crypto
      .createHash('sha256')
      .update(parsed.data.token)
      .digest('hex');

    const admin = createAdminClient();
    const { data: tokenRow } = await admin
      .from('account_activation_tokens')
      .select('*')
      .eq('token_hash', tokenHash)
      .maybeSingle();

    if (!tokenRow) {
      return NextResponse.json(
        { success: false, error: 'Invalid or unknown activation link.' },
        { status: 400 }
      );
    }

    if (tokenRow.used_at) {
      return NextResponse.json(
        { success: false, error: 'This activation link has already been used.' },
        { status: 400 }
      );
    }

    if (new Date(tokenRow.expires_at).getTime() < Date.now()) {
      return NextResponse.json(
        { success: false, error: 'This activation link has expired.' },
        { status: 400 }
      );
    }

    const { error: updateErr } = await admin.auth.admin.updateUserById(
      tokenRow.user_id,
      {
        password: parsed.data.password,
        email_confirm: true,
      }
    );

    if (updateErr) {
      return NextResponse.json(
        { success: false, error: updateErr.message },
        { status: 500 }
      );
    }

    await admin
      .from('account_activation_tokens')
      .update({ used_at: new Date().toISOString() })
      .eq('id', tokenRow.id);

    await logAuditSafe({
      organization_id: tokenRow.organization_id,
      actor_id: tokenRow.user_id,
      action: 'account_activated_password_set',
      entity_type: 'profile',
      entity_id: tokenRow.user_id,
    });

    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json(
      { success: false, error: 'Failed to process activation request.' },
      { status: 500 }
    );
  }
}
