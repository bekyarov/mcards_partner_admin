import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { db } from '@/lib/db';
import * as schema from '@/lib/db/schema';
import { mCardsSSOPlugin } from './auth/mcards-sso';

export const auth = betterAuth({
  trustedOrigins: [
    // mCards UAT
    'https://uat-us.mcards.com',
    'https://portal-uat-us.mcards.com',
    'https://fm-uat.mcards.com',
    // mCards production
    'https://mcards.com',
    'https://fm.mcards.com',
  ],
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
      const webhookUrl = process.env.AUTH_EMAIL_WEBHOOK_URL;

      if (!webhookUrl) {
        if (process.env.NODE_ENV !== 'production') {
          console.info(`[auth] Password reset for ${user.email}: ${url}`);
          return;
        }
        throw new Error('AUTH_EMAIL_WEBHOOK_URL is not configured');
      }

      const response = await fetch(webhookUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(process.env.AUTH_EMAIL_WEBHOOK_TOKEN
            ? { Authorization: `Bearer ${process.env.AUTH_EMAIL_WEBHOOK_TOKEN}` }
            : {}),
        },
        body: JSON.stringify({
          template: 'password-reset',
          to: user.email,
          name: user.name,
          resetUrl: url,
        }),
      });

      if (!response.ok) throw new Error('Password reset email delivery failed');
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
  plugins: [mCardsSSOPlugin()],
  advanced: {
    cookiePrefix: 'mcards_app',
    database: {
      generateId: 'uuid',
    },
  },
});

export type Session = typeof auth.$Infer.Session;
