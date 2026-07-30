import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { AUTH_ENABLED } from '@/lib/auth/config';

// Allowed browser origins. mCards credentials and sessions are never accepted here.
const ALLOWED_ORIGINS = [
  'http://localhost:3000',
];

function getAllowedOrigins(): string[] {
  const origins = [...ALLOWED_ORIGINS];
  if (process.env.NEXT_PUBLIC_APP_URL) {
    origins.push(process.env.NEXT_PUBLIC_APP_URL);
  }
  if (process.env.VERCEL_URL) {
    origins.push(`https://${process.env.VERCEL_URL}`);
  }
  if (process.env.BETTER_AUTH_URL) {
    origins.push(process.env.BETTER_AUTH_URL);
  }
  return origins;
}

function isAllowedOrigin(origin: string | null): boolean {
  if (!origin) return false;
  return getAllowedOrigins().includes(origin);
}

function platformHostnames() {
  const hosts = new Set(['localhost', '127.0.0.1']);
  for (const candidate of [
    process.env.NEXT_PUBLIC_APP_URL,
    process.env.BETTER_AUTH_URL,
    process.env.VERCEL_URL
      ? `https://${process.env.VERCEL_URL}`
      : undefined,
  ]) {
    if (!candidate) continue;
    try {
      hosts.add(new URL(candidate).hostname.toLowerCase());
    } catch {
      // Invalid environment origins fail closed as non-platform hosts.
    }
  }
  return hosts;
}

function setCorsHeaders(response: NextResponse, origin: string) {
  response.headers.set('Access-Control-Allow-Origin', origin);
  response.headers.set('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  response.headers.set('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With');
  response.headers.set('Access-Control-Allow-Credentials', 'true');
}

function portalForPath(pathname: string): 'partner' | 'distributor' | null {
  if (pathname === '/networks/admin' || pathname.startsWith('/networks/admin/')) return 'partner';
  if (/^\/networks\/[^/]+\/admin(?:\/|$)/.test(pathname)) return 'distributor';
  return null;
}

function canonicalPathname(pathname: string) {
  return pathname.replace(/^\/v\d+(?=\/)/, '');
}

function continueToCanonicalRoute(request: NextRequest, pathname: string) {
  if (pathname === request.nextUrl.pathname) return NextResponse.next();

  const url = request.nextUrl.clone();
  url.pathname = pathname;
  return NextResponse.rewrite(url);
}

function loginPathForPortal(portal: 'partner' | 'distributor') {
  return `/?portal=${portal}`;
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const canonicalPath = canonicalPathname(pathname);
  const hostname = request.nextUrl.hostname.toLowerCase();

  // Exact custom hosts are isolated from application, admin, auth, and private
  // API routes before any portal or CORS handling occurs.
  if (
    !platformHostnames().has(hostname) &&
    !pathname.startsWith('/_next/') &&
    !pathname.startsWith('/api/v1/public/site-assets/')
  ) {
    const url = request.nextUrl.clone();
    url.pathname = `/site-runtime/host/${hostname}${pathname === '/' ? '' : pathname}`;
    return NextResponse.rewrite(url);
  }

  // --- CORS for API routes ---
  if (pathname.startsWith('/api/')) {
    const origin = request.headers.get('origin');

    // Preflight (OPTIONS)
    if (request.method === 'OPTIONS') {
      if (origin && isAllowedOrigin(origin)) {
        const response = new NextResponse(null, { status: 204 });
        setCorsHeaders(response, origin);
        response.headers.set('Access-Control-Max-Age', '86400');
        return response;
      }
      return new NextResponse(null, { status: 204 });
    }

    // API request — continue with CORS headers
    const response = NextResponse.next();
    if (origin && isAllowedOrigin(origin)) {
      setCorsHeaders(response, origin);
    }
    return response;
  }

  // --- Skip assets and public pages ---
  if (
    pathname.startsWith('/_next') ||
    pathname.includes('.')
  ) {
    return NextResponse.next();
  }

  const portal = portalForPath(canonicalPath);
  if (!portal) return NextResponse.next();
  if (!AUTH_ENABLED) return continueToCanonicalRoute(request, canonicalPath);

  // Check if user already has a session
  const sessionCookie = request.cookies.get('mcards_app.session_token')
    ?? request.cookies.get('__Secure-mcards_app.session_token');
  const hasSession = Boolean(sessionCookie?.value);

  // Send each protected surface back to its matching full-screen auth flow.
  if (!hasSession) {
    const loginUrl = new URL(loginPathForPortal(portal), request.nextUrl.origin);
    loginUrl.searchParams.set('callbackUrl', `${pathname}${request.nextUrl.search}`);
    return NextResponse.redirect(loginUrl);
  }

  return continueToCanonicalRoute(request, canonicalPath);
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico).*)',
  ],
};
