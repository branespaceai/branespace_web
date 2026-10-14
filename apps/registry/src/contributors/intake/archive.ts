import { requireFact } from './policy';
import { hash, canonical } from '../../worker/publication_store';

const decoder = new TextDecoder('utf-8', { fatal: true });
const encoder = new TextEncoder();
const crcTable = Uint32Array.from({ length: 256 }, (_, value) => {
  for (let bit = 0; bit < 8; bit++) value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
  return value >>> 0;
});
function crc32(bytes: Uint8Array): number {
  let result = 0xffffffff;
  for (const byte of bytes) result = crcTable[(result ^ byte) & 255]! ^ (result >>> 8);
  return (result ^ 0xffffffff) >>> 0;
}
export function parseArchive(raw: Uint8Array): Map<string, Uint8Array> {
  requireFact(raw.length >= 22, 'invalid_archive');
  const view = new DataView(raw.buffer, raw.byteOffset, raw.byteLength);
  const u16 = (offset: number) => view.getUint16(offset, true),
    u32 = (offset: number) => view.getUint32(offset, true);
  const end = raw.length - 22;
  requireFact(
    u32(end) === 0x06054b50 && u16(end + 4) === 0 && u16(end + 6) === 0 && u16(end + 20) === 0,
    'invalid_archive',
  );
  const count = u16(end + 10),
    central = u32(end + 16);
  requireFact(
    count >= 2 && count <= 128 && count === u16(end + 8) && central + u32(end + 12) === end,
    'archive_limits',
  );
  let cursor = central,
    local = 0,
    previous = '';
  const files = new Map<string, Uint8Array>(),
    folded = new Set<string>();
  for (let index = 0; index < count; index++) {
    requireFact(cursor + 46 <= end && u32(cursor) === 0x02014b50, 'invalid_archive');
    const length = u32(cursor + 24),
      nameLength = u16(cursor + 28);
    requireFact(
      length <= 8 * 1024 * 1024 &&
        nameLength > 0 &&
        nameLength <= 240 &&
        cursor + 46 + nameLength <= end,
      'archive_limits',
    );
    const name = decoder.decode(raw.subarray(cursor + 46, cursor + 46 + nameLength));
    requireFact(
      /^[\x20-\x7e]+$/u.test(name) &&
        !/[\\:]/u.test(name) &&
        name.split('/').length <= 16 &&
        name.split('/').every((part) => part && part !== '.' && part !== '..') &&
        name > previous &&
        !folded.has(name.toLowerCase()),
      'unsupported_archive_path',
    );
    for (const existing of folded)
      requireFact(
        !name.toLowerCase().startsWith(existing + '/') &&
          !existing.startsWith(name.toLowerCase() + '/'),
        'archive_path_conflict',
      );
    requireFact(
      u16(cursor + 4) === 0x0314 &&
        u16(cursor + 6) === 20 &&
        u16(cursor + 8) === 0 &&
        u16(cursor + 10) === 0 &&
        u16(cursor + 12) === 0 &&
        u16(cursor + 14) === 33 &&
        u32(cursor + 20) === length &&
        u16(cursor + 30) === 0 &&
        u16(cursor + 32) === 0 &&
        u16(cursor + 34) === 0 &&
        u16(cursor + 36) === 0 &&
        u32(cursor + 38) === 0x81a40000 &&
        u32(cursor + 42) === local,
      'noncanonical_archive',
    );
    requireFact(
      local + 30 + nameLength + length <= central &&
        u32(local) === 0x04034b50 &&
        u16(local + 4) === 20 &&
        u16(local + 6) === 0 &&
        u16(local + 8) === 0 &&
        u16(local + 10) === 0 &&
        u16(local + 12) === 33 &&
        u32(local + 14) === u32(cursor + 16) &&
        u32(local + 18) === length &&
        u32(local + 22) === length &&
        u16(local + 26) === nameLength &&
        u16(local + 28) === 0 &&
        decoder.decode(raw.subarray(local + 30, local + 30 + nameLength)) === name,
      'noncanonical_archive',
    );
    const data = raw.subarray(local + 30 + nameLength, local + 30 + nameLength + length);
    requireFact(crc32(data) === u32(cursor + 16), 'archive_checksum_failed');
    files.set(name, data);
    folded.add(name.toLowerCase());
    previous = name;
    local += 30 + nameLength + length;
    cursor += 46 + nameLength;
  }
  requireFact(
    local === central && cursor === end && files.has('plugin.json') && files.has('LICENSE'),
    'archive_inventory_failed',
  );
  return files;
}
export function canonicalJson(raw: Uint8Array): unknown {
  const text = decoder.decode(raw),
    value: unknown = JSON.parse(text);
  // Exact canonical bytes reject duplicate keys, ambiguous whitespace, and non-finite values.
  requireFact(canonical(value) === text, 'canonical_json_required');
  return value;
}
export async function fileInventory(files: Map<string, Uint8Array>) {
  return Promise.all(
    [...files].map(async ([path, raw]) => ({
      path,
      sha256: await hash(raw),
      sizeBytes: raw.length,
    })),
  );
}
export function archiveBytes(files: Map<string, Uint8Array>): Uint8Array {
  const local: Uint8Array[] = [],
    central: Uint8Array[] = [];
  let offset = 0;
  for (const [path, data] of [...files].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) {
    const name = encoder.encode(path),
      crc = crc32(data);
    const first = new Uint8Array(30 + name.length + data.length),
      last = new Uint8Array(46 + name.length);
    const f = new DataView(first.buffer),
      c = new DataView(last.buffer);
    f.setUint32(0, 0x04034b50, true);
    f.setUint16(4, 20, true);
    f.setUint16(12, 33, true);
    f.setUint32(14, crc, true);
    f.setUint32(18, data.length, true);
    f.setUint32(22, data.length, true);
    f.setUint16(26, name.length, true);
    first.set(name, 30);
    first.set(data, 30 + name.length);
    c.setUint32(0, 0x02014b50, true);
    c.setUint16(4, 0x0314, true);
    c.setUint16(6, 20, true);
    c.setUint16(14, 33, true);
    c.setUint32(16, crc, true);
    c.setUint32(20, data.length, true);
    c.setUint32(24, data.length, true);
    c.setUint16(28, name.length, true);
    c.setUint32(38, 0x81a40000, true);
    c.setUint32(42, offset, true);
    last.set(name, 46);
    offset += first.length;
    local.push(first);
    central.push(last);
  }
  const centralSize = central.reduce((total, item) => total + item.length, 0),
    end = new Uint8Array(22),
    e = new DataView(end.buffer);
  e.setUint32(0, 0x06054b50, true);
  e.setUint16(8, files.size, true);
  e.setUint16(10, files.size, true);
  e.setUint32(12, centralSize, true);
  e.setUint32(16, offset, true);
  const output = new Uint8Array(offset + centralSize + end.length);
  let position = 0;
  for (const chunk of [...local, ...central, end]) {
    output.set(chunk, position);
    position += chunk.length;
  }
  return output;
}
