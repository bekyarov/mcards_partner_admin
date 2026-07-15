import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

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

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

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

  // --- Skip non-page routes ---
  if (
    pathname.startsWith('/_next') ||
    pathname === '/v1' ||
    pathname.startsWith('/v1/login') ||
    pathname.startsWith('/v1/register') ||
    pathname.startsWith('/v1/editor') ||
    pathname.startsWith('/v1/live') ||
    pathname.startsWith('/v1/preview') ||
    pathname.startsWith('/v2') ||
    pathname.includes('.') ||
    pathname === '/'
  ) {
    return NextResponse.next();
  }

  // --- mCards SSO for page routes ---
  const authHeader = request.headers.get('authorization');
  const hasMCardsToken = authHeader?.startsWith('Bearer ');

  // Check if user already has a session
  const sessionCookie = request.cookies.get('mcards_app.session_token');
  const hasSession = !!sessionCookie?.value;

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
        const response = NextResponse.next();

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

  // Auth check: redirect to v1 login if no session on protected v1 routes.
  if (!hasSession) {
    const loginUrl = new URL('/v1/login', request.nextUrl.origin);
    loginUrl.searchParams.set('callbackUrl', pathname);
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico).*)',
  ],
};
