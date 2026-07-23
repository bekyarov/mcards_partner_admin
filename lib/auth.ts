import { betterAuth } from 'better-auth';
import { APIError } from 'better-auth/api';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import * as schema from '@/lib/db/schema';
import { sendAuthEmail } from './auth/email';

export const auth = betterAuth({
  trustedOrigins: [
    process.env.NEXT_PUBLIC_APP_URL,
    process.env.BETTER_AUTH_URL,
  ].filter((origin): origin is string => Boolean(origin)),
  database: drizzleAdapter(db, {
    provider: 'pg',
    schema: {
      user: schema.users,
      account: schema.accounts,
      session: schema.sessions,
      verification: schema.verification,
    },
  }),
  emailAndPassword: {
    enabled: true,
    requireEmailVerification: false,
    sendResetPassword: async ({ user, url }) => {
      await sendAuthEmail({
        template: 'password-reset',
        to: user.email,
        name: user.name,
        actionUrl: url,
      });
    },
  },
  emailVerification: {
    sendVerificationEmail: async ({ user, url }) => {
      await sendAuthEmail({
        template: 'email-verification',
        to: user.email,
        name: user.name,
        actionUrl: url,
      });
    },
  },
  session: {
    expiresIn: 60 * 60 * 24 * 7, // 7 days
    updateAge: 60 * 60 * 24, // 1 day
    cookieCache: {
      enabled: true,
      maxAge: 60 * 5, // 5 minutes
    },
  },
  user: {
    additionalFields: {
      phone: {
        type: 'string',
        required: false,
      },
    },
  },
  databaseHooks: {
    session: {
      create: {
        before: async (session) => {
          const identity = await db
            .select({ status: schema.users.identityStatus })
            .from(schema.users)
            .where(eq(schema.users.id, session.userId))
            .limit(1);
          if (identity[0]?.status !== 'active') {
            throw APIError.from('FORBIDDEN', {
              code: 'IDENTITY_NOT_ACTIVE',
              message: 'This account is not active.',
            });
          }
        },
      },
    },
  },
  advanced: {
    cookiePrefix: 'mcards_app',
    database: {
      generateId: 'uuid',
    },
  },
});

export type Session = typeof auth.$Infer.Session;
