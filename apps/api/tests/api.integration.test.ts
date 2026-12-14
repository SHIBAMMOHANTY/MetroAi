import { deflateRawSync } from 'node:zlib';
import {
  AirQualityResponseSchema,
  DataHealthResponseSchema,
  JourneyPlanResponseSchema,
  ListCitiesResponseSchema,
  NearbyStationsResponseSchema,
  OndcSearchPreviewResponseSchema,
  ReadinessResponseSchema,
  SearchStationsResponseSchema,
  StationScheduleResponseSchema,
  TicketingCapabilitiesResponseSchema,
} from '@metroai/contracts';
import { VersionedDatasetPublisher } from '@metroai/transit-data-ingestion';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import vercelHandler, { buildApp, restoreRewrittenUrl } from '../src/app.js';
import { loadConfig } from '../src/config/env.js';
import { GetAirQualityUseCase } from '../src/modules/air-quality/application/get-air-quality.use-case.js';
import { CityAdapterRegistry } from '../src/providers/city-adapter.js';
import { applyCityCatalogFeed } from '../src/providers/city-catalog-sync.js';
import {
  bootstrapPublicGtfsDatasets,
  ensureCityGtfsBootstrapped,
  hydrateCityFromBundledSnapshot,
  PUBLIC_GTFS_FEED_URLS,
  syncGtfsFeedUrlToRegistry,
} from '../src/providers/gtfs-bootstrap.js';
import { createIndianCityCatalogAdapters } from '../src/providers/indian-city-catalog.js';
import { createTestFixtureCityAdapter } from './fixtures/test-city-fixture.js';

describe('MetroAI API integration tests', () => {
  let defaultApp: FastifyInstance;
  let fixtureApp: FastifyInstance;

  beforeAll(async () => {
    const config = loadConfig({
      NODE_ENV: 'test',
      PORT: '3001',
    });
    defaultApp = await buildApp({ config });
    await defaultApp.ready();

    const fixtureRegistry = new CityAdapterRegistry();
    fixtureRegistry.register(createTestFixtureCityAdapter());
    fixtureApp = await buildApp({ config, registry: fixtureRegistry });
    await fixtureApp.ready();
  }, 15_000);

  afterAll(async () => {
    await Promise.all([defaultApp.close(), fixtureApp.close()]);
  });

  it('serves /healthz, /readyz, and OpenAPI specification', async () => {
    const health = await defaultApp.inject({ method: 'GET', url: '/healthz' });
    expect(health.statusCode).toBe(200);
    expect(health.headers['x-request-id']).toBeDefined();

    const ready = await defaultApp.inject({ method: 'GET', url: '/readyz' });
    expect(ready.statusCode).toBe(200);
    const parsedReady = ReadinessResponseSchema.parse(ready.json());
    expect(parsedReady.status).toBe('ready');

    const openapi = await defaultApp.inject({ method: 'GET', url: '/v1/openapi.json' });
    expect(openapi.statusCode).toBe(200);
    expect(openapi.json().openapi).toBe('3.1.0');
  });

  it('lists only operational metro cities by default and supports dynamic catalog ingestion', async () => {
    const res = await defaultApp.inject({ method: 'GET', url: '/v1/cities' });
    expect(res.statusCode).toBe(200);
    const parsed = ListCitiesResponseSchema.parse(res.json());
    expect(parsed.data.length).toBe(20);
    expect(parsed.data[0]?.cityCode).toBe('delhi-ncr');
    expect(parsed.data.some((c) => c.cityCode === 'bhubaneswar')).toBe(false);
    expect(parsed.data.some((c) => c.cityCode === 'reference-metro')).toBe(false);

    const withUpcoming = await defaultApp.inject({
      method: 'GET',
      url: '/v1/cities?includeUpcoming=true',
    });
    expect(withUpcoming.statusCode).toBe(200);
    const upcomingParsed = ListCitiesResponseSchema.parse(withUpcoming.json());
    const bbsr = upcomingParsed.data.find((c) => c.cityCode === 'bhubaneswar');
    expect(bbsr?.operationalStatus).toBe('under_construction');

    // Catalog-pending cities return empty stations honestly without inventing data.
    const emptyStations = await defaultApp.inject({
      method: 'GET',
      url: '/v1/cities/delhi-ncr/stations/nearby?lat=28.6139&lng=77.2090',
    });
    expect(emptyStations.statusCode).toBe(200);
    expect(emptyStations.json().data).toEqual([]);

    // Dynamic versioned feed automatically activates newly launched metro cities.
    const dynamicRegistry = new CityAdapterRegistry();
    applyCityCatalogFeed(dynamicRegistry, {
      schemaVersion: '1.0',
      publishedAt: '2026-12-14T10:00:00.000Z',
      cities: [
        {
          cityCode: 'surat',
          displayName: 'Surat',
          timezone: 'Asia/Kolkata',
          locales: ['en', 'gu', 'hi'],
          operatorId: 'gmrc-surat',
          datasetVersion: '2026.12.14-launch',
          operationalStatus: 'operational',
          center: { lat: 21.1702, lng: 72.8311 },
        },
      ],
    });
    const dynamicApp = await buildApp({
      config: loadConfig({ NODE_ENV: 'test', PORT: '3001' }),
      registry: dynamicRegistry,
    });
    await dynamicApp.ready();
    const dynamicRes = await dynamicApp.inject({ method: 'GET', url: '/v1/cities' });
    const dynamicParsed = ListCitiesResponseSchema.parse(dynamicRes.json());
    expect(dynamicParsed.data.map((c) => c.cityCode)).toEqual(['surat']);
    await dynamicApp.close();
  });

  it('returns nearby stations with provenance and rejects invalid coordinates', async () => {
    const res = await fixtureApp.inject({
      method: 'GET',
      url: '/v1/cities/test-metro/stations/nearby?lat=28.6328&lng=77.2197&radiusMeters=2000',
    });
    expect(res.statusCode).toBe(200);
    const parsed = NearbyStationsResponseSchema.parse(res.json());
    expect(parsed.data[0]?.station.stationId).toBe('st-central');
    expect(parsed.data[0]?.walkingMinutesEstimate.provenance.confidence).toBe('estimated');

    const invalid = await fixtureApp.inject({
      method: 'GET',
      url: '/v1/cities/test-metro/stations/nearby?lat=200&lng=77.2',
    });
    expect(invalid.statusCode).toBe(400);
    expect(invalid.json().error.code).toBe('VALIDATION_ERROR');
  });

  it('plans static fallback journeys with honest unavailable live fields and confirmation flag', async () => {
    const res = await fixtureApp.inject({
      method: 'POST',
      url: '/v1/cities/test-metro/journeys/plan',
      payload: {
        fromStationId: 'st-civic-park',
        toStationId: 'st-north-gate',
        requireStepFree: true,
      },
    });
    expect(res.statusCode).toBe(200);
    const parsed = JourneyPlanResponseSchema.parse(res.json());
    const option = parsed.data.options[0];
    expect(option).toBeDefined();
    expect(option?.fallbackMode).toBe('static_schedule_only');
    expect(option?.requiresPassengerConfirmation).toBe(true);
    expect(option?.interchangeCount).toBe(1);
    expect(option?.legs[0]?.platformAssignment.value).toBeNull();
    expect(option?.legs[0]?.platformAssignment.provenance.confidence).toBe('unavailable');
    expect(option?.legs[0]?.crowdSummary.isOfficialOperatorFeed).toBe(false);
  });

  it('computes 2D indoor route steps and honors step-free preference', async () => {
    const res = await fixtureApp.inject({
      method: 'GET',
      url: '/v1/cities/test-metro/stations/st-central/indoor-route?fromNodeId=gate-main&toNodeId=plat-blue&requireStepFree=true',
    });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.data.available).toBe(true);
    expect(body.data.fallbackView).toBe('2d_step_list');
    expect(body.data.steps.every((s: { stepFree: boolean }) => s.stepFree)).toBe(true);
  });

  it('returns 404 for unknown city without leaking internals', async () => {
    const res = await defaultApp.inject({
      method: 'GET',
      url: '/v1/cities/unknown-city/stations/nearby?lat=0&lng=0',
    });
    expect(res.statusCode).toBe(404);
    expect(res.json().error.code).toBe('NOT_FOUND');
  });

  it('serves classified air quality with provenance and falls back to unavailable on upstream error', async () => {
    const aqiRegistry = new CityAdapterRegistry();
    aqiRegistry.register(createTestFixtureCityAdapter());

    const okApp = await buildApp({
      config: loadConfig({ NODE_ENV: 'test', PORT: '3001' }),
      registry: aqiRegistry,
      airQualityFetchImpl: async () =>
        new Response(
          JSON.stringify({
            current: { us_aqi: 142, pm2_5: 54.2, pm10: 98.4 },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
    });
    await okApp.ready();
    const okRes = await okApp.inject({ method: 'GET', url: '/v1/cities/test-metro/air-quality' });
    expect(okRes.statusCode).toBe(200);
    const okParsed = AirQualityResponseSchema.parse(okRes.json());
    expect(okParsed.data.aqi).toBe(142);
    expect(okParsed.data.band).toBe('sensitive');
    expect(okParsed.data.label).toBe('Sensitive');
    expect(okParsed.data.provenance.confidence).toBe('estimated');
    await okApp.close();

    const failApp = await buildApp({
      config: loadConfig({ NODE_ENV: 'test', PORT: '3001' }),
      registry: aqiRegistry,
      airQualityFetchImpl: async () => new Response('upstream error', { status: 503 }),
    });
    await failApp.ready();
    const failRes = await failApp.inject({
      method: 'GET',
      url: '/v1/cities/test-metro/air-quality',
    });
    expect(failRes.statusCode).toBe(200);
    const failParsed = AirQualityResponseSchema.parse(failRes.json());
    expect(failParsed.data.aqi).toBeNull();
    expect(failParsed.data.band).toBe('unavailable');
    expect(failParsed.data.provenance.confidence).toBe('unavailable');
    await failApp.close();
  });

  it('reports honest per-city data health, permissions, and known gaps via /v1/data-health', async () => {
    const res = await defaultApp.inject({
      method: 'GET',
      url: '/v1/data-health?cityCode=kochi',
    });
    expect(res.statusCode).toBe(200);
    const parsed = DataHealthResponseSchema.parse(res.json());
    expect(parsed.data).toHaveLength(1);
    expect(parsed.data[0]?.cityCode).toBe('kochi');
    expect(parsed.data[0]?.feedHealth).toBe('disabled');
    expect(parsed.data[0]?.permissionStatus).toBe('attribution_required');
    expect(parsed.data[0]?.liveFeedConnected).toBe(false);
    expect(parsed.data[0]?.knownGaps.length).toBeGreaterThanOrEqual(3);
  });

  it('searches stations by name and supports end-to-end GTFS ZIP ingestion into route planning', async () => {
    const searchRes = await fixtureApp.inject({
      method: 'GET',
      url: '/v1/cities/test-metro/stations?q=North',
    });
    expect(searchRes.statusCode).toBe(200);
    const searchParsed = SearchStationsResponseSchema.parse(searchRes.json());
    expect(searchParsed.data.map((s) => s.stationId)).toEqual(['st-north-gate']);

    // Build minimal compressed GTFS ZIP in memory and ingest into a live registry.
    const entries: Array<{ name: string; content: string }> = [
      {
        name: 'stops.txt',
        content:
          'stop_id,stop_name,stop_lat,stop_lon,wheelchair_boarding\nALVA,Aluva,10.1098,76.3496,1\nPLNV,Pulinchodu,10.0951,76.3467,1\nMG_RD,MG Road,9.9835,76.2825,1',
      },
      {
        name: 'routes.txt',
        content:
          'route_id,route_short_name,route_long_name,route_color\nBLUE,Line 1,Kochi Line 1,00A3E0',
      },
      { name: 'trips.txt', content: 'route_id,trip_id\nBLUE,T1' },
      {
        name: 'stop_times.txt',
        content:
          'trip_id,arrival_time,departure_time,stop_id,stop_sequence\nT1,08:00:00,08:00:00,ALVA,1\nT1,08:05:00,08:06:00,PLNV,2\nT1,08:22:00,08:22:00,MG_RD,3',
      },
    ];
    const localChunks: Buffer[] = [];
    const centralChunks: Buffer[] = [];
    let offset = 0;
    for (const entry of entries) {
      const raw = Buffer.from(entry.content, 'utf8');
      const compressed = deflateRawSync(raw);
      const nameBuf = Buffer.from(entry.name, 'utf8');
      const localHeader = Buffer.alloc(30 + nameBuf.length);
      localHeader.writeUInt32LE(0x04034b50, 0);
      localHeader.writeUInt16LE(20, 4);
      localHeader.writeUInt16LE(8, 8);
      localHeader.writeUInt32LE(compressed.length, 18);
      localHeader.writeUInt32LE(raw.length, 22);
      localHeader.writeUInt16LE(nameBuf.length, 26);
      nameBuf.copy(localHeader, 30);
      localChunks.push(localHeader, compressed);

      const cdHeader = Buffer.alloc(46 + nameBuf.length);
      cdHeader.writeUInt32LE(0x02014b50, 0);
      cdHeader.writeUInt16LE(20, 4);
      cdHeader.writeUInt16LE(20, 6);
      cdHeader.writeUInt16LE(8, 10);
      cdHeader.writeUInt32LE(compressed.length, 20);
      cdHeader.writeUInt32LE(raw.length, 24);
      cdHeader.writeUInt16LE(nameBuf.length, 28);
      cdHeader.writeUInt32LE(offset, 42);
      nameBuf.copy(cdHeader, 46);
      centralChunks.push(cdHeader);
      offset += localHeader.length + compressed.length;
    }
    const centralBuf = Buffer.concat(centralChunks);
    const eocd = Buffer.alloc(22);
    eocd.writeUInt32LE(0x06054b50, 0);
    eocd.writeUInt16LE(entries.length, 8);
    eocd.writeUInt16LE(entries.length, 10);
    eocd.writeUInt32LE(centralBuf.length, 12);
    eocd.writeUInt32LE(offset, 16);
    const zipBytes = Buffer.concat([...localChunks, centralBuf, eocd]);

    const registry = new CityAdapterRegistry();
    const publisher = new VersionedDatasetPublisher();
    const ok = await syncGtfsFeedUrlToRegistry({
      url: 'https://kochimetro.org/open-data/gtfs.zip',
      registry,
      publisher,
      target: {
        source: {
          sourceId: 'kmrl-gtfs-static',
          cityCode: 'kochi',
          owner: 'KMRL',
          url: 'https://kochimetro.org/open-data/',
          format: 'gtfs_static',
          license: 'KMRL Open Data License',
          permissionStatus: 'attribution_required',
          refreshIntervalMs: 86_400_000,
          coverage: 'Kochi Metro',
        },
        cityMeta: {
          cityCode: 'kochi',
          displayName: 'Kochi',
          timezone: 'Asia/Kolkata',
          locales: ['en', 'ml'],
          operatorId: 'kmrl',
          center: { lat: 9.9312, lng: 76.2673 },
        },
        datasetVersion: '2026.12.14-kmrl',
      },
      fetchImpl: async () => new Response(zipBytes, { status: 200 }),
    });
    expect(ok).toBe(true);

    const kochiApp = await buildApp({
      config: loadConfig({ NODE_ENV: 'test', PORT: '3001' }),
      registry,
    });
    await kochiApp.ready();

    const kochiStations = await kochiApp.inject({
      method: 'GET',
      url: '/v1/cities/kochi/stations?q=Aluva',
    });
    expect(kochiStations.statusCode).toBe(200);
    expect(SearchStationsResponseSchema.parse(kochiStations.json()).data[0]?.stationId).toBe(
      'kochi:alva',
    );

    const kochiPlan = await kochiApp.inject({
      method: 'POST',
      url: '/v1/cities/kochi/journeys/plan',
      payload: {
        fromStationId: 'kochi:alva',
        toStationId: 'kochi:mg-rd',
        requireStepFree: true,
      },
    });
    expect(kochiPlan.statusCode).toBe(200);
    const planParsed = JourneyPlanResponseSchema.parse(kochiPlan.json());
    expect(planParsed.data.options[0]?.totalEstimatedMinutes).toBe(21);
    expect(planParsed.data.options[0]?.fallbackMode).toBe('static_schedule_only');
    expect(planParsed.data.options[0]?.legs[0]?.stops?.length).toBeGreaterThanOrEqual(2);
    expect(planParsed.data.options[0]?.legs[0]?.coachGuidance?.coaches).toHaveLength(6);
    expect(planParsed.data.options[0]?.legs[0]?.coachGuidance?.provenance.confidence).toBe(
      'estimated',
    );

    // Verify bootstrapPublicGtfsDatasets populates configured feeds while tolerating failed URLs.
    const seededRegistry = new CityAdapterRegistry();
    for (const adapter of createIndianCityCatalogAdapters()) {
      seededRegistry.register(adapter);
    }
    const seededPublisher = new VersionedDatasetPublisher();
    const kochiUrl = PUBLIC_GTFS_FEED_URLS.kochi;
    await bootstrapPublicGtfsDatasets(seededRegistry, seededPublisher, undefined, async (input) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url === kochiUrl) {
        return new Response(zipBytes, { status: 200 });
      }
      return new Response('unavailable', { status: 404 });
    });
    expect(seededRegistry.getAdapter('kochi').getStations().length).toBeGreaterThanOrEqual(2);
    expect(seededRegistry.getAdapter('delhi-ncr').getStations()).toEqual([]);

    const kochiCaps = await kochiApp.inject({
      method: 'GET',
      url: '/v1/cities/kochi/ticketing/capabilities',
    });
    expect(kochiCaps.statusCode).toBe(200);
    expect(kochiCaps.headers['cache-control']).toContain('max-age=300');
    const capsParsed = TicketingCapabilitiesResponseSchema.parse(kochiCaps.json());
    expect(capsParsed.data.ondcDomain).toBe('ONDC:TRV11');
    expect(capsParsed.data.directIssuanceEnabled).toBe(false);
    expect(capsParsed.data.channels.some((c) => c.kind === 'ondc_trv11')).toBe(true);
    expect(capsParsed.data.channels.some((c) => c.kind === 'official_ncmc')).toBe(true);

    const kochiPreview = await kochiApp.inject({
      method: 'POST',
      url: '/v1/cities/kochi/ticketing/ondc/search-preview',
      payload: {
        originStationId: 'kochi:alva',
        destinationStationId: 'kochi:mg-rd',
        passengerCount: 1,
      },
    });
    expect(kochiPreview.statusCode).toBe(200);
    const previewParsed = OndcSearchPreviewResponseSchema.parse(kochiPreview.json());
    expect(previewParsed.data.canIssueTicket).toBe(false);
    expect(previewParsed.data.providerStatus).toBe('credentials_required');
    expect(previewParsed.data.ondcPayload.context.city).toBe('std:0484');
    expect(previewParsed.data.ondcPayload.message.intent.fulfillment.stops).toHaveLength(2);

    const sameStopPreview = await kochiApp.inject({
      method: 'POST',
      url: '/v1/cities/kochi/ticketing/ondc/search-preview',
      payload: {
        originStationId: 'kochi:alva',
        destinationStationId: 'kochi:alva',
      },
    });
    expect(sameStopPreview.statusCode).toBe(400);

    const kochiSchedule = await kochiApp.inject({
      method: 'GET',
      url: '/v1/cities/kochi/stations/kochi:alva/schedule',
    });
    expect(kochiSchedule.statusCode).toBe(200);
    const scheduleParsed = StationScheduleResponseSchema.parse(kochiSchedule.json());
    expect(scheduleParsed.data.stationId).toBe('kochi:alva');
    expect(scheduleParsed.data.platforms.length).toBeGreaterThan(0);
    expect(scheduleParsed.data.provenance.confidence).toBe('estimated');

    await kochiApp.close();
  });

  it('coalesces concurrent AQI requests and serves bounded memory cache without Redis', async () => {
    let fetchCalls = 0;
    const registry = new CityAdapterRegistry();
    registry.register(createTestFixtureCityAdapter());

    const useCase = new GetAirQualityUseCase(registry, null, async () => {
      fetchCalls += 1;
      await new Promise((resolve) => setTimeout(resolve, 15));
      return new Response(
        JSON.stringify({
          current: {
            us_aqi: 92,
            pm2_5: 31.4,
            pm10: 54.2,
          },
        }),
        { status: 200 },
      );
    });

    const [first, second] = await Promise.all([
      useCase.execute({ cityCode: 'test-metro', lat: 28.6328, lng: 77.2197 }),
      useCase.execute({ cityCode: 'test-metro', lat: 28.6329, lng: 77.2196 }),
    ]);

    expect(fetchCalls).toBe(1);
    expect(first.aqi).toBe(92);
    expect(second.aqi).toBe(92);

    const cached = await useCase.execute({ cityCode: 'test-metro', lat: 28.6328, lng: 77.2197 });
    expect(fetchCalls).toBe(1);
    expect(cached.aqi).toBe(92);
  });

  it('allows Vercel production config without DATABASE_URL and coalesces on-demand city GTFS hydration', async () => {
    const vercelConfig = loadConfig({ NODE_ENV: 'production', VERCEL: '1' });
    expect(vercelConfig.NODE_ENV).toBe('production');
    expect(vercelConfig.DATABASE_URL).toBeUndefined();

    expect(() => loadConfig({ NODE_ENV: 'production' })).toThrow(
      /DATABASE_URL is required in production/,
    );

    const registry = new CityAdapterRegistry();
    for (const adapter of createIndianCityCatalogAdapters()) {
      registry.register(adapter);
    }
    const publisher = new VersionedDatasetPublisher();

    // Build minimal GTFS ZIP for Kochi and mock a slow fetch to verify single-flight coalescing.
    const entries: Array<{ name: string; content: string }> = [
      {
        name: 'stops.txt',
        content:
          'stop_id,stop_name,stop_lat,stop_lon,wheelchair_boarding\nALVA,Aluva,10.1098,76.3496,1\nMG_RD,MG Road,9.9835,76.2825,1',
      },
      {
        name: 'routes.txt',
        content:
          'route_id,route_short_name,route_long_name,route_color\nBLUE,Line 1,Kochi Line 1,00A3E0',
      },
      { name: 'trips.txt', content: 'route_id,trip_id\nBLUE,T1' },
      {
        name: 'stop_times.txt',
        content:
          'trip_id,arrival_time,departure_time,stop_id,stop_sequence\nT1,08:00:00,08:00:00,ALVA,1\nT1,08:22:00,08:22:00,MG_RD,2',
      },
    ];
    const localChunks: Buffer[] = [];
    const centralChunks: Buffer[] = [];
    let offset = 0;
    for (const entry of entries) {
      const raw = Buffer.from(entry.content, 'utf8');
      const compressed = deflateRawSync(raw);
      const nameBuf = Buffer.from(entry.name, 'utf8');
      const localHeader = Buffer.alloc(30 + nameBuf.length);
      localHeader.writeUInt32LE(0x04034b50, 0);
      localHeader.writeUInt16LE(20, 4);
      localHeader.writeUInt16LE(8, 8);
      localHeader.writeUInt32LE(compressed.length, 18);
      localHeader.writeUInt32LE(raw.length, 22);
      localHeader.writeUInt16LE(nameBuf.length, 26);
      nameBuf.copy(localHeader, 30);
      localChunks.push(localHeader, compressed);

      const cdHeader = Buffer.alloc(46 + nameBuf.length);
      cdHeader.writeUInt32LE(0x02014b50, 0);
      cdHeader.writeUInt16LE(20, 4);
      cdHeader.writeUInt16LE(20, 6);
      cdHeader.writeUInt16LE(8, 10);
      cdHeader.writeUInt32LE(compressed.length, 20);
      cdHeader.writeUInt32LE(raw.length, 24);
      cdHeader.writeUInt16LE(nameBuf.length, 28);
      cdHeader.writeUInt32LE(offset, 42);
      nameBuf.copy(cdHeader, 46);
      centralChunks.push(cdHeader);
      offset += localHeader.length + compressed.length;
    }
    const centralBuf = Buffer.concat(centralChunks);
    const eocd = Buffer.alloc(22);
    eocd.writeUInt32LE(0x06054b50, 0);
    eocd.writeUInt16LE(entries.length, 8);
    eocd.writeUInt16LE(entries.length, 10);
    eocd.writeUInt32LE(centralBuf.length, 12);
    eocd.writeUInt32LE(offset, 16);
    const zipBytes = Buffer.concat([...localChunks, centralBuf, eocd]);

    let gtfsFetchCount = 0;
    const mockFetch: typeof fetch = async () => {
      gtfsFetchCount += 1;
      await new Promise((resolve) => setTimeout(resolve, 20));
      return new Response(new Uint8Array(zipBytes), { status: 200 });
    };

    const [ok1, ok2] = await Promise.all([
      ensureCityGtfsBootstrapped({ cityCode: 'kochi', registry, publisher, fetchImpl: mockFetch }),
      ensureCityGtfsBootstrapped({ cityCode: 'kochi', registry, publisher, fetchImpl: mockFetch }),
    ]);

    expect(ok1).toBe(true);
    expect(ok2).toBe(true);
    expect(gtfsFetchCount).toBe(1);
    expect(registry.getAdapter('kochi').getStations().length).toBe(2);

    // Subsequent call returns immediately without re-downloading.
    const ok3 = await ensureCityGtfsBootstrapped({
      cityCode: 'kochi',
      registry,
      publisher,
      fetchImpl: mockFetch,
    });
    expect(ok3).toBe(true);
    expect(gtfsFetchCount).toBe(1);
  });

  it('allows Vercel production config without DATABASE_URL and coalesces on-demand city GTFS hydration', async () => {
    const vercelConfig = loadConfig({ NODE_ENV: 'production', VERCEL: '1' });
    expect(vercelConfig.NODE_ENV).toBe('production');
    expect(vercelConfig.DATABASE_URL).toBeUndefined();

    expect(() => loadConfig({ NODE_ENV: 'production' })).toThrow(
      /DATABASE_URL is required in production/,
    );

    const registry = new CityAdapterRegistry();
    for (const adapter of createIndianCityCatalogAdapters()) {
      registry.register(adapter);
    }
    const publisher = new VersionedDatasetPublisher();

    // Build minimal GTFS ZIP for Kochi and mock a slow fetch to verify single-flight coalescing.
    const entries: Array<{ name: string; content: string }> = [
      {
        name: 'stops.txt',
        content:
          'stop_id,stop_name,stop_lat,stop_lon,wheelchair_boarding\nALVA,Aluva,10.1098,76.3496,1\nMG_RD,MG Road,9.9835,76.2825,1',
      },
      {
        name: 'routes.txt',
        content:
          'route_id,route_short_name,route_long_name,route_color\nBLUE,Line 1,Kochi Line 1,00A3E0',
      },
      { name: 'trips.txt', content: 'route_id,trip_id\nBLUE,T1' },
      {
        name: 'stop_times.txt',
        content:
          'trip_id,arrival_time,departure_time,stop_id,stop_sequence\nT1,08:00:00,08:00:00,ALVA,1\nT1,08:22:00,08:22:00,MG_RD,2',
      },
    ];
    const localChunks: Buffer[] = [];
    const centralChunks: Buffer[] = [];
    let offset = 0;
    for (const entry of entries) {
      const raw = Buffer.from(entry.content, 'utf8');
      const compressed = deflateRawSync(raw);
      const nameBuf = Buffer.from(entry.name, 'utf8');
      const localHeader = Buffer.alloc(30 + nameBuf.length);
      localHeader.writeUInt32LE(0x04034b50, 0);
      localHeader.writeUInt16LE(20, 4);
      localHeader.writeUInt16LE(8, 8);
      localHeader.writeUInt32LE(compressed.length, 18);
      localHeader.writeUInt32LE(raw.length, 22);
      localHeader.writeUInt16LE(nameBuf.length, 26);
      nameBuf.copy(localHeader, 30);
      localChunks.push(localHeader, compressed);

      const cdHeader = Buffer.alloc(46 + nameBuf.length);
      cdHeader.writeUInt32LE(0x02014b50, 0);
      cdHeader.writeUInt16LE(20, 4);
      cdHeader.writeUInt16LE(20, 6);
      cdHeader.writeUInt16LE(8, 10);
      cdHeader.writeUInt32LE(compressed.length, 20);
      cdHeader.writeUInt32LE(raw.length, 24);
      cdHeader.writeUInt16LE(nameBuf.length, 28);
      cdHeader.writeUInt32LE(offset, 42);
      nameBuf.copy(cdHeader, 46);
      centralChunks.push(cdHeader);
      offset += localHeader.length + compressed.length;
    }
    const centralBuf = Buffer.concat(centralChunks);
    const eocd = Buffer.alloc(22);
    eocd.writeUInt32LE(0x06054b50, 0);
    eocd.writeUInt16LE(entries.length, 8);
    eocd.writeUInt16LE(entries.length, 10);
    eocd.writeUInt32LE(centralBuf.length, 12);
    eocd.writeUInt32LE(offset, 16);
    const zipBytes = Buffer.concat([...localChunks, centralBuf, eocd]);

    let gtfsFetchCount = 0;
    const mockFetch: typeof fetch = async () => {
      gtfsFetchCount += 1;
      await new Promise((resolve) => setTimeout(resolve, 20));
      return new Response(new Uint8Array(zipBytes), { status: 200 });
    };

    const [ok1, ok2] = await Promise.all([
      ensureCityGtfsBootstrapped({ cityCode: 'kochi', registry, publisher, fetchImpl: mockFetch }),
      ensureCityGtfsBootstrapped({ cityCode: 'kochi', registry, publisher, fetchImpl: mockFetch }),
    ]);

    expect(ok1).toBe(true);
    expect(ok2).toBe(true);
    expect(gtfsFetchCount).toBe(1);
    expect(registry.getAdapter('kochi').getStations().length).toBe(2);

    // Subsequent call returns immediately without re-downloading.
    const ok3 = await ensureCityGtfsBootstrapped({
      cityCode: 'kochi',
      registry,
      publisher,
      fetchImpl: mockFetch,
    });
    expect(ok3).toBe(true);
    expect(gtfsFetchCount).toBe(1);
  });

  it('exports default Vercel handler, handles root 200 OK, and sets Edge CDN s-maxage headers', async () => {
    expect(typeof vercelHandler).toBe('function');
    expect(restoreRewrittenUrl('/api?__path=/')).toBe('/');
    expect(restoreRewrittenUrl('/api?__path=/v1/cities/delhi-ncr/stations&limit=10')).toBe(
      '/v1/cities/delhi-ncr/stations?limit=10',
    );

    const rootRes = await defaultApp.inject({ method: 'GET', url: '/' });
    expect(rootRes.statusCode).toBe(200);

    const citiesRes = await defaultApp.inject({ method: 'GET', url: '/v1/cities' });
    expect(citiesRes.statusCode).toBe(200);
    expect(citiesRes.headers['cache-control']).toContain('s-maxage=3600');

    const stationsRes = await defaultApp.inject({
      method: 'GET',
      url: '/v1/cities/delhi-ncr/stations?limit=5',
    });
    expect(stationsRes.statusCode).toBe(200);
    expect(stationsRes.headers['cache-control']).toContain('s-maxage=3600');

    const nearbyRes = await defaultApp.inject({
      method: 'GET',
      url: '/v1/cities/delhi-ncr/stations/nearby?lat=28.6139&lng=77.209',
    });
    expect(nearbyRes.statusCode).toBe(200);
    expect(nearbyRes.headers['cache-control']).toContain('s-maxage=300');
  });

  it('hydrates bundled GTFS snapshot cleanly and serves Edge-cached GET /journeys/plan', async () => {
    const snapRegistry = new CityAdapterRegistry();
    for (const ad of createIndianCityCatalogAdapters()) {
      snapRegistry.register(ad);
    }
    const hydrated = hydrateCityFromBundledSnapshot('delhi-ncr', snapRegistry);
    expect(hydrated).toBe(true);
    expect(snapRegistry.getAdapter('delhi-ncr').getStations().length).toBeGreaterThan(200);

    const snapApp = await buildApp({
      config: loadConfig({ NODE_ENV: 'test', PORT: '3001' }),
      registry: snapRegistry,
    });
    await snapApp.ready();

    const planGetRes = await snapApp.inject({
      method: 'GET',
      url: '/v1/cities/delhi-ncr/journeys/plan?fromStationId=delhi-ncr:dashrath-puri&toStationId=delhi-ncr:khan-market&requireStepFree=false',
    });
    expect(planGetRes.statusCode).toBe(200);
    expect(planGetRes.headers['cache-control']).toContain('s-maxage=3600');
    const parsed = JourneyPlanResponseSchema.parse(planGetRes.json());
    expect(parsed.data.options.length).toBeGreaterThan(0);

    await snapApp.close();
  });
});
