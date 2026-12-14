import { QueryClient } from '@tanstack/react-query';
import { ApiClientError } from './api-client';

export function createAppQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 60_000,
        gcTime: 10 * 60_000,
        retry: (failureCount, error) => {
          if (error instanceof ApiClientError && error.statusCode && error.statusCode < 500) {
            return false;
          }
          return failureCount < 1;
        },
      },
      mutations: {
        // Never blindly retry non-idempotent mutations (ticketing/booking).
        retry: false,
      },
    },
  });
}
