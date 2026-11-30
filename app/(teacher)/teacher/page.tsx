import Link from 'next/link';
import { BookOpen, CalendarDays, ClipboardList } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { redirect } from 'next/navigation';

export const metadata = {
  title: 'Teacher Dashboard | Skolic',
  description: 'Teacher classes, schedule, and learning management',
};

export default async function TeacherDashboard() {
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

  if (profileError) throw new Error(`Unable to load teacher profile: ${profileError.message}`);
  if (profile.role !== 'teacher') redirect('/login');

  const [classResult, assignmentResult, scheduleResult, assignmentsResult] = await Promise.all([
    supabase
      .from('class_subjects')
      .select('class_id', { count: 'exact', head: true })
      .eq('teacher_id', user.id),
    supabase
      .from('assignments')
      .select('id', { count: 'exact', head: true })
      .eq('teacher_id', user.id),
    supabase
      .from('timetable')
      .select('id, day_of_week, start_time, end_time, room_number, classes(name, section), subjects(name)')
      .eq('teacher_id', user.id)
      .order('day_of_week')
      .order('start_time')
      .limit(6),
    supabase
      .from('assignments')
      .select('id, title, deadline')
      .eq('teacher_id', user.id)
      .order('deadline')
      .limit(5),
  ]);

  const queryError = classResult.error || assignmentResult.error || scheduleResult.error || assignmentsResult.error;
  if (queryError) throw new Error(`Unable to load teacher dashboard: ${queryError.message}`);

  const schedule = scheduleResult.data ?? [];
  const assignments = assignmentsResult.data ?? [];
  const weekdayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

  return (
    <div className="space-y-8">
      <section>
        <p className="text-sm font-semibold text-blue-700">Teacher workspace</p>
        <h1 className="mt-1 text-3xl font-bold text-slate-900">
          Welcome, {profile.full_name || user.email}
        </h1>
        <p className="mt-2 text-slate-600">Your classes, upcoming work, and teaching tools in one place.</p>
      </section>

      <section className="grid gap-4 sm:grid-cols-2">
        <article className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex items-center gap-3 text-slate-600">
            <BookOpen className="h-5 w-5 text-blue-600" />
            <span className="text-sm font-medium">Class assignments</span>
          </div>
          <p className="mt-3 text-3xl font-bold text-slate-900">{classResult.count ?? 0}</p>
        </article>
        <article className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex items-center gap-3 text-slate-600">
            <ClipboardList className="h-5 w-5 text-blue-600" />
            <span className="text-sm font-medium">Assignments created</span>
          </div>
          <p className="mt-3 text-3xl font-bold text-slate-900">{assignmentResult.count ?? 0}</p>
        </article>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between gap-4">
            <h2 className="text-lg font-semibold text-slate-900">Teaching schedule</h2>
            <CalendarDays className="h-5 w-5 text-blue-600" />
          </div>
          {schedule.length === 0 ? (
            <p className="mt-5 text-sm text-slate-500">No timetable entries have been assigned yet.</p>
          ) : (
            <ul className="mt-5 divide-y divide-slate-100">
              {schedule.map((period) => (
                <li key={period.id} className="flex items-center justify-between gap-4 py-3">
                  <div>
                    <p className="font-medium text-slate-900">
                      {period.subjects[0]?.name || 'Subject'} · {period.classes[0]?.name || 'Class'} {period.classes[0]?.section || ''}
                    </p>
                    <p className="text-sm text-slate-500">
                      {weekdayNames[period.day_of_week]} · {period.start_time.slice(0, 5)}–{period.end_time.slice(0, 5)}
                    </p>
                  </div>
                  <span className="text-sm text-slate-500">{period.room_number || 'Room TBA'}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between gap-4">
            <h2 className="text-lg font-semibold text-slate-900">Upcoming assignments</h2>
            <Link href="/teacher/lms" className="text-sm font-semibold text-blue-700 hover:text-blue-800">
              Open LMS
            </Link>
          </div>
          {assignments.length === 0 ? (
            <p className="mt-5 text-sm text-slate-500">No assignments have been created yet.</p>
          ) : (
            <ul className="mt-5 divide-y divide-slate-100">
              {assignments.map((assignment) => (
                <li key={assignment.id} className="py-3">
                  <p className="font-medium text-slate-900">{assignment.title}</p>
                  <p className="text-sm text-slate-500">
                    Due {new Date(assignment.deadline).toLocaleDateString()}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <Link
        href="/teacher/lms"
        className="inline-flex items-center rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
      >
        Manage courses and assignments
      </Link>
    </div>
  );
}
