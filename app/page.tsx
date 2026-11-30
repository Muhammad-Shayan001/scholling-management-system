import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { GraduationCap, Users, CalendarCheck, CreditCard, BookOpen, Bell, BarChart3, QrCode, Building2, Shield, Check, Star, ArrowRight, School } from 'lucide-react';

const features = [
  { icon: Users, title: 'Student Management', desc: 'Complete student profiles, enrollment, class assignments, and guardian records.' },
  { icon: GraduationCap, title: 'Teacher Management', desc: 'Teacher profiles, subject assignments, permissions, and performance tracking.' },
  { icon: CalendarCheck, title: 'Attendance System', desc: 'QR-based and manual daily attendance with approval workflows.' },
  { icon: CreditCard, title: 'Fee Management', desc: 'Fee structures, monthly collection, payment tracking, and outstanding reports.' },
  { icon: BookOpen, title: 'Examinations & Results', desc: 'Exam scheduling, marks entry, report cards, and student performance analytics.' },
  { icon: Bell, title: 'Notifications & LMS', desc: 'Assignments, push notifications, and learning management tools.' },
  { icon: Building2, title: 'Multi-Campus', desc: 'Manage multiple campuses, branches, and campus-specific finances.' },
  { icon: BarChart3, title: 'Reports & Analytics', desc: 'Revenue distribution, attendance reports, fee analytics, and financial summaries.' },
];

const steps = [
  { n: '1', text: 'Register your school account' },
  { n: '2', text: 'Select a subscription package' },
  { n: '3', text: 'Transfer payment via Bank / Easypaisa / JazzCash' },
  { n: '4', text: 'Upload your payment receipt' },
  { n: '5', text: 'Our team verifies within 24 hours' },
  { n: '6', text: 'Receive activation email' },
  { n: '7', text: 'Set your secure password' },
  { n: '8', text: 'Start managing your school!' },
];

const plans = [
  { name: 'Demo Plan', slug: 'demo', price: 500, originalPrice: null, duration: '7 days', badge: null, savings: null, recommended: false, features: ['Full feature evaluation for 7 days', '1 campus, 50 students, 5 teachers', 'Test attendance, fees & exams', 'Upgrade anytime — data preserved'], cta: 'Start Demo', ctaStyle: 'border-2 border-slate-300 text-slate-700 hover:bg-slate-50' },
  { name: 'Monthly', slug: 'monthly', price: 5000, originalPrice: null, duration: '30 days', badge: null, savings: null, recommended: false, features: ['Unlimited students & teachers', 'Multiple campus management', 'QR & manual attendance', 'Complete fee & exam system', 'Assignments, LMS & notifications', 'Reports & financial analytics'], cta: 'Subscribe Monthly', ctaStyle: 'bg-slate-800 text-white hover:bg-slate-700' },
  { name: 'Yearly', slug: 'yearly', price: 54000, originalPrice: 60000, duration: '12 months', badge: '10% OFF', savings: 'Save Rs. 6,000', recommended: true, features: ['Everything in Monthly', '12 months uninterrupted access', 'Priority customer support', 'Annual renewal reminders', 'No monthly payment hassle'], cta: 'Subscribe Yearly', ctaStyle: 'bg-blue-600 text-white hover:bg-blue-700' },
  { name: 'Lifetime / Own Software', slug: 'lifetime', price: 299000, originalPrice: null, duration: 'One-time', badge: 'PREMIUM', savings: null, recommended: false, features: ['Dedicated branded software', 'Custom logo & app name', 'Custom domain setup', 'Full deployment assistance', 'Perpetual license (agreed scope)'], cta: 'Request Custom Software', ctaStyle: 'bg-gradient-to-r from-indigo-600 to-purple-600 text-white hover:from-indigo-700 hover:to-purple-700' },
];

function formatPKR(n: number) {
  return `Rs. ${n.toLocaleString('en-PK')}`;
}

export default async function LandingPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (user) {
    const { data: profile } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', user.id)
      .single();

    switch (profile?.role) {
      case 'super_admin':
        redirect('/super-admin');
      case 'admin':
        redirect('/admin');
      case 'teacher':
        redirect('/teacher');
      case 'student':
        redirect('/student');
      case 'parent':
        redirect('/guardian');
      default:
        redirect('/pending');
    }
  }

  return (
    <div className="min-h-screen bg-white">
      {/* ── Nav ── */}
      <header className="sticky top-0 z-50 border-b border-slate-200 bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <Link href="/" className="flex items-center gap-2 text-xl font-extrabold tracking-tight text-slate-900">
            <School className="h-7 w-7 text-blue-600" />
            Skolic
          </Link>
          <nav className="hidden items-center gap-6 text-sm font-medium text-slate-600 md:flex">
            <a href="#features" className="hover:text-slate-900">Features</a>
            <a href="#pricing" className="hover:text-slate-900">Pricing</a>
            <a href="#how-it-works" className="hover:text-slate-900">How It Works</a>
            <a href="#about" className="hover:text-slate-900">About</a>
          </nav>
          <div className="flex items-center gap-3">
            <Link href="/login" className="hidden text-sm font-medium text-slate-600 hover:text-slate-900 sm:inline-block">Log In</Link>
            <Link href="/register" className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-blue-700">
              Get Started
            </Link>
          </div>
        </div>
      </header>

      {/* ── Hero ── */}
      <section className="relative overflow-hidden bg-gradient-to-b from-slate-50 to-white pb-20 pt-16 sm:pt-24">
        <div className="mx-auto max-w-4xl px-4 text-center sm:px-6">
          <span className="mb-4 inline-block rounded-full border border-blue-200 bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700">
            🇵🇰 Built for Schools in Pakistan
          </span>
          <h1 className="text-4xl font-extrabold tracking-tight text-slate-900 sm:text-5xl lg:text-6xl">
            Manage Your Entire School.{' '}
            <span className="bg-gradient-to-r from-blue-600 to-indigo-600 bg-clip-text text-transparent">
              One Powerful Platform.
            </span>
          </h1>
          <p className="mx-auto mt-6 max-w-2xl text-lg text-slate-600">
            Skolic simplifies school administration, attendance, fee management, examinations, communication, and campus operations — all from one centralized platform.
          </p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
            <Link href="/register" className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-6 py-3 text-base font-semibold text-white shadow-md hover:bg-blue-700">
              Get Started <ArrowRight className="h-5 w-5" />
            </Link>
            <a href="#pricing" className="inline-flex items-center gap-2 rounded-xl border-2 border-slate-300 px-6 py-3 text-base font-semibold text-slate-700 hover:bg-slate-50">
              Explore Packages
            </a>
          </div>
          <p className="mt-4 text-sm text-slate-500">Starting from just Rs. 500 for a 7-day demo</p>
        </div>
      </section>

      {/* ── Features ── */}
      <section id="features" className="bg-white py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="text-center">
            <h2 className="text-3xl font-bold text-slate-900">Everything You Need to Run Your School</h2>
            <p className="mt-3 text-lg text-slate-600">Comprehensive tools for every aspect of school administration</p>
          </div>
          <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {features.map(f => (
              <div key={f.title} className="rounded-xl border border-slate-200 p-6 transition-shadow hover:shadow-md">
                <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-lg bg-blue-50">
                  <f.icon className="h-6 w-6 text-blue-600" />
                </div>
                <h3 className="font-semibold text-slate-900">{f.title}</h3>
                <p className="mt-2 text-sm text-slate-600">{f.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── How It Works ── */}
      <section id="how-it-works" className="bg-slate-50 py-20">
        <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
          <div className="text-center">
            <h2 className="text-3xl font-bold text-slate-900">How It Works</h2>
            <p className="mt-3 text-lg text-slate-600">Get your school online in 8 simple steps</p>
          </div>
          <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {steps.map(s => (
              <div key={s.n} className="flex items-start gap-3 rounded-xl bg-white p-5 shadow-sm">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-blue-600 text-sm font-bold text-white">{s.n}</span>
                <span className="text-sm font-medium text-slate-700">{s.text}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── Pricing ── */}
      <section id="pricing" className="bg-white py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="text-center">
            <h2 className="text-3xl font-bold text-slate-900">Simple, Transparent Pricing</h2>
            <p className="mt-3 text-lg text-slate-600">Choose the plan that fits your school. All prices in Pakistani Rupees (PKR).</p>
          </div>
          <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {plans.map(p => (
              <div key={p.slug} className={`relative flex flex-col rounded-2xl border-2 p-6 ${p.recommended ? 'border-blue-500 shadow-lg shadow-blue-100' : 'border-slate-200'}`}>
                {p.badge && (
                  <span className={`absolute -top-3 left-4 rounded-full px-3 py-0.5 text-xs font-bold ${p.recommended ? 'bg-blue-600 text-white' : 'bg-indigo-100 text-indigo-700'}`}>
                    {p.badge}
                  </span>
                )}
                {p.recommended && (
                  <span className="absolute -top-3 right-4 flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-bold text-amber-700">
                    <Star className="h-3 w-3" /> RECOMMENDED
                  </span>
                )}
                <h3 className="text-lg font-bold text-slate-900">{p.name}</h3>
                <div className="mt-3">
                  {p.originalPrice && (
                    <span className="mr-2 text-sm text-slate-400 line-through">{formatPKR(p.originalPrice)}</span>
                  )}
                  <span className="text-3xl font-extrabold text-slate-900">{formatPKR(p.price)}</span>
                </div>
                <p className="mt-1 text-sm text-slate-500">{p.duration}</p>
                {p.savings && <p className="mt-2 text-sm font-semibold text-emerald-600">{p.savings}</p>}
                <ul className="mt-5 flex-1 space-y-2">
                  {p.features.map(f => (
                    <li key={f} className="flex items-start gap-2 text-sm text-slate-600">
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" /> {f}
                    </li>
                  ))}
                </ul>
                <Link
                  href={p.slug === 'lifetime' ? '#contact' : '/register'}
                  className={`mt-6 block rounded-lg px-4 py-2.5 text-center text-sm font-semibold transition-colors ${p.ctaStyle}`}
                >
                  {p.cta}
                </Link>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── About ── */}
      <section id="about" className="bg-slate-50 py-20">
        <div className="mx-auto max-w-3xl px-4 text-center sm:px-6">
          <h2 className="text-3xl font-bold text-slate-900">About Skolic</h2>
          <p className="mt-4 text-lg leading-relaxed text-slate-600">
            Skolic is a subscription-based school management SaaS platform built specifically for schools, academies, and educational institutions in Pakistan. Our mission is to simplify school administration so educators can focus on what matters most — teaching.
          </p>
          <p className="mt-4 text-lg leading-relaxed text-slate-600">
            From student enrollment to fee collection, attendance tracking to exam results, campus expense management to real-time notifications — Skolic handles it all from one centralized, secure platform.
          </p>
          <div className="mt-8 flex items-center justify-center gap-6 text-sm font-medium text-slate-500">
            <span className="flex items-center gap-1"><Shield className="h-4 w-4 text-emerald-500" /> Enterprise Security</span>
            <span className="flex items-center gap-1"><QrCode className="h-4 w-4 text-blue-500" /> QR Attendance</span>
            <span className="flex items-center gap-1"><Building2 className="h-4 w-4 text-indigo-500" /> Multi-Tenant</span>
          </div>
        </div>
      </section>

      {/* ── Contact / Custom Request ── */}
      <section id="contact" className="bg-white py-20">
        <div className="mx-auto max-w-2xl px-4 sm:px-6">
          <div className="text-center">
            <h2 className="text-3xl font-bold text-slate-900">Request Custom School Software</h2>
            <p className="mt-3 text-slate-600">Interested in a dedicated branded Skolic deployment? Fill out the form and our team will reach out.</p>
          </div>
          <form className="mt-10 space-y-4" action="/api/contact" method="POST">
            <div className="grid gap-4 sm:grid-cols-2">
              <input name="school_name" placeholder="School Name *" required className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500" />
              <input name="contact_person" placeholder="Contact Person *" required className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500" />
              <input name="phone" placeholder="Phone Number *" required className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500" />
              <input name="email" type="email" placeholder="Email *" required className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500" />
              <input name="student_count" type="number" placeholder="Number of Students" className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500" />
              <input name="campus_count" type="number" placeholder="Number of Campuses" className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500" />
            </div>
            <textarea name="customizations" rows={3} placeholder="Required Customizations *" required className="w-full rounded-lg border border-slate-300 px-4 py-2.5 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500" />
            <textarea name="additional" rows={2} placeholder="Additional Requirements (optional)" className="w-full rounded-lg border border-slate-300 px-4 py-2.5 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500" />
            <button type="submit" className="w-full rounded-lg bg-blue-600 py-3 text-sm font-semibold text-white hover:bg-blue-700">
              Submit Request
            </button>
          </form>
        </div>
      </section>

      {/* ── Footer ── */}
      <footer className="border-t border-slate-200 bg-slate-900 py-10 text-center text-sm text-slate-400">
        <p>© {new Date().getFullYear()} Skolic — School Management SaaS Platform. All rights reserved.</p>
        <div className="mt-3 flex justify-center gap-4">
          <Link href="/login" className="hover:text-white">Login</Link>
          <Link href="/register" className="hover:text-white">Register</Link>
          <a href="#pricing" className="hover:text-white">Pricing</a>
        </div>
      </footer>
    </div>
  );
}
