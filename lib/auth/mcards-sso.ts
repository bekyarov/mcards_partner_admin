import * as jose from 'jose';
import { createAuthEndpoint } from 'better-auth/api';
import { setSessionCookie } from 'better-auth/cookies';
import type { BetterAuthPlugin } from 'better-auth';
import { z } from 'zod';
import { db } from '@/lib/db';
import { users, accounts } from '@/lib/db/schema';
import { eq } from 'drizzle-orm';

// mCards JWT payload structure
export interface MCardsJWTPayload {
  // Standard JWT claims
  exp: number;
  iss: string;
  iat: number;
  aud: string;
  sub?: string;

  // mCards specific claims (names may vary)
  consumer_id?: string;
  consumerId?: string;
  customer_id?: string;
  customerId?: string;
  cardholder_id?: string;
  cardholderId?: string;

  full_name?: string;
  fullName?: string;
  name?: string;

  email?: string;
  email_address?: string;
  emailAddress?: string;

  phone_number?: string;
  phoneNumber?: string;
  phone?: string;

  // mCards location data
  location?: {
    latitude: string;
    longitude: string;
    updated_at: string;
  };

  // mCards card data
  cardholder_card?: {
    cardholder_card_uuid: string;
  };

  distributor_card?: {
    distributor_card_uuid: string;
  };

  [key: string]: unknown;
}

// Remote JWKS - fetches public keys from mCards endpoint
export function getMCardsJWKS() {
  const jwksUrl = process.env.MCARDS_JWKS_URL;
  if (!jwksUrl) {
    throw new Error('Missing MCARDS_JWKS_URL environment variable');
  }
  return jose.createRemoteJWKSet(new URL(jwksUrl));
}

// Known mCards issuers
export const MCARDS_KNOWN_ISSUERS = [
  // Production
  'https://fm.mcards.com/api/features_marketplace/',
  'https://fm.mcards.com/api/features_marketplace',
  'https://fm.mcards.com/',
  'https://fm.mcards.com',
  // UAT
  'https://fm-uat.mcards.com/api/features_marketplace/',
  'https://fm-uat.mcards.com/api/features_marketplace',
  'https://fm-uat.mcards.com/',
  'https://fm-uat.mcards.com',
  // Generic
  'https://mcards.com/',
  'https://mcards.com',
  'mcards',
];

/**
 * Verify the mCards JWT token using the remote JWKS endpoint.
 */
export async function verifyMCardsToken(token: string): Promise<MCardsJWTPayload | null> {
  try {
    const unverifiedClaims = jose.decodeJwt(token) as unknown as MCardsJWTPayload;
    console.log('[mCards JWT] ALL claims for debugging:', JSON.stringify(unverifiedClaims, null, 2));

    const JWKS = getMCardsJWKS();
    const { payload } = await jose.jwtVerify(token, JWKS, {
      algorithms: ['RS256'],
    });

    const actualIssuer = payload.iss;
    if (actualIssuer && !MCARDS_KNOWN_ISSUERS.includes(actualIssuer)) {
      console.warn(`[mCards JWT] Unknown issuer: "${actualIssuer}". You may need to add it to MCARDS_KNOWN_ISSUERS.`);
    }

    console.log('[mCards JWT] Signature verified successfully');
    return payload as unknown as MCardsJWTPayload;
  } catch (error) {
    console.error('Failed to verify mCards JWT:', error);
    return null;
  }
}

/**
 * Decode mCards JWT without verification (for dev/testing)
 */
export function decodeMCardsToken(token: string): MCardsJWTPayload | null {
  try {
    return jose.decodeJwt(token) as unknown as MCardsJWTPayload;
  } catch (error) {
    console.error('Failed to decode mCards JWT:', error);
    return null;
  }
}

/**
 * mCards SSO Plugin for better-auth
 *
 * Enables passwordless login for users coming from the mCards WebView.
 * Creates/finds users based on their mCards consumer_id and establishes a session.
 */
export const mCardsSSOPlugin = () => {
  return {
    id: 'mcards-sso',
    endpoints: {
      mCardsSSOCallback: createAuthEndpoint(
        '/mcards-sso/callback',
        {
          method: 'POST',
          body: z.object({
            token: z.string().optional(),
          }).optional(),
        },
        async (ctx) => {
          const authHeader = ctx.request?.headers.get('authorization');
          const bodyToken = ctx.body?.token;

          let token: string | null = null;

          if (authHeader?.startsWith('Bearer ')) {
            token = authHeader.slice(7);
          } else if (bodyToken) {
            token = bodyToken;
          }

          if (!token) {
            throw ctx.error(401, {
              message: 'No mCards token provided',
              code: 'MCARDS_TOKEN_MISSING',
            });
          }

          console.log('[mCards SSO Plugin] Processing token...');
          const claims = process.env.NODE_ENV === 'development' && process.env.MCARDS_SKIP_VERIFICATION === 'true'
            ? decodeMCardsToken(token)
            : await verifyMCardsToken(token);

          if (!claims) {
            console.log('[mCards SSO Plugin] Invalid token');
            throw ctx.error(401, {
              message: 'Invalid mCards token',
              code: 'MCARDS_TOKEN_INVALID',
            });
          }

          // Extract claims with fallbacks for different naming conventions
          const consumerId = claims.consumer_id || claims.consumerId || claims.customer_id || claims.customerId || claims.cardholder_id || claims.cardholderId || claims.sub;
          const phoneNumber = claims.phone_number || claims.phoneNumber || claims.phone;
          const fullName = claims.full_name || claims.fullName || claims.name;
          const cardholderCardUuid = claims.cardholder_card?.cardholder_card_uuid;

          let email = claims.email || claims.email_address || claims.emailAddress;
          if (!email && consumerId) {
            email = `${consumerId}@mcards.user`;
          }

          console.log('[mCards SSO Plugin] Extracted claims:', {
            consumerId,
            email,
            fullName,
            phoneNumber,
            exp: claims.exp ? new Date(claims.exp * 1000).toISOString() : 'unknown',
          });

          if (claims.exp && claims.exp * 1000 < Date.now()) {
            console.log('[mCards SSO Plugin] Token expired');
            throw ctx.error(401, {
              message: 'mCards token expired',
              code: 'MCARDS_TOKEN_EXPIRED',
            });
          }

          if (!consumerId) {
            console.log('[mCards SSO Plugin] No consumer_id in token');
            throw ctx.error(400, {
              message: 'mCards token missing required claim (consumer_id)',
              code: 'MCARDS_MISSING_CLAIMS',
            });
          }

          const userEmail = email || `${consumerId}@mcards.user`;
          const { internalAdapter } = ctx.context;

          // Try to find existing user by mCards consumer_id first
          let user = await db.query.users.findFirst({
            where: eq(users.mcardCardholderId, consumerId),
          });

          if (!user) {
            user = await db.query.users.findFirst({
              where: eq(users.email, userEmail),
            });
          }

          if (user) {
            console.log('[mCards SSO Plugin] Found existing user:', user.id);
            if (!user.mcardCardholderId || user.mcardCardholderId !== consumerId || (cardholderCardUuid && !user.mcardCardholderCardId)) {
              const [updatedUser] = await db.update(users)
                .set({
                  mcardCardholderId: consumerId,
                  ...(cardholderCardUuid ? { mcardCardholderCardId: cardholderCardUuid } : {}),
                  phone: phoneNumber || user.phone,
                  name: user.name || fullName,
                  updatedAt: new Date(),
                })
                .where(eq(users.id, user.id))
                .returning();
              user = updatedUser;
              console.log('[mCards SSO Plugin] Updated user with mCards data');
            }
          } else {
            console.log('[mCards SSO Plugin] Creating new user for consumer:', consumerId);

            const [newUser] = await db.insert(users)
              .values({
                email: userEmail,
                name: fullName || 'mCards User',
                emailVerified: true,
                mcardCardholderId: consumerId,
                mcardCardholderCardId: cardholderCardUuid,
                phone: phoneNumber,
              })
              .returning();
            user = newUser;

            await db.insert(accounts).values({
              userId: user.id,
              accountId: consumerId,
              providerId: 'mcards',
            });

            console.log('[mCards SSO Plugin] Created new user:', user.id);
          }

          const session = await internalAdapter.createSession(user.id, false);

          await setSessionCookie(ctx, {
            session,
            user: {
              ...user,
              name: user.name || fullName || 'mCards User',
            },
          });

          return ctx.json({
            success: true,
            user: {
              id: user.id,
              email: user.email,
              name: user.name,
            },
            redirect: '/',
          });
        }
      ),

      mCardsCheckToken: createAuthEndpoint(
        '/mcards-sso/check',
        {
          method: 'GET',
        },
        async (ctx) => {
          const authHeader = ctx.request?.headers.get('authorization');

          if (!authHeader?.startsWith('Bearer ')) {
            return ctx.json({ hasMCardsToken: false });
          }

          const token = authHeader.slice(7);
          const claims = process.env.NODE_ENV === 'development' && process.env.MCARDS_SKIP_VERIFICATION === 'true'
            ? decodeMCardsToken(token)
            : await verifyMCardsToken(token);

          return ctx.json({
            hasMCardsToken: !!claims,
            claims: claims ? {
              customer_id: claims.customer_id,
              email: claims.email,
              full_name: claims.full_name,
            } : null,
          });
        }
      ),
    },
  } satisfies BetterAuthPlugin;
};
