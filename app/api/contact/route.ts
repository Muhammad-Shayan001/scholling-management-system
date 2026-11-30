import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { z } from 'zod';

const contactSchema = z.object({
  school_name: z.string().min(2, 'School name is required'),
  contact_person: z.string().min(2, 'Contact person is required'),
  phone: z.string().min(7, 'Phone number is required'),
  email: z.string().email('Valid email is required'),
  student_count: z.coerce.number().int().min(0).optional().nullable(),
  campus_count: z.coerce.number().int().min(1).optional().nullable(),
  customizations: z.string().min(5, 'Please describe required customizations'),
  additional: z.string().optional().nullable(),
  organization_id: z.string().uuid().optional().nullable(),
});

export async function POST(request: NextRequest) {
  try {
    const contentType = request.headers.get('content-type') || '';
    let rawBody: Record<string, unknown>;

    if (contentType.includes('application/json')) {
      rawBody = await request.json();
    } else {
      const formData = await request.formData();
      rawBody = Object.fromEntries(formData.entries());
    }

    const parsed = contactSchema.safeParse({
      school_name: rawBody.school_name ?? rawBody.schoolName,
      contact_person: rawBody.contact_person ?? rawBody.contactPerson,
      phone: rawBody.phone,
      email: rawBody.email,
      student_count: rawBody.student_count || rawBody.studentCount || null,
      campus_count: rawBody.campus_count || rawBody.campusCount || null,
      customizations: rawBody.customizations ?? rawBody.requiredCustomizations,
      additional: rawBody.additional ?? rawBody.additionalRequirements ?? null,
      organization_id: rawBody.organization_id || null,
    });

    if (!parsed.success) {
      const errMsg = parsed.error.issues[0]?.message || 'Invalid form input';
      if (!contentType.includes('application/json')) {
        const url = new URL('/#contact', request.url);
        url.searchParams.set('error', errMsg);
        return NextResponse.redirect(url);
      }
      return NextResponse.json(
        { success: false, error: errMsg },
        { status: 400 }
      );
    }

    const admin = createAdminClient();
    const { error } = await admin.from('custom_software_requests').insert({
      organization_id: parsed.data.organization_id || null,
      school_name: parsed.data.school_name,
      contact_person: parsed.data.contact_person,
      phone: parsed.data.phone,
      email: parsed.data.email,
      student_count: parsed.data.student_count ?? null,
      campus_count: parsed.data.campus_count ?? null,
      required_customizations: parsed.data.customizations,
      additional_requirements: parsed.data.additional ?? null,
      status: 'pending',
    });

    if (error) {
      if (!contentType.includes('application/json')) {
        const url = new URL('/#contact', request.url);
        url.searchParams.set('error', 'Failed to submit request');
        return NextResponse.redirect(url);
      }
      return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }

    if (!contentType.includes('application/json')) {
      const url = new URL('/#contact', request.url);
      url.searchParams.set('submitted', 'true');
      return NextResponse.redirect(url);
    }

    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ success: false, error: 'Invalid request' }, { status: 400 });
  }
}
