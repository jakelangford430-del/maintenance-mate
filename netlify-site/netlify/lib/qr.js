/**
 * Byte-mode QR, error correction L, versions 2–6.
 * Enough for a property link. Mask is chosen by the smallest penalty.
 */
const ECC = { 2: 7, 3: 15, 4: 26, 5: 26, 6: 36 };
const DATA = { 2: 34, 3: 55, 4: 80, 5: 108, 6: 136 };
const BLOCKS = { 2: 1, 3: 1, 4: 1, 5: 1, 6: 2 };

function gfExp() {
  const exp = new Uint8Array(512);
  const log = new Uint8Array(256);
  let x = 1;
  for (let i = 0; i < 255; i++) {
    exp[i] = x;
    log[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) exp[i] = exp[i - 255];
  return { exp, log };
}
const GF = gfExp();

function mul(a, b) {
  if (!a || !b) return 0;
  return GF.exp[GF.log[a] + GF.log[b]];
}

function rs(data, eccLen) {
  let gen = [1];
  for (let i = 0; i < eccLen; i++) {
    const next = new Array(gen.length + 1).fill(0);
    for (let j = 0; j < gen.length; j++) {
      next[j] ^= gen[j];
      next[j + 1] ^= mul(gen[j], GF.exp[i]);
    }
    gen = next;
  }
  const out = new Uint8Array(data.length + eccLen);
  out.set(data);
  for (let i = 0; i < data.length; i++) {
    const factor = out[i];
    if (!factor) continue;
    for (let j = 0; j < gen.length; j++) out[i + j] ^= mul(gen[j], factor);
  }
  return out.slice(data.length);
}

function bitsFor(text, version) {
  const bytes = new TextEncoder().encode(text);
  const capacity = DATA[version];
  const bits = [];
  const push = (value, length) => {
    for (let i = length - 1; i >= 0; i--) bits.push((value >>> i) & 1);
  };
  push(0b0100, 4);
  push(bytes.length, version < 10 ? 8 : 16);
  for (const byte of bytes) push(byte, 8);
  const maxBits = capacity * 8;
  const terminator = Math.min(4, maxBits - bits.length);
  push(0, terminator);
  while (bits.length % 8) bits.push(0);
  const pad = [0xec, 0x11];
  let p = 0;
  while (bits.length < maxBits) push(pad[p++ % 2], 8);
  const data = new Uint8Array(capacity);
  for (let i = 0; i < capacity; i++) {
    let value = 0;
    for (let b = 0; b < 8; b++) value = (value << 1) | bits[i * 8 + b];
    data[i] = value;
  }
  return data;
}

function versionFor(text) {
  const length = new TextEncoder().encode(text).length;
  for (const version of [2, 3, 4, 5, 6]) {
    if (length <= DATA[version] - 2) return version;
  }
  return 0;
}

function moduleCount(version) {
  return 17 + version * 4;
}

function inFinder(size, row, col) {
  const boxes = [[0, 0], [size - 7, 0], [0, size - 7]];
  return boxes.some(([r, c]) => row >= r && row < r + 7 && col >= c && col < c + 7);
}

function finderDark(row, col) {
  const r = row % 7;
  const c = col % 7;
  return r === 0 || c === 0 || r === 6 || c === 6 || (r >= 2 && r <= 4 && c >= 2 && c <= 4);
}

function place(version, data, ecc) {
  const size = moduleCount(version);
  const grid = Array.from({ length: size }, () => Array(size).fill(null));
  const markFinder = (top, left) => {
    for (let r = -1; r <= 7; r++) {
      for (let c = -1; c <= 7; c++) {
        const row = top + r;
        const col = left + c;
        if (row < 0 || col < 0 || row >= size || col >= size) continue;
        const inside = r >= 0 && c >= 0 && r < 7 && c < 7;
        grid[row][col] = inside ? finderDark(r, c) : false;
      }
    }
  };
  markFinder(0, 0);
  markFinder(0, size - 7);
  markFinder(size - 7, 0);
  for (let i = 8; i < size - 8; i++) {
    const on = i % 2 === 0;
    if (grid[6][i] === null) grid[6][i] = on;
    if (grid[i][6] === null) grid[i][6] = on;
  }
  grid[size - 8][8] = true;
  const reserved = grid.map((row) => row.map((cell) => cell !== null));
  for (let i = 0; i < 9; i++) {
    if (i < size) {
      reserved[8][i] = reserved[i][8] = true;
      reserved[8][size - 1 - i] = reserved[size - 1 - i][8] = true;
    }
  }
  reserved[8][8] = true;
  const stream = [];
  const all = new Uint8Array(data.length + ecc.length);
  all.set(data);
  all.set(ecc, data.length);
  for (const byte of all) for (let bit = 7; bit >= 0; bit--) stream.push((byte >> bit) & 1);
  let index = 0;
  let upward = true;
  for (let col = size - 1; col > 0; col -= 2) {
    if (col === 6) col--;
    const rows = upward ? [...Array(size).keys()].reverse() : [...Array(size).keys()];
    for (const row of rows) {
      for (const c of [col, col - 1]) {
        if (reserved[row][c]) continue;
        grid[row][c] = index < stream.length ? stream[index++] === 1 : false;
      }
    }
    upward = !upward;
  }
  return { grid, reserved, size };
}

function formatBits(mask) {
  let bits = (0b01 << 3) | mask;
  let rem = bits << 10;
  for (let i = 0; i < 5; i++) if (rem & (1 << (14 - i))) rem ^= 0b10100110111 << (4 - i);
  bits = ((bits << 10) | rem) ^ 0b101010000010010;
  const out = [];
  for (let i = 0; i < 15; i++) out.push((bits >> (14 - i)) & 1);
  return out;
}

function applyMask(grid, reserved, mask) {
  const size = grid.length;
  const out = grid.map((row) => row.slice());
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (reserved[r][c] && !inFinder(size, r, c) && !(r === 6 || c === 6)) continue;
      if (reserved[r][c]) continue;
      let flip = false;
      if (mask === 0) flip = (r + c) % 2 === 0;
      if (mask === 1) flip = r % 2 === 0;
      if (mask === 2) flip = c % 3 === 0;
      if (mask === 3) flip = (r + c) % 3 === 0;
      if (mask === 4) flip = (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
      if (mask === 5) flip = ((r * c) % 2) + ((r * c) % 3) === 0;
      if (mask === 6) flip = (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
      if (mask === 7) flip = (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
      if (flip) out[r][c] = !out[r][c];
    }
  }
  return out;
}

function paintFormat(grid, bits) {
  const size = grid.length;
  const coordsA = [[8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [8, 7], [8, 8], [7, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8]];
  const coordsB = [];
  for (let i = 0; i < 8; i++) coordsB.push([size - 1 - i, 8]);
  for (let i = 0; i < 7; i++) coordsB.push([8, size - 8 + i]);
  bits.forEach((bit, i) => {
    grid[coordsA[i][0]][coordsA[i][1]] = !!bit;
    grid[coordsB[i][0]][coordsB[i][1]] = !!bit;
  });
}

function penalty(grid) {
  const size = grid.length;
  let score = 0;
  const run = (dark) => {
    if (dark >= 5) score += 3 + (dark - 5);
  };
  for (let r = 0; r < size; r++) {
    let dark = 0;
    for (let c = 0; c < size; c++) {
      if (grid[r][c]) dark++;
      else { run(dark); dark = 0; }
    }
    run(dark);
  }
  let darks = 0;
  for (let r = 0; r < size; r++) for (let c = 0; c < size; c++) if (grid[r][c]) darks++;
  score += Math.floor(Math.abs(darks / (size * size) - 0.5) * 20) * 10;
  return score;
}

export function qrMatrix(text) {
  const version = versionFor(text);
  if (!version) return null;
  const per = Math.ceil(ECC[version] / BLOCKS[version]);
  const data = bitsFor(text, version);
  const ecc = rs(data, per);
  const placed = place(version, data, ecc);
  let best = null;
  let bestScore = Infinity;
  for (let mask = 0; mask < 8; mask++) {
    const masked = applyMask(placed.grid, placed.reserved, mask);
    const bits = formatBits(mask);
    paintFormat(masked, bits);
    const score = penalty(masked);
    if (score < bestScore) {
      bestScore = score;
      best = masked;
    }
  }
  return best;
}

export function qrSvg(text) {
  const matrix = qrMatrix(text);
  if (!matrix) return "";
  const n = matrix.length;
  const cell = 8;
  const quiet = 4;
  const size = (n + quiet * 2) * cell;
  let rects = "";
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (!matrix[r][c]) continue;
      rects += `<rect x="${(c + quiet) * cell}" y="${(r + quiet) * cell}" width="${cell}" height="${cell}"/>`;
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" role="img" aria-label="QR code"><rect width="100%" height="100%" fill="#fff"/>${rects}</svg>`;
}
