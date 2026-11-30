import type { ReactNode } from 'react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';

export default async function TeacherLayout({
  children,
}: {
  children: ReactNode;
}) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect('/login');

  const { data: profile, error } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .single();

  if (error) throw new Error(`Unable to load teacher profile: ${error.message}`);
  if (profile.role !== 'teacher') redirect('/login');

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-6 lg:px-8">
          <Link href="/teacher" className="text-lg font-bold text-slate-900">
            Teacher Portal
          </Link>
          <nav aria-label="Teacher navigation" className="flex items-center gap-4 text-sm">
            <Link href="/teacher" className="text-slate-600 hover:text-blue-600">Overview</Link>
            <Link href="/teacher/lms" className="text-slate-600 hover:text-blue-600">Learning management</Link>
            <form action="/api/auth/logout" method="POST">
              <button type="submit" className="font-medium text-slate-600 hover:text-slate-900">
                Sign out
              </button>
            </form>
          </nav>
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">{children}</main>
    </div>
  );
}
