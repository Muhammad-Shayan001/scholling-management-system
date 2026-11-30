import { Users } from 'lucide-react';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';

export const metadata = {
  title: 'Family Dashboard | Skolic',
  description: 'Guardian view of linked student records',
};

export default async function GuardianDashboard() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return redirect('/login');

  const { data: guardian, error: guardianError } = await supabase
    .from('guardians')
    .select('id, full_name')
    .eq('user_id', user.id)
    .maybeSingle();

  if (guardianError) throw new Error(`Unable to load guardian record: ${guardianError.message}`);

  const { data: relationships, error: relationshipsError } = guardian
    ? await supabase
        .from('student_guardians')
        .select('relationship, students(id, full_name, admission_number, status)')
        .eq('guardian_id', guardian.id)
    : { data: [], error: null };

  if (relationshipsError) throw new Error(`Unable to load linked students: ${relationshipsError.message}`);

  return (
    <div className="space-y-8">
      <section>
        <p className="text-sm font-semibold text-blue-700">Family workspace</p>
        <h1 className="mt-1 text-3xl font-bold text-slate-900">
          Welcome, {guardian?.full_name || user.email}
        </h1>
        <p className="mt-2 text-slate-600">View the student records linked to your account.</p>
      </section>

      {!guardian || !relationships || relationships.length === 0 ? (
        <section className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-amber-900">
          No student records are linked to this account yet. Please contact the school administrator.
        </section>
      ) : (
        <section className="grid gap-4 md:grid-cols-2">
          {relationships?.map((entry) => {
            const student = entry.students[0];
            if (!student) return null;

            return (
              <article key={student.id} className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <h2 className="text-lg font-semibold text-slate-900">{student.full_name}</h2>
                    <p className="mt-1 text-sm text-slate-500">
                      Admission number: {student.admission_number}
                    </p>
                    <p className="mt-1 text-sm text-slate-500">Relationship: {entry.relationship}</p>
                  </div>
                  <Users className="h-5 w-5 shrink-0 text-blue-600" />
                </div>
                <p className="mt-4 inline-flex rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold capitalize text-slate-700">
                  {student.status}
                </p>
              </article>
            );
          })}
        </section>
      )}
    </div>
  );
}
