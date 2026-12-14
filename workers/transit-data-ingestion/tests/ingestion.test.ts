import { deflateRawSync } from 'node:zlib';
import type { DataSourceMetadata } from '@metroai/domain';
import { describe, expect, it } from 'vitest';
import {
  ingestGtfsStaticToStaging,
  ingestGtfsZipBufferToStaging,
  parseGtfsTimeSeconds,
  VersionedDatasetPublisher,
} from '../src/index.js';

const KOCHI_SOURCE_FIXTURE: DataSourceMetadata = {
  sourceId: 'kmrl-gtfs-static',
  cityCode: 'kochi',
  owner: 'Kochi Metro Rail Limited (KMRL)',
  url: 'https://kochimetro.org/open-data/',
  format: 'gtfs_static',
  license: 'KMRL Open Data License (attribution required)',
  permissionStatus: 'attribution_required',
  refreshIntervalMs: 86_400_000,
  coverage: 'Kochi Metro static schedules and stations',
};

const VALID_STOPS = [
  'stop_id,stop_name,stop_lat,stop_lon,wheelchair_boarding',
  'ALVA,Aluva,10.1098,76.3496,1',
  'PLNV,Pulinchodu,10.0951,76.3467,1',
  'MG_RD,MG Road,9.9835,76.2825,1',
].join('\n');

const VALID_ROUTES = [
  'route_id,route_short_name,route_long_name,route_color',
  'BLUE,Line 1,Aluva - Tripunithura,00A3E0',
].join('\n');

const VALID_TRIPS = ['route_id,trip_id', 'BLUE,T1'].join('\n');

const VALID_STOP_TIMES = [
  'trip_id,arrival_time,departure_time,stop_id,stop_sequence',
  'T1,23:55:00,23:55:00,ALVA,1',
  'T1,24:01:00,24:02:00,PLNV,2',
  'T1,24:20:00,24:20:00,MG_RD,3',
].join('\n');

describe('GTFS Static staging ingestion and rollback', () => {
  it('normalizes GTFS static data including post-midnight service and detects idempotent publishes', () => {
    expect(parseGtfsTimeSeconds('24:01:00')).toBe(86_460);

    const publisher = new VersionedDatasetPublisher();
    const stagedV1 = ingestGtfsStaticToStaging({
      files: {
        stopsTxt: VALID_STOPS,
        routesTxt: VALID_ROUTES,
        tripsTxt: VALID_TRIPS,
        stopTimesTxt: VALID_STOP_TIMES,
      },
      source: KOCHI_SOURCE_FIXTURE,
      cityMeta: {
        cityCode: 'kochi',
        displayName: 'Kochi',
        timezone: 'Asia/Kolkata',
        locales: ['en', 'ml'],
        operatorId: 'kmrl',
        center: { lat: 9.9312, lng: 76.2673 },
      },
      datasetVersion: '2026.12.14-v1',
    });

    expect(stagedV1.versionRecord.validationStatus).toBe('passed');
    expect(stagedV1.stations).toHaveLength(3);
    expect(stagedV1.segments).toHaveLength(2);
    expect(stagedV1.segments[0]?.estimatedMinutes).toBe(6);
    expect(stagedV1.providerMappings[0]?.providerStationId).toBe('ALVA');
    expect(stagedV1.providerMappings[0]?.internalStationId).toBe('kochi:alva');

    publisher.stage(stagedV1);
    const activeV1 = publisher.publish('kochi', '2026.12.14-v1', '2026-12-14T10:00:00.000Z');
    expect(activeV1.active.versionRecord.version).toBe('2026.12.14-v1');

    // Stage and publish v2 with updated stop name, then verify rollback restores v1.
    const stagedV2 = ingestGtfsStaticToStaging({
      files: {
        stopsTxt: VALID_STOPS.replace('MG Road', 'Mahatma Gandhi Road'),
        routesTxt: VALID_ROUTES,
        tripsTxt: VALID_TRIPS,
        stopTimesTxt: VALID_STOP_TIMES,
      },
      source: KOCHI_SOURCE_FIXTURE,
      cityMeta: {
        cityCode: 'kochi',
        displayName: 'Kochi',
        timezone: 'Asia/Kolkata',
        locales: ['en', 'ml'],
        operatorId: 'kmrl',
        center: { lat: 9.9312, lng: 76.2673 },
      },
      datasetVersion: '2026.12.14-v2',
      previousStations: stagedV1.stations,
    });
    expect(stagedV2.versionRecord.diff.changed).toBe(1);
    expect(stagedV2.versionRecord.diff.unchanged).toBe(2);

    publisher.stage(stagedV2);
    publisher.publish('kochi', '2026.12.14-v2', '2026-12-14T11:00:00.000Z');
    expect(publisher.getActive('kochi')?.active.versionRecord.version).toBe('2026.12.14-v2');

    const rolledBack = publisher.rollback('kochi');
    expect(rolledBack.active.versionRecord.version).toBe('2026.12.14-v1');
  });

  it('rejects broken coordinates, duplicate IDs, and broken referential integrity in staging', () => {
    const publisher = new VersionedDatasetPublisher();
    const broken = ingestGtfsStaticToStaging({
      files: {
        stopsTxt:
          'stop_id,stop_name,stop_lat,stop_lon\nS1,Bad Stop,190.0,76.3\nS2,Dup,10.0,76.3\nS2,Dup2,10.1,76.3',
        routesTxt: VALID_ROUTES,
        tripsTxt: VALID_TRIPS,
        stopTimesTxt:
          'trip_id,arrival_time,departure_time,stop_id,stop_sequence\nT1,08:00:00,08:00:00,MISSING,1',
      },
      source: KOCHI_SOURCE_FIXTURE,
      cityMeta: {
        cityCode: 'kochi',
        displayName: 'Kochi',
        timezone: 'Asia/Kolkata',
        locales: ['en', 'ml'],
        operatorId: 'kmrl',
        center: { lat: 9.9312, lng: 76.2673 },
      },
      datasetVersion: '2026.12.14-bad',
    });

    expect(broken.versionRecord.validationStatus).toBe('failed');
    expect(broken.versionRecord.validationErrors.length).toBeGreaterThanOrEqual(3);

    publisher.stage(broken);
    expect(() => publisher.publish('kochi', '2026.12.14-bad')).toThrow(/Refusing to publish/);
  });

  it('extracts and stages a compressed PKZIP GTFS feed buffer', () => {
    const entries: Array<{ name: string; content: string }> = [
      { name: 'gtfs/stops.txt', content: VALID_STOPS },
      { name: 'gtfs/routes.txt', content: VALID_ROUTES },
      { name: 'gtfs/trips.txt', content: VALID_TRIPS },
      { name: 'gtfs/stop_times.txt', content: VALID_STOP_TIMES },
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

    const zipBuf = Buffer.concat([...localChunks, centralBuf, eocd]);
    const staged = ingestGtfsZipBufferToStaging(zipBuf, {
      source: KOCHI_SOURCE_FIXTURE,
      cityMeta: {
        cityCode: 'kochi',
        displayName: 'Kochi',
        timezone: 'Asia/Kolkata',
        locales: ['en', 'ml'],
        operatorId: 'kmrl',
        center: { lat: 9.9312, lng: 76.2673 },
      },
      datasetVersion: '2026.12.14-zip',
    });

    expect(staged.versionRecord.validationStatus).toBe('passed');
    expect(staged.stations).toHaveLength(3);
    expect(staged.segments).toHaveLength(2);
  });

  it('skips entrances and collapses child platforms into canonical parent stations', () => {
    const stopsWithPlatforms = [
      'stop_id,stop_name,stop_lat,stop_lon,location_type,parent_station',
      'ALVA,Aluva Station,10.1095,76.3495,1,',
      'ALVA_PF1,Aluva Platform 1,10.1096,76.3496,0,ALVA',
      'ALVA_GATE1,Aluva Gate 1,10.1098,76.3499,2,ALVA',
      'MG_RD,MG Road Station,9.9835,76.2820,1,',
      'MG_RD_PF1,MG Road Platform 1,9.9836,76.2821,0,MG_RD',
    ].join('\n');

    const stopTimesOnPlatforms = [
      'trip_id,arrival_time,departure_time,stop_id,stop_sequence',
      'T1,08:00:00,08:00:00,ALVA_PF1,1',
      'T1,08:15:00,08:15:00,MG_RD_PF1,2',
    ].join('\n');

    const staged = ingestGtfsStaticToStaging({
      files: {
        stopsTxt: stopsWithPlatforms,
        routesTxt: VALID_ROUTES,
        tripsTxt: VALID_TRIPS,
        stopTimesTxt: stopTimesOnPlatforms,
      },
      source: KOCHI_SOURCE_FIXTURE,
      cityMeta: {
        cityCode: 'kochi',
        displayName: 'Kochi',
        timezone: 'Asia/Kolkata',
        locales: ['en', 'ml'],
        operatorId: 'kmrl',
        center: { lat: 9.9312, lng: 76.2673 },
      },
      datasetVersion: '2026.12.14-platforms',
    });

    expect(staged.versionRecord.validationStatus).toBe('passed');
    expect(staged.stations.map((s) => s.stationId)).toEqual(['kochi:alva', 'kochi:mg-rd']);
    expect(staged.stations[0]?.gates?.[0]?.label).toBe('Aluva Gate 1');
    expect(staged.operatingWindows['kochi:blue']?.firstTrainTime).toBe('08:00 AM');
    expect(staged.segments).toHaveLength(1);
    expect(staged.segments[0]?.fromStationId).toBe('kochi:alva');
    expect(staged.segments[0]?.toStationId).toBe('kochi:mg-rd');
  });
});
