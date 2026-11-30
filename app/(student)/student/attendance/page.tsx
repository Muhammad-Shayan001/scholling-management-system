import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';

export const metadata = {
  title: 'My Attendance | Skolic',
  description: 'View your school attendance history',
};

const statusStyles: Record<string, string> = {
  present: 'bg-emerald-50 text-emerald-700',
  late: 'bg-amber-50 text-amber-700',
  absent: 'bg-rose-50 text-rose-700',
  leave: 'bg-blue-50 text-blue-700',
  excused: 'bg-slate-100 text-slate-700',
};

export default async function StudentAttendancePage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect('/login');

  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .single();

  if (profileError) throw new Error(`Unable to load student profile: ${profileError.message}`);
  if (profile.role !== 'student') redirect('/login');

  const { data: student, error: studentError } = await supabase
    .from('students')
    .select('id')
    .eq('user_id', user.id)
    .maybeSingle();

  if (studentError) throw new Error(`Unable to load student record: ${studentError.message}`);

  const { data: attendance, error: attendanceError } = student
    ? await supabase
        .from('attendance')
        .select('id, date, status, method, notes, classes(name, section)')
        .eq('student_id', student.id)
        .order('date', { ascending: false })
        .limit(100)
    : { data: [], error: null };

  if (attendanceError) throw new Error(`Unable to load attendance history: ${attendanceError.message}`);

  const records = attendance ?? [];
  const attended = records.filter((record) => record.status === 'present' || record.status === 'late').length;
  const percentage = records.length ? Math.round((attended / records.length) * 100) : 0;

  return (
    <div className="space-y-6">
      <header>
        <p className="text-sm font-semibold text-blue-700">Student workspace</p>
        <h1 className="mt-1 text-3xl font-bold text-slate-900">My attendance</h1>
        <p className="mt-2 text-slate-600">Your latest recorded attendance history.</p>
      </header>

      <section className="grid gap-4 sm:grid-cols-3">
        <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-sm text-slate-500">Attendance rate</p>
          <p className="mt-2 text-3xl font-bold text-slate-900">{percentage}%</p>
        </article>
        <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-sm text-slate-500">Present or late</p>
          <p className="mt-2 text-3xl font-bold text-emerald-700">{attended}</p>
        </article>
        <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-sm text-slate-500">Recorded days</p>
          <p className="mt-2 text-3xl font-bold text-slate-900">{records.length}</p>
        </article>
      </section>

      {!student ? (
        <section className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-amber-900">
          Your student profile has not been linked to this account yet.
        </section>
      ) : records.length === 0 ? (
        <section className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-slate-600">
          No attendance records have been entered yet.
        </section>
      ) : (
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-5 py-3 font-semibold">Date</th>
                  <th className="px-5 py-3 font-semibold">Class</th>
                  <th className="px-5 py-3 font-semibold">Method</th>
                  <th className="px-5 py-3 font-semibold">Status</th>
                  <th className="px-5 py-3 font-semibold">Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {records.map((record) => (
                  <tr key={record.id}>
                    <td className="whitespace-nowrap px-5 py-4 text-slate-700">
                      {new Date(`${record.date}T00:00:00`).toLocaleDateString()}
                    </td>
                    <td className="px-5 py-4 text-slate-700">
                      {record.classes[0]?.name || '—'} {record.classes[0]?.section || ''}
                    </td>
                    <td className="px-5 py-4 capitalize text-slate-600">{record.method}</td>
                    <td className="px-5 py-4">
                      <span className={`rounded-full px-2.5 py-1 text-xs font-semibold capitalize ${statusStyles[record.status] || statusStyles.excused}`}>
                        {record.status}
                      </span>
                    </td>
                    <td className="px-5 py-4 text-slate-600">{record.notes || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
