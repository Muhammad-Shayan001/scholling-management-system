import Link from 'next/link';
import { CalendarCheck, CreditCard, GraduationCap } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { redirect } from 'next/navigation';

export const metadata = {
  title: 'Student Dashboard | Skolic',
  description: 'Student academic and attendance overview',
};

export default async function StudentDashboard() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect('/login');

  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('role, full_name')
    .eq('id', user.id)
    .single();

  if (profileError) throw new Error(`Unable to load student profile: ${profileError.message}`);
  if (profile.role !== 'student') redirect('/login');

  const { data: student, error: studentError } = await supabase
    .from('students')
    .select('id, admission_number')
    .eq('user_id', user.id)
    .maybeSingle();

  if (studentError) throw new Error(`Unable to load student record: ${studentError.message}`);

  let attendanceRecords: { status: string }[] = [];
  let enrollments: { class_id: string; classes: { name: string; section: string | null }[] }[] = [];

  if (student) {
    const [attendanceResult, enrollmentResult] = await Promise.all([
      supabase
        .from('attendance')
        .select('status')
        .eq('student_id', student.id)
        .order('date', { ascending: false })
        .limit(365),
      supabase
        .from('student_enrollments')
        .select('class_id, classes(name, section)')
        .eq('student_id', student.id)
        .eq('status', 'active'),
    ]);

    if (attendanceResult.error || enrollmentResult.error) {
      throw new Error(`Unable to load student dashboard: ${(attendanceResult.error || enrollmentResult.error)?.message}`);
    }

    attendanceRecords = attendanceResult.data ?? [];
    enrollments = enrollmentResult.data ?? [];
  }

  const presentCount = attendanceRecords.filter(
    (record) => record.status === 'present' || record.status === 'late',
  ).length;
  const attendanceRate = attendanceRecords.length
    ? Math.round((presentCount / attendanceRecords.length) * 100)
    : 0;

  return (
    <div className="space-y-8">
      <section>
        <p className="text-sm font-semibold text-blue-700">Student workspace</p>
        <h1 className="mt-1 text-3xl font-bold text-slate-900">
          Welcome, {profile.full_name || user.email}
        </h1>
        <p className="mt-2 text-slate-600">
          {student ? `Admission number: ${student.admission_number}` : 'Your school is still setting up your student record.'}
        </p>
      </section>

      {!student ? (
        <section className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-amber-900">
          Your student profile has not been linked to this account yet. Please contact your school administrator.
        </section>
      ) : (
        <>
          <section className="grid gap-4 sm:grid-cols-2">
            <article className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="flex items-center gap-3 text-slate-600">
                <CalendarCheck className="h-5 w-5 text-blue-600" />
                <span className="text-sm font-medium">Attendance rate</span>
              </div>
              <p className="mt-3 text-3xl font-bold text-slate-900">{attendanceRate}%</p>
              <p className="mt-1 text-sm text-slate-500">{presentCount} present or late of {attendanceRecords.length} recorded days</p>
            </article>
            <article className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="flex items-center gap-3 text-slate-600">
                <GraduationCap className="h-5 w-5 text-blue-600" />
                <span className="text-sm font-medium">Current classes</span>
              </div>
              <p className="mt-3 text-3xl font-bold text-slate-900">{enrollments.length}</p>
            </article>
          </section>

          <div className="grid gap-6 lg:grid-cols-2">
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <h2 className="text-lg font-semibold text-slate-900">My classes</h2>
              {enrollments.length === 0 ? (
                <p className="mt-4 text-sm text-slate-500">No active class enrollment was found.</p>
              ) : (
                <ul className="mt-4 divide-y divide-slate-100">
                  {enrollments.map((enrollment) => (
                    <li key={enrollment.class_id} className="py-3 font-medium text-slate-800">
                      {enrollment.classes[0]?.name || 'Class'} {enrollment.classes[0]?.section || ''}
                    </li>
                  ))}
                </ul>
              )}
            </section>
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="flex items-center justify-between gap-4">
                <h2 className="text-lg font-semibold text-slate-900">Attendance history</h2>
                <CalendarCheck className="h-5 w-5 text-blue-600" />
              </div>
              <p className="mt-2 text-sm text-slate-600">Review daily attendance records and status.</p>
              <Link
                href="/student/attendance"
                className="mt-5 inline-flex rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
              >
                View attendance
              </Link>
            </section>
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="flex items-center justify-between gap-4">
                <h2 className="text-lg font-semibold text-slate-900">School account</h2>
                <CreditCard className="h-5 w-5 text-blue-600" />
              </div>
              <p className="mt-2 text-sm text-slate-600">Review invoices and payment history for your student account.</p>
              <Link
                href="/student/fees"
                className="mt-5 inline-flex rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
              >
                View fees and payments
              </Link>
            </section>
          </div>
        </>
      )}
    </div>
  );
}
