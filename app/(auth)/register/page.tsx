import Link from 'next/link';
import { Metadata } from 'next';
import { School, ArrowLeft } from 'lucide-react';
import { RegisterForm } from './register-form';

export const metadata: Metadata = {
  title: 'Register Your School | Skolic',
  description: 'Create your Skolic school administrator account and select a subscription plan.',
};

export default function RegisterPage() {
  return (
    <div className="min-h-screen bg-slate-50 py-10 px-4 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-2xl">
        <div className="mb-6 flex items-center justify-between">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
          >
            <ArrowLeft className="h-4 w-4" /> Back to Skolic Home
          </Link>
          <Link href="/" className="flex items-center gap-2 text-lg font-extrabold text-slate-900">
            <School className="h-6 w-6 text-blue-600" />
            Skolic
          </Link>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
          <div className="mb-6 border-b border-slate-100 pb-5">
            <h1 className="text-2xl font-bold text-slate-900">
              Create Your School Account
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Register your school in under 2 minutes. No credit card required.
            </p>
          </div>
          <RegisterForm />
        </div>
      </div>
    </div>
  );
}
