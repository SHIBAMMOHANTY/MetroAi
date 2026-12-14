import { QueryClient } from '@tanstack/react-query';
import { ApiClientError } from './api-client';

export function createAppQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 60_000,
        gcTime: 15 * 60_000,
        networkMode: 'always',
        retry: (failureCount, error) => {
          if (error instanceof ApiClientError && error.statusCode && error.statusCode < 500) {
            return false;
          }
          return failureCount < 2;
        },
        retryDelay: (attemptIndex) => Math.min(700 * 2 ** attemptIndex, 3000),
      },
      mutations: {
        // Never blindly retry non-idempotent mutations (ticketing/booking).
        retry: false,
      },
    },
  });
}
