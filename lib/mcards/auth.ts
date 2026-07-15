// mCards Management API - Auth0 Authentication

import { Auth0TokenResponse } from './types';

// ============================================
// Environment Configuration
// ============================================

interface Auth0Config {
  url: string;
  username: string;
  password: string;
  audience: string;
  clientId: string;
  clientSecret: string;
}

function getAuth0Config(): Auth0Config {
  const url = process.env.MCARDS_AUTH0_URL;
  const username = process.env.MCARDS_AUTH0_USERNAME;
  const password = process.env.MCARDS_AUTH0_PASSWORD;
  const audience = process.env.MCARDS_AUTH0_AUDIENCE;
  const clientId = process.env.MCARDS_AUTH0_CLIENT_ID;
  const clientSecret = process.env.MCARDS_AUTH0_CLIENT_SECRET;

  if (!url || !username || !password || !audience || !clientId || !clientSecret) {
    throw new Error(
      'Missing mCards Auth0 configuration. Required env vars: ' +
        'MCARDS_AUTH0_URL, MCARDS_AUTH0_USERNAME, MCARDS_AUTH0_PASSWORD, ' +
        'MCARDS_AUTH0_AUDIENCE, MCARDS_AUTH0_CLIENT_ID, MCARDS_AUTH0_CLIENT_SECRET'
    );
  }

  return { url, username, password, audience, clientId, clientSecret };
}

// ============================================
// Token Cache
// ============================================

interface CachedToken {
  accessToken: string;
  expiresAt: number;
}

let tokenCache: CachedToken | null = null;

const EXPIRATION_BUFFER_MS = 5 * 60 * 1000;

function isTokenExpired(): boolean {
  if (!tokenCache) return true;
  return Date.now() >= tokenCache.expiresAt - EXPIRATION_BUFFER_MS;
}

// ============================================
// Token Fetching
// ============================================

export async function fetchAuth0Token(): Promise<Auth0TokenResponse> {
  const config = getAuth0Config();

  const body = new URLSearchParams({
    grant_type: 'password',
    username: config.username,
    password: config.password,
    audience: config.audience,
    client_id: config.clientId,
    client_secret: config.clientSecret,
  });

  const response = await fetch(`${config.url}/oauth/token`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: body.toString(),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Auth0 token fetch failed: ${response.status} - ${errorText}`);
  }

  const data: Auth0TokenResponse = await response.json();

  tokenCache = {
    accessToken: data.access_token,
    expiresAt: Date.now() + data.expires_in * 1000,
  };

  return data;
}

export async function getAccessToken(): Promise<string> {
  if (isTokenExpired()) {
    await fetchAuth0Token();
  }

  if (!tokenCache) {
    throw new Error('Failed to obtain access token');
  }

  return tokenCache.accessToken;
}

export function clearTokenCache(): void {
  tokenCache = null;
}

export async function refreshToken(): Promise<string> {
  clearTokenCache();
  const response = await fetchAuth0Token();
  return response.access_token;
}
