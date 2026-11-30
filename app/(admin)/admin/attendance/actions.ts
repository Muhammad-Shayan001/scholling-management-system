'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { createAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';

const attendanceInputSchema = z.object({
  classId: z.string().uuid(),
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .refine((value) => {
      const parsedDate = new Date(`${value}T00:00:00.000Z`);
      return Number.isFinite(parsedDate.getTime()) && parsedDate.toISOString().slice(0, 10) === value;
    }),
  entries: z
    .array(
      z.object({
        studentId: z.string().uuid(),
        status: z.enum(['present', 'absent', 'late', 'leave', 'excused']),
      }),
    )
    .min(1)
    .max(2000),
});

export async function saveAttendanceRecords(input: unknown) {
  const parsed = attendanceInputSchema.safeParse(input);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message || 'Invalid attendance data.' };
  }

  const { classId, date, entries } = parsed.data;
  const uniqueStudentIds = new Set(entries.map((entry) => entry.studentId));
  if (uniqueStudentIds.size !== entries.length) {
    return { error: 'A student can only be recorded once per attendance date.' };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { error: 'You must be signed in to record attendance.' };

  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('role, organization_id')
    .eq('id', user.id)
    .single();

  if (profileError) return { error: `Unable to verify your account: ${profileError.message}` };
  if (profile.role !== 'admin' || !profile.organization_id) {
    return { error: 'Only an organization administrator can record attendance.' };
  }

  const { data: membership, error: membershipError } = await supabase
    .from('organization_members')
    .select('organization_id')
    .eq('organization_id', profile.organization_id)
    .eq('user_id', user.id)
    .eq('status', 'active')
    .maybeSingle();

  if (membershipError) return { error: `Unable to verify organization access: ${membershipError.message}` };
  if (!membership) return { error: 'You do not have active access to this organization.' };

  const admin = createAdminClient();
  const { data: schoolClass, error: classError } = await admin
    .from('classes')
    .select('id, organization_id, campus_id')
    .eq('id', classId)
    .eq('organization_id', profile.organization_id)
    .single();

  if (classError || !schoolClass) {
    return { error: 'The selected class is not available in your organization.' };
  }

  const { data: enrolledStudents, error: enrollmentError } = await admin
    .from('student_enrollments')
    .select('student_id')
    .eq('class_id', classId)
    .eq('status', 'active');

  if (enrollmentError) return { error: `Unable to verify class enrollment: ${enrollmentError.message}` };

  const enrolledStudentIds = new Set((enrolledStudents ?? []).map((enrollment) => enrollment.student_id));
  const { data: organizationStudents, error: studentsError } = await admin
    .from('students')
    .select('id')
    .eq('organization_id', profile.organization_id)
    .in('id', entries.map((entry) => entry.studentId));

  if (studentsError) return { error: `Unable to verify student organization: ${studentsError.message}` };

  const organizationStudentIds = new Set((organizationStudents ?? []).map((student) => student.id));
  if (entries.some((entry) => !enrolledStudentIds.has(entry.studentId) || !organizationStudentIds.has(entry.studentId))) {
    return { error: 'Attendance can only be recorded for students actively enrolled in this class.' };
  }

  const { error: saveError } = await admin.from('attendance').upsert(
    entries.map((entry) => ({
      organization_id: profile.organization_id,
      campus_id: schoolClass.campus_id,
      student_id: entry.studentId,
      class_id: classId,
      date,
      status: entry.status,
      marked_by: user.id,
      method: 'manual',
    })),
    { onConflict: 'student_id,date' },
  );

  if (saveError) return { error: `Unable to save attendance: ${saveError.message}` };

  revalidatePath('/admin/attendance');
  revalidatePath('/student/attendance');
  return { success: true };
}
