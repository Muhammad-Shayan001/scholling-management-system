import { createAdminClient } from '@/lib/supabase/admin';

export async function logAuditSafe(payload: {
  organization_id?: string | null;
  actor_id?: string | null;
  action: string;
  entity_type: string;
  entity_id?: string | null;
  metadata?: Record<string, unknown>;
}): Promise<void> {
  try {
    const admin = createAdminClient();
    await admin.from('audit_logs').insert({
      organization_id: payload.organization_id ?? null,
      actor_id: payload.actor_id ?? null,
      action: payload.action,
      entity_type: payload.entity_type,
      entity_id: payload.entity_id ?? null,
      metadata: payload.metadata ?? {},
    });
  } catch {
    // Audit log insertion should never block primary operations
  }
}
