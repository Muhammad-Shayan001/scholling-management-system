import { redirect } from 'next/navigation';
import { createAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';
import { AttendanceForm } from './attendance-form';

export const metadata = {
  title: 'Attendance | Skolic',
  description: 'Record attendance for organization classes',
};

interface AttendancePageProps {
  searchParams: Promise<{ classId?: string; date?: string }>;
}

export default async function AdminAttendancePage({ searchParams }: AttendancePageProps) {
  const { classId: requestedClassId, date: requestedDate } = await searchParams;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect('/login');

  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('role, organization_id')
    .eq('id', user.id)
    .single();

  if (profileError) throw new Error(`Unable to load administrator profile: ${profileError.message}`);
  if (profile.role !== 'admin' || !profile.organization_id) redirect('/login');

  const admin = createAdminClient();
  const { data: classes, error: classesError } = await admin
    .from('classes')
    .select('id, name, section, campus_id')
    .eq('organization_id', profile.organization_id)
    .order('name');

  if (classesError) throw new Error(`Unable to load classes: ${classesError.message}`);

  const selectedClass = (classes ?? []).find((schoolClass) => schoolClass.id === requestedClassId)
    ?? (requestedClassId ? null : classes?.[0] ?? null);
  const parsedDate = requestedDate ? new Date(`${requestedDate}T00:00:00.000Z`) : null;
  const date = requestedDate &&
    /^\d{4}-\d{2}-\d{2}$/.test(requestedDate) &&
    parsedDate &&
    Number.isFinite(parsedDate.getTime()) &&
    parsedDate.toISOString().slice(0, 10) === requestedDate
    ? requestedDate
    : new Date().toISOString().slice(0, 10);

  let roster: { id: string; name: string; admissionNumber: string; status: 'present' | 'absent' | 'late' | 'leave' | 'excused' | '' }[] = [];

  if (selectedClass) {
    const { data: enrollmentRecords, error: enrollmentError } = await admin
      .from('student_enrollments')
      .select('student_id, roll_number, students(id, full_name, admission_number)')
      .eq('class_id', selectedClass.id)
      .eq('status', 'active')
      .order('roll_number');

    if (enrollmentError) throw new Error(`Unable to load class roster: ${enrollmentError.message}`);

    const { data: attendanceRecords, error: attendanceError } = await admin
      .from('attendance')
      .select('student_id, status')
      .eq('organization_id', profile.organization_id)
      .eq('class_id', selectedClass.id)
      .eq('date', date);

    if (attendanceError) throw new Error(`Unable to load attendance records: ${attendanceError.message}`);

    const attendanceByStudent = new Map(
      (attendanceRecords ?? []).map((record) => [record.student_id, record.status]),
    );

    roster = (enrollmentRecords ?? []).flatMap((record) => {
      const student = record.students[0];
      if (!student) return [];

      return [{
        id: student.id,
        name: student.full_name,
        admissionNumber: student.admission_number,
        status: (attendanceByStudent.get(student.id) ?? '') as typeof roster[number]['status'],
      }];
    });
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      <header>
        <p className="text-sm font-semibold text-blue-700">Academic operations</p>
        <h1 className="mt-1 text-3xl font-bold text-slate-900">Attendance</h1>
        <p className="mt-2 text-slate-600">Record daily attendance for students in your organization.</p>
      </header>

      <form method="GET" className="flex flex-wrap items-end gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <label className="grid gap-1.5 text-sm font-medium text-slate-700">
          Class
          <select
            name="classId"
            defaultValue={selectedClass?.id ?? ''}
            required
            className="min-w-56 rounded-lg border border-slate-200 bg-white px-3 py-2.5"
          >
            <option value="" disabled>Select a class</option>
            {(classes ?? []).map((schoolClass) => (
              <option key={schoolClass.id} value={schoolClass.id}>
                {schoolClass.name}{schoolClass.section ? ` · ${schoolClass.section}` : ''}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1.5 text-sm font-medium text-slate-700">
          Attendance date
          <input
            name="date"
            type="date"
            defaultValue={date}
            required
            className="rounded-lg border border-slate-200 px-3 py-2"
          />
        </label>
        <button
          type="submit"
          className="rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800"
        >
          Load roster
        </button>
      </form>

      {!selectedClass ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-slate-600">
          {classes?.length ? 'Choose a class to load its roster.' : 'Create a class and enroll students before recording attendance.'}
        </div>
      ) : (
        <AttendanceForm
          key={`${selectedClass.id}-${date}`}
          classId={selectedClass.id}
          date={date}
          students={roster}
        />
      )}
    </div>
  );
}
