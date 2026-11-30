'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/client';
import { registerSchoolAdmin } from '@/app/_lib/actions/saas/register';
import { toast } from 'sonner';
import {
  Building2,
  Mail,
  User,
  Phone,
  Lock,
  MapPin,
  Loader2,
  ArrowRight,
  ShieldCheck,
  Image as ImageIcon,
} from 'lucide-react';

export function RegisterForm() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [logoName, setLogoName] = useState<string | null>(null);

  const [formData, setFormData] = useState({
    schoolName: '',
    schoolEmail: '',
    adminFullName: '',
    adminEmail: '',
    mobileNumber: '',
    password: '',
    confirmPassword: '',
    schoolAddress: '',
    city: '',
    numberOfCampuses: 1,
  });

  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>
  ) => {
    const { name, value } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: name === 'numberOfCampuses' ? Number(value) : value,
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (formData.password !== formData.confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    if (formData.password.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }

    const cleanMobile = formData.mobileNumber.replace(/[\s-]/g, '');
    if (!/^(\+92|0)?3\d{9}$/.test(cleanMobile)) {
      setError('Please enter a valid Pakistani mobile number (e.g., 03001234567 or +923001234567).');
      return;
    }

    setLoading(true);
    try {
      const result = await registerSchoolAdmin({
        ...formData,
        mobileNumber: cleanMobile,
      });

      if (!result.success) {
        setError(result.error || 'Registration failed.');
        toast.error(result.error || 'Registration failed.');
        return;
      }

      // Sign in automatically so customer lands directly on Subscription Details
      const supabase = createClient();
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email: formData.adminEmail,
        password: formData.password,
      });

      if (signInError) {
        toast.success('School account created! Please sign in to select a subscription.');
        router.push('/login');
        return;
      }

      toast.success('School account created! Please select a package to activate.');
      router.push('/subscription');
      router.refresh();
    } catch {
      setError('An unexpected error occurred. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* School Information */}
      <div className="space-y-4">
        <h3 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-slate-500">
          <Building2 className="h-4 w-4 text-blue-600" /> School Information
        </h3>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              School Name *
            </label>
            <input
              name="schoolName"
              required
              value={formData.schoolName}
              onChange={handleChange}
              placeholder="e.g., Beacon Light Grammar School"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              Official School Email *
            </label>
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
              <input
                name="schoolEmail"
                type="email"
                required
                value={formData.schoolEmail}
                onChange={handleChange}
                placeholder="info@school.edu.pk"
                className="w-full rounded-xl border border-slate-300 py-2.5 pl-10 pr-3.5 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              />
            </div>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div className="sm:col-span-2">
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              School Address *
            </label>
            <div className="relative">
              <MapPin className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
              <input
                name="schoolAddress"
                required
                value={formData.schoolAddress}
                onChange={handleChange}
                placeholder="Street, Sector / Block, Area"
                className="w-full rounded-xl border border-slate-300 py-2.5 pl-10 pr-3.5 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              />
            </div>
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              City *
            </label>
            <input
              name="city"
              required
              value={formData.city}
              onChange={handleChange}
              placeholder="Lahore / Karachi / Islamabad"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              Number of Campuses *
            </label>
            <select
              name="numberOfCampuses"
              value={formData.numberOfCampuses}
              onChange={handleChange}
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            >
              {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((num) => (
                <option key={num} value={num}>
                  {num} {num === 1 ? 'Campus' : 'Campuses'}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              School Logo (Optional)
            </label>
            <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-600 hover:border-blue-400 hover:bg-blue-50/40">
              <ImageIcon className="h-4 w-4 text-slate-400" />
              <span className="truncate">{logoName || 'Choose PNG / JPG (optional)'}</span>
              <input
                type="file"
                accept="image/png,image/jpeg"
                className="hidden"
                onChange={(e) => setLogoName(e.target.files?.[0]?.name || null)}
              />
            </label>
          </div>
        </div>
      </div>

      <hr className="border-slate-200" />

      {/* Administrator Account */}
      <div className="space-y-4">
        <h3 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-slate-500">
          <User className="h-4 w-4 text-blue-600" /> School Administrator Account
        </h3>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              Administrator Full Name *
            </label>
            <input
              name="adminFullName"
              required
              value={formData.adminFullName}
              onChange={handleChange}
              placeholder="e.g., Muhammad Ahmed"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              Mobile Number (Pakistan) *
            </label>
            <div className="relative">
              <Phone className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
              <input
                name="mobileNumber"
                required
                value={formData.mobileNumber}
                onChange={handleChange}
                placeholder="03001234567"
                className="w-full rounded-xl border border-slate-300 py-2.5 pl-10 pr-3.5 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              />
            </div>
          </div>
        </div>

        <div>
          <label className="mb-1.5 block text-sm font-medium text-slate-700">
            Administrator Login Email *
          </label>
          <div className="relative">
            <Mail className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
            <input
              name="adminEmail"
              type="email"
              required
              value={formData.adminEmail}
              onChange={handleChange}
              placeholder="admin@school.edu.pk"
              className="w-full rounded-xl border border-slate-300 py-2.5 pl-10 pr-3.5 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              Password *
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
              <input
                name="password"
                type="password"
                required
                minLength={8}
                value={formData.password}
                onChange={handleChange}
                placeholder="Min 8 characters"
                className="w-full rounded-xl border border-slate-300 py-2.5 pl-10 pr-3.5 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              />
            </div>
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              Confirm Password *
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
              <input
                name="confirmPassword"
                type="password"
                required
                minLength={8}
                value={formData.confirmPassword}
                onChange={handleChange}
                placeholder="Re-enter password"
                className="w-full rounded-xl border border-slate-300 py-2.5 pl-10 pr-3.5 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              />
            </div>
          </div>
        </div>
      </div>

      <div className="rounded-xl border border-blue-100 bg-blue-50/70 p-3.5 text-xs text-blue-800 flex items-start gap-2.5">
        <ShieldCheck className="h-4 w-4 shrink-0 text-blue-600 mt-0.5" />
        <span>
          After creating your account, you will be redirected to select a subscription plan and upload your payment receipt. Your school dashboard unlocks immediately upon Super Admin verification.
        </span>
      </div>

      <button
        type="submit"
        disabled={loading}
        className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-6 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-blue-700 disabled:opacity-60"
      >
        {loading ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" /> Creating School Account...
          </>
        ) : (
          <>
            Create School Account & Continue <ArrowRight className="h-4 w-4" />
          </>
        )}
      </button>

      <p className="text-center text-sm text-slate-600">
        Already have a Skolic account?{' '}
        <Link href="/login" className="font-semibold text-blue-600 hover:underline">
          Sign in here
        </Link>
      </p>
    </form>
  );
}
