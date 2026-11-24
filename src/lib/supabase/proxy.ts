import { createServerClient } from '@supabase/ssr';
import { type NextRequest } from 'next/server';
import { isPublicAuthPath } from '@/shared/lib/safeRedirect';
import { createSecuredRedirect, createSecuredResponse, type SessionSecurityContext } from '@/shared/lib/proxyResponse';

export async function updateSession(request: NextRequest, security: SessionSecurityContext) {
  let supabaseResponse = createSecuredResponse(request, security);
  const pathname = request.nextUrl.pathname;
  const isPublic = isPublicAuthPath(pathname);
  const isDevSession = process.env.NODE_ENV === 'development' && request.cookies.get('3d_dev_session')?.value === 'true';
  const redirect = (path: string) => {
    const url = request.nextUrl.clone();
    url.pathname = path;
    url.search = '';
    return createSecuredRedirect(url, supabaseResponse, security);
  };

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseAnonKey) {
    return isPublic || isDevSession ? supabaseResponse : redirect('/login');
  }

  const supabase = createServerClient(
    supabaseUrl,
    supabaseAnonKey,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          );
          supabaseResponse = createSecuredResponse(request, security);
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  const { data: claimsData } = await supabase.auth.getClaims();
  const userId = typeof claimsData?.claims?.sub === 'string' ? claimsData.claims.sub : null;

  if (isPublic) return supabaseResponse;
  if (!userId && !isDevSession) return redirect('/login');

  // Admin route protection & Active check
  if (userId) {
    const isAdminPage = pathname === '/admin' || pathname.startsWith('/admin/');
    try {
      const { data: profile, error } = await supabase
        .from('profiles')
        .select('role, is_active')
        .eq('id', userId)
        .maybeSingle();

      if (!error && !profile?.is_active) return redirect('/login');
      if (isAdminPage && (!profile?.is_active || profile.role !== 'admin')) return redirect('/orders');
    } catch {
      if (isAdminPage) return redirect('/orders');
    }
  }

  return supabaseResponse;
}
