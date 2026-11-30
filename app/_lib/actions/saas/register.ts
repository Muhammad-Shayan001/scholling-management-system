'use server';

import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { z } from 'zod';
import { sendRegistrationWelcomeEmail } from '@/lib/email';
import { logAuditSafe } from '@/lib/saas/audit';

const registerSchema = z.object({
  schoolName: z.string().min(2, 'School name is required'),
  schoolEmail: z.string().email('Valid school email is required'),
  adminFullName: z.string().min(2, 'Administrator name is required'),
  adminEmail: z.string().email('Valid administrator email is required'),
  mobileNumber: z.string().regex(/^(\+92|0)?3\d{9}$/, 'Valid Pakistani mobile number required'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
  confirmPassword: z.string(),
  schoolAddress: z.string().min(5, 'School address is required'),
  city: z.string().min(2, 'City is required'),
  numberOfCampuses: z.coerce.number().int().min(1).max(100).default(1),
}).refine(d => d.password === d.confirmPassword, {
  message: 'Passwords do not match',
  path: ['confirmPassword'],
});

export type RegisterInput = z.infer<typeof registerSchema>;

export async function registerSchoolAdmin(input: RegisterInput): Promise<{
  success: boolean;
  organizationId?: string;
  error?: string;
}> {
  const parsed = registerSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message || 'Validation failed' };
  }

  const data = parsed.data;
  const admin = createAdminClient();

  // Check duplicate email
  const { data: existingUser } = await admin
    .from('profiles')
    .select('id')
    .eq('email', data.adminEmail)
    .maybeSingle();

  if (existingUser) {
    return { success: false, error: 'An account with this email already exists.' };
  }

  // Check duplicate school email
  const { data: existingOrg } = await admin
    .from('organizations')
    .select('id')
    .eq('email', data.schoolEmail)
    .maybeSingle();

  if (existingOrg) {
    return { success: false, error: 'A school with this email is already registered.' };
  }

  try {
    // 1. Create auth user
    const { data: authData, error: authError } = await admin.auth.admin.createUser({
      email: data.adminEmail,
      password: data.password,
      email_confirm: true,
      user_metadata: {
        full_name: data.adminFullName,
        onboarding_completed: 'false',
      },
    });

    if (authError || !authData.user) {
      return { success: false, error: authError?.message || 'Failed to create account' };
    }

    const userId = authData.user.id;

    // 2. Create organization (tenant)
    const slug = data.schoolName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .substring(0, 48) + '-' + Date.now().toString(36);

    const { data: org, error: orgError } = await admin
      .from('organizations')
      .insert({
        name: data.schoolName,
        slug,
        email: data.schoolEmail,
        phone: data.mobileNumber,
        address: data.schoolAddress,
        city: data.city,
        number_of_campuses: data.numberOfCampuses,
        status: 'pending_payment',
        subscription_status: 'pending_payment',
        is_demo: false,
      })
      .select('id')
      .single();

    if (orgError || !org) {
      // Cleanup auth user
      await admin.auth.admin.deleteUser(userId);
      return { success: false, error: orgError?.message || 'Failed to create school' };
    }

    // 3. Create profile
    const { error: profileError } = await admin
      .from('profiles')
      .insert({
        id: userId,
        email: data.adminEmail,
        full_name: data.adminFullName,
        role: 'admin',
        status: 'approved',
        organization_id: org.id,
      });

    if (profileError) {
      await admin.from('organizations').delete().eq('id', org.id);
      await admin.auth.admin.deleteUser(userId);
      return { success: false, error: 'Failed to create admin profile' };
    }

    // 4. Create organization membership
    await admin.from('organization_members').insert({
      organization_id: org.id,
      user_id: userId,
      role: 'admin',
      status: 'active',
    });

    // 4b. Create initial Main Campus
    await admin.from('campuses').insert({
      organization_id: org.id,
      name: `${data.schoolName} — Main Campus`,
      code: 'MAIN-01',
      address: data.schoolAddress,
      phone: data.mobileNumber,
      email: data.schoolEmail,
      principal_name: data.adminFullName,
      campus_type: 'main',
      is_active: true,
    });

    // 5. Send welcome email (non-blocking)
    const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';
    sendRegistrationWelcomeEmail({
      to: data.adminEmail,
      adminName: data.adminFullName,
      schoolName: data.schoolName,
      organizationId: org.id,
      userId,
      subscribeUrl: `${appUrl}/subscription`,
    }).catch(err => console.error('Welcome email failed:', err));

    // 6. Log audit
    await logAuditSafe({
      organization_id: org.id,
      actor_id: userId,
      action: 'school_registered',
      entity_type: 'organization',
      entity_id: org.id,
      metadata: {
        school_name: data.schoolName,
        admin_email: data.adminEmail,
        city: data.city,
      },
    });

    return { success: true, organizationId: org.id };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Registration failed';
    return { success: false, error: msg };
  }
}
