// ZIP-архив без сторонних библиотек — для файлов Excel (.xlsx — это ZIP с XML внутри).
// Сжатие DEFLATE с фиксированными кодами Хаффмана (RFC 1951, блок типа 1): проще динамических
// кодов, а XML листа всё равно ужимается в несколько раз — повторов в нём много.

export type ZipEntry = { name: string; data: Uint8Array };

let crcTable: Uint32Array | null = null;

/** CRC-32 (тот же многочлен, что в ZIP и PNG). */
export function crc32(data: Uint8Array): number {
  if (!crcTable) {
    crcTable = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      crcTable[n] = c >>> 0;
    }
  }
  let crc = 0xffffffff;
  for (let i = 0; i < data.length; i++) crc = crcTable[(crc ^ data[i]) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

/** Текст в UTF-8. TextEncoder есть в Hermes, браузере и Node; запасной путь — для движков без него. */
export function utf8(text: string): Uint8Array {
  if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(text);
  return utf8Fallback(text);
}

export function utf8Fallback(text: string): Uint8Array {
  const out = new Uint8Array(text.length * 3);
  let n = 0;
  for (let i = 0; i < text.length; i++) {
    let c = text.charCodeAt(i);
    if (c >= 0xd800 && c <= 0xdfff) {
      const next = text.charCodeAt(i + 1);
      if (c < 0xdc00 && next >= 0xdc00 && next <= 0xdfff) {
        c = 0x10000 + ((c - 0xd800) << 10) + (next - 0xdc00);
        i++;
        out[n++] = 0xf0 | (c >> 18);
        out[n++] = 0x80 | ((c >> 12) & 63);
        out[n++] = 0x80 | ((c >> 6) & 63);
        out[n++] = 0x80 | (c & 63);
        continue;
      }
      c = 0xfffd; // одиночная половинка суррогатной пары — как TextEncoder, заменяем на «�»
    }
    if (c < 0x80) out[n++] = c;
    else if (c < 0x800) {
      out[n++] = 0xc0 | (c >> 6);
      out[n++] = 0x80 | (c & 63);
    } else {
      out[n++] = 0xe0 | (c >> 12);
      out[n++] = 0x80 | ((c >> 6) & 63);
      out[n++] = 0x80 | (c & 63);
    }
  }
  return out.slice(0, n);
}

// ---------- DEFLATE ----------

const LEN_BASE = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258];
const LEN_EXTRA = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0];
const DIST_BASE = [
  1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097,
  6145, 8193, 12289, 16385, 24577,
];
const DIST_EXTRA = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13];

type Tables = { litCode: Uint16Array; litLen: Uint8Array; distCode: Uint8Array; lenIndex: Uint8Array };
let tables: Tables | null = null;

/** Коды Хаффмана пишутся старшим битом вперёд, а поток битов DEFLATE — младшим: разворачиваем заранее. */
function reverseBits(code: number, length: number): number {
  let r = 0;
  for (let i = 0; i < length; i++) {
    r = (r << 1) | (code & 1);
    code >>= 1;
  }
  return r;
}

function fixedTables(): Tables {
  if (tables) return tables;
  const litCode = new Uint16Array(288);
  const litLen = new Uint8Array(288);
  for (let s = 0; s < 288; s++) {
    const [code, len] =
      s < 144 ? [0x30 + s, 8] : s < 256 ? [0x190 + s - 144, 9] : s < 280 ? [s - 256, 7] : [0xc0 + s - 280, 8];
    litCode[s] = reverseBits(code, len);
    litLen[s] = len;
  }
  const distCode = new Uint8Array(30);
  for (let d = 0; d < 30; d++) distCode[d] = reverseBits(d, 5);
  const lenIndex = new Uint8Array(259);
  for (let i = 0; i < LEN_BASE.length; i++) {
    const last = i + 1 < LEN_BASE.length ? LEN_BASE[i + 1] - 1 : 258;
    for (let len = LEN_BASE[i]; len <= last; len++) lenIndex[len] = i;
  }
  tables = { litCode, litLen, distCode, lenIndex };
  return tables;
}

class BitWriter {
  private buf: Uint8Array;
  private pos = 0;
  private acc = 0;
  private count = 0;

  constructor(capacity: number) {
    this.buf = new Uint8Array(Math.max(1024, capacity));
  }

  /** Записать `length` младших битов `value`, младшим вперёд. */
  write(value: number, length: number) {
    this.acc |= value << this.count;
    this.count += length;
    while (this.count >= 8) {
      if (this.pos === this.buf.length) {
        const bigger = new Uint8Array(this.buf.length * 2);
        bigger.set(this.buf);
        this.buf = bigger;
      }
      this.buf[this.pos++] = this.acc & 0xff;
      this.acc >>>= 8;
      this.count -= 8;
    }
  }

  finish(): Uint8Array {
    if (this.count > 0) this.write(0, 8 - this.count);
    return this.buf.slice(0, this.pos);
  }
}

const WINDOW = 32768;
const MASK = WINDOW - 1;
const HASH_BITS = 15;
const MIN_MATCH = 3;
const MAX_MATCH = 258;
/** Сколько прежних вхождений проверять — компромисс скорости и сжатия на телефоне. */
const MAX_CHAIN = 16;
/** Совпадение такой длины уже хорошее: дальше не ищем. */
const GOOD_MATCH = 64;

/** Сырой поток DEFLATE (без заголовков zlib/gzip) — то, что лежит в ZIP с методом 8. */
export function deflateRaw(data: Uint8Array): Uint8Array {
  const { litCode, litLen, distCode, lenIndex } = fixedTables();
  const out = new BitWriter((data.length >> 1) + 64);
  out.write(1, 1); // последний блок
  out.write(1, 2); // фиксированные коды

  const n = data.length;
  // -1 — «прежних вхождений нет»: цепочка обрывается на нём, а не уходит в позицию 0.
  const head = new Int32Array(1 << HASH_BITS).fill(-1);
  const prev = new Int32Array(WINDOW).fill(-1);
  const hashAt = (p: number) => ((data[p] << 10) ^ (data[p + 1] << 5) ^ data[p + 2]) & ((1 << HASH_BITS) - 1);
  const insert = (p: number) => {
    if (p + MIN_MATCH > n) return;
    const h = hashAt(p);
    prev[p & MASK] = head[h];
    head[h] = p;
  };
  const literal = (byte: number) => out.write(litCode[byte], litLen[byte]);

  let i = 0;
  while (i < n) {
    let bestLen = 0;
    let bestDist = 0;
    if (i + MIN_MATCH <= n) {
      const max = Math.min(MAX_MATCH, n - i);
      const minPos = i - WINDOW;
      let candidate = head[hashAt(i)];
      let chain = MAX_CHAIN;
      while (candidate >= 0 && candidate > minPos && chain-- > 0) {
        if (data[candidate + bestLen] === data[i + bestLen] && data[candidate] === data[i]) {
          let len = 0;
          while (len < max && data[candidate + len] === data[i + len]) len++;
          if (len > bestLen) {
            bestLen = len;
            bestDist = i - candidate;
            if (len >= GOOD_MATCH || len === max) break;
          }
        }
        candidate = prev[candidate & MASK];
      }
    }

    if (bestLen >= MIN_MATCH) {
      const li = lenIndex[bestLen];
      out.write(litCode[257 + li], litLen[257 + li]);
      if (LEN_EXTRA[li]) out.write(bestLen - LEN_BASE[li], LEN_EXTRA[li]);
      let di = DIST_BASE.length - 1;
      while (DIST_BASE[di] > bestDist) di--;
      out.write(distCode[di], 5);
      if (DIST_EXTRA[di]) out.write(bestDist - DIST_BASE[di], DIST_EXTRA[di]);
      for (let k = 0; k < bestLen; k++) insert(i + k);
      i += bestLen;
    } else {
      literal(data[i]);
      insert(i);
      i += 1;
    }
  }
  out.write(litCode[256], litLen[256]); // конец блока
  return out.finish();
}

// ---------- архив ----------

/** Дата файлов в архиве — 1 января 1980 (начало эпохи ZIP): содержимое от неё не зависит. */
const DOS_DATE = (0 << 9) | (1 << 5) | 1;
const DOS_TIME = 0;

/** Архив ZIP. Имена — в UTF-8 (флаг 11); файл, который не сжимается, кладём как есть. */
export function zip(entries: ZipEntry[]): Uint8Array {
  const parts: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;

  for (const entry of entries) {
    const name = utf8(entry.name);
    const crc = crc32(entry.data);
    const packed = deflateRaw(entry.data);
    const stored = packed.length >= entry.data.length;
    const body = stored ? entry.data : packed;
    const method = stored ? 0 : 8;

    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true);
    local.setUint16(4, 20, true);
    local.setUint16(6, 0x0800, true);
    local.setUint16(8, method, true);
    local.setUint16(10, DOS_TIME, true);
    local.setUint16(12, DOS_DATE, true);
    local.setUint32(14, crc, true);
    local.setUint32(18, body.length, true);
    local.setUint32(22, entry.data.length, true);
    local.setUint16(26, name.length, true);
    local.setUint16(28, 0, true);
    parts.push(new Uint8Array(local.buffer), name, body);

    const dir = new DataView(new ArrayBuffer(46));
    dir.setUint32(0, 0x02014b50, true);
    dir.setUint16(4, 20, true);
    dir.setUint16(6, 20, true);
    dir.setUint16(8, 0x0800, true);
    dir.setUint16(10, method, true);
    dir.setUint16(12, DOS_TIME, true);
    dir.setUint16(14, DOS_DATE, true);
    dir.setUint32(16, crc, true);
    dir.setUint32(20, body.length, true);
    dir.setUint32(24, entry.data.length, true);
    dir.setUint16(28, name.length, true);
    // 30–41: дополнительное поле, комментарий, диск, атрибуты — нули
    dir.setUint32(42, offset, true);
    central.push(new Uint8Array(dir.buffer), name);

    offset += 30 + name.length + body.length;
  }

  const centralSize = central.reduce((s, p) => s + p.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, entries.length, true);
  end.setUint16(10, entries.length, true);
  end.setUint32(12, centralSize, true);
  end.setUint32(16, offset, true);

  const all = [...parts, ...central, new Uint8Array(end.buffer)];
  const result = new Uint8Array(all.reduce((s, p) => s + p.length, 0));
  let pos = 0;
  for (const p of all) {
    result.set(p, pos);
    pos += p.length;
  }
  return result;
}
