import { z } from 'zod';
import {
  CityCodeSchema,
  createSuccessEnvelopeSchema,
  GeoPointSchema,
  ProvenanceSchema,
} from './common.js';

export const TicketingChannelStatusSchema = z.enum([
  'available',
  'credentials_required',
  'planned',
  'unavailable',
]);

export type TicketingChannelStatus = z.infer<typeof TicketingChannelStatusSchema>;

export const TicketingChannelSchema = z.object({
  id: z.string().min(1).max(80),
  label: z.string().min(1).max(160),
  kind: z.enum(['ondc_trv11', 'authorized_bsp', 'official_ncmc', 'official_operator_app']),
  status: TicketingChannelStatusSchema,
  protocolVersion: z.string().min(1).max(40).optional(),
  summary: z.string().min(1).max(400),
  requirements: z.array(z.string().min(1).max(200)).max(10),
  referenceUrl: z.string().url().optional(),
});

export type TicketingChannelDto = z.infer<typeof TicketingChannelSchema>;

export const TicketingCapabilitiesDataSchema = z.object({
  cityCode: CityCodeSchema,
  cityName: z.string().min(1).max(120),
  operatorId: z.string().min(1).max(80),
  ondcDomain: z.literal('ONDC:TRV11'),
  ondcCoreVersion: z.string().min(1).max(20),
  subscriberConfigured: z.boolean(),
  directIssuanceEnabled: z.boolean(),
  channels: z.array(TicketingChannelSchema).min(1).max(8),
  provenance: ProvenanceSchema,
});

export type TicketingCapabilitiesDataDto = z.infer<typeof TicketingCapabilitiesDataSchema>;

export const TicketingCapabilitiesResponseSchema = createSuccessEnvelopeSchema(
  TicketingCapabilitiesDataSchema,
);
export type TicketingCapabilitiesResponse = z.infer<typeof TicketingCapabilitiesResponseSchema>;

export const OndcSearchPreviewRequestSchema = z.object({
  originStationId: z.string().min(1).max(120),
  destinationStationId: z.string().min(1).max(120),
  passengerCount: z.number().int().min(1).max(6).default(1),
  transactionId: z.string().min(8).max(80).optional(),
});

export type OndcSearchPreviewRequest = z.infer<typeof OndcSearchPreviewRequestSchema>;

export const OndcTrv11ContextSchema = z.object({
  domain: z.literal('ONDC:TRV11'),
  action: z.literal('search'),
  country: z.literal('IND'),
  city: z.string().min(1).max(40),
  core_version: z.string().min(1).max(20),
  bap_id: z.string().min(1).max(160),
  bap_uri: z.string().url(),
  transaction_id: z.string().min(1).max(80),
  message_id: z.string().min(1).max(80),
  timestamp: z.string().datetime(),
  ttl: z.string().min(2).max(20),
});

export const OndcSearchPreviewDataSchema = z.object({
  cityCode: CityCodeSchema,
  providerStatus: z.enum(['credentials_required', 'ready']),
  canIssueTicket: z.boolean(),
  notice: z.string().min(1).max(500),
  gatewayUrl: z.string().url(),
  originStop: z.object({
    stationId: z.string().min(1).max(80),
    stationCode: z.string().min(1).max(40),
    name: z.string().min(1).max(160),
    gps: GeoPointSchema,
  }),
  destinationStop: z.object({
    stationId: z.string().min(1).max(80),
    stationCode: z.string().min(1).max(40),
    name: z.string().min(1).max(160),
    gps: GeoPointSchema,
  }),
  ondcPayload: z.object({
    context: OndcTrv11ContextSchema,
    message: z.object({
      intent: z.object({
        fulfillment: z.object({
          vehicle: z.object({
            category: z.literal('METRO'),
          }),
          stops: z.array(
            z.object({
              type: z.enum(['START', 'END']),
              location: z.object({
                gps: z.string().min(3).max(64),
                descriptor: z.object({
                  name: z.string().min(1).max(160),
                  code: z.string().min(1).max(40),
                }),
              }),
            }),
          ),
        }),
        payment: z.object({
          collected_by: z.literal('BAP'),
        }),
      }),
    }),
  }),
  provenance: ProvenanceSchema,
});

export type OndcSearchPreviewDataDto = z.infer<typeof OndcSearchPreviewDataSchema>;

export const OndcSearchPreviewResponseSchema = createSuccessEnvelopeSchema(
  OndcSearchPreviewDataSchema,
);
export type OndcSearchPreviewResponse = z.infer<typeof OndcSearchPreviewResponseSchema>;
