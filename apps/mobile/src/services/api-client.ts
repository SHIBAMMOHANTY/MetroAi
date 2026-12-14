import { ErrorEnvelopeSchema } from '@metroai/contracts';
import Constants from 'expo-constants';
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

function readReactNativeScriptUrl(): string | null {
  try {
    // Dynamic require preserves Node/Vitest execution where react-native NativeModules is unavailable.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const rn = require('react-native') as {
      NativeModules?: { SourceCode?: { scriptURL?: string } };
    };
    return rn.NativeModules?.SourceCode?.scriptURL ?? null;
  } catch {
    return null;
  }
}

export function getDefaultApiBaseUrl(): string {
  const expoGoExtra = (
    Constants.manifest2 as { extra?: { expoGo?: { debuggerHost?: string } } } | null | undefined
  )?.extra?.expoGo?.debuggerHost;

  const expoGoConfig = (Constants as unknown as { expoGoConfig?: { debuggerHost?: string } })
    .expoGoConfig?.debuggerHost;

  const linkingUri = (Constants as unknown as { linkingUri?: string }).linkingUri;

  const candidates = [
    Constants.expoConfig?.hostUri,
    expoGoConfig,
    expoGoExtra,
    linkingUri,
    readReactNativeScriptUrl(),
  ];

  const firstValidHost = candidates.find((candidate) => {
    if (!candidate) return false;
    const stripped = candidate
      .trim()
      .replace(/^[a-zA-Z]+:\/\//, '')
      .split('/')[0]
      ?.split(':')[0];
    return Boolean(stripped && !stripped.endsWith('.exp.direct') && stripped !== 'localhost');
  });

  return resolveApiBaseUrlFromHostUri(
    firstValidHost ?? Constants.expoConfig?.hostUri ?? expoGoExtra,
    process.env['EXPO_PUBLIC_API_BASE_URL'],
  );
}

export function createDefaultApiClient(timeoutMs = 12_000) {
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
}

export function createApiClient(options: ApiClientOptions) {
  const timeoutMs = options.timeoutMs ?? 12_000;
  const fetchFn = options.fetchImpl ?? fetch;

  async function request<T>(
    path: string,
    schema: z.ZodType<T, z.ZodTypeDef, unknown>,
    init?: RequestInit,
  ): Promise<T> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const activeBaseUrl = (options.resolveBaseUrl?.() ?? options.baseUrl ?? 'http://127.0.0.1:3001')
      .trim()
      .replace(/\/+$/, '');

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
          `Request to ${activeBaseUrl} timed out. Check Wi-Fi connection.`,
        );
      }
      throw new ApiClientError(
        'offline',
        `Network unreachable (${activeBaseUrl}). Ensure API & phone share Wi-Fi.`,
      );
    } finally {
      clearTimeout(timer);
    }
  }

  return { request };
}
