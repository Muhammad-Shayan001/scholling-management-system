import type { ReactNode } from 'react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';

export default async function StudentLayout({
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

  if (error) throw new Error(`Unable to load student profile: ${error.message}`);
  if (profile.role !== 'student') redirect('/login');

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-6 lg:px-8">
          <Link href="/student" className="text-lg font-bold text-slate-900">
            Student Portal
          </Link>
          <nav aria-label="Student navigation" className="flex items-center gap-4 text-sm">
            <Link href="/student" className="text-slate-600 hover:text-blue-600">Overview</Link>
            <Link href="/student/attendance" className="text-slate-600 hover:text-blue-600">Attendance</Link>
            <Link href="/student/fees" className="text-slate-600 hover:text-blue-600">Fees</Link>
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
