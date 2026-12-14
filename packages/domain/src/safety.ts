export type LocationPermissionState =
  'undetermined' | 'denied' | 'foreground_only' | 'precise_granted' | 'reduced_accuracy';

export interface SafetyShareSession {
  readonly sessionId: string;
  readonly userConsented: boolean;
  readonly active: boolean;
  readonly expiresAt: string;
  readonly stoppedByUserAt?: string;
}

export function isSafetyShareActive(
  session: SafetyShareSession,
  nowMs: number = Date.now(),
): boolean {
  if (!session.userConsented || !session.active || session.stoppedByUserAt !== undefined) {
    return false;
  }
  const expiresMs = Date.parse(session.expiresAt);
  return !Number.isNaN(expiresMs) && nowMs < expiresMs;
}
