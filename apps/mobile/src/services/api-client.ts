import { ErrorEnvelopeSchema } from '@metroai/contracts';
import type { z } from 'zod';

/**
 * Resolves the MetroAI API base URL using explicit config first, then the active
 * Expo Go LAN host (`hostUri` / `debuggerHost` / `scriptURL`) so physical iOS/Android
 * devices reach the dev API instead of loopback `127.0.0.1`.
 */
export function resolveApiBaseUrlFromHostUri(
  hostUri: string | null | undefined,
  explicitBaseUrl?: string,
  port = 3001,
): string {
  const trimmedExplicit = explicitBaseUrl?.trim();
  if (trimmedExplicit) {
    return trimmedExplicit.replace(/\/+$/, '');
  }
  const trimmedHostUri = hostUri?.trim();
  if (trimmedHostUri) {
    const withoutScheme = trimmedHostUri.replace(/^[a-zA-Z]+:\/\//, '');
    const hostPart = withoutScheme.split('/')[0]?.split(':')[0]?.trim();
    if (hostPart && !hostPart.endsWith('.exp.direct')) {
      return `http://${hostPart}:${port}`;
    }
  }
  return `http://127.0.0.1:${port}`;
}

export const DEFAULT_PRODUCTION_API_URL = 'https://metro-api.vercel.app';

export function getDefaultApiBaseUrl(): string {
  const explicitEnvUrl = process.env['EXPO_PUBLIC_API_BASE_URL']?.trim();
  if (explicitEnvUrl) {
    return explicitEnvUrl.replace(/\/+$/, '');
  }

  return DEFAULT_PRODUCTION_API_URL;
}

export function createDefaultApiClient(timeoutMs = 15_000) {
  return createApiClient({ resolveBaseUrl: getDefaultApiBaseUrl, timeoutMs });
}

export type ApiErrorKind = 'offline' | 'timeout' | 'http_error' | 'invalid_response';

export class ApiClientError extends Error {
  public readonly kind: ApiErrorKind;
  public readonly statusCode?: number;
  public readonly code?: string;

  public constructor(kind: ApiErrorKind, message: string, statusCode?: number, code?: string) {
    super(message);
    this.name = 'ApiClientError';
    this.kind = kind;
    if (statusCode !== undefined) this.statusCode = statusCode;
    if (code !== undefined) this.code = code;
  }
}

export interface ApiClientOptions {
  readonly baseUrl?: string;
  readonly resolveBaseUrl?: () => string;
  readonly timeoutMs?: number;
  readonly fetchImpl?: typeof fetch;
  readonly getRetryCount?: number;
}

const inFlightGetRequests = new Map<string, Promise<unknown>>();

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function createApiClient(options: ApiClientOptions) {
  const timeoutMs = options.timeoutMs ?? 15_000;
  const fetchFn = options.fetchImpl ?? fetch;
  const defaultGetRetries = options.getRetryCount ?? (options.fetchImpl ? 0 : 1);

  async function executeSingleAttempt<T>(
    activeBaseUrl: string,
    path: string,
    schema: z.ZodType<T, z.ZodTypeDef, unknown>,
    init?: RequestInit,
  ): Promise<T> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const isRemoteHttps = activeBaseUrl.startsWith('https://');

    try {
      const response = await fetchFn(`${activeBaseUrl}${path}`, {
        ...init,
        signal: controller.signal,
        headers: {
          Accept: 'application/json',
          ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
          ...init?.headers,
        },
      });

      const rawJson: unknown = await response.json().catch(() => null);

      if (!response.ok) {
        const parsedError = ErrorEnvelopeSchema.safeParse(rawJson);
        if (parsedError.success) {
          throw new ApiClientError(
            'http_error',
            parsedError.data.error.message,
            response.status,
            parsedError.data.error.code,
          );
        }
        throw new ApiClientError(
          'http_error',
          `Request failed with status ${response.status}`,
          response.status,
        );
      }

      const parsed = schema.safeParse(rawJson);
      if (!parsed.success) {
        throw new ApiClientError(
          'invalid_response',
          'Server returned an unexpected response shape.',
          response.status,
        );
      }

      return parsed.data;
    } catch (err) {
      if (err instanceof ApiClientError) {
        throw err;
      }
      if (err instanceof Error && err.name === 'AbortError') {
        throw new ApiClientError(
          'timeout',
          isRemoteHttps
            ? `Request to ${activeBaseUrl} timed out. Check mobile data/Wi-Fi and retry.`
            : `Request to ${activeBaseUrl} timed out. Check Wi-Fi connection.`,
        );
      }
      throw new ApiClientError(
        'offline',
        isRemoteHttps
          ? `Cannot reach ${activeBaseUrl}. Check internet connection and tap Retry.`
          : `Network unreachable (${activeBaseUrl}). Ensure API & phone share Wi-Fi.`,
      );
    } finally {
      clearTimeout(timer);
    }
  }

  async function request<T>(
    path: string,
    schema: z.ZodType<T, z.ZodTypeDef, unknown>,
    init?: RequestInit,
  ): Promise<T> {
    const activeBaseUrl = (options.resolveBaseUrl?.() ?? options.baseUrl ?? 'http://127.0.0.1:3001')
      .trim()
      .replace(/\/+$/, '');
    const method = (init?.method ?? 'GET').toUpperCase();
    const isIdempotentGet = method === 'GET' && !init?.body;

    const runWithTransientRetry = async (): Promise<T> => {
      const maxAttempts = isIdempotentGet ? 1 + defaultGetRetries : 1;
      let lastError: unknown;
      for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
        try {
          return await executeSingleAttempt(activeBaseUrl, path, schema, init);
        } catch (err) {
          lastError = err;
          const isTransient =
            err instanceof ApiClientError &&
            (err.kind === 'offline' ||
              err.kind === 'timeout' ||
              (err.statusCode !== undefined && err.statusCode >= 500));
          if (!isTransient || attempt + 1 >= maxAttempts) {
            throw err;
          }
          await sleep(450 * (attempt + 1));
        }
      }
      throw lastError;
    };

    if (!isIdempotentGet || options.fetchImpl) {
      return runWithTransientRetry();
    }

    const dedupeKey = `${activeBaseUrl}${path}`;
    const existing = inFlightGetRequests.get(dedupeKey) as Promise<T> | undefined;
    if (existing) {
      return existing;
    }

    const promise = runWithTransientRetry().finally(() => {
      inFlightGetRequests.delete(dedupeKey);
    });
    inFlightGetRequests.set(dedupeKey, promise);
    return promise;
  }

  return { request };
}
