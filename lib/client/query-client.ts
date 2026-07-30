import { QueryClient } from '@tanstack/react-query';
import { AdminApiError, adminQueryFreshness } from './admin-query';

export function createAppQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: adminQueryFreshness.operational,
        gcTime: 5 * 60_000,
        refetchOnReconnect: true,
        refetchOnWindowFocus: true,
        retry: (failureCount, error) => {
          // The server-side mCards adapter already performs its bounded retry.
          // Retrying an HTTP error here would multiply provider attempts.
          if (error instanceof AdminApiError) return false;
          return failureCount < 1;
        },
      },
      mutations: {
        retry: false,
      },
    },
  });
}
