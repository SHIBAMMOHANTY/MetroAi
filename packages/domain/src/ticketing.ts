export type TicketValidationStatus =
  'pending_provider' | 'confirmed' | 'rejected' | 'expired' | 'provider_unavailable';

export interface TicketRecord {
  readonly ticketId: string;
  readonly providerId: string;
  readonly providerConfirmationId: string | null;
  readonly status: TicketValidationStatus;
  readonly expiresAt: string;
}

/**
 * A ticket must never be represented as valid for travel unless authorized
 * provider confirmation exists and the ticket has not expired.
 */
export function isTicketValidForTravel(ticket: TicketRecord, nowMs: number = Date.now()): boolean {
  if (ticket.status !== 'confirmed') {
    return false;
  }

  if (!ticket.providerConfirmationId || ticket.providerConfirmationId.trim().length === 0) {
    return false;
  }

  const expiresMs = Date.parse(ticket.expiresAt);
  if (Number.isNaN(expiresMs) || nowMs >= expiresMs) {
    return false;
  }

  return true;
}
