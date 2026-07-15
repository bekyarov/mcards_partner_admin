import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { AUTH_ENABLED } from '@/lib/auth/config';

// Allowed origins for CORS (mCards domains + own app)
const ALLOWED_ORIGINS = [
  // mCards UAT
  'https://uat-us.mcards.com',
  'https://portal-uat-us.mcards.com',
  'https://fm-uat.mcards.com',
  // mCards production
  'https://mcards.com',
  'https://fm.mcards.com',
  // Local development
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

  // --- mCards SSO for page routes ---
  const authHeader = request.headers.get('authorization');
  const hasMCardsToken = authHeader?.startsWith('Bearer ');

  // Check if user already has a session
  const sessionCookie = request.cookies.get('mcards_app.session_token')
    ?? request.cookies.get('__Secure-mcards_app.session_token');
  const hasSession = Boolean(sessionCookie?.value);

  // If mCards token is present and no session exists, trigger SSO
  if (hasMCardsToken && !hasSession) {
    const token = authHeader!.slice(7);

    const baseUrl = request.nextUrl.origin;
    const ssoUrl = new URL('/api/auth/mcards-sso/callback', baseUrl);

    try {
      const ssoResponse = await fetch(ssoUrl.toString(), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': authHeader!,
        },
        body: JSON.stringify({ token }),
      });

      if (ssoResponse.ok) {
        const data = await ssoResponse.json();
        console.log('[mCards SSO] Success:', {
          userId: data.user?.id,
          email: data.user?.email,
        });

        const setCookieHeaders = ssoResponse.headers.getSetCookie();
        const response = continueToCanonicalRoute(request, canonicalPath);

        for (const cookie of setCookieHeaders) {
          response.headers.append('Set-Cookie', cookie);
        }

        return response;
      } else {
        const errorText = await ssoResponse.text();
        console.error('[mCards SSO] Failed:', {
          status: ssoResponse.status,
          error: errorText,
        });
      }
    } catch (error) {
      console.error('[mCards SSO] Error:', error);
    }
  }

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
