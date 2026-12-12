/** Stored ZIP (no compression) so a job pack can be opened without a dependency. */

function crc32(bytes) {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc ^= bytes[i];
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function bytesOf(parts) {
  const total = parts.reduce((sum, part) => sum + part.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

function le(size, value) {
  const out = new Uint8Array(size);
  let n = value >>> 0;
  for (let i = 0; i < size; i++) {
    out[i] = n & 255;
    n = Math.floor(n / 256);
  }
  return out;
}

export function zipStore(files) {
  const locals = [];
  const centrals = [];
  let offset = 0;
  for (const file of files) {
    const name = new TextEncoder().encode(file.name);
    const data = file.bytes instanceof Uint8Array ? file.bytes : new TextEncoder().encode(String(file.bytes ?? ""));
    const crc = crc32(data);
    const local = bytesOf([
      le(4, 0x04034b50), le(2, 20), le(2, 0), le(2, 0), le(2, 0), le(2, 0),
      le(4, crc), le(4, data.length), le(4, data.length), le(2, name.length), le(2, 0),
      name, data,
    ]);
    locals.push(local);
    centrals.push(bytesOf([
      le(4, 0x02014b50), le(2, 20), le(2, 20), le(2, 0), le(2, 0), le(2, 0), le(2, 0),
      le(4, crc), le(4, data.length), le(4, data.length), le(2, name.length), le(2, 0), le(2, 0),
      le(2, 0), le(2, 0), le(4, 0), le(4, offset),
      name,
    ]));
    offset += local.length;
  }
  const central = bytesOf(centrals);
  const eocd = bytesOf([
    le(4, 0x06054b50), le(2, 0), le(2, 0), le(2, files.length), le(2, files.length),
    le(4, central.length), le(4, offset), le(2, 0),
  ]);
  return bytesOf([...locals, central, eocd]);
}

export function unzipStore(buffer) {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const files = [];
  let offset = 0;
  while (offset + 30 <= bytes.length && view.getUint32(offset, true) === 0x04034b50) {
    const method = view.getUint16(offset + 8, true);
    const size = view.getUint32(offset + 18, true);
    const nameLen = view.getUint16(offset + 26, true);
    const extraLen = view.getUint16(offset + 28, true);
    const nameStart = offset + 30;
    const name = new TextDecoder().decode(bytes.slice(nameStart, nameStart + nameLen));
    const dataStart = nameStart + nameLen + extraLen;
    if (method !== 0) throw new Error("Only stored zip entries are supported.");
    files.push({ name, bytes: bytes.slice(dataStart, dataStart + size) });
    offset = dataStart + size;
  }
  return files;
}
