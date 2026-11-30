import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { env } from '@/lib/env';

/**
 * Supabase client for use in Next.js Middleware (Edge Runtime).
 *
 * This client:
 * - Runs on Vercel Edge Network (faster than serverless)
 * - Updates auth cookies on every request
 * - Refreshes expired sessions automatically
 *
 * Usage in middleware.ts:
 *   import { updateSession } from '@/lib/supabase/middleware'
 *   export async function middleware(request: NextRequest) {
 *     return await updateSession(request)
 *   }
 *
 * @param request - Next.js request object
 * @returns Next.js response with updated cookies
 */
export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({
    request,
  });

  const supabase = createServerClient(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value, options }) => {
            request.cookies.set(name, value);
            supabaseResponse.cookies.set(name, value, options);
          });
        },
      },
    }
  );

  // IMPORTANT: Avoid writing any logic between createServerClient and
  // supabase.auth.getUser(). A simple mistake could make it very hard to debug
  // issues with users being randomly logged out.

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const pathname = request.nextUrl.pathname;

  // If user is not authenticated and trying to access protected routes, redirect to login
  if (
    !user &&
    !pathname.startsWith('/login') &&
    !pathname.startsWith('/signup') &&
    !pathname.startsWith('/register') &&
    !pathname.startsWith('/activate') &&
    !pathname.startsWith('/forgot-password') &&
    !pathname.startsWith('/reset-password') &&
    !pathname.startsWith('/auth') &&
    !pathname.startsWith('/_next') &&
    !pathname.startsWith('/api') &&
    pathname !== '/'
  ) {
    const url = request.nextUrl.clone();
    url.pathname = '/login';
    url.searchParams.set('redirectedFrom', pathname);
    return NextResponse.redirect(url);
  }

  // If user is authenticated and trying to access auth pages, redirect to appropriate dashboard
  if (
    user &&
    (pathname.startsWith('/login') ||
      pathname.startsWith('/signup') ||
      pathname.startsWith('/register'))
  ) {
    // Get user profile to determine role & organization
    const { data: profile } = await supabase
      .from('profiles')
      .select('role, organization_id')
      .eq('id', user.id)
      .single();

    const url = request.nextUrl.clone();

    if (profile?.role === 'admin' && profile.organization_id) {
      const { data: org } = await supabase
        .from('organizations')
        .select('subscription_status, status')
        .eq('id', profile.organization_id)
        .single();
      const subStatus = org?.subscription_status || org?.status || 'pending_payment';
      if (['active', 'expiring_soon', 'lifetime'].includes(subStatus)) {
        url.pathname = '/admin';
      } else if (subStatus === 'expired' || subStatus === 'suspended') {
        url.pathname = '/admin/billing';
      } else {
        url.pathname = '/subscription';
      }
      return NextResponse.redirect(url);
    }

    // Redirect based on role
    switch (profile?.role) {
      case 'super_admin':
        url.pathname = '/super-admin';
        break;
      case 'admin':
        url.pathname = '/subscription';
        break;
      case 'teacher':
        url.pathname = '/teacher';
        break;
      case 'student':
        url.pathname = '/student';
        break;
      case 'parent':
        url.pathname = '/guardian';
        break;
      default:
        url.pathname = '/pending';
    }

    return NextResponse.redirect(url);
  }

  // Enforce SaaS Subscription Gating on Protected Dashboards
  if (
    user &&
    (pathname.startsWith('/admin') ||
      pathname.startsWith('/teacher') ||
      pathname.startsWith('/student') ||
      pathname.startsWith('/guardian'))
  ) {
    const { data: profile } = await supabase
      .from('profiles')
      .select('role, organization_id')
      .eq('id', user.id)
      .single();

    if (profile?.role === 'super_admin') {
      return supabaseResponse;
    }

    if (profile?.organization_id) {
      const { data: org } = await supabase
        .from('organizations')
        .select('subscription_status, status')
        .eq('id', profile.organization_id)
        .single();

      const subStatus = org?.subscription_status || org?.status || 'pending_payment';
      const isAllowed = ['active', 'expiring_soon', 'lifetime'].includes(subStatus);

      if (!isAllowed) {
        if (profile.role === 'admin') {
          // Allow admin to access /admin/billing when expired/suspended
          if (pathname.startsWith('/admin/billing')) {
            return supabaseResponse;
          }
          const url = request.nextUrl.clone();
          url.pathname =
            subStatus === 'expired' || subStatus === 'suspended'
              ? '/admin/billing'
              : '/subscription';
          return NextResponse.redirect(url);
        } else {
          // Non-admin users of an inactive/expired school
          const url = request.nextUrl.clone();
          url.pathname = '/pending';
          return NextResponse.redirect(url);
        }
      }
    }
  }

  // IMPORTANT: You *must* return the supabaseResponse object as it is.
  // If you're creating a new response object with NextResponse.next() make sure to:
  // 1. Pass the request in it, like so: `NextResponse.next({ request })`
  // 2. Copy over the cookies, like so: `supabaseResponse.cookies.getAll().forEach(...)`
  // 3. Change the `headers` of the response, like so: `supabaseResponse.headers.set(x-custom-header, ...)`

  return supabaseResponse;
}
