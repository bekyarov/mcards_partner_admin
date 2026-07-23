import { loadApplicationRuntimeConfig } from '@/platform/config/environment';

/**
 * Next.js invokes register once when the server process starts. Keeping the
 * validation here prevents a production process from accepting traffic with
 * unsafe cross-cutting configuration.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    loadApplicationRuntimeConfig(process.env);
  }
}
