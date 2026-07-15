import { NextResponse } from 'next/server';
import { fetchAuth0Token, refreshToken, clearTokenCache } from '@/lib/mcards/auth';

export async function POST() {
  try {
    const tokenResponse = await fetchAuth0Token();

    return NextResponse.json({
      success: true,
      data: {
        access_token: tokenResponse.access_token,
        token_type: tokenResponse.token_type,
        expires_in: tokenResponse.expires_in,
      },
    });
  } catch (error) {
    console.error('mCards Auth0 token fetch error:', error);

    return NextResponse.json(
      {
        error: {
          code: 'AUTH_ERROR',
          message: error instanceof Error ? error.message : 'Failed to fetch Auth0 token',
        },
      },
      { status: 500 }
    );
  }
}

export async function PUT() {
  try {
    const newToken = await refreshToken();

    return NextResponse.json({
      success: true,
      data: {
        access_token: newToken,
        message: 'Token refreshed successfully',
      },
    });
  } catch (error) {
    console.error('mCards token refresh error:', error);

    return NextResponse.json(
      {
        error: {
          code: 'REFRESH_ERROR',
          message: error instanceof Error ? error.message : 'Failed to refresh token',
        },
      },
      { status: 500 }
    );
  }
}

export async function DELETE() {
  clearTokenCache();

  return NextResponse.json({
    success: true,
    message: 'Token cache cleared',
  });
}
