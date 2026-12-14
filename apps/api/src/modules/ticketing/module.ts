import { randomUUID } from 'node:crypto';
import {
  CityCodeSchema,
  OndcSearchPreviewRequestSchema,
  type OndcSearchPreviewDataDto,
  type TicketingCapabilitiesDataDto,
  type TicketingChannelDto,
} from '@metroai/contracts';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { notFoundError, validationError } from '../../common/errors.js';
import { sendSuccess } from '../../common/http.js';
import type { AppConfig } from '../../config/env.js';
import type { CityAdapterRegistry } from '../../providers/city-adapter.js';

const CityParamSchema = z.object({
  cityCode: CityCodeSchema,
});

const ONDC_CORE_VERSION = '2.0.1';
const DEFAULT_ONDC_STAGING_GATEWAY = 'https://staging.gateway.proteantech.in/search';

const CITY_STD_CODES: Readonly<Record<string, string>> = {
  'delhi-ncr': 'std:011',
  bengaluru: 'std:080',
  kochi: 'std:0484',
  chennai: 'std:044',
  mumbai: 'std:022',
  hyderabad: 'std:040',
  kolkata: 'std:033',
  pune: 'std:020',
  nagpur: 'std:0712',
  ahmedabad: 'std:079',
};

const CITY_OPERATOR_APPS: Readonly<
  Record<
    string,
    {
      label: string;
      url?: string;
      ncmcSupported: boolean;
      ondcLiveNetwork: boolean;
    }
  >
> = {
  'delhi-ncr': {
    label: 'DMRC Momentum 2.0 / ONDC Buyer Apps',
    url: 'https://www.delhimetrorail.com',
    ncmcSupported: true,
    ondcLiveNetwork: true,
  },
  bengaluru: {
    label: 'Namma Metro / ONDC Buyer Apps',
    url: 'https://english.bmrc.co.in',
    ncmcSupported: true,
    ondcLiveNetwork: true,
  },
  kochi: {
    label: 'Kochi1 / ONDC Open Mobility',
    url: 'https://kochimetro.org',
    ncmcSupported: true,
    ondcLiveNetwork: true,
  },
  chennai: {
    label: 'CMRL Official / ONDC Open Mobility',
    url: 'https://chennaimetrorail.org',
    ncmcSupported: true,
    ondcLiveNetwork: true,
  },
  mumbai: {
    label: 'Mumbai Metro / ONDC Open Mobility',
    ncmcSupported: true,
    ondcLiveNetwork: true,
  },
};

export interface TicketingModuleDeps {
  readonly registry: CityAdapterRegistry;
  readonly config: Pick<AppConfig, 'ONDC_SUBSCRIBER_ID' | 'ONDC_GATEWAY_URL' | 'ONDC_BAP_URI'>;
}

export function registerTicketingModule(app: FastifyInstance, deps: TicketingModuleDeps): void {
  const subscriberConfigured = Boolean(deps.config.ONDC_SUBSCRIBER_ID && deps.config.ONDC_BAP_URI);

  app.get(
    '/v1/cities/:cityCode/ticketing/capabilities',
    {
      schema: {
        tags: ['ticketing'],
        summary:
          'Inspect official ONDC TRV11, authorized BSP, and NCMC ticketing readiness for a city',
      },
    },
    async (request, reply) => {
      const { cityCode } = CityParamSchema.parse(request.params);
      const adapter = deps.registry.getAdapter(cityCode);
      const config = adapter.getConfig();
      const operatorMeta = CITY_OPERATOR_APPS[cityCode];
      const ondcNetworkLive = operatorMeta?.ondcLiveNetwork ?? false;

      const channels: TicketingChannelDto[] = [
        {
          id: 'ondc-trv11-direct',
          label: 'ONDC Open Mobility (TRV11 Direct Buyer NP)',
          kind: 'ondc_trv11',
          status: subscriberConfigured
            ? ondcNetworkLive
              ? 'available'
              : 'planned'
            : 'credentials_required',
          protocolVersion: `ONDC:TRV11 v${ONDC_CORE_VERSION}`,
          summary: subscriberConfigured
            ? ondcNetworkLive
              ? 'Subscriber credentials configured; gateway /search -> /confirm flow ready for live ONDC metro sellers.'
              : 'Subscriber configured; awaiting metro seller onboarding on ONDC TRV11 for this city.'
            : 'Open Beckn/ONDC TRV11 metro standard. Direct in-app QR checkout requires registered BAP subscriber_id, Ed25519 signing keys, and Pramaan verification.',
          requirements: [
            'ONDC Buyer NP registration (ONDC:TRV11)',
            'Ed25519 request signing key & public registry lookup',
            'Pramaan / Workbench compliance verification',
          ],
          referenceUrl: 'https://github.com/ONDC-Official/mobility-specification',
        },
        {
          id: 'authorized-bsp-gateway',
          label: 'Authorized Aggregator / BSP Metro QR API',
          kind: 'authorized_bsp',
          status: 'credentials_required',
          summary:
            'Fastest production launch path via an already-certified ONDC Buyer NP / TSP partner API with commercial settlement and QR issuance.',
          requirements: [
            'Commercial API partner agreement (e.g., licensed ONDC BSP)',
            'Merchant settlement & refund webhook setup',
          ],
        },
        {
          id: 'official-ncmc-card',
          label: 'NCMC (One Nation One Card) RuPay Transit',
          kind: 'official_ncmc',
          status: operatorMeta?.ncmcSupported ? 'available' : 'unavailable',
          summary: operatorMeta?.ncmcSupported
            ? 'Accepted directly at AFC gates using any bank-issued RuPay NCMC card without third-party API credentials.'
            : 'NCMC gate acceptance varies by corridor; verify at station AFC reader.',
          requirements: ['Physical bank-issued NCMC contactless card'],
        },
        ...(operatorMeta?.url
          ? [
              {
                id: 'official-operator-portal',
                label: operatorMeta.label,
                kind: 'official_operator_app' as const,
                status: 'available' as const,
                summary:
                  'Official operator ticketing portal/app until direct MetroAI ONDC subscriber signing is enabled.',
                requirements: ['Direct handoff to official operator portal'],
                referenceUrl: operatorMeta.url,
              },
            ]
          : []),
      ];

      const payload: TicketingCapabilitiesDataDto = {
        cityCode,
        cityName: config.displayName,
        operatorId: config.operatorId,
        ondcDomain: 'ONDC:TRV11',
        ondcCoreVersion: ONDC_CORE_VERSION,
        subscriberConfigured,
        directIssuanceEnabled: false,
        channels,
        provenance: {
          confidence: 'verified',
          source: 'static_schedule',
          sourceId: `ticketing-capabilities:${cityCode}`,
          observedAt: new Date().toISOString(),
          notes:
            'Reflects official ONDC TRV11 protocol specifications and runtime environment configuration. No simulated tickets are issued.',
        },
      };

      reply.header('Cache-Control', 'public, max-age=300, stale-while-revalidate=600');
      return sendSuccess(reply, request, payload);
    },
  );

  app.post(
    '/v1/cities/:cityCode/ticketing/ondc/search-preview',
    {
      schema: {
        tags: ['ticketing'],
        summary:
          'Construct a standards-compliant ONDC TRV11 /search preview payload from verified GTFS stops',
      },
    },
    async (request, reply) => {
      const { cityCode } = CityParamSchema.parse(request.params);
      const body = OndcSearchPreviewRequestSchema.parse(request.body);

      if (body.originStationId === body.destinationStationId) {
        throw validationError('Origin and destination stations must be different for ticketing');
      }

      const adapter = deps.registry.getAdapter(cityCode);
      const stations = adapter.getStations();
      const origin = stations.find((station) => station.stationId === body.originStationId);
      const destination = stations.find(
        (station) => station.stationId === body.destinationStationId,
      );

      if (!origin || !destination) {
        throw notFoundError('Origin or destination station not found in city transit registry');
      }

      const nowIso = new Date().toISOString();
      const transactionId = body.transactionId ?? randomUUID();
      const messageId = randomUUID();
      const stdCityCode = CITY_STD_CODES[cityCode] ?? 'std:000';
      const bapId = deps.config.ONDC_SUBSCRIBER_ID ?? 'unconfigured.metroai.local';
      const bapUri = deps.config.ONDC_BAP_URI ?? 'https://api.metroai.example/ondc/trv11';
      const gatewayUrl = deps.config.ONDC_GATEWAY_URL ?? DEFAULT_ONDC_STAGING_GATEWAY;

      const originCode = (origin.stationId.split(':').pop() ?? origin.stationId)
        .slice(0, 40)
        .toUpperCase();
      const destCode = (destination.stationId.split(':').pop() ?? destination.stationId)
        .slice(0, 40)
        .toUpperCase();

      const payload: OndcSearchPreviewDataDto = {
        cityCode,
        providerStatus: subscriberConfigured ? 'ready' : 'credentials_required',
        canIssueTicket: false,
        notice: subscriberConfigured
          ? 'Valid ONDC:TRV11 /search request built from GTFS stops. Live ticket issuance activates once Ed25519 signing and /on_search callbacks are attached.'
          : 'Constructed valid ONDC:TRV11 /search payload from verified GTFS station coordinates. Configure ONDC_SUBSCRIBER_ID, ONDC_BAP_URI, and signing keys to dispatch to the ONDC gateway.',
        gatewayUrl,
        originStop: {
          stationId: origin.stationId,
          stationCode: originCode,
          name: origin.name,
          gps: origin.location,
        },
        destinationStop: {
          stationId: destination.stationId,
          stationCode: destCode,
          name: destination.name,
          gps: destination.location,
        },
        ondcPayload: {
          context: {
            domain: 'ONDC:TRV11',
            action: 'search',
            country: 'IND',
            city: stdCityCode,
            core_version: ONDC_CORE_VERSION,
            bap_id: bapId,
            bap_uri: bapUri,
            transaction_id: transactionId,
            message_id: messageId,
            timestamp: nowIso,
            ttl: 'PT30S',
          },
          message: {
            intent: {
              fulfillment: {
                vehicle: { category: 'METRO' },
                stops: [
                  {
                    type: 'START',
                    location: {
                      gps: `${origin.location.lat.toFixed(6)},${origin.location.lng.toFixed(6)}`,
                      descriptor: {
                        name: origin.name,
                        code: originCode,
                      },
                    },
                  },
                  {
                    type: 'END',
                    location: {
                      gps: `${destination.location.lat.toFixed(6)},${destination.location.lng.toFixed(6)}`,
                      descriptor: {
                        name: destination.name,
                        code: destCode,
                      },
                    },
                  },
                ],
              },
              payment: {
                collected_by: 'BAP',
              },
            },
          },
        },
        provenance: {
          confidence: 'verified',
          source: 'static_schedule',
          sourceId: `ondc-trv11-preview:${cityCode}`,
          observedAt: nowIso,
          notes: 'Station codes and coordinates sourced from MetroAI canonical city dataset.',
        },
      };

      return sendSuccess(reply, request, payload);
    },
  );
}
