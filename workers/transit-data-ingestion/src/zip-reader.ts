import { inflateRawSync } from 'node:zlib';

const MAX_ZIP_ENTRY_BYTES = 25 * 1024 * 1024;
const MAX_TOTAL_UNCOMPRESSED_BYTES = 50 * 1024 * 1024;

/**
 * Extracts UTF-8 text files from a standard PKZIP buffer using Node built-in zlib.
 * Supports compression methods 0 (Stored) and 8 (Deflate) with strict size bounds.
 */
export function extractZipTextFiles(zipBuffer: Buffer): Map<string, string> {
  const files = new Map<string, string>();
  if (zipBuffer.length < 22) {
    throw new Error('Invalid ZIP buffer: too small.');
  }

  // Locate End of Central Directory (0x06054b50) scanning backwards from tail.
  let eocdOffset = -1;
  const searchStart = Math.max(0, zipBuffer.length - 65_557);
  for (let i = zipBuffer.length - 22; i >= searchStart; i--) {
    if (zipBuffer.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset === -1) {
    throw new Error('Invalid ZIP archive: EOCD signature not found.');
  }

  const totalEntries = zipBuffer.readUInt16LE(eocdOffset + 10);
  let cdOffset = zipBuffer.readUInt32LE(eocdOffset + 16);
  let totalUncompressed = 0;

  for (let entryIndex = 0; entryIndex < totalEntries; entryIndex++) {
    if (cdOffset + 46 > zipBuffer.length || zipBuffer.readUInt32LE(cdOffset) !== 0x02014b50) {
      throw new Error('Corrupt ZIP central directory header.');
    }

    const method = zipBuffer.readUInt16LE(cdOffset + 10);
    const compressedSize = zipBuffer.readUInt32LE(cdOffset + 20);
    const uncompressedSize = zipBuffer.readUInt32LE(cdOffset + 24);
    const nameLen = zipBuffer.readUInt16LE(cdOffset + 28);
    const extraLen = zipBuffer.readUInt16LE(cdOffset + 30);
    const commentLen = zipBuffer.readUInt16LE(cdOffset + 32);
    const localHeaderOffset = zipBuffer.readUInt32LE(cdOffset + 42);

    const rawName = zipBuffer
      .subarray(cdOffset + 46, cdOffset + 46 + nameLen)
      .toString('utf8')
      .replace(/\\/g, '/');
    cdOffset += 46 + nameLen + extraLen + commentLen;

    if (rawName.endsWith('/') || rawName.includes('..')) {
      continue;
    }
    if (uncompressedSize > MAX_ZIP_ENTRY_BYTES) {
      throw new Error(`ZIP entry ${rawName} exceeds max size limit.`);
    }

    if (
      localHeaderOffset + 30 > zipBuffer.length ||
      zipBuffer.readUInt32LE(localHeaderOffset) !== 0x04034b50
    ) {
      throw new Error(`Corrupt local file header for ${rawName}.`);
    }

    const localNameLen = zipBuffer.readUInt16LE(localHeaderOffset + 26);
    const localExtraLen = zipBuffer.readUInt16LE(localHeaderOffset + 28);
    const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen;
    const dataEnd = dataStart + compressedSize;
    if (dataEnd > zipBuffer.length) {
      throw new Error(`Truncated ZIP entry data for ${rawName}.`);
    }

    const compressedSlice = zipBuffer.subarray(dataStart, dataEnd);
    let contentBuf: Buffer;
    if (method === 0) {
      contentBuf = compressedSlice;
    } else if (method === 8) {
      contentBuf = inflateRawSync(compressedSlice, { maxOutputLength: MAX_ZIP_ENTRY_BYTES });
    } else {
      continue;
    }

    totalUncompressed += contentBuf.length;
    if (totalUncompressed > MAX_TOTAL_UNCOMPRESSED_BYTES) {
      throw new Error('ZIP archive exceeds total uncompressed limit.');
    }

    const normalizedName = rawName.split('/').pop() ?? rawName;
    if (normalizedName.endsWith('.txt')) {
      files.set(normalizedName.toLowerCase(), contentBuf.toString('utf8'));
    }
  }

  return files;
}
