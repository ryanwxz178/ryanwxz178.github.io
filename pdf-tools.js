// PDF tools of Little Workshop: a reader and a writer for PDF files that run in the browser.
// Nothing is fetched and no file leaves the device. This file is loaded before tools.js, and only on
// the pages of the PDF tools: tools.js hands in the helpers it shares with its other tools and gets
// the tools back.
(() => {
'use strict';
window.PDFKIT = ({$, tr, fail, busy, canvas, encode, crc32, md5, message, MB, bytes, text, table, number, sectioned, excerpt,
  area, line, count, pick, check, colour, drop, plain: textFile}) => {

// ---- Compression and containers for the PDF tools ---------------------------------
// Streams inside a PDF use the zlib format. Where the browser supplies DecompressionStream and
// CompressionStream those are used, because they are fast and native. The two functions that follow
// are the fallback, so a PDF written in the newer compressed layout still opens in older browsers.

const LENGTHS = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258];
const LENGTH_EXTRA = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0];
const DISTANCES = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577];
const DISTANCE_EXTRA = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13];
const ORDER = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];

// A Huffman table from code lengths: how many codes each length has, and the symbols in code order.
function huffman(lengths) {
  const count = new Uint16Array(16), next = new Uint16Array(16), symbol = new Uint16Array(lengths.length);
  for (const n of lengths) count[n]++;
  count[0] = 0;
  for (let len = 1; len < 15; len++) next[len + 1] = next[len] + count[len];
  lengths.forEach((n, i) => { if (n) symbol[next[n]++] = i; });
  return {count, symbol};
}
const FIXED = huffman(Uint8Array.from({length: 288}, (_, i) => i < 144 ? 8 : i < 256 ? 9 : i < 280 ? 7 : 8));
const FIXED_DISTANCE = huffman(new Uint8Array(30).fill(5));

// RFC 1951, read one block at a time. The two bytes of the RFC 1950 wrapper have been removed already.
function inflateFallback(data) {
  let at = 0, acc = 0, bits = 0;
  // Reading past the end yields zero bytes, so the last codes of a block can still be read in one look.
  const peek = n => {
    while (bits < n) acc |= (data[at++] ?? 0) << bits, bits += 8;
    return acc & (1 << n) - 1;
  };
  const skip = n => { acc >>>= n; bits -= n; };
  // A Huffman code is read one bit at a time; the first bit read is the most significant bit of the code,
  // although the other fields of the format are stored the other way round.
  function code(table) {
    let value = 0, first = 0, index = 0;
    for (let len = 1; len < 16; len++) {
      value = value << 1 | peek(1);
      skip(1);
      const total = table.count[len];
      if (value - first < total) return table.symbol[index + value - first];
      index += total;
      first = (first + total) << 1;
    }
    throw new Error('deflate code');
  }
  let out = new Uint8Array(Math.max(1024, data.length * 4)), size = 0;
  const put = byte => {
    if (size === out.length) {
      if (out.length > 2 ** 29) throw new Error('deflate size');
      const larger = new Uint8Array(out.length * 2);
      larger.set(out);
      out = larger;
    }
    out[size++] = byte;
  };
  for (;;) {
    const header = peek(3);
    skip(3);
    const last = header & 1, type = header >> 1;
    if (!type) {
      // A stored block starts on a byte boundary. Whole bytes already read are handed back first.
      at -= bits >> 3;
      acc = bits = 0;
      const length = data[at] | data[at + 1] << 8, inverse = data[at + 2] | data[at + 3] << 8;
      // The second word is the first one with all its bits turned over.
      if ((length ^ ~inverse) & 0xffff || at + 4 + length > data.length) throw new Error('deflate stored block');
      for (let i = 0; i < length; i++) put(data[at + 4 + i]);
      at += 4 + length;
    } else {
      let literals = FIXED, distances = FIXED_DISTANCE;
      if (type === 2) {
        const sizes = peek(14);
        skip(14);
        const nlit = (sizes & 31) + 257, ndist = (sizes >> 5 & 31) + 1, ncode = (sizes >> 10) + 4;
        const codeLengths = new Uint8Array(19);
        for (let i = 0; i < ncode; i++) codeLengths[ORDER[i]] = peek(3), skip(3);
        const codeTable = huffman(codeLengths), lengths = new Uint8Array(nlit + ndist);
        for (let i = 0; i < lengths.length;) {
          const sym = code(codeTable);
          if (sym < 16) lengths[i++] = sym;
          else if (sym === 16) {
            if (!i) throw new Error('deflate repeat');
            const run = 3 + peek(2);
            skip(2);
            if (i + run > lengths.length) throw new Error('deflate repeat');
            lengths.fill(lengths[i - 1], i, i + run);
            i += run;
          } else {
            const run = sym === 17 ? 3 + peek(3) : 11 + peek(7);
            skip(sym === 17 ? 3 : 7);
            i += run;
          }
        }
        if (!lengths[256]) throw new Error('deflate end code');
        literals = huffman(lengths.subarray(0, nlit));
        distances = huffman(lengths.subarray(nlit));
      } else if (type !== 1) throw new Error('deflate block type');
      for (;;) {
        const sym = code(literals);
        if (sym < 256) put(sym);
        else if (sym === 256) break;
        else {
          if (sym > 285) throw new Error('deflate length code');
          const li = sym - 257, length = LENGTHS[li] + peek(LENGTH_EXTRA[li]);
          skip(LENGTH_EXTRA[li]);
          const ds = code(distances);
          if (ds > 29) throw new Error('deflate distance code');
          const back = DISTANCES[ds] + peek(DISTANCE_EXTRA[ds]);
          skip(DISTANCE_EXTRA[ds]);
          if (back > size) throw new Error('deflate distance');
          // One byte at a time, because a run may overlap the bytes it has just written.
          for (let i = 0; i < length; i++) put(out[size - back]);
        }
      }
    }
    if (last) break;
  }
  if (at > data.length + 8) throw new Error('deflate truncated');
  return out.subarray(0, size);
}

const reversed = (value, n) => { let out = 0; for (let i = 0; i < n; i++) out = out << 1 | value >> i & 1; return out; };
// Fixed codes are written least significant bit first, so each is stored already reversed.
const CODE = Uint16Array.from({length: 288}, (_, s) => reversed(s < 144 ? 0x30 + s : s < 256 ? 0x190 + s - 144 : s < 280 ? s - 256 : 0xc0 + s - 280, s < 144 || s >= 280 ? 8 : s < 256 ? 9 : 7));
const CODE_BITS = Uint8Array.from({length: 288}, (_, s) => s < 144 || s >= 280 ? 8 : s < 256 ? 9 : 7);
const DISTANCE_CODE = Uint16Array.from({length: 30}, (_, d) => reversed(d, 5));

// One fixed block with a hash chain over a 32 KB window. It compresses less than zlib's best level
// and is quick enough for the image data the PDF tools write.
function deflateFallback(data) {
  const n = data.length, out = new Uint8Array(Math.ceil(n * 9 / 8) + 64), head = new Int32Array(1 << 15).fill(-1), prev = new Int32Array(n).fill(-1);
  const key = at => (data[at] << 10 ^ data[at + 1] << 5 ^ data[at + 2]) & 0x7fff;
  let acc = 0, bits = 0, size = 0;
  const put = (code, length) => {
    acc |= code << bits;
    bits += length;
    while (bits >= 8) out[size++] = acc & 255, acc >>>= 8, bits -= 8;
  };
  out[size++] = 0x78;
  out[size++] = 0x9c;
  put(3, 3);
  let i = 0;
  while (i < n) {
    let best = 0, from = 0;
    if (i + 2 < n) {
      const k = key(i), limit = Math.min(258, n - i);
      let candidate = prev[i] = head[k];
      head[k] = i;
      for (let step = 0; candidate >= 0 && i - candidate <= 32768 && step < 96; step++) {
        if (data[candidate + best] === data[i + best]) {
          let length = 0;
          while (length < limit && data[candidate + length] === data[i + length]) length++;
          if (length > best && (best = length, from = i - candidate) && length === limit) break;
        }
        candidate = prev[candidate];
      }
    }
    if (best >= 3) {
      let li = 28, di = 29;
      while (LENGTHS[li] > best) li--;
      while (DISTANCES[di] > from) di--;
      put(CODE[257 + li], CODE_BITS[257 + li]);
      put(best - LENGTHS[li], LENGTH_EXTRA[li]);
      put(DISTANCE_CODE[di], 5);
      put(from - DISTANCES[di], DISTANCE_EXTRA[di]);
      for (let p = i + 1, end = Math.min(n - 2, i + best); p < end; p++) prev[p] = head[k = key(p)], head[k] = p;
      i += best;
    } else {
      put(CODE[data[i]], CODE_BITS[data[i]]);
      i++;
    }
  }
  put(CODE[256], CODE_BITS[256]);
  if (bits) out[size++] = acc & 255;
  // Adler-32 over the original bytes, stored most significant byte first.
  let a = 1, b = 0;
  for (let p = 0; p < n; p++) a = (a + data[p]) % 65521, b = (b + a) % 65521;
  const adler = ((b << 16 | a) >>> 0);
  out[size++] = adler >>> 24;
  out[size++] = adler >>> 16 & 255;
  out[size++] = adler >>> 8 & 255;
  out[size++] = adler & 255;
  return out.subarray(0, size);
}

const NATIVE_STREAMS = typeof DecompressionStream !== 'undefined' && typeof CompressionStream !== 'undefined';
const through = (kind, data) => new Response(new Blob([data]).stream().pipeThrough(new (kind === 'inflate' ? DecompressionStream : CompressionStream)('deflate'))).arrayBuffer();

// zlib data in, plain bytes out, and the reverse.
async function inflateZ(data) {
  if (!NATIVE_STREAMS) {
    if (data[0] !== 0x78 || (data[0] << 8 | data[1]) % 31 || data[1] & 0x20) throw new Error('deflate header');
    return inflateFallback(data.subarray(2));
  }
  return new Uint8Array(await through('inflate', data));
}
async function deflateZ(data) {
  return NATIVE_STREAMS ? new Uint8Array(await through('deflate', data)) : deflateFallback(data);
}

// A ZIP file with stored entries. PDFs and JPEGs barely shrink, so their bytes are copied in unchanged.
function zipStore(files) {
  const parts = [], central = [];
  const now = new Date(), time = now.getHours() << 11 | now.getMinutes() << 5 | now.getSeconds() >> 1;
  const date = (now.getFullYear() - 1980) << 9 | (now.getMonth() + 1) << 5 | now.getDate();
  let offset = 0;
  for (const [name, data] of files) {
    const encoded = new TextEncoder().encode(name), crc = parseInt(crc32(data), 16), size = data.length;
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true);
    local.setUint16(4, 20, true);
    local.setUint16(6, 0x800, true);
    local.setUint16(10, time, true);
    local.setUint16(12, date, true);
    local.setUint32(14, crc, true);
    local.setUint32(18, size, true);
    local.setUint32(22, size, true);
    local.setUint16(26, encoded.length, true);
    parts.push(new Uint8Array(local.buffer), encoded, data);
    const entry = new DataView(new ArrayBuffer(46));
    entry.setUint32(0, 0x02014b50, true);
    entry.setUint16(4, 20, true);
    entry.setUint16(6, 20, true);
    entry.setUint16(8, 0x800, true);
    entry.setUint16(12, time, true);
    entry.setUint16(14, date, true);
    entry.setUint32(16, crc, true);
    entry.setUint32(20, size, true);
    entry.setUint32(24, size, true);
    entry.setUint16(28, encoded.length, true);
    entry.setUint32(42, offset, true);
    central.push(new Uint8Array(entry.buffer), encoded);
    offset += 30 + encoded.length + size;
  }
  const start = parts.reduce((n, part) => n + part.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, files.length, true);
  end.setUint16(10, files.length, true);
  end.setUint32(12, central.reduce((n, part) => n + part.length, 0), true);
  end.setUint32(16, start, true);
  return new Blob([...parts, ...central, new Uint8Array(end.buffer)], {type: 'application/zip'});
}

// ---- Reading a PDF ---------------------------------------------------------------
// A PDF is a list of numbered objects. This reader follows the cross-reference chain to find them,
// keeps stream data exactly as stored (still compressed) and decodes a stream only when a tool needs
// its content, so moving pages between files neither decodes nor re-encodes anything.

const isSpace = ch => ch === ' ' || ch === '\n' || ch === '\r' || ch === '\t' || ch === '\f' || ch === '\0';
const isDelimiter = ch => '()<>[]{}/%'.includes(ch);
class Ref {
  constructor(num, gen = 0) {
    this.num = num;
    this.gen = gen;
  }
}
class Name {
  constructor(value) {
    this.value = value;
  }
}
const stream = (dict, raw) => ({stream: true, dict, raw});
// A closing bracket, handed back to the code that opened the array or dictionary.
const CLOSED = Symbol('closed');
// Failures carry a code, which the tools turn into a sentence in the page's language.
class PDFError extends Error {
  constructor(code) {
    super(code);
    this.code = code;
  }
}

// A PDF is read as text: one character per byte, so that tokens can be found with string operations
// while the original bytes stay at the same offsets.
function latin(bytes) {
  let out = '';
  for (let i = 0; i < bytes.length; i += 0x8000) out += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return out;
}

class Lexer {
  constructor(src, at) {
    this.src = src;
    this.at = at;
  }
  // Whitespace and comments lie between tokens.
  skip() {
    const s = this.src;
    let i = this.at;
    while (i < s.length) {
      const ch = s[i];
      if (ch === '%') {
        while (i < s.length && s[i] !== '\n' && s[i] !== '\r') i++;
      } else if (!isSpace(ch)) break;
      else i++;
    }
    this.at = i;
  }
  word() {
    this.skip();
    const s = this.src;
    let i = this.at;
    while (i < s.length && !isSpace(s[i]) && !isDelimiter(s[i])) i++;
    const out = s.slice(this.at, i);
    this.at = i;
    return out;
  }
  value(depth = 0) {
    if (depth > 100) throw new PDFError('damaged');
    this.skip();
    const s = this.src, ch = s[this.at];
    if (ch === '/') return this.name();
    if (ch === '(') return this.string();
    if (ch === '<') return s[this.at + 1] === '<' ? this.dict(depth) : this.hex();
    if (ch === '[') return this.array(depth);
    if (ch === ']' || ch === '>') return CLOSED;
    if (ch === undefined) throw new PDFError('damaged');
    const word = this.word();
    if (/^-?\d+$/.test(word)) {
      // Two integers followed by R name an object instead of being numbers.
      const num = Number(word), after = this.at;
      const gen = this.word();
      if (/^\d+$/.test(gen) && this.word() === 'R') return new Ref(num, Number(gen));
      this.at = after;
      return num;
    }
    if (/^[-+]?(\d+\.?\d*|\.\d+)$/.test(word)) return parseFloat(word);
    if (word === 'true') return true;
    if (word === 'false') return false;
    if (word === 'null') return null;
    // A bare word is a keyword, which only content streams contain.
    return new Name(word);
  }
  name() {
    const s = this.src;
    let i = this.at + 1;
    while (i < s.length && !isSpace(s[i]) && !isDelimiter(s[i])) i++;
    const raw = s.slice(this.at + 1, i);
    this.at = i;
    return new Name(/#/.test(raw) ? raw.replace(/#([0-9a-f]{2})/gi, (_, h) => String.fromCharCode(parseInt(h, 16))) : raw);
  }
  string() {
    const s = this.src, out = [];
    let i = this.at + 1, level = 1;
    for (; i < s.length; i++) {
      const ch = s.charCodeAt(i);
      if (ch === 92) {
        // A backslash starts an escape: n r t b f, a bracket, a line break, or up to three octal digits.
        const next = s[++i];
        if (next === undefined) break;
        if (next === 'n') out.push(10);
        else if (next === 'r') out.push(13);
        else if (next === 't') out.push(9);
        else if (next === 'b') out.push(8);
        else if (next === 'f') out.push(12);
        else if (next === '\r') { if (s[i + 1] === '\n') i++; }
        else if (next === '\n') {}
        else if (next >= '0' && next <= '7') {
          let digits = next;
          while (digits.length < 3 && s[i + 1] >= '0' && s[i + 1] <= '7') digits += s[++i];
          out.push(parseInt(digits, 8) & 255);
        } else out.push(next.charCodeAt(0));
      } else if (ch === 40) { level++; out.push(ch); }
      else if (ch === 41) {
        if (--level === 0) { i++; break; }
        out.push(ch);
      } else out.push(ch);
    }
    this.at = i;
    return Uint8Array.from(out);
  }
  hex() {
    const s = this.src, digits = [];
    let i = this.at + 1;
    for (; i < s.length && s[i] !== '>'; i++) if (!isSpace(s[i])) digits.push(s[i]);
    this.at = i + 1;
    const out = new Uint8Array(Math.ceil(digits.length / 2));
    digits.forEach((d, n) => { out[n >> 1] |= parseInt(d, 16) << (n & 1 ? 0 : 4); });
    return out;
  }
  array(depth) {
    this.at++;
    const out = [];
    for (;;) {
      const item = this.value(depth + 1);
      if (item === CLOSED) {
        if (this.src[this.at] !== ']') throw new PDFError('damaged');
        this.at++;
        return out;
      }
      out.push(item);
    }
  }
  dict(depth) {
    this.at += 2;
    const out = new Map();
    for (;;) {
      this.skip();
      if (this.src[this.at] === '>') {
        if (this.src[this.at + 1] !== '>') throw new PDFError('damaged');
        this.at += 2;
        return out;
      }
      const key = this.value(depth + 1), item = this.value(depth + 1);
      if (item === CLOSED) throw new PDFError('damaged');
      // When a key is written twice, the later one counts.
      if (key instanceof Name) out.set(key.value, item);
    }
  }
}

const OBJECT_HEAD = /^(\d+)\s+(\d+)\s+obj\b/;
// Steps over whitespace and comments.
function skipBlank(src, offset) {
  let i = offset;
  while (i < src.length && (isSpace(src[i]) || src[i] === '%')) {
    if (src[i] === '%') while (i < src.length && src[i] !== '\n' && src[i] !== '\r') i++;
    else i++;
  }
  return i;
}

// Opens one file. Every document carries its own loader, so several files never share state.
async function openPDF(input) {
  // A File or Blob is read in full; bytes are used as they are.
  const bytes = ArrayBuffer.isView(input) ? new Uint8Array(input.buffer, input.byteOffset, input.byteLength) : new Uint8Array(await input.arrayBuffer());
  const src = latin(bytes);
  let head = src.slice(0, 4096).indexOf('%PDF-');
  // Some files carry other data in front of the PDF.
  if (head < 0 && bytes.length > 4096) head = src.slice(0, 1 << 20).indexOf('%PDF-');
  if (head < 0) throw new PDFError('notpdf');
  const doc = {bytes, src, version: parseFloat(src.slice(head + 5, head + 8)) || 1.4, xref: new Map(), trailer: new Map(),
    cache: new Map(), scanned: null, objectStreams: new Map(), encrypted: false};
  // The first entry read for a number is the newest one, so nothing overwrites it.
  const mark = (num, entry) => { if (!doc.xref.has(num)) doc.xref.set(num, entry); };

  // Reads the object that starts at a byte offset. Stream data is a view into the file, not a copy.
  async function parseObject(offset) {
    const p = skipBlank(src, offset);
    const found = OBJECT_HEAD.exec(src.slice(p, p + 48));
    if (!found) return undefined;
    const lexer = new Lexer(src, p + found[0].length);
    const body = lexer.value();
    lexer.skip();
    if (!src.startsWith('stream', lexer.at)) return body;
    let start = lexer.at + 6;
    if (src[start] === '\r') start++;
    if (src[start] === '\n') start++;
    // The length is usually a plain number. When it is wrong, the end is found by searching.
    let length = body instanceof Map ? body.get('Length') : -1;
    if (length instanceof Ref && length.num !== Number(found[1])) {
      const resolved = await doc.load(length.num);
      length = typeof resolved === 'number' ? resolved : -1;
    }
    if (typeof length !== 'number' || length < 0 || length > bytes.length) length = -1;
    let end = -1;
    if (length >= 0 && src.startsWith('endstream', skipBlank(src, start + length))) end = start + length;
    if (end < 0) {
      end = src.indexOf('endstream', start);
      if (end < 0) throw new PDFError('damaged');
      while (end > start && (src[end - 1] === '\n' || src[end - 1] === '\r')) end--;
    }
    return stream(body instanceof Map ? body : new Map(), bytes.subarray(start, end));
  }

  // Nothing in the file says where the objects are, so every object header is found by reading through.
  function scan() {
    if (!doc.scanned) {
      const found = new Map();
      for (const m of src.matchAll(/(\d+)\s+(\d+)\s+obj\b/g)) found.set(Number(m[1]), {offset: m.index, gen: Number(m[2])});
      doc.scanned = found;
    }
    return doc.scanned;
  }

  // Objects in a compressed container are stored as plain text inside one stream. The stream is
  // decoded once and its table of object offsets kept.
  async function unpack(num, container) {
    if (doc.objectStreams.has(num)) return true;
    const data = container?.stream ? await streamData(doc, container) : null;
    if (!data) return false;
    const text = latin(data), count = Math.min(1e5, Number(container.dict.get('N')) || 0), first = Number(container.dict.get('First')) || 0;
    const lexer = new Lexer(text, 0), offsets = new Map();
    for (let i = 0; i < count; i++) {
      const object = lexer.word(), offset = lexer.word();
      if (!/^\d+$/.test(object) || !/^\d+$/.test(offset)) break;
      offsets.set(i, [Number(object), first + Number(offset)]);
    }
    doc.objectStreams.set(num, {text, offsets});
    return true;
  }
  async function fromContainer(num, index) {
    const container = await doc.load(num);
    if (!(await unpack(num, container))) return undefined;
    const found = doc.objectStreams.get(num).offsets.get(index);
    if (!found) return undefined;
    try {
      const item = new Lexer(doc.objectStreams.get(num).text, found[1]).value();
      return item === CLOSED ? null : item;
    } catch { return null; }
  }

  async function read(num, via) {
    const entry = doc.xref.get(num);
    let found;
    try {
      // A container is always stored on its own. One kept inside another would be a loop, so it reads as missing.
      if (entry?.container !== undefined) found = doc.xref.get(entry.container)?.container === undefined ? await fromContainer(entry.container, entry.index) : undefined;
      else if (entry && !entry.free && Number.isFinite(entry.offset)) found = await parseObject(entry.offset);
      // An offset that leads nowhere, or a file without a readable table, falls back to the scan.
      if (found === undefined && !entry?.free) {
        const guessed = scan().get(num);
        if (guessed) found = await parseObject(guessed.offset);
      }
    } catch (error) {
      if (!(error instanceof PDFError)) throw error;
      found = undefined;
    }
    // A file opened with its password decrypts each object as it is read. What comes out of a compressed
    // container was plain inside it, since the container as a whole is what was sealed.
    if (found !== undefined && doc.openItem && entry?.container === undefined) found = await doc.openItem(num, entry?.gen || 0, found);
    return found === undefined ? null : found;
  }
  // Results are cached as they are read, so an object is parsed once however often it is named.
  doc.load = (num, via = 0) => {
    if (!doc.cache.has(num)) doc.cache.set(num, read(num, via));
    return doc.cache.get(num);
  };

  // One cross-reference section: a table, or the compressed stream of the newer layout.
  async function section(offset, seen) {
    if (!(offset >= 0) || seen.has(offset) || seen.size > 200) return null;
    seen.add(offset);
    const p = skipBlank(src, offset);
    if (src.startsWith('xref', p)) {
      const lexer = new Lexer(src, p + 4);
      for (;;) {
        lexer.at = skipBlank(src, lexer.at);
        if (src.startsWith('trailer', lexer.at)) break;
        const first = lexer.word(), count = lexer.word();
        if (!/^\d+$/.test(first) || !/^\d+$/.test(count)) return null;
        for (let n = 0, num = Number(first); n < Number(count); n++, num++) {
          const position = lexer.word(), generation = lexer.word(), kind = lexer.word();
          if (!/^\d+$/.test(position) || !/^\d+$/.test(generation)) return null;
          mark(num, kind === 'f' ? {free: true} : {offset: Number(position), gen: Number(generation)});
        }
      }
      lexer.at += 7;
      const trailer = lexer.value();
      return trailer instanceof Map ? trailer : null;
    }
    const table = await parseObject(p);
    if (!table?.stream || (await value(doc, table.dict.get('Type')))?.value !== 'XRef') return null;
    const data = await streamData(doc, table);
    if (!data) return null;
    const widths = [], widthList = await value(doc, table.dict.get('W'));
    if (Array.isArray(widthList)) widths.push(...widthList.map(Number));
    const size = Number(await value(doc, table.dict.get('Size'))) || 0;
    const index = await value(doc, table.dict.get('Index'));
    const ranges = Array.isArray(index) && index.length >= 2 ? index.map(Number) : [0, size];
    let cursor = 0;
    const readField = width => {
      let n = 0;
      for (let k = 0; k < width; k++, cursor++) n = n * 256 + (data[cursor] ?? 0);
      return n;
    };
    for (let r = 0; r + 1 < ranges.length; r += 2) {
      for (let num = ranges[r], end = ranges[r] + ranges[r + 1]; num < end && cursor <= data.length; num++) {
        const row = widths.map(readField);
        // A zero-width first field leaves the kind out; it is then always an uncompressed object.
        if (!widths[0]) row.unshift(1);
        if (row[0] === 0) mark(num, {free: true});
        else if (row[0] === 1) mark(num, {offset: row[1], gen: row[2]});
        else if (row[0] === 2) mark(num, {container: row[1], index: row[2]});
      }
    }
    return table.dict;
  }

  // The last "startxref" names the newest section. Each section names the one before it, and a hybrid
  // file adds a stream beside its table for the objects kept in compressed containers.
  const last = src.lastIndexOf('startxref');
  const digits = last < 0 ? null : src.slice(last + 9).match(/\d+/);
  const seen = new Set(), queue = digits ? [Number(digits[0])] : [];
  while (queue.length) {
    const found = await section(queue.shift(), seen);
    if (!found) continue;
    for (const [key, item] of found) if (!doc.trailer.has(key)) doc.trailer.set(key, item);
    const extra = Number(found.get('XRefStm')), previous = Number(found.get('Prev'));
    if (extra) queue.unshift(extra);
    if (previous) queue.push(previous);
  }
  // A file whose table cannot be read still has a trailer at the end, after the last "trailer" word.
  if (!doc.trailer.has('Root')) {
    const tail = src.lastIndexOf('trailer');
    if (tail >= 0) {
      try {
        const found = new Lexer(src, tail + 7).value();
        if (found instanceof Map) doc.trailer = found;
      } catch { /* the catalog is looked for below */ }
    }
  }
  if (!doc.xref.size) {
    // With no table at all, compressed containers are found by their type and opened, so that the
    // objects inside them can be read as well.
    for (const [num, spot] of scan()) {
      if (!/\/Type\s*\/ObjStm/.test(src.slice(spot.offset, spot.offset + 400))) continue;
      if (await unpack(num, await parseObject(spot.offset))) {
        for (const [index, [object]] of doc.objectStreams.get(num).offsets) mark(object, {container: num, index});
      }
    }
  }
  if (!doc.trailer.has('Root')) {
    // The catalog is the object that names the page tree.
    for (const num of [...new Set([...scan().keys(), ...doc.xref.keys()])].sort((a, b) => a - b).slice(0, 20000)) {
      const candidate = await doc.load(num);
      if (candidate instanceof Map && candidate.has('Pages') && (await value(doc, candidate.get('Type')))?.value === 'Catalog') {
        doc.trailer.set('Root', new Ref(num));
        break;
      }
    }
  }
  if (!doc.trailer.has('Encrypt') && /\/Encrypt\s+\d+\s+\d+\s+R/.test(src)) {
    // A file whose table cannot be read may have lost the line that names its security handler.
    for (const num of scan().keys()) {
      const candidate = await doc.load(num);
      if (candidate instanceof Map && candidate.has('O') && (await value(doc, candidate.get('Filter')))?.value === 'Standard') {
        doc.trailer.set('Encrypt', new Ref(num));
        break;
      }
    }
  }
  doc.encrypted = doc.trailer.has('Encrypt');
  return doc;
}

// Follows a chain of references to the value it names. A missing object reads as null.
async function value(doc, item) {
  for (let n = 0; item instanceof Ref && n < 64; n++) {
    const next = await doc.load(item.num);
    if (next === null || next === undefined || next === item) return null;
    item = next;
  }
  return item;
}

// ---- Stream contents, strings and the page list ------------------------------------

// A decoded stream can be many times larger than its compressed form, so its size is capped.
const STREAM_LIMIT = 256 * 1024 * 1024;

function asciiHex(data) {
  const out = new Uint8Array(data.length >> 1);
  let n = 0, high = -1;
  for (const byte of data) {
    const ch = String.fromCharCode(byte);
    if (ch === '>') break;
    if (isSpace(ch)) continue;
    const digit = parseInt(ch, 16);
    if (Number.isNaN(digit)) continue;
    if (high < 0) high = digit;
    else out[n++] = high << 4 | digit, high = -1;
  }
  // A single digit at the end is read as the higher half of a byte.
  if (high >= 0) out[n++] = high << 4;
  return out.subarray(0, n);
}
function ascii85(data) {
  const out = [];
  let group = 0, count = 0;
  for (const byte of data) {
    if (byte === 126) break;
    if (byte === 122 && !count) { out.push(0, 0, 0, 0); continue; }
    if (byte < 33 || byte > 117) continue;
    group = group * 85 + (byte - 33);
    if (++count === 5) {
      const total = group >>> 0;
      out.push(total >>> 24 & 255, total >>> 16 & 255, total >>> 8 & 255, total & 255);
      group = count = 0;
    }
  }
  // A short group at the end stands for one byte less than its length, with "u" filling the gaps.
  if (count > 1) {
    for (let k = count; k < 5; k++) group = group * 85 + 84;
    const total = group >>> 0;
    out.push(total >>> 24 & 255, total >>> 16 & 255, total >>> 8 & 255, total & 255);
    out.length = out.length - (5 - count);
  }
  return Uint8Array.from(out);
}
function runLength(data) {
  const out = [];
  for (let i = 0; i < data.length && data[i] !== 128;) {
    const length = data[i++];
    if (length < 128) { for (let k = 0; k <= length && i < data.length; k++) out.push(data[i++]); }
    else if (i < data.length) out.push(...new Uint8Array(257 - length).fill(data[i++]));
  }
  return Uint8Array.from(out);
}
// Codes are nine to twelve bits wide and arrive most significant bit first. The dictionary starts
// with the 256 single bytes; 256 clears it and 257 ends the data.
function lzw(data, early) {
  let table = [], size = 9, held = 0, bits = 0, previous = null;
  const out = [], reset = () => { table = Array.from({length: 256}, (_, i) => [i]); size = 9; };
  reset();
  for (const byte of data) {
    bits = bits << 8 | byte;
    held += 8;
    while (held >= size) {
      held -= size;
      const code = bits >> held & (1 << size) - 1;
      bits &= (1 << held) - 1;
      if (code === 256) { reset(); previous = null; continue; }
      if (code === 257) return Uint8Array.from(out);
      let entry = table[code];
      if (!entry) {
        // The code being defined is the previous run followed by its own first byte.
        if (!previous) throw new PDFError('damaged');
        entry = [...previous, previous[0]];
        table[code] = entry;
      }
      for (const b of entry) out.push(b);
      if (previous) {
        table.push([...previous, entry[0]]);
        // The width grows one code early unless the stream says otherwise.
        if (table.length + (early ? 1 : 0) === 1 << size && size < 12) size++;
      }
      previous = entry;
    }
  }
  return Uint8Array.from(out);
}
// Predictors store each sample as a difference from its neighbours, row by row.
function unpredict(data, predictor, options) {
  const colors = Number(options.get('Colors')) || 1, bits = Number(options.get('BitsPerComponent')) || 8, columns = Number(options.get('Columns')) || 1;
  if (predictor === 2) {
    // Each sample is the sum of the sample `colors` places before it.
    if (bits === 8) for (let i = colors; i < data.length; i++) data[i] += data[i - colors];
    else if (bits === 16) for (let i = colors * 2; i + 1 < data.length; i += 2) {
      const sum = (data[i] << 8 | data[i + 1]) + (data[i - colors * 2] << 8 | data[i - colors * 2 + 1]);
      data[i] = sum >> 8 & 255;
      data[i + 1] = sum & 255;
    }
    return data;
  }
  const pixel = Math.max(1, Math.ceil(colors * bits / 8)), width = Math.ceil(columns * colors * bits / 8), stride = width + 1;
  const rows = Math.floor(data.length / stride), out = new Uint8Array(rows * width);
  for (let r = 0; r < rows; r++) {
    const kind = data[r * stride], row = data.subarray(r * stride + 1, (r + 1) * stride);
    const target = out.subarray(r * width, (r + 1) * width), above = r ? out.subarray((r - 1) * width, r * width) : null;
    for (let i = 0; i < width; i++) {
      const left = i >= pixel ? target[i - pixel] : 0, up = above ? above[i] : 0, corner = above && i >= pixel ? above[i - pixel] : 0;
      let v = row[i];
      if (kind === 1) v += left;
      else if (kind === 2) v += up;
      else if (kind === 3) v += (left + up) >> 1;
      else if (kind === 4) {
        const estimate = left + up - corner, a = Math.abs(estimate - left), b = Math.abs(estimate - up), c = Math.abs(estimate - corner);
        v += a <= b && a <= c ? left : b <= c ? up : corner;
      }
      target[i] = v & 255;
    }
  }
  return out;
}

// Decodes a stream to plain bytes. null means it uses a filter this site does not decode itself, such
// as JPEG, JPEG 2000 or fax, or that it is larger than the limit.
async function streamData(doc, item) {
  // The stream may be named from a distance, so a reference is followed first.
  if (!(item = await value(doc, item))?.stream) return null;
  let data = item.raw;
  const filters = await value(doc, item.dict.get('Filter')), parms = await value(doc, item.dict.get('DecodeParms') ?? item.dict.get('DP'));
  const list = filters instanceof Name ? [filters.value] : Array.isArray(filters) ? filters.filter(f => f instanceof Name).map(f => f.value) : [];
  for (let i = 0; i < list.length; i++) {
    if (data.length > STREAM_LIMIT) return null;
    const p = Array.isArray(parms) ? parms[i] : parms, options = p instanceof Map ? p : new Map();
    if (list[i] === 'FlateDecode') {
      try { data = await inflateZ(data); } catch { return null; }
    } else if (list[i] === 'LZWDecode') data = lzw(data, options.get('EarlyChange') !== 0);
    else if (list[i] === 'ASCIIHexDecode') data = asciiHex(data);
    else if (list[i] === 'ASCII85Decode') data = ascii85(data);
    else if (list[i] === 'RunLengthDecode') data = runLength(data);
    else return null;
    if (data.length > STREAM_LIMIT) return null;
    const predictor = Number(options.get('Predictor')) || 1;
    if (predictor >= 2 && (list[i] === 'FlateDecode' || list[i] === 'LZWDecode')) data = unpredict(data, predictor, options);
  }
  return data;
}

// Bytes 0x80 to 0x9F of PDFDocEncoding. Everything else matches ASCII and Latin-1.
const PDFDOC = [0x20ac, 0, 0x201a, 0x192, 0x201e, 0x2026, 0x2020, 0x2021, 0x2c6, 0x2030, 0x160, 0x2039, 0x152, 0, 0x17d, 0,
  0, 0x2018, 0x2019, 0x201c, 0x201d, 0x2022, 0x2013, 0x2014, 0x2dc, 0x2122, 0x161, 0x203a, 0x153, 0, 0x17e, 0x178];
const PDFDOC_LOW = [0x2d8, 0x2c7, 0x2c6, 0x2d9, 0x2dd, 0x2db, 0x2da, 0x2dc];
// The text of a string object: UTF-16 when it starts with a byte order mark, else PDFDocEncoding.
function stringText(bytes) {
  if (bytes.length >= 2 && ((bytes[0] === 0xfe && bytes[1] === 0xff) || (bytes[0] === 0xff && bytes[1] === 0xfe)))
    return new TextDecoder(bytes[0] === 0xfe ? 'utf-16be' : 'utf-16le').decode(bytes.subarray(2));
  let out = '';
  // Only the bytes 0x18 to 0x1f and 0x80 to 0x9f differ from ASCII and Latin-1; the rest stand for themselves.
  for (const b of bytes) out += b < 0x18 || b >= 0x20 && b < 0x80 || b >= 0xa0 ? String.fromCharCode(b) : b < 0x20 ? String.fromCharCode(PDFDOC_LOW[b - 0x18]) : PDFDOC[b - 0x80] ? String.fromCharCode(PDFDOC[b - 0x80]) : '';
  return out;
}
// The text of a date such as D:20261221093000+08'00', in the order year, month, day, hour, minute.
function dateString(raw) {
  const m = /^D?:?(\d{4})(\d{2})?(\d{2})?(\d{2})?(\d{2})?(\d{2})?/.exec(raw || '');
  return m ? `${m[1]}${m[2] ? '-' + m[2] : ''}${m[3] ? '-' + m[3] : ''}${m[4] ? ' ' + m[4] + (m[5] ? ':' + m[5] : '') : ''}` : '';
}

// The values a page inherits from its parents are found by walking up the page tree.
async function geometry(doc, page) {
  const inherited = async key => {
    for (let node = page.dict, n = 0; n < 64 && node instanceof Map; node = await value(doc, node.get('Parent')), n++)
      if (node.has(key)) return await value(doc, node.get(key));
    return null;
  };
  const box = async key => {
    const b = await inherited(key);
    return Array.isArray(b) && b.length === 4 && b.every(v => typeof v === 'number' && Number.isFinite(v)) ? b : null;
  };
  const media = await box('MediaBox') || [0, 0, 612, 792];
  let crop = await box('CropBox') || media;
  // Boxes are stored lower left first, and a crop box is cut to the page.
  const [x1, y1, x2, y2] = media;
  const norm = [Math.min(x1, x2), Math.min(y1, y2), Math.max(x1, x2), Math.max(y1, y2)];
  const [a, b, c, d] = crop;
  crop = [Math.max(Math.min(a, c), norm[0]), Math.max(Math.min(b, d), norm[1]), Math.min(Math.max(a, c), norm[2]), Math.min(Math.max(b, d), norm[3])];
  if (crop[2] <= crop[0] || crop[3] <= crop[1]) crop = norm;
  const rotate = ((Math.round(Number(await inherited('Rotate'))) || 0) % 360 + 360) % 360;
  return {resources: await inherited('Resources'), media: norm, crop, rotate};
}

// Every page in reading order. Each one carries the resources, boxes and turn it inherits.
async function pages(doc) {
  if (doc.pageList) return doc.pageList;
  const catalog = await value(doc, doc.trailer.get('Root'));
  const stack = catalog instanceof Map && catalog.has('Pages') ? [catalog.get('Pages')] : [];
  const out = [], seen = new Set();
  while (stack.length && out.length < 10000) {
    const ref = stack.pop(), node = await value(doc, ref);
    if (!(node instanceof Map)) continue;
    const kind = (await value(doc, node.get('Type')))?.value;
    const inner = kind === 'Pages' || (kind === undefined && node.has('Kids') && !node.has('Contents') && !node.has('MediaBox'));
    if (inner) {
      const id = ref instanceof Ref ? ref.num : node;
      if (seen.has(id)) continue;
      seen.add(id);
      const kids = node.get('Kids');
      if (Array.isArray(kids)) for (let i = kids.length - 1; i >= 0; i--) stack.push(kids[i]);
    } else out.push(Object.assign({ref, dict: node}, await geometry(doc, {dict: node})));
  }
  if (!out.length) throw new PDFError('damaged');
  doc.pageList = out;
  return out;
}

// The places that links can name. Older files keep them in a dictionary of the catalog, newer ones in a
// name tree, whose pairs may be spread over several nodes.
async function destinations(doc) {
  const out = new Map(), catalog = await value(doc, doc.trailer.get('Root'));
  if (!(catalog instanceof Map)) return out;
  const pairs = async list => {
    for (let i = 0; i + 1 < (list?.length || 0); i += 2) {
      const name = await value(doc, list[i]), target = await value(doc, list[i + 1]);
      if (ArrayBuffer.isView(name) && target !== null) out.set(stringText(name), target);
    }
  };
  const walk = async node => {
    node = await value(doc, node);
    if (!(node instanceof Map)) return;
    await pairs(node.has('Names') ? await value(doc, node.get('Names')) : null);
    for (const kid of node.has('Kids') ? await value(doc, node.get('Kids')) || [] : []) await walk(kid);
  };
  const names = catalog.has('Names') ? await value(doc, catalog.get('Names')) : null;
  if (names instanceof Map && names.has('Dests')) await walk(names.get('Dests'));
  const old = catalog.has('Dests') ? await value(doc, catalog.get('Dests')) : null;
  if (old instanceof Map) for (const [name, target] of old) { const found = await value(doc, target); if (found !== null) out.set(name, found); }
  return out;
}

// ---- Writing a PDF ----------------------------------------------------------------
// Objects are written as text and stream data is copied byte for byte, so offsets are byte counts.

const NAME_UNSAFE = /[^\x21-\x7e]|[()<>[\]{}/%#]/g;
function pdfName(value) {
  return '/' + value.replace(NAME_UNSAFE, ch => '%' + ch.charCodeAt(0).toString(16).padStart(2, '0').toUpperCase());
}
function pdfNumber(n) {
  if (!Number.isFinite(n)) return '0';
  // Six decimal places are kept and trailing zeros are dropped. Exponents never appear.
  return Number.isInteger(n) ? String(n) : String(parseFloat(n.toFixed(6)));
}
const byteHex = bytes => [...bytes].map(b => b.toString(16).padStart(2, '0')).join('');
// A string. Bytes that print are written in brackets; as soon as one does not, the whole string is
// written in hexadecimal, which keeps sealed data compact and free of escapes.
function pdfString(bytes) {
  let out = '(';
  for (const b of bytes) {
    if (b < 32 || b > 126) return '<' + byteHex(bytes) + '>';
    out += b === 40 || b === 41 || b === 92 ? '\\' + String.fromCharCode(b) : String.fromCharCode(b);
  }
  return out + ')';
}
function pdfValue(item) {
  if (item instanceof Ref) return `${item.num} ${item.gen} R`;
  if (typeof item === 'number') return pdfNumber(item);
  if (item instanceof Name) return pdfName(item.value);
  if (item === null || item === undefined) return 'null';
  if (ArrayBuffer.isView(item)) return pdfString(item);
  if (Array.isArray(item)) return '[' + item.map(pdfValue).join(' ') + ']';
  if (item instanceof Map) return '<<' + [...item].map(([key, value]) => ' ' + pdfName(key) + ' ' + pdfValue(value)).join('') + ' >>';
  return String(item);
}

// Writes objects given in number order and appends the table that says where each one starts.
function serialize(objects, trailer, version) {
  const parts = [], offsets = new Map();
  let size = 0;
  const write = part => { parts.push(part); size += part.length; };
  // The second line holds four bytes above 0x7F, which tells editors that the file is binary.
  write(`%PDF-${version}\n`);
  write(new Uint8Array([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 10]));
  for (const [num, gen, body] of objects) {
    offsets.set(num, size);
    if (body?.stream) {
      const dict = new Map(body.dict);
      dict.set('Length', body.raw.length);
      write(`${num} ${gen} obj\n${pdfValue(dict)}\nstream\n`);
      write(body.raw);
      write('\nendstream\nendobj\n');
    } else write(`${num} ${gen} obj\n${pdfValue(body ?? null)}\nendobj\n`);
  }
  // The table gives the place of each number in runs. The first run starts at zero with the head of the
  // free list; a gap of more than a few numbers gets no lines of its own, so a file with a high number
  // in it does not grow by a table of empty lines.
  const start = size, runs = [[0, 0]];
  for (const num of [...offsets.keys()].sort((a, b) => a - b)) {
    const top = runs[runs.length - 1];
    if (num - top[1] <= 8) top[1] = num;
    else runs.push([num, num]);
  }
  const gens = new Map(objects.map(([num, gen]) => [num, gen]));
  write('xref\n');
  for (const [first, end] of runs) {
    write(`${first} ${end - first + 1}\n`);
    for (let num = first; num <= end; num++) write(num === 0 ? '0000000000 65535 f \n' : offsets.has(num) ? `${String(offsets.get(num)).padStart(10, '0')} ${String(gens.get(num)).padStart(5, '0')} n \n` : '0000000000 00000 f \n');
  }
  write(`trailer\n${pdfValue(trailer)}\nstartxref\n${start}\n%%EOF\n`);
  return new Blob(parts, {type: 'application/pdf'});
}

// The byte a character takes in PDFDocEncoding, or null when it has none there.
function pdfDocByte(ch) {
  const code = ch.charCodeAt(0);
  if (code < 0x20 || code === 0x7f) return code === 9 || code === 10 || code === 13 ? code : null;
  if (code < 0x7f || code >= 0xa0 && code <= 0xff) return code;
  const high = PDFDOC.indexOf(code), low = PDFDOC_LOW.indexOf(code);
  return high >= 0 ? 0x80 + high : low >= 0 ? 0x18 + low : null;
}
// Text for the information dictionary: PDFDocEncoding when every character fits, else UTF-16.
function textBytes(text) {
  const chars = [...String(text ?? '')];
  if (chars.every(ch => pdfDocByte(ch) !== null)) return Uint8Array.from(chars.map(pdfDocByte));
  const out = [0xfe, 0xff];
  for (const ch of chars) {
    // A character outside the basic plane is written as its surrogate pair.
    let code = ch.codePointAt(0);
    if (code > 0xffff) {
      const pair = code - 0x10000;
      out.push(0xd8 + (pair >> 18), pair >> 10 & 255);
      code = 0xdc00 + (pair & 0x3ff);
    }
    out.push(code >> 8 & 255, code & 255);
  }
  return Uint8Array.from(out);
}
// "D:" followed by the local date and its offset from UTC, the way PDF writes a moment in time.
function pdfDate(date = new Date()) {
  const p = n => String(n).padStart(2, '0');
  const offset = -date.getTimezoneOffset(), sign = offset < 0 ? '-' : '+';
  return `D:${date.getFullYear()}${p(date.getMonth() + 1)}${p(date.getDate())}${p(date.getHours())}${p(date.getMinutes())}${p(date.getSeconds())}${sign}${p(Math.floor(Math.abs(offset) / 60))}'${p(Math.abs(offset) % 60)}'`;
}

// A new document made of pages taken from other files. Everything a page needs (content, fonts,
// pictures) is copied with it and numbered afresh. Bookmarks, forms and other document-wide parts
// are not carried over, because their meaning depends on the pages they were made for.
async function compose(items, info) {
  const objects = [];
  const add = () => { const ref = new Ref(objects.length + 1); objects.push([ref.num, 0, null]); return ref; };
  const catalog = add(), tree = add();
  // Pages are numbered first, so that a link to another kept page can be resolved while pages are copied.
  for (const item of items) item.new = add();
  const maps = new Map();
  async function copy(item, doc, map) {
    if (item instanceof Ref) {
      if (map.has(item.num)) return map.get(item.num);
      // The number is reserved before the object is read, so an object that names itself ends there.
      const ref = add();
      map.set(item.num, ref);
      let target = await doc.load(item.num);
      for (let n = 0; target instanceof Ref && n < 64; n++) target = await doc.load(target.num);
      if (target === null || target === undefined || target instanceof Ref) { map.set(item.num, null); return null; }
      if (target?.stream) {
        const dict = new Map(await Promise.all([...target.dict].map(async ([key, part]) => [key, await copy(part, doc, map)])));
        objects[ref.num - 1][2] = stream(dict, target.raw);
      } else objects[ref.num - 1][2] = await copy(target, doc, map);
      return ref;
    }
    // A stream is always written as an object of its own, even where it was written inline here.
    if (item?.stream) {
      const ref = add();
      objects[ref.num - 1][2] = stream(new Map(await Promise.all([...item.dict].map(async ([key, part]) => [key, await copy(part, doc, map)]))), item.raw);
      return ref;
    }
    if (item instanceof Map) return new Map(await Promise.all([...item].map(async ([key, part]) => [key, await copy(part, doc, map)])));
    if (Array.isArray(item)) return await Promise.all(item.map(part => copy(part, doc, map)));
    return item;
  }
  const KEPT_OUT = ['Parent', 'StructParents', 'Tabs', 'Thumb', 'B', 'PresSteps'];
  for (const {doc, page, new: ref} of items) {
    if (!maps.has(doc)) {
      const map = new Map();
      for (const other of await pages(doc)) if (other.ref instanceof Ref) map.set(other.ref.num, null);
      // Every kept page has its new number from the start, so a link to it resolves whenever it is met.
      for (const kept of items) if (kept.doc === doc && kept.page.ref instanceof Ref) map.set(kept.page.ref.num, kept.new);
      maps.set(doc, map);
    }
    const map = maps.get(doc);
    const dict = new Map(page.dict);
    for (const key of KEPT_OUT) dict.delete(key);
    // Values the page inherited from its parents are written on the page itself.
    dict.set('MediaBox', page.media);
    if (page.crop.some((v, i) => v !== page.media[i])) dict.set('CropBox', page.crop);
    if (page.rotate) dict.set('Rotate', page.rotate);
    else dict.delete('Rotate');
    if (!dict.has('Resources') && page.resources) dict.set('Resources', page.resources);
    // Form fields need the form dictionary of its document, which is not carried over.
    const annots = await value(doc, dict.get('Annots'));
    if (Array.isArray(annots)) {
      const kept = [], names = await destinations(doc);
      // A destination given by name is replaced by the page it stands for, which the copy renumbers.
      const pointed = async (detail, key) => {
        const target = await value(doc, detail.get(key));
        if (!(target instanceof Name) && !ArrayBuffer.isView(target)) return detail;
        const found = names.get(target instanceof Name ? target.value : stringText(target));
        const copy = new Map(detail);
        if (found === undefined) copy.delete(key);
        else copy.set(key, found instanceof Map && found.has('D') ? found.get('D') : found);
        return copy;
      };
      for (const annot of annots) {
        let detail = await value(doc, annot);
        if (!(detail instanceof Map)) continue;
        const kind = (await value(doc, detail.get('Subtype')))?.value;
        if (!kind || kind === 'Widget' || kind === 'Popup') continue;
        if (detail.has('Dest')) detail = await pointed(detail, 'Dest');
        const action = await value(doc, detail.get('A'));
        if (action instanceof Map && (await value(doc, action.get('S')))?.value === 'GoTo' && action.has('D')) {
          detail = new Map(detail);
          detail.set('A', await pointed(action, 'D'));
        }
        kept.push(detail);
      }
      if (kept.length) dict.set('Annots', kept);
      else dict.delete('Annots');
    }
    const body = await copy(dict, doc, map);
    // The new tree is not part of the source file, so it is linked after the copy has been made.
    body.set('Parent', tree);
    objects[ref.num - 1][2] = body;
  }
  objects[catalog.num - 1][2] = new Map([['Type', new Name('Catalog')], ['Pages', tree]]);
  objects[tree.num - 1][2] = new Map([['Type', new Name('Pages')], ['Count', items.length], ['Kids', items.map(item => item.new)]]);
  const version = Math.max(1.7, ...items.map(item => item.doc.version)).toFixed(1);
  return serialize(objects, new Map([['Size', objects.length + 1], ['Root', catalog], ['Info', info || new Map()]]), version);
}

// The information dictionary of a new file: what the first source says, plus when it was made.
function newInfo(source, producer) {
  const info = new Map();
  for (const key of ['Title', 'Author', 'Subject', 'Keywords', 'Creator']) {
    const raw = source?.get(key);
    if (ArrayBuffer.isView(raw)) info.set(key, raw);
  }
  info.set('Producer', textBytes(producer));
  info.set('CreationDate', textBytes(pdfDate()));
  info.set('ModDate', textBytes(pdfDate()));
  return info;
}

// The same file written out again, with every object in its place under the same number, after the
// tool has changed what it needed to. Bookmarks, forms and links keep working.
async function rewrite(doc, edit) {
  doc.added = new Map();
  doc.top = Math.max(0, ...doc.xref.keys(), ...[...(doc.scanned || new Map()).keys()]);
  // A new object gets the next free number.
  doc.add = body => { const ref = new Ref(++doc.top); doc.added.set(ref.num, body); doc.cache.set(ref.num, Promise.resolve(body)); return ref; };
  await edit(doc);
  const objects = [];
  for (const num of new Set([...doc.xref.keys(), ...(doc.scanned || new Map()).keys(), ...doc.added.keys()])) {
    const entry = doc.xref.get(num);
    // Objects left out on purpose, and those nothing leads to when only those are wanted.
    if (entry?.free || doc.skip?.has(num) || doc.keep && !doc.keep.has(num) && !doc.added.has(num)) continue;
    const body = await doc.load(num);
    // The old cross-reference stream and the linearization dictionary describe a layout that is gone.
    if (body?.stream && (await value(doc, body.dict.get('Type')))?.value === 'XRef') continue;
    if (body instanceof Map) body.delete('Linearized');
    // When the file is being sealed, every object but the security handler itself goes through the sealing.
    objects.push([num, entry?.gen || 0, doc.seal && num !== doc.plain ? await doc.seal(body) : body]);
  }
  objects.sort((a, b) => a[0] - b[0]);
  doc.written = objects.length;
  // The count is one more than the highest number written, which is lower when objects were left out.
  const trailer = new Map([['Size', (objects.length ? objects[objects.length - 1][0] : 0) + 1], ['Root', doc.trailer.get('Root')]]);
  const info = doc.trailer.get('Info');
  if (info) trailer.set('Info', info);
  if (Array.isArray(doc.trailer.get('ID'))) trailer.set('ID', doc.trailer.get('ID'));
  if (doc.trailer.has('Encrypt')) trailer.set('Encrypt', doc.trailer.get('Encrypt'));
  return serialize(objects, trailer, Math.max(doc.version, 1.4).toFixed(1));
}
// The information dictionary, created when the file has none.
async function infoOf(doc) {
  if (!doc.trailer.has('Info') || (await value(doc, doc.trailer.get('Info'))) === null) doc.trailer.set('Info', doc.add(new Map()));
  return await value(doc, doc.trailer.get('Info'));
}

// ---- Operations on pages ------------------------------------------------------------

// Opens a file for a tool: it must be a PDF that can be read without a password and must have pages.
async function openDoc(input) {
  const doc = await openPDF(input);
  if (doc.encrypted) throw new PDFError('encrypted');
  await pages(doc);
  return doc;
}
// "1-3,5,9-" becomes a set of page positions counted from zero. An open range runs to the last page.
function pageSpec(spec, total) {
  const out = new Set();
  for (const part of String(spec).replace(/[,，、;；]+/g, ',').split(',').map(s => s.trim()).filter(Boolean)) {
    const m = /^(\d+)(?:\s*-\s*(\d+)?)?$/.exec(part);
    if (!m) throw new PDFError('pages');
    const first = Number(m[1]), last = m[2] ? Number(m[2]) : m[0].includes('-') ? total : first;
    if (first < 1 || last < first || last > total) throw new PDFError('pages');
    for (let n = first; n <= last; n++) out.add(n - 1);
  }
  return out;
}
const PRODUCER = () => tr('小件工坊', 'Little Workshop');

// What the information dictionary and the page list say about a file.
async function describe(doc) {
  const info = await value(doc, doc.trailer.get('Info'));
  const get = async key => {
    const raw = await value(doc, info?.get(key));
    return ArrayBuffer.isView(raw) ? stringText(raw).trim() : '';
  };
  const [title, author, subject, keywords, creator, producer, created, modified] = await Promise.all(
    ['Title', 'Author', 'Subject', 'Keywords', 'Creator', 'Producer', 'CreationDate', 'ModDate'].map(get));
  const sizes = new Map();
  for (const page of await pages(doc)) {
    const key = `${Math.round((page.crop[2] - page.crop[0]) * 10) / 10}×${Math.round((page.crop[3] - page.crop[1]) * 10) / 10}`;
    sizes.set(key, (sizes.get(key) || 0) + 1);
  }
  return {title, author, subject, keywords, creator, producer, created: dateString(created), modified: dateString(modified),
    pages: (await pages(doc)).length, version: doc.version, sizes: [...sizes].map(([size, count]) => ({size, count, landscape: Number(size.split('×')[0]) > Number(size.split('×')[1])}))};
}

// Several files in the order given. The first file's title and author are kept for the result.
async function mergePDFs(files) {
  const items = [];
  let first = null;
  for (const file of files) {
    const doc = await openDoc(file);
    if (first === null) first = await value(doc, doc.trailer.get('Info'));
    for (const page of await pages(doc)) items.push({doc, page});
  }
  if (items.length > 2000) throw new PDFError('toolarge');
  return compose(items, newInfo(first, PRODUCER()));
}

// One file cut into pieces. Each piece says its name, where it starts and how many pages it has. Names
// stay in plain letters, because they
// go into a ZIP, where tools read other writing systems differently.
async function splitPDF(file, mode, arg) {
  const doc = await openDoc(file), list = await pages(doc), total = list.length;
  const info = await value(doc, doc.trailer.get('Info'));
  const groups = [];
  if (mode === 'pages') groups.push(['selected-pages.pdf', [...pageSpec(arg, total)].sort((a, b) => a - b).map(i => list[i]), 0]);
  else if (mode === 'one') list.forEach((page, i) => groups.push([`page-${i + 1}.pdf`, [page], i]));
  else if (mode === 'every') {
    const step = Number(arg);
    if (!(Number.isInteger(step) && step >= 1 && step <= total)) throw new PDFError('number');
    for (let i = 0; i < total; i += step) groups.push([`pages-${i + 1}-${Math.min(total, i + step)}.pdf`, list.slice(i, i + step), i]);
  } else {
    // Cuts are page numbers; a new file starts after each of them.
    let start = 0;
    for (const cut of [...pageSpec(arg, total)].sort((a, b) => a - b)) {
      if (cut + 1 > start) groups.push([`pages-${start + 1}-${cut + 1}.pdf`, list.slice(start, cut + 1), start]);
      start = cut + 1;
    }
    if (start < total) groups.push([`pages-${start + 1}-${total}.pdf`, list.slice(start), start]);
  }
  if (groups.length > 200) throw new PDFError('toomany');
  return await Promise.all(groups.map(async ([name, chosen, from]) => ({name, from, count: chosen.length,
    blob: await compose(chosen.map(page => ({doc, page})), newInfo(info, PRODUCER()))})));
}

// The same pages in a new order; pages left out of the order are dropped. A file already opened by the
// page list of a tool is used as it is and left as it is, so it is not read twice and can be arranged
// again. A page may be in the order more than once. Pages may be turned at the same time: the turn is
// given for each place in the order, in degrees, so one copy of a page can stand differently from another.
async function organizePDF(file, order, turns = new Map()) {
  const doc = file?.xref ? file : await openDoc(file), list = await pages(doc);
  const items = order.map((i, at) => ({doc, page: turns.has(at) ? {...list[i], rotate: (list[i].rotate + turns.get(at)) % 360} : list[i]}));
  if (!items.length) throw new PDFError('pages');
  return compose(items, newInfo(await value(doc, doc.trailer.get('Info')), PRODUCER()));
}

// Turns chosen pages clockwise. The turn is recorded on the page itself, so nothing is redrawn.
async function rotatePDF(file, degrees, spec) {
  const doc = file?.xref ? file : await openDoc(file), chosen = pageSpec(spec, (await pages(doc)).length);
  return rewrite(doc, async () => {
    for (const [i, page] of (await pages(doc)).entries()) if (!spec.trim() || chosen.has(i)) page.dict.set('Rotate', (page.rotate + degrees) % 360);
  });
}

// New values for the information dictionary. An empty field is removed from the file.
async function setInfoPDF(file, fields) {
  return rewrite(await openDoc(file), async doc => {
    const info = await infoOf(doc);
    for (const [key, text] of Object.entries(fields)) if (String(text).trim()) info.set(key, textBytes(String(text).trim()));
    else info.delete(key);
    info.set('ModDate', textBytes(pdfDate()));
  });
}

// ---- Several pages on one sheet ------------------------------------------------------

// Joins byte arrays into one.
function concatBytes(list) {
  const out = new Uint8Array(list.reduce((n, part) => n + part.length, 0));
  let at = 0;
  for (const part of list) { out.set(part, at); at += part.length; }
  return out;
}
// The drawing commands of a page, decoded and in order.
async function contentOf(doc, page) {
  const contents = await value(doc, page.dict.get('Contents'));
  const parts = [];
  for (const item of Array.isArray(contents) ? contents : contents ? [contents] : []) {
    const part = await value(doc, item);
    const data = part?.stream ? await streamData(doc, part) : null;
    if (!data) throw new PDFError('damaged');
    parts.push(data, new Uint8Array([10]));
  }
  return concatBytes(parts);
}

// A handout sheet: two, four, six, nine or sixteen pages on A4, A3 or Letter paper. Each source page
// becomes a form that is placed in its cell, so text and pictures stay as sharp as before. Links and
// form fields on the pages are not carried over, because they would point to the wrong places.
async function nupPDF(file, per, across, paper, landscape) {
  const doc = file?.xref ? file : await openDoc(file), list = await pages(doc);
  const grid = {2: across ? [2, 1] : [1, 2], 4: [2, 2], 6: across ? [3, 2] : [2, 3], 9: [3, 3], 16: [4, 4]}[per];
  const size = {a4: [595.28, 841.89], a3: [841.89, 1190.55], letter: [612, 792]}[paper];
  if (!grid || !size) throw new PDFError('number');
  const [width, height] = landscape ? [size[1], size[0]] : size;
  const [cols, rows] = grid, margin = 18, gap = 12;
  const cellW = (width - 2 * margin - (cols - 1) * gap) / cols, cellH = (height - 2 * margin - (rows - 1) * gap) / rows;
  const sheets = [];
  for (let i = 0; i < list.length; i += per) {
    const forms = new Map(), commands = [];
    for (const [k, page] of list.slice(i, i + per).entries()) {
      // Across the sheet first, or down it first.
      const slot = across ? k : k % rows * cols + Math.floor(k / rows);
      const cx = margin + slot % cols * (cellW + gap), cy = height - margin - (Math.floor(slot / cols) + 1) * cellH - Math.floor(slot / cols) * gap;
      const w = page.crop[2] - page.crop[0], h = page.crop[3] - page.crop[1];
      const shownW = page.rotate % 180 ? h : w, shownH = page.rotate % 180 ? w : h;
      const scale = Math.min(cellW / shownW, cellH / shownH);
      const ox = cx + (cellW - shownW * scale) / 2, oy = cy + (cellH - shownH * scale) / 2;
      const [x1, y1, x2, y2] = page.crop;
      // The page's own turn is part of the matrix that places its form.
      const matrix = {
        0: [scale, 0, 0, scale, ox - x1 * scale, oy - y1 * scale],
        90: [0, -scale, scale, 0, ox - y1 * scale, oy + x2 * scale],
        180: [-scale, 0, 0, -scale, ox + x2 * scale, oy + y2 * scale],
        270: [0, scale, -scale, 0, ox + y2 * scale, oy - x1 * scale],
      }[page.rotate];
      forms.set('Page' + k, stream(new Map([['Type', new Name('XObject')], ['Subtype', new Name('Form')], ['BBox', page.crop],
        ['Resources', page.dict.has('Resources') ? page.dict.get('Resources') : page.resources]]), await contentOf(doc, page)));
      commands.push(`q ${matrix.map(pdfNumber).join(' ')} cm /Page${k} Do Q`);
    }
    const box = [0, 0, width, height];
    sheets.push({doc, page: {ref: null, media: box, crop: box, rotate: 0, dict: new Map([
      ['Type', new Name('Page')], ['MediaBox', box], ['Resources', new Map([['XObject', forms]])],
      ['Contents', stream(new Map(), new TextEncoder().encode(commands.join('\n')))]])}});
  }
  return compose(sheets, newInfo(await value(doc, doc.trailer.get('Info')), PRODUCER()));
}

// ---- Fonts: which character each code stands for, and how wide it draws -----------------

// Names of glyphs that are not plain letters, for fonts that say how they are encoded.
const GLYPHS = {period: '.', comma: ',', colon: ':', semicolon: ';', question: '?', exclam: '!', quotesingle: "'", quotedbl: '"',
  parenleft: '(', parenright: ')', bracketleft: '[', bracketright: ']', braceleft: '{', braceright: '}', hyphen: '-', plus: '+',
  equal: '=', asterisk: '*', numbersign: '#', percent: '%', slash: '/', backslash: '\\', underscore: '_', bar: '|', less: '<',
  greater: '>', dollar: '$', at: '@', ampersand: '&', asciitilde: '~', asciicircum: '^', grave: '`', space: ' ',
  zero: '0', one: '1', two: '2', three: '3', four: '4', five: '5', six: '6', seven: '7', eight: '8', nine: '9',
  quoteright: '’', quoteleft: '‘', quotedblleft: '“', quotedblright: '”', quotesinglbase: '‚', quotedblbase: '„', endash: '–',
  emdash: '—', ellipsis: '…', bullet: '•', periodcentered: '·', dagger: '†', daggerdbl: '‡', section: '§', paragraph: '¶',
  copyright: '©', registered: '®', trademark: '™', degree: '°', plusminus: '±', multiply: '×', divide: '÷', minus: '−',
  onehalf: '½', onequarter: '¼', threequarters: '¾', onesuperior: '¹', twosuperior: '²', threesuperior: '³', ordfeminine: 'ª',
  ordmasculine: 'º', guillemotleft: '«', guillemotright: '»', guilsinglleft: '‹', guilsinglright: '›', florin: 'ƒ', fraction: '⁄',
  yen: '¥', sterling: '£', cent: '¢', euro: '€', currency: '¤', exclamdown: '¡', questiondown: '¿', brokenbar: '¦', logicalnot: '¬',
  mu: 'µ', fi: 'ﬁ', fl: 'ﬂ', ff: 'ﬀ', ffi: 'ﬃ', ffl: 'ﬄ', oslash: 'ø', Oslash: 'Ø', aring: 'å', Aring: 'Å', ae: 'æ', AE: 'Æ',
  oe: 'œ', OE: 'Œ', ssharp: 'ß', eth: 'ð', Eth: 'Ð', thorn: 'þ', Thorn: 'Þ', dotlessi: 'ı', germandbls: 'ß'};
// A letter with an accent in its name, such as eacute, is the letter followed by a combining mark.
const ACCENTS = {acute: 0x301, grave: 0x300, circumflex: 0x302, tilde: 0x303, dieresis: 0x308, umlaut: 0x308, ring: 0x30a,
  cedilla: 0x327, macron: 0x304, breve: 0x306, caron: 0x30c, dotaccent: 0x307, hungarumlaut: 0x30b, ogonek: 0x328,
  slash: 0x338, stroke: 0x338};

// The character a glyph name stands for, or null when it is not known.
function glyphUnicode(name) {
  if (GLYPHS[name] !== undefined) return GLYPHS[name];
  // uniXXXX, uXXXX and uXXXXYYYY name a character by its code point.
  const uni = /^u(?:ni)?([0-9A-Fa-f]{4})(?:_?([0-9A-Fa-f]{4}))?$/.exec(name);
  if (uni) return String.fromCodePoint(parseInt(uni[1], 16)) + (uni[2] ? String.fromCodePoint(parseInt(uni[2], 16)) : '');
  if (/^[A-Za-z]$/.test(name)) return name;
  for (const [accent, mark] of Object.entries(ACCENTS)) {
    if (name.length <= accent.length || !name.endsWith(accent)) continue;
    const base = glyphUnicode(name.slice(0, -accent.length));
    if (base && [...base].length === 1) return base + String.fromCodePoint(mark);
  }
  return null;
}

const fromHex = hex => { const out = new Uint8Array(hex.length >> 1); for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.substr(i * 2, 2), 16) || 0; return out; };
const UTF16 = bytes => new TextDecoder('utf-16be').decode(bytes);

// A ToUnicode table maps codes to UTF-16 text, one at a time or in runs.
function parseToUnicode(text) {
  const map = new Map();
  for (const block of text.matchAll(/beginbfchar([\s\S]*?)endbfchar/g))
    for (const pair of block[1].matchAll(/<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>/g)) map.set(parseInt(pair[1], 16), UTF16(fromHex(pair[2])));
  for (const block of text.matchAll(/beginbfrange([\s\S]*?)endbfrange/g))
    for (const run of block[1].matchAll(/<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>\s*(<([0-9A-Fa-f]+)>|\[([^\]]*)\])/g)) {
      const from = parseInt(run[1], 16), to = parseInt(run[2], 16);
      if (to < from || to - from > 65535) continue;
      if (run[3]) {
        // One destination is given: it goes up by one for each code in the run.
        const codes = Array.from(UTF16(fromHex(run[4])), ch => ch.codePointAt(0));
        for (let i = 0; i <= to - from; i++) {
          const value = [...codes];
          value[value.length - 1] += i;
          map.set(from + i, String.fromCodePoint(...value));
        }
      } else for (const [i, item] of [...run[5].matchAll(/<([0-9A-Fa-f]+)>/g)].entries()) if (from + i <= to) map.set(from + i, UTF16(fromHex(item[1])));
    }
  return map;
}
// The widths of the codes in a character map, such as 2 for Identity-H or 1 and 2 for a mixed map.
function codeWidths(text) {
  const widths = [...text.matchAll(/begincodespacerange([\s\S]*?)endcodespacerange/g)]
    .flatMap(block => [...block[1].matchAll(/<([0-9A-Fa-f]+)>/g)].map(m => m[1].length / 2));
  return [...new Set(widths)].sort((a, b) => b - a);
}

async function baseEncoding(name) {
  const table = new Array(256).fill('');
  const raw = Uint8Array.from({length: 256}, (_, i) => i);
  if (name === 'WinAnsiEncoding') { const decoded = new TextDecoder('windows-1252').decode(raw); for (let i = 0; i < 256; i++) table[i] = decoded[i]; }
  else if (name === 'MacRomanEncoding') { const decoded = new TextDecoder('macintosh').decode(raw); for (let i = 0; i < 256; i++) table[i] = decoded[i]; }
  else if (name === 'PDFDocEncoding') for (let i = 0; i < 256; i++) table[i] = stringText(Uint8Array.of(i));
  else {
    // StandardEncoding, which is also the fallback for fonts that do not say.
    for (let i = 32; i < 127; i++) table[i] = String.fromCharCode(i);
    const special = {39: '’', 96: '‘', 161: '¡', 162: '¢', 163: '£', 164: '⁄', 165: '¥', 166: 'ƒ', 167: '§', 168: '¤', 169: '’',
      170: '“', 171: '«', 172: '‹', 173: 'ﬁ', 174: 'ﬂ', 177: '–', 178: '†', 179: '‡', 180: '•', 181: '…', 182: '‰'};
    for (const [code, ch] of Object.entries(special)) table[code] = ch;
  }
  return table;
}

// Widths of a composite font: c w, c [w ...] or c1 c2 w, as a lookup by code.
function cidWidths(list, fallback) {
  const ranges = [];
  for (let i = 0; i < list.length;) {
    const c = Number(list[i]);
    if (Array.isArray(list[i + 1])) { list[i + 1].forEach((w, k) => ranges.push([c + k, c + k, Number(w)])); i += 2; }
    else if (Array.isArray(list[i + 2])) { for (let k = 0; k <= Number(list[i + 1]) - c; k++) ranges.push([c + k, c + k, Number(list[i + 2][k])]); i += 3; }
    else if (list.length >= i + 3) { ranges.push([c, Number(list[i + 1]), Number(list[i + 2])]); i += 3; }
    else break;
  }
  ranges.sort((a, b) => a[0] - b[0]);
  return code => {
    let low = 0, high = ranges.length - 1;
    while (low <= high) {
      const mid = low + high >> 1, range = ranges[mid];
      if (code < range[0]) high = mid - 1;
      else if (code > range[1]) low = mid + 1;
      else return range[2];
    }
    return fallback;
  };
}

// Everything a font needs to turn codes into characters and measure them: read(bytes) gives the
// characters and, for each, its width as a fraction of the text size.
async function fontReader(doc, font) {
  if (font.reader) return font.reader;
  const subtype = (await value(doc, font.get('Subtype')))?.value;
  const toUnicode = font.has('ToUnicode') ? await value(doc, font.get('ToUnicode')) : null;
  const unicode = toUnicode?.stream ? parseToUnicode(latin(await streamData(doc, toUnicode) || new Uint8Array())) : null;
  // A composite font reads two bytes at a time unless its character map says otherwise.
  const reader = {codes: [1], width: () => 0.5};
  if (subtype === 'Type0') {
    reader.codes = [2];
    const list = await value(doc, font.get('DescendantFonts'));
    const descendant = await value(doc, Array.isArray(list) ? list[0] : list);
    const encoding = await value(doc, font.get('Encoding'));
    const name = encoding instanceof Name ? encoding.value : '';
    if (encoding?.stream || encoding instanceof Map) {
      const data = encoding.stream ? await streamData(doc, encoding) : null;
      if (data) reader.codes = codeWidths(latin(data));
    }
    const w = await value(doc, descendant?.get('W'));
    const width = cidWidths(Array.isArray(w) ? w : [], Number(await value(doc, descendant?.get('DW'))) || 1000);
    reader.width = code => width(code) / 1000;
    reader.read = bytes => {
      const out = [], one = reader.codes.length === 1 ? reader.codes[0] : 0;
      const combine = (at, n) => { let c = 0; for (let k = 0; k < n; k++) c = c << 8 | bytes[at + k]; return c; };
      for (let i = 0; i < bytes.length;) {
        let size = one, code = null, text;
        // With codes of more than one length, the longest that the table knows is taken.
        if (!size) for (const n of reader.codes) {
          if (i + n > bytes.length) continue;
          const c = combine(i, n);
          if (unicode?.has(c)) { size = n; code = c; text = unicode.get(c); break; }
        }
        // A code the table does not know takes the usual length, so the codes after it are still found.
        if (code === null) { size = size || reader.codes[0] || 2; code = combine(i, size); }
        if (text === undefined) text = unicode?.get(code);
        // The Unicode maps of the GB standard name the character itself.
        if (text === undefined && /^UniGB-UCS2/.test(name)) text = String.fromCharCode(code);
        out.push({code, text: text ?? '', width: reader.width(code)});
        i += size;
      }
      return out;
    };
  } else {
    const first = Number(await value(doc, font.get('FirstChar'))) || 0, list = await value(doc, font.get('Widths'));
    const widths = Array.isArray(list) ? list.map(Number) : [], fallback = 500;
    const matrix = await value(doc, font.get('FontMatrix'));
    // A Type 3 font measures in its own units; the others in thousandths of the text size.
    const scale = subtype === 'Type3' && Array.isArray(matrix) && matrix[0] ? 1 / matrix[0] / 1000 : 1;
    let encoding = await value(doc, font.get('Encoding'));
    let table = await baseEncoding(encoding instanceof Name ? encoding.value : '');
    const glyphs = new Map();
    if (encoding instanceof Map) {
      table = await baseEncoding((await value(doc, encoding.get('BaseEncoding')))?.value || '');
      const differences = await value(doc, encoding.get('Differences'));
      if (Array.isArray(differences)) for (let i = 0, code = 0; i < differences.length; i++) {
        const item = await value(doc, differences[i]);
        if (typeof item === 'number') code = item;
        else if (item instanceof Name) { table[code] = glyphUnicode(item.value) ?? ''; glyphs.set(code, item.value); code++; }
      }
    }
    // A Type 3 font says how wide a glyph is at the start of the drawing commands of that glyph.
    const own = new Map();
    if (subtype === 'Type3' && !widths.length) {
      const procs = await value(doc, font.get('CharProcs'));
      if (procs instanceof Map) for (const [code, glyph] of glyphs) {
        const proc = await value(doc, procs.get(glyph));
        const data = proc?.stream ? await streamData(doc, proc) : null;
        const m = data ? /^\s*(-?[\d.]+)\s+(-?[\d.]+)\s+(?:-?[\d.]+\s+){0,4}d[01]\b/.exec(latin(data).slice(0, 200)) : null;
        if (m) own.set(code, Number(m[1]));
      }
    }
    reader.width = code => (widths[code - first] ?? own.get(code) ?? fallback) / 1000 * scale;
    reader.read = bytes => [...bytes].map(code => ({code, text: unicode?.get(code) ?? table[code] ?? '', width: reader.width(code)}));
  }
  font.reader = reader;
  return reader;
}

// ---- Text out of a PDF -----------------------------------------------------------------
// The words on a page come from text operators in its content. Each operator names a font, which
// says which character every code stands for and how wide it is; positions decide where a space or
// a new line goes.

const OPERATORS = new Set('b B b* B* BDC BMC BI BT BX c cm CS cs d d0 d1 DP Do EI EMC ET EX f F f* G g gs h i ID j J K k l M m MP n q Q re RG rg ri s S SC sc SCN scn sh T* Tc Td TD Tf Tj TJ TL Tm Tr Ts Tw TZ v W W* w y'.split(' '));
const IDENTITY = [1, 0, 0, 1, 0, 0];
// A glyph sometimes comes out as a radical or an old ligature where the plain character is meant: the
// Kangxi radicals and the radicals beside them, and the ligatures of the Latin series. Those few are
// changed into what a reader expects; everything else stays as it is.
const plain = text => text.replace(/[\u2e80-\u2fdf\ufb00-\ufb06]/g, ch => ch.normalize('NFKC'));
// Two matrices as PDF writes them: the first is applied after the second.
const multiply = (m, n) => [m[0] * n[0] + m[1] * n[2], m[0] * n[1] + m[1] * n[3], m[2] * n[0] + m[3] * n[2], m[2] * n[1] + m[3] * n[3],
  m[4] * n[0] + m[5] * n[2] + n[4], m[4] * n[1] + m[5] * n[3] + n[5]];

// Reads the drawing commands of one stream and records every run of text with its position.
async function readContent(doc, src, ctm, resources, out, depth) {
  const lexer = new Lexer(src, 0), stack = [ctm], fonts = new Map(), marks = [];
  let operands = [], tm = IDENTITY, tlm = IDENTITY, font = null, size = 0, spacing = 0, word = 0, scaling = 1, leading = 0;
  for (;;) {
    let token;
    try { token = lexer.value(); } catch { break; }
    // A name that is not an operator is an operand, like the font in "Tf" or the state in "gs".
    if (!(token instanceof Name) || !OPERATORS.has(token.value)) {
      if (token !== CLOSED) { operands.push(token); if (operands.length > 64) operands.shift(); }
      continue;
    }
    const op = token.value, top = operands[operands.length - 1], numeric = n => Number(operands[operands.length - n]) || 0;
    const nextLine = () => { tm = tlm = multiply([1, 0, 0, 1, 0, -leading], tlm); };
    if (op === 'q') stack.push(stack[stack.length - 1]);
    else if (op === 'Q') { if (stack.length > 1) stack.pop(); }
    else if (op === 'cm' && operands.length >= 6) stack[stack.length - 1] = multiply(operands.slice(-6).map(Number), stack[stack.length - 1]);
    else if (op === 'BT') tm = tlm = IDENTITY;
    else if (op === 'Tf' && operands.length >= 2) { font = await fontOf(doc, resources, fonts, operands[operands.length - 2]); size = Number(top) || 0; }
    else if (op === 'Tc') spacing = numeric(1);
    else if (op === 'Tw') word = numeric(1);
    else if (op === 'Tz') scaling = numeric(1) / 100;
    else if (op === 'TL') leading = numeric(1);
    else if (op === 'Td' && operands.length >= 2) tm = tlm = multiply([1, 0, 0, 1, numeric(2), numeric(1)], tlm);
    else if (op === 'TD' && operands.length >= 2) { leading = -numeric(1); tm = tlm = multiply([1, 0, 0, 1, numeric(2), numeric(1)], tlm); }
    else if (op === 'Tm' && operands.length >= 6) tm = tlm = operands.slice(-6).map(Number);
    else if (op === 'T*') nextLine();
    else if (op === '"' && operands.length >= 3) { word = numeric(3); spacing = numeric(2); nextLine(); show(top); }
    else if (op === "'" && operands.length) { nextLine(); show(top); }
    else if (op === 'Tj' && operands.length) show(top);
    else if (op === 'TJ' && Array.isArray(top)) for (const item of top) {
      // A number in the array moves the pen: positive back, negative forward.
      if (ArrayBuffer.isView(item)) show(item);
      else if (typeof item === 'number') tm = multiply([1, 0, 0, 1, -item / 1000 * scaling * size, 0], tm);
    }
    else if (op === 'Do' && top instanceof Name && depth < 12) {
      // Text inside a form is read with the form's own placement and resources.
      const xobjects = await value(doc, resources?.get('XObject'));
      const form = await value(doc, xobjects instanceof Map ? xobjects.get(top.value) : null);
      const data = form?.stream && (await value(doc, form.dict.get('Subtype')))?.value === 'Form' ? await streamData(doc, form) : null;
      if (data) {
        const matrix = await value(doc, form.dict.get('Matrix'));
        const inner = form.dict.has('Resources') ? await value(doc, form.dict.get('Resources')) : resources;
        await readContent(doc, latin(data), multiply(Array.isArray(matrix) ? matrix.map(Number) : IDENTITY, stack[stack.length - 1]), inner, out, depth + 1);
      }
    }
    else if (op === 'BMC') marks.push({from: out.length});
    else if (op === 'BDC' && operands.length >= 2) {
      // Marked content may say what its text really is, for glyphs that would not tell.
      let props = top instanceof Name ? (await value(doc, resources?.get('Properties')))?.get(top.value) : top;
      props = await value(doc, props);
      const actual = props instanceof Map && props.has('ActualText') ? await value(doc, props.get('ActualText')) : null;
      marks.push({from: out.length, text: ArrayBuffer.isView(actual) ? stringText(actual) : null});
    }
    else if (op === 'EMC') {
      // What was read inside is replaced by that text, as one run that reaches as far as the last glyph did.
      const mark = marks.pop();
      if (mark?.text && out.length > mark.from) {
        const first = out[mark.from], last = out[out.length - 1];
        const reach = (last.x + last.along[0] * last.advance - first.x) * first.along[0] + (last.y + last.along[1] * last.advance - first.y) * first.along[1];
        out.splice(mark.from, out.length - mark.from, {...first, text: mark.text, advance: reach});
      }
    }
    else if (op === 'ID') {
      // An inline image follows with binary data. Its length was given among the entries before this marker.
      const at = operands.findIndex(item => item instanceof Name && item.value === 'L');
      skipInline(lexer, at >= 0 ? Number(operands[at + 1]) : NaN);
    }
    operands = [];
  }
  // One run of text: where it starts, which way it runs, how tall the letters are and how far it reaches.
  function show(bytes) {
    if (!font || !size || !bytes?.length) return;
    const matrix = multiply(tm, stack[stack.length - 1]);
    const wide = Math.hypot(matrix[0], matrix[1]) || 1, tall = Math.hypot(matrix[2], matrix[3]) || 1;
    const glyphs = font.read(bytes);
    let moved = 0, reached = 0;
    for (const g of glyphs) {
      // How far the pen moves in the text space: the share of the letter height, the letter spacing, and
      // the word spacing for a blank.
      const step = g.width * scaling * size + spacing + (g.code === 32 ? word : 0);
      moved += step;
      reached += step * wide;
    }
    out.push({x: matrix[4], y: matrix[5], along: [matrix[0] / wide, matrix[1] / wide], across: [matrix[2] / tall, matrix[3] / tall],
      size: size * tall, advance: reached, text: plain(glyphs.map(g => g.text).join(''))});
    tm = multiply([1, 0, 0, 1, moved, 0], tm);
  }
}
// Steps over an inline image. Its data has no markers of its own, so the length that was given is
// used when there is one, and otherwise the end marker is searched for after a whitespace.
function skipInline(lexer, length) {
  if (lexer.src[lexer.at] === '\r') lexer.at++;
  if (lexer.src[lexer.at] === '\n') lexer.at++;
  if (Number.isFinite(length) && length >= 0) { lexer.at += length; return; }
  const rest = lexer.src.slice(lexer.at), end = rest.search(/\sEI(\s|$)/);
  lexer.at += end < 0 ? rest.length : end + 1;
}
async function fontOf(doc, resources, fonts, name) {
  const key = name instanceof Name ? name.value : String(name);
  if (!fonts.has(key)) {
    const table = await value(doc, resources?.get('Font'));
    const font = await value(doc, table instanceof Map ? table.get(key) : null);
    fonts.set(key, font instanceof Map ? await fontReader(doc, font) : null);
  }
  return fonts.get(key);
}

// Runs of text become lines: a new line starts when the baseline moves, and a space goes in where a
// gap along the baseline is wider than a fraction of the letter height.
function toLines(pieces) {
  const lines = [];
  let last = null;
  for (const piece of pieces) {
    if (!piece.text) continue;
    let fresh = true, gap = 0, off = 0;
    // Two runs join when they run the same way and sit on the same baseline.
    if (last && piece.along[0] * last.along[0] + piece.along[1] * last.along[1] > 0.9) {
      const dx = piece.x - (last.x + last.along[0] * last.advance), dy = piece.y - (last.y + last.along[1] * last.advance);
      gap = dx * last.along[0] + dy * last.along[1];
      off = dx * last.across[0] + dy * last.across[1];
      fresh = Math.abs(off) > Math.max(0.5 * last.size, 2);
    }
    if (fresh) {
      // A step far taller than the letters separates paragraphs.
      if (last && off && Math.abs(off) > 2.1 * last.size) lines.push('');
      lines.push(piece.text);
    } else if (gap > 0.17 * last.size && !/^\s/.test(piece.text) && !/\s$/.test(lines[lines.length - 1])) lines[lines.length - 1] += ' ' + piece.text;
    else lines[lines.length - 1] += piece.text;
    last = piece;
  }
  return lines;
}

// The text of chosen pages, in the order the drawing commands write it. A form feed separates pages.
async function textOfPDF(file, spec) {
  const doc = await openDoc(file), all = await pages(doc);
  const chosen = spec.trim() ? [...pageSpec(spec, all.length)].sort((a, b) => a - b) : all.map((_, i) => i);
  const result = [];
  for (const i of chosen) {
    const page = all[i], pieces = [];
    const resources = page.dict.has('Resources') ? await value(doc, page.dict.get('Resources')) : page.resources;
    await readContent(doc, latin(await contentOf(doc, page)), IDENTITY, resources, pieces, 0);
    result.push(toLines(pieces).join('\n').replace(/\n{3,}/g, '\n\n'));
  }
  return {text: result.join('\n\f\n'), pages: chosen.length};
}

// ---- Pictures inside a PDF ------------------------------------------------------------
// A PDF keeps each picture as an object of its own, wherever it is drawn: on a page, inside a form
// or a pattern. Masks are pictures too, but they are left alone, because they carry transparency.

// Every picture that is not a mask, in object order.
async function imageObjects(doc) {
  const images = new Map(), masks = new Set();
  for (const num of new Set([...doc.xref.keys(), ...(doc.scanned || new Map()).keys()])) {
    if (doc.xref.get(num)?.free) continue;
    const body = await doc.load(num);
    if (!body?.stream || (await value(doc, body.dict.get('Subtype')))?.value !== 'Image') continue;
    images.set(num, body);
    for (const key of ['SMask', 'Mask']) if (body.dict.get(key) instanceof Ref) masks.add(body.dict.get(key).num);
  }
  for (const num of masks) images.delete(num);
  // A stencil mask and a picture with a colour-key mask cannot be drawn as a plain picture.
  for (const [num, image] of images) if (image.dict.get('ImageMask') === true || Array.isArray(image.dict.get('Mask'))) images.delete(num);
  return images;
}
// The first page that draws each picture, looking through forms when a picture is inside one.
async function imagePages(doc, images) {
  const first = new Map();
  const walk = async (resources, index, depth) => {
    const xobjects = await value(doc, resources?.get('XObject'));
    if (!(xobjects instanceof Map) || depth > 8) return;
    for (const ref of xobjects.values()) {
      if (!(ref instanceof Ref) || first.has(ref.num)) continue;
      first.set(ref.num, index);
      if (images.has(ref.num)) continue;
      const form = await doc.load(ref.num);
      if (form?.stream && (await value(doc, form.dict.get('Subtype')))?.value === 'Form') walk(await value(doc, form.dict.get('Resources')), index, depth + 1);
    }
  };
  for (const [index, page] of (await pages(doc)).entries()) walk(await value(doc, page.dict.has('Resources') ? page.dict.get('Resources') : page.resources), index, 0);
  return first;
}

const DECODABLE = new Set(['FlateDecode', 'LZWDecode', 'ASCIIHexDecode', 'ASCII85Decode', 'RunLengthDecode']);
// How a picture can be opened: as a JPEG straight from its bytes, as plain samples, or not at all.
async function pictureKind(doc, image) {
  const filter = await value(doc, image.dict.get('Filter'));
  const list = filter instanceof Name ? [filter.value] : Array.isArray(filter) ? filter.filter(f => f instanceof Name).map(f => f.value) : [];
  if (list.length === 1 && list[0] === 'DCTDecode') return 'jpeg';
  if (list.every(f => DECODABLE.has(f))) return 'samples';
  return null;
}

// How samples of one colour space become red, green and blue.
async function colourSpace(doc, space) {
  const resolved = await value(doc, space);
  const name = resolved instanceof Name ? resolved.value : Array.isArray(resolved) && resolved[0] instanceof Name ? resolved[0].value : '';
  const gray = {components: 1, paint: (out, at, [v]) => { out[at] = out[at + 1] = out[at + 2] = v; out[at + 3] = 255; }};
  if (name === 'DeviceGray' || name === 'G' || name === 'CalGray') return gray;
  if (name === 'DeviceRGB' || name === 'RGB' || name === 'CalRGB') return {components: 3, paint: (out, at, [r, g, b]) => { out[at] = r; out[at + 1] = g; out[at + 2] = b; out[at + 3] = 255; }};
  if (name === 'DeviceCMYK' || name === 'CMYK') return {components: 4, paint: (out, at, [c, m, y, k]) => {
    out[at] = (255 - c) * (255 - k) / 255; out[at + 1] = (255 - m) * (255 - k) / 255; out[at + 2] = (255 - y) * (255 - k) / 255; out[at + 3] = 255; }};
  if (name === 'ICCBased') {
    // The profile is a stream; its count of components says which of the usual spaces it matches.
    const profile = await value(doc, resolved[1]), meta = profile?.stream ? profile.dict : profile;
    const n = Number(await value(doc, meta?.get('N')));
    return colourSpace(doc, new Name(n === 1 ? 'DeviceGray' : n === 4 ? 'DeviceCMYK' : 'DeviceRGB'));
  }
  if (name === 'Indexed') {
    const base = await colourSpace(doc, resolved[1]), high = Math.min(255, Number(await value(doc, resolved[2])) || 0);
    const table = await value(doc, resolved[3]);
    const palette = ArrayBuffer.isView(table) ? table : table?.stream ? await streamData(doc, table) : null;
    if (!palette) throw new PDFError('damaged');
    const entries = Array.from({length: high + 1}, (_, i) => Array.from({length: base.components}, (_, k) => palette[i * base.components + k] ?? 0));
    return {components: 1, paint: (out, at, [v]) => base.paint(out, at, entries[v] || entries[0])};
  }
  if (name === 'Separation' || name === 'DeviceN') {
    // A printing ink. Its tint is shown as the same tint of gray.
    return {components: Array.isArray(await value(doc, resolved[1])) ? (await value(doc, resolved[1])).length : 1,
      paint: (out, at, values) => { out[at] = out[at + 1] = out[at + 2] = 255 - Math.max(...values); out[at + 3] = 255; }};
  }
  throw new PDFError('damaged');
}
// Plain samples of a picture, decoded, as image data.
async function sampleImage(doc, image) {
  const dict = image.dict, w = Number(dict.get('Width')), h = Number(dict.get('Height')), bits = Number(dict.get('BitsPerComponent')) || 8;
  const data = await streamData(doc, image);
  if (!data || !(w * h > 0) || w * h > 24e6 || bits > 8) throw new PDFError('damaged');
  const space = await colourSpace(doc, dict.get('ColorSpace'));
  const out = new Uint8ClampedArray(w * h * 4), count = space.components, row = Math.ceil(w * count * bits / 8);
  const sample = at => bits === 8 ? data[at] : bits === 4 ? (data[at >> 1] >> (4 - (at & 1) * 4) & 15) * 17 : bits === 2 ? (data[at >> 2] >> (2 - (at & 3) * 2) & 3) * 85 : (data[at >> 3] >> (7 - (at & 7)) & 1) * 255;
  const values = new Array(count);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    for (let k = 0; k < count; k++) values[k] = sample(y * row + x * count + k);
    space.paint(out, (y * w + x) * 4, values);
  }
  return new ImageData(out, w, h);
}
// The mask that carries the transparency of a picture, when it has one: gray samples of the same
// subject. A mask of a mask, or one that is itself cut out, is left alone, and the picture is taken
// without it.
async function softMask(doc, image) {
  const entry = image.dict.get('SMask');
  if (!(entry instanceof Ref)) return null;
  const mask = await doc.load(entry.num);
  if (!mask?.stream || (await value(doc, mask.dict.get('Subtype')))?.value !== 'Image' || mask.dict.get('ImageMask') === true || mask.dict.has('Mask') || mask.dict.has('SMask')) return null;
  return {num: entry.num, stream: mask};
}
// A picture as something that can be drawn: a bitmap for a JPEG, a canvas for plain samples.
async function openPicture(doc, image, kind) {
  if (kind === 'samples') {
    const c = canvas(image.dict.get('Width'), image.dict.get('Height'));
    c.getContext('2d').putImageData(await sampleImage(doc, image), 0, 0);
    return c;
  }
  const blob = new Blob([image.raw], {type: 'image/jpeg'});
  // A picture is stored the right way up, so an orientation tag inside it is ignored.
  try { return await createImageBitmap(blob, {imageOrientation: 'none'}); } catch { return await createImageBitmap(blob); }
}
// A picture on a canvas, scaled down when it is larger than the side given. A picture with a mask of
// its own keeps its transparency: the mask, scaled the same way, becomes the transparency of the canvas.
async function pictureCanvas(doc, image, kind, maxSide) {
  const picture = await openPicture(doc, image, kind);
  const scale = Math.min(1, maxSide / Math.max(picture.width, picture.height));
  const c = canvas(picture.width * scale, picture.height * scale), ctx = c.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(picture, 0, 0, c.width, c.height);
  picture.close?.();
  let masked = false;
  const mask = kind ? await softMask(doc, image) : null;
  if (mask) {
    try {
      const inner = await openPicture(doc, mask.stream, await pictureKind(doc, mask.stream));
      const shade = canvas(c.width, c.height);
      shade.getContext('2d').drawImage(inner, 0, 0, shade.width, shade.height);
      inner.close?.();
      const shown = ctx.getImageData(0, 0, c.width, c.height), tone = shade.getContext('2d').getImageData(0, 0, shade.width, shade.height).data;
      // A mask may say that white hides and black shows, which is the other way round.
      const decode = await value(doc, mask.stream.dict.get('Decode'));
      const flip = Array.isArray(decode) && decode.length > 1 && Number(decode[0]) > Number(decode[1]);
      for (let i = 0; i < shown.data.length; i += 4) shown.data[i + 3] = flip ? 255 - tone[i] : tone[i];
      ctx.putImageData(shown, 0, 0);
      masked = true;
    } catch { masked = false; }
  }
  return {canvas: c, masked};
}

// ---- Making a PDF smaller, and taking its pictures out --------------------------------

// Makes a file smaller by drawing each picture again at no more than a chosen size and saving it as
// a JPEG. A picture is replaced only when that really makes it smaller. Text and lines are untouched.
async function compressPDF(file, level) {
  const [maxSide, quality] = {light: [2400, 0.82], medium: [1600, 0.72], strong: [1200, 0.58]}[level] || [1600, 0.72];
  const doc = await openDoc(file), images = await imageObjects(doc), where = await imagePages(doc, images);
  const rows = [];
  let index = 0;
  for (const [num, image] of images) {
    const kind = await pictureKind(doc, image), mask = kind ? await softMask(doc, image) : null;
    // A picture and its mask are one picture, so both count for its size.
    const before = image.raw.length + (mask ? mask.stream.raw.length : 0);
    const row = {page: (where.get(num) ?? -1) + 1, width: Number(image.dict.get('Width')), height: Number(image.dict.get('Height')), before, after: before, state: 'skipped'};
    rows.push(row);
    if (!kind) continue;
    if (++index % 3 === 1 && typeof message === 'function') message(tr(`正在处理第 ${index} 张图片，共 ${images.size} 张…`, `Picture ${index} of ${images.size}…`));
    try {
      const {canvas: c, masked} = await pictureCanvas(doc, image, kind, maxSide);
      const [width, height] = [c.width, c.height];
      const dict = new Map(image.dict);
      for (const key of ['DecodeParms', 'DP', 'Decode']) dict.delete(key);
      let bytes, shade = null;
      if (masked) {
        // A JPEG has no transparency, so a picture with a mask of its own is written as plain samples
        // with a mask of the same new size in the place of the old one.
        const data = c.getContext('2d').getImageData(0, 0, width, height).data, colour = new Uint8Array(width * height * 3), tone = new Uint8Array(width * height);
        for (let i = 0, p = 0; i < data.length; i += 4, p++) {
          colour[p * 3] = data[i];
          colour[p * 3 + 1] = data[i + 1];
          colour[p * 3 + 2] = data[i + 2];
          tone[p] = data[i + 3];
        }
        shade = await deflateZ(tone);
        bytes = await deflateZ(colour);
        dict.set('Filter', new Name('FlateDecode'));
      } else {
        const blob = await encode(c, 'image/jpeg', quality);
        bytes = new Uint8Array(await blob.arrayBuffer());
        dict.set('Filter', new Name('DCTDecode'));
      }
      c.width = c.height = 1;
      // A picture that would not get at least a tenth smaller is left exactly as it was.
      if (bytes.length + (shade ? shade.length : 0) >= before * 0.9) { row.state = 'kept'; continue; }
      dict.set('Width', width);
      dict.set('Height', height);
      dict.set('ColorSpace', new Name('DeviceRGB'));
      dict.set('BitsPerComponent', 8);
      if (shade) {
        const own = new Map(mask.stream.dict);
        for (const key of ['DecodeParms', 'DP', 'Decode']) own.delete(key);
        own.set('Filter', new Name('FlateDecode'));
        own.set('Width', width);
        own.set('Height', height);
        own.set('ColorSpace', new Name('DeviceGray'));
        own.set('BitsPerComponent', 8);
        doc.cache.set(mask.num, Promise.resolve(stream(own, shade)));
      }
      doc.cache.set(num, Promise.resolve(stream(dict, bytes)));
      Object.assign(row, {after: bytes.length + (shade ? shade.length : 0), state: 'smaller', width, height});
    } catch { row.state = 'kept'; }
  }
  return {blob: await rewrite(doc, () => {}), rows};
}

// Every picture as a file: JPEGs exactly as stored, anything else that can be opened as a PNG.
async function extractImages(file) {
  const doc = await openDoc(file), images = await imageObjects(doc), where = await imagePages(doc, images);
  const files = [], rows = [];
  let count = 0, skipped = 0, total = 0;
  for (const [num, image] of images) {
    const kind = await pictureKind(doc, image), mask = kind ? await softMask(doc, image) : null, page = (where.get(num) ?? -1) + 1;
    const row = {page, width: Number(image.dict.get('Width')), height: Number(image.dict.get('Height')), size: image.raw.length + (mask ? mask.stream.raw.length : 0), file: ''};
    let bytes = null, extension = '';
    // A JPEG comes out as it was stored, unless it has a mask of its own, which only a PNG can carry.
    if (kind === 'jpeg' && !mask) { bytes = image.raw; extension = 'jpg'; }
    else if (kind) {
      try {
        const c = (await pictureCanvas(doc, image, kind, Infinity)).canvas;
        const blob = await encode(c, 'image/png');
        c.width = c.height = 1;
        bytes = new Uint8Array(await blob.arrayBuffer());
        extension = 'png';
      } catch { bytes = null; }
    }
    if (!bytes) { skipped++; rows.push(row); continue; }
    count++;
    total += bytes.length;
    if (total > 300 * MB) throw new PDFError('toolarge');
    // Names inside a ZIP stay in plain letters: the encoding of other writing systems in ZIP files
    // is read differently by different tools.
    row.file = `${page ? 'page-' + page + '-' : ''}image-${count}.${extension}`;
    row.size = bytes.length;
    rows.push(row);
    files.push([row.file, bytes]);
  }
  if (!files.length) throw new PDFError('noimages');
  return {blob: zipStore(files), count, skipped, rows};
}

// ---- Words and marks added over the pages ---------------------------------------------
// What is added is drawn on a canvas and put into the PDF as a small picture, so any writing system
// the device can show can be used without embedding a font.

// A drawing as a PDF picture: colour samples, and a separate tone mask where pixels are see-through.
async function pictureObject(doc, c) {
  const {width, height} = c, data = c.getContext('2d').getImageData(0, 0, width, height).data;
  const colour = new Uint8Array(width * height * 3), tone = new Uint8Array(width * height);
  let seen = false, solid = true;
  for (let i = 0, p = 0; i < data.length; i += 4, p++) {
    colour[p * 3] = data[i];
    colour[p * 3 + 1] = data[i + 1];
    colour[p * 3 + 2] = data[i + 2];
    tone[p] = data[i + 3];
    if (data[i + 3]) seen = true;
    if (data[i + 3] !== 255) solid = false;
  }
  if (!seen) return null;
  const picture = async (space, bytes, extra) => {
    const dict = new Map([['Type', new Name('XObject')], ['Subtype', new Name('Image')], ['Width', width], ['Height', height],
      ['ColorSpace', new Name(space)], ['BitsPerComponent', 8], ['Filter', new Name('FlateDecode')], ...extra]);
    return doc.add(stream(dict, await deflateZ(bytes)));
  };
  const mask = solid ? null : await picture('DeviceGray', tone, []);
  return await picture('DeviceRGB', colour, mask ? [['SMask', mask]] : []);
}
// A line of text drawn at three times its size, so that it stays sharp when printed.
async function labelPicture(doc, text, style) {
  const scale = 3, px = style.size * scale, probe = canvas(8, 8), measure = probe.getContext('2d');
  const font = `${style.weight || 500} ${px}px system-ui, -apple-system, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif`;
  measure.font = font;
  const width = Math.max(4, Math.ceil(measure.measureText(text).width + px * 0.3)), height = Math.ceil(px * 1.4);
  const c = canvas(width, height), ctx = c.getContext('2d');
  ctx.font = font;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = style.colour;
  ctx.globalAlpha = style.opacity ?? 1;
  ctx.fillText(text, px * 0.15, height / 2);
  const ref = await pictureObject(doc, c);
  return ref ? {ref, size: [width / scale, height / scale]} : null;
}

// The page as it is shown: its width and height, and how a step right or up on the screen moves in
// the page's own coordinates, which are turned when the page is.
function shownAxes(page) {
  const [x1, y1, x2, y2] = page.crop, w = x2 - x1, h = y2 - y1;
  switch (page.rotate) {
    case 90: return {width: h, height: w, right: [0, 1], up: [-1, 0], origin: [x2, y1]};
    case 180: return {width: w, height: h, right: [-1, 0], up: [0, -1], origin: [x2, y2]};
    case 270: return {width: h, height: w, right: [0, -1], up: [1, 0], origin: [x1, y2]};
    default: return {width: w, height: h, right: [1, 0], up: [0, 1], origin: [x1, y1]};
  }
}
// A matrix that draws a picture with its lower left corner at a point of the shown page, turned by
// an angle there. It is written the way a PDF "cm" operator reads it.
function placement(shown, at, size, degrees = 0) {
  const turn = degrees * Math.PI / 180, cos = Math.cos(turn), sin = Math.sin(turn), [rx, ry] = shown.right, [ux, uy] = shown.up;
  const right = [rx * cos + ux * sin, ry * cos + uy * sin], up = [-rx * sin + ux * cos, -ry * sin + uy * cos];
  return [size[0] * right[0], size[0] * right[1], size[1] * up[0], size[1] * up[1],
    shown.origin[0] + at[0] * rx + at[1] * ux, shown.origin[1] + at[0] * ry + at[1] * uy];
}
// The same, with the picture centred on the point instead. Seen on the shown page, the corner of a
// turned picture sits half a turn away from its middle.
function centred(shown, middle, size, degrees = 0) {
  const turn = degrees * Math.PI / 180, cos = Math.cos(turn), sin = Math.sin(turn), [w, h] = size;
  return placement(shown, [middle[0] - w / 2 * cos + h / 2 * sin, middle[1] - w / 2 * sin - h / 2 * cos], size, degrees);
}
const command = (matrix, name) => `q ${matrix.map(pdfNumber).join(' ')} cm /${name} Do Q`;

// Adds drawing commands to the end of a page and the pictures they use to the page's resources.
// The page gets resources of its own, so pages that shared them are not changed.
async function stampPage(doc, page, commands, pictures) {
  const resources = new Map(page.dict.has('Resources') ? await value(doc, page.dict.get('Resources')) || new Map() : page.resources || new Map());
  const xobjects = new Map(await value(doc, resources.get('XObject')) || new Map());
  for (const [name, picture] of pictures) xobjects.set(name, picture.ref);
  resources.set('XObject', doc.add(xobjects));
  page.dict.set('Resources', doc.add(resources));
  // Streams drawn for one page share their drawing state, and an original stream often leaves a
  // transformation in force. It is set aside around the original content, so the added commands start
  // from the untouched state of the page.
  const contents = page.dict.get('Contents'), existing = await value(doc, contents);
  const text = source => doc.add(stream(new Map(), new TextEncoder().encode(source)));
  page.dict.set('Contents', [text('q\n'), ...(Array.isArray(existing) ? existing : existing ? [contents] : []), text('Q\n'), text(commands)]);
}

// ---- Watermarks and page numbers -------------------------------------------------------

// A mark on every chosen page: one large mark in the middle, or rows of marks across the whole page.
async function watermarkPDF(file, options) {
  const doc = file?.xref ? file : await openDoc(file), list = await pages(doc);
  const chosen = options.pages.trim() ? pageSpec(options.pages, list.length) : null, text = String(options.text).trim();
  if (!text) throw new PDFError('notext');
  return rewrite(doc, async doc => {
    let mark = null;
    for (const [index, page] of list.entries()) {
      if (chosen && !chosen.has(index)) continue;
      if (!mark) mark = await labelPicture(doc, text, {size: options.size, colour: options.colour, weight: 600, opacity: options.opacity});
      const shown = shownAxes(page), [w, h] = mark.size, commands = [];
      if (options.mode === 'center') commands.push(command(centred(shown, [shown.width / 2, shown.height / 2], [w, h], options.angle), 'Mark'));
      else {
        // Rows of marks a little apart, every other row shifted by half a step, covering the page edge to edge.
        const turn = options.angle * Math.PI / 180;
        const boxW = Math.abs(w * Math.cos(turn)) + Math.abs(h * Math.sin(turn)), boxH = Math.abs(w * Math.sin(turn)) + Math.abs(h * Math.cos(turn));
        const stepX = boxW + Math.max(40, boxW * 0.2), stepY = boxH + Math.max(56, boxH * 0.3);
        for (let row = 0, y = stepY / 2; y < shown.height + stepY / 2; row++, y += stepY)
          for (let x = (row % 2 ? stepX : 0) - stepX / 2; x < shown.width + stepX / 2; x += stepX)
            commands.push(command(centred(shown, [x, y], [w, h], options.angle), 'Mark'));
      }
      await stampPage(doc, page, commands.join('\n'), new Map([['Mark', mark]]));
    }
  });
}

// A number in a corner or at the middle of an edge of every page after the first few.
async function numberPDF(file, options) {
  const doc = file?.xref ? file : await openDoc(file), list = await pages(doc);
  return rewrite(doc, async doc => {
    const total = Math.max(0, list.length - options.skip), left = /left/.test(options.position), right = /right/.test(options.position), top = /top/.test(options.position);
    for (const [index, page] of list.entries()) {
      if (index < options.skip) continue;
      const label = options.format.replace(/N/g, String(total)).replace(/n/g, String(index - options.skip + options.start));
      const mark = await labelPicture(doc, label, {size: options.size, colour: options.colour, weight: 500});
      const shown = shownAxes(page), [w, h] = mark.size, m = options.margin;
      // The distance is measured to the edge of the number, whichever corner or edge it sits at.
      const x = left ? m + w / 2 : right ? shown.width - m - w / 2 : shown.width / 2;
      const y = top ? shown.height - m - h / 2 : m + h / 2;
      await stampPage(doc, page, command(centred(shown, [x, y], [w, h]), 'Mark'), new Map([['Mark', mark]]));
    }
  });
}

// ---- Password protection --------------------------------------------------------------
// A password is added with the current security handler of the PDF standard: AES-256 with a
// 256-bit key (V 5, R 6, AESV3). Every string and every stream in the file is then sealed with the
// file key, and the key itself is stored locked behind the password.

const subtle = () => globalThis.crypto?.subtle;
const ZERO = new Uint8Array(16);
const randomBytes = n => crypto.getRandomValues(new Uint8Array(n));
const utf8 = text => new TextEncoder().encode(text);
const digest = async (name, data) => new Uint8Array(await crypto.subtle.digest(name, data));
// AES in cipher block chaining mode. The browser always pads the end with a whole block, so for data
// that is not meant to be padded, which already fills its blocks, that block is dropped.
async function aesCBC(key, iv, data, padded) {
  const imported = await crypto.subtle.importKey('raw', key, 'AES-CBC', false, ['encrypt']);
  const out = new Uint8Array(await crypto.subtle.encrypt({name: 'AES-CBC', iv}, imported, data));
  return padded ? out : out.subarray(0, data.length);
}

// The hash of the sixth revision (Algorithm 2.B): at least sixty-four rounds, each one sealing the
// password with the previous result and hashing the outcome with a hash whose size the outcome picks.
async function hashR6(password, salt, udata) {
  // Only the owner's entry adds the user's entry to what is hashed.
  const extra = udata || new Uint8Array(0);
  let K = await digest('SHA-256', concatBytes([password, salt, extra]));
  for (let round = 1; round <= 4096; round++) {
    const block = concatBytes([password, K, extra]), repeated = new Uint8Array(block.length * 64);
    for (let i = 0; i < 64; i++) repeated.set(block, i * block.length);
    const sealed = await aesCBC(K.subarray(0, 16), K.subarray(16, 32), repeated, false);
    let sum = 0;
    for (let i = 0; i < 16; i++) sum += sealed[i];
    K = await digest(['SHA-256', 'SHA-384', 'SHA-512'][sum % 3], sealed);
    // The rounds go on until the last sealed byte is no larger than the count of rounds past sixty-four.
    if (round >= 64 && sealed[sealed.length - 1] <= round - 32) break;
  }
  return K.subarray(0, 32);
}

// Everything that is a string gets an initial vector and sealed bytes; containers are walked through.
async function seal(key, item) {
  if (item?.stream) return stream(await seal(key, item.dict), await sealBytes(key, item.raw));
  if (item instanceof Map) return new Map(await Promise.all([...item].map(async ([name, part]) => [name, await seal(key, part)])));
  if (Array.isArray(item)) return await Promise.all(item.map(part => seal(key, part)));
  if (ArrayBuffer.isView(item)) return await sealBytes(key, item);
  return item;
}
async function sealBytes(key, bytes) {
  const iv = randomBytes(16);
  return concatBytes([iv, await aesCBC(key, iv, bytes, true)]);
}

// Adds the password. The same password opens the file and lets its restrictions be changed later.
async function protectPDF(file, password) {
  if (!subtle()) throw new PDFError('nosecure');
  const user = utf8(String(password)).subarray(0, 127);
  if (!user.length) throw new PDFError('notext');
  const doc = await openDoc(file);
  const owner = user, key = randomBytes(32);
  const userCheck = randomBytes(8), userKey = randomBytes(8), ownerCheck = randomBytes(8), ownerKey = randomBytes(8);
  const U = concatBytes([await hashR6(user, userCheck), userCheck, userKey]);
  const O = concatBytes([await hashR6(owner, ownerCheck, U), ownerCheck, ownerKey]);
  // The file key is stored twice, each time sealed with a key that only the password gives.
  const UE = await aesCBC(await hashR6(user, userKey), ZERO, key, false);
  const OE = await aesCBC(await hashR6(owner, ownerKey, U), ZERO, key, false);
  // The restrictions, sealed with the file key: everything is allowed.
  const perms = new Uint8Array(16), view = new DataView(perms.buffer);
  view.setInt32(0, -1, true);
  perms.set([0xff, 0xff, 0xff, 0xff, 0x54, 0x61, 0x64, 0x62], 4);
  perms.set(randomBytes(4), 12);
  const id = randomBytes(16);
  return rewrite(doc, async doc => {
    // The information dictionary becomes an object of its own, so that its strings are sealed too.
    if (!(doc.trailer.get('Info') instanceof Ref) && doc.trailer.has('Info')) doc.trailer.set('Info', doc.add(await value(doc, doc.trailer.get('Info'))));
    const handler = doc.add(new Map([['Filter', new Name('Standard')], ['V', 5], ['R', 6], ['Length', 256], ['P', -1],
      ['CF', new Map([['StdCF', new Map([['CFM', new Name('AESV3')], ['AuthEvent', new Name('DocOpen')], ['Length', 32]])]])],
      ['StmF', new Name('StdCF')], ['StrF', new Name('StdCF')], ['U', U], ['UE', UE], ['O', O], ['OE', OE],
      ['Perms', await aesCBC(key, ZERO, perms, false)]]));
    doc.trailer.set('Encrypt', handler);
    doc.trailer.set('ID', [id, id]);
    doc.seal = body => seal(key, body);
    doc.plain = handler.num;
  });
}

// ---- Taking a password off, and writing a damaged file anew ------------------------------
// A sealed file is opened with its password, which yields the key of the file. Every string and every
// stream is then opened with that key while the file is read. All the handlers of the standard are
// covered: RC4 with keys of 40 and 128 bits, AES with a key of 128 bits, and AES with a key of 256 bits
// in both of its revisions.

const PAD = new Uint8Array([0x28, 0xbf, 0x4e, 0x5e, 0x4e, 0x75, 0x8a, 0x41, 0x64, 0x00, 0x4e, 0x56, 0xff, 0xfa, 0x01, 0x08,
  0x2e, 0x2e, 0x00, 0xb6, 0xd0, 0x68, 0x3e, 0x80, 0x2f, 0x0c, 0xa9, 0xfe, 0x64, 0x53, 0x69, 0x7a]);
// A password of the older handlers is cut at 32 bytes; when it is shorter, the start of the fixed
// padding string follows it up to that length.
const padded = password => { const p = utf8(String(password)).subarray(0, 32); return concatBytes([p, PAD.subarray(0, 32 - p.length)]); };
// A whole number as its lowest bytes, the least significant first.
const little = (n, width) => Uint8Array.from({length: width}, (_, i) => n >> (8 * i) & 255);
const md5raw = data => fromHex(md5(data));
const UP = Array.from({length: 19}, (_, i) => i + 1), DOWN = Array.from({length: 19}, (_, i) => 19 - i);

// RC4. The same steps seal and open.
function rc4(key, data) {
  const table = new Uint8Array(256), out = new Uint8Array(data.length);
  for (let i = 0; i < 256; i++) table[i] = i;
  for (let i = 0, j = 0; i < 256; i++) {
    j = (j + table[i] + key[i % key.length]) & 255;
    [table[i], table[j]] = [table[j], table[i]];
  }
  for (let a = 0, b = 0, i = 0; i < data.length; i++) {
    a = (a + 1) & 255;
    b = (b + table[a]) & 255;
    [table[a], table[b]] = [table[b], table[a]];
    out[i] = data[i] ^ table[(table[a] + table[b]) & 255];
  }
  return out;
}
// RC4 once for each number given, every time with the key changed by that number.
function rounds(key, data, numbers) {
  for (const n of numbers) data = rc4(Uint8Array.from(key, byte => byte ^ n), data);
  return data;
}

// The key of the file for the older handlers (revisions 2, 3 and 4): the password, the owner entry, the
// restrictions and the first file identifier, hashed together, then hashed fifty more times.
function legacyKey(secret, enc, id) {
  // The fourth revision always has a key of 128 bits; the others say so in the dictionary.
  const revision = Number(enc.get('R')) || 2, version = Number(enc.get('V')) || 0;
  const length = version === 1 ? 40 : version === 4 ? 128 : Number(enc.get('Length')) || 40;
  const tail = revision >= 4 && enc.get('EncryptMetadata') === false ? [new Uint8Array([255, 255, 255, 255])] : [];
  let hash = md5raw(concatBytes([secret, enc.get('O'), little(Number(enc.get('P')), 4), id, ...tail]));
  if (revision >= 3) for (let i = 0; i < 50; i++) hash = md5raw(hash.subarray(0, length / 8));
  return hash.subarray(0, length / 8);
}
// What the user entry holds for a key of the file. From the third revision on, sixteen bytes of it count.
function legacyUser(key, enc, id) {
  const revision = Number(enc.get('R')) || 2;
  const made = revision >= 3 ? rounds(key, rc4(key, md5raw(concatBytes([PAD, id]))), UP) : rc4(key, PAD);
  return made.subarray(0, revision >= 3 ? 16 : 32);
}
// The owner entry read with the owner's password: the password the file was sealed with, as 32 bytes.
function legacyOwner(password, enc, length) {
  const revision = Number(enc.get('R')) || 2;
  let digest = md5raw(padded(password));
  if (revision >= 3) for (let i = 0; i < 50; i++) digest = md5raw(digest);
  const key = digest.subarray(0, length);
  return revision >= 3 ? rc4(key, rounds(key, enc.get('O'), DOWN)) : rc4(key, enc.get('O'));
}

// AES in the browser always takes the padding off the end of what it opens. Data that was sealed
// without padding, because it fills whole blocks, gets a padding block of its own first, made with the
// same key, so that the browser has one to take off.
async function unsealCBC(key, iv, data, padded) {
  const imported = await crypto.subtle.importKey('raw', key, 'AES-CBC', false, ['decrypt', 'encrypt']);
  if (padded) return new Uint8Array(await crypto.subtle.decrypt({name: 'AES-CBC', iv}, imported, data));
  // The added block is made by sealing a block that is all padding, chained to the last block of the data.
  const block = data.length ? data.subarray(data.length - 16) : iv;
  const made = new Uint8Array(await crypto.subtle.encrypt({name: 'AES-CBC', iv: new Uint8Array(block)}, imported, new Uint8Array(16).fill(16)));
  const out = new Uint8Array(await crypto.subtle.decrypt({name: 'AES-CBC', iv}, imported, concatBytes([data, made.subarray(0, 16)])));
  return out.subarray(0, data.length);
}

// The key of the file as it is stored beside the hash, which must fill two whole blocks.
function sealed(enc, key) {
  const data = enc.get(key);
  if (!(ArrayBuffer.isView(data) && data.length >= 32)) throw new PDFError('damaged');
  return data.subarray(0, 32);
}

// The key of the file for a password, or null when the password does not fit. The password is taken
// as the user's and, when that fails, as the owner's.
async function fileKey(password, enc, id) {
  const U = enc.get('U'), O = enc.get('O');
  const revision = Number(enc.get('R')) || 0, version = Number(enc.get('V')) || 0;
  const length = version === 1 ? 40 : version === 4 ? 128 : Number(enc.get('Length')) || 40;
  // The entries hold a hash with two salts from the fifth revision on, and 32 bytes before.
  if (!(ArrayBuffer.isView(U) && ArrayBuffer.isView(O)) || O.length < 32 || U.length < (revision >= 5 ? 48 : 32)) throw new PDFError('damaged');
  const user = utf8(String(password)).subarray(0, 127);
  if (revision >= 5) {
    // The fifth revision hashes once and the sixth as above it; both keep a salt beside the hash.
    const hash = (secret, salt, more) => revision >= 6 ? hashR6(secret, salt, more) : digest('SHA-256', concatBytes([secret, salt, ...(more ? [more] : [])]));
    const fits = async (salt, more, known) => {
      const made = await hash(user, salt, more);
      return made.every((byte, i) => byte === known[i]);
    };
    if (await fits(U.subarray(32, 40), null, U)) return await unsealCBC(await hash(user, U.subarray(40, 48), null), ZERO, sealed(enc, 'UE'), false);
    if (await fits(O.subarray(32, 40), U, O)) return await unsealCBC(await hash(user, O.subarray(40, 48), U), ZERO, sealed(enc, 'OE'), false);
    return null;
  }
  // The older handlers compare sixteen bytes of the user entry (all thirty-two in the second revision).
  const fits = key => legacyUser(key, enc, id).every((byte, i) => byte === U[i]);
  const mine = legacyKey(padded(password), enc, id);
  if (fits(mine)) return mine;
  const owner = legacyKey(legacyOwner(password, enc, Math.min(16, length / 8)), enc, id);
  return fits(owner) ? owner : null;
}

// Opens each string and each stream with the key of the file. The handler of the file says which cipher
// each kind uses. The metadata stream stays as it is when the file says it was not sealed.
function opener(key, enc) {
  const filters = enc.get('CF'), version = Number(enc.get('V')) || 0, metadata = enc.get('EncryptMetadata') !== false;
  const method = (which, fallback) => {
    const chosen = enc.get(which), filter = chosen instanceof Name && filters instanceof Map ? filters.get(chosen.value) : null;
    return filter instanceof Map && filter.get('CFM') instanceof Name ? filter.get('CFM').value : fallback;
  };
  // Without a list of filters, the fifth revision seals with AES and the others with RC4.
  const strings = method('StrF', version >= 5 ? 'AESV2' : 'V2'), streams = method('StmF', version >= 5 ? 'AESV2' : 'V2');
  const size = Math.min(key.length + 5, 16), SALT = [new Uint8Array([0x73, 0x41, 0x6c, 0x54])];
  // A key of its own for each object, from the key of the file and the numbers of the object. The cipher
  // of 128 bits takes four fixed bytes, "sAlT", at the end as well.
  const own = (num, gen, aes) => md5raw(concatBytes([key, little(num, 3), little(gen, 2), ...(aes ? SALT : [])])).subarray(0, size);
  const open = async (cipher, data, secret) => {
    if (cipher === 'None' || !data.length) return data;
    try {
      if (cipher === 'AESV3') return await unsealCBC(key, data.subarray(0, 16), data.subarray(16), true);
      if (cipher === 'AESV2') return await unsealCBC(secret, data.subarray(0, 16), data.subarray(16), true);
      return rc4(secret, data);
    } catch { throw new PDFError('damaged'); }
  };
  const unseal = async (item, num, gen, extra) => {
    if (item?.stream) {
      const type = item.dict.get('Type');
      // The table of contents in its newer form is never sealed, because it is needed to find everything else.
      if (type instanceof Name && type.value === 'XRef') return item;
      const plain = !metadata && type instanceof Name && type.value === 'Metadata';
      return stream(await unseal(item.dict, num, gen), plain ? item.raw : await open(streams, item.raw, own(num, gen, streams === 'AESV2')));
    }
    if (item instanceof Map) return new Map(await Promise.all([...item].map(async ([name, part]) => [name, await unseal(part, num, gen)])));
    if (Array.isArray(item)) return await Promise.all(item.map(part => unseal(part, num, gen)));
    if (ArrayBuffer.isView(item)) return await open(strings, item, own(num, gen, strings === 'AESV2'));
    return item;
  };
  return (num, gen, item) => unseal(item, num, gen);
}

// Takes the password off a file, which needs the password. What comes out has neither a password nor
// restrictions.
async function unlockPDF(file, password) {
  const doc = await openPDF(file);
  const entry = doc.trailer.get('Encrypt'), handler = await value(doc, entry);
  if (entry === undefined && !doc.encrypted) throw new PDFError('plain');
  if (!(handler instanceof Map)) throw new PDFError('damaged');
  if (!subtle()) throw new PDFError('nosecure');
  const ids = await value(doc, doc.trailer.get('ID')), first = Array.isArray(ids) ? await value(doc, ids[0]) : null;
  const key = await fileKey(password, handler, ArrayBuffer.isView(first) ? first : new Uint8Array(0));
  if (!key) throw new PDFError('wrongpass');
  const unseal = opener(key, handler);
  // The dictionary of the handler is not sealed, and it is left out of the new file.
  doc.openItem = (num, gen, item) => entry instanceof Ref && num === entry.num ? item : unseal(num, gen, item);
  return rewrite(doc, async () => {
    doc.trailer.delete('Encrypt');
    if (entry instanceof Ref) doc.skip = new Set([entry.num]);
  });
}

// Everything the trailer leads to, followed through every reference. Nothing else can matter to a reader.
async function reachable(doc) {
  const seen = new Set(), queue = [doc.trailer.get('Root'), doc.trailer.get('Info')].filter(item => item instanceof Ref);
  const follow = item => {
    if (item instanceof Ref) queue.push(item);
    else if (item?.stream) follow(item.dict);
    else if (item instanceof Map) item.forEach(follow);
    else if (Array.isArray(item)) item.forEach(follow);
  };
  while (queue.length) {
    const num = queue.pop().num;
    if (seen.has(num)) continue;
    seen.add(num);
    follow(await doc.load(num));
  }
  return seen;
}

// Writes a file anew from what could be read of it: the table of contents is made again, every object
// is written once, and what nothing leads to any more is left out.
async function repairPDF(file) {
  const doc = await openDoc(file);
  const known = [...doc.xref.keys(), ...(doc.scanned || new Map()).keys()].filter(num => !doc.xref.get(num)?.free).length;
  const blob = await rewrite(doc, async () => { doc.keep = await reachable(doc); });
  return {blob, rebuilt: !doc.xref.size, known, written: doc.written};
}

// ---- Sample files, made in the browser ------------------------------------------------
// Every sample is a small document written in the browser with the writer of these tools, so a page
// fetches nothing. Text is set in the font that every reader has built in.

// A document of text pages. Each page carries a title and a few lines under a rule.
function textPDF(pages, title) {
  const objects = [];
  const add = body => { const ref = new Ref(objects.length + 1); objects.push([ref.num, 0, body]); return ref; };
  const catalog = add(null), tree = add(null);
  const font = add(new Map([['Type', new Name('Font')], ['Subtype', new Name('Type1')], ['BaseFont', new Name('Helvetica')], ['Encoding', new Name('WinAnsiEncoding')]]));
  const kids = [];
  for (const [index, page] of pages.entries()) {
    const width = 595, height = 842, commands = [`BT /F1 24 Tf 64 ${height - 84} Td ${pdfString(textBytes(page.title))} Tj ET`];
    page.lines.forEach((line, i) => commands.push(`BT /F1 12 Tf 64 ${height - 122 - i * 20} Td ${pdfString(textBytes(line))} Tj ET`));
    commands.push(`0.55 0 0 RG 1.5 w 64 ${height - 100} m ${width - 64} ${height - 100} l S`, `BT /F1 10 Tf 64 44 Td (${index + 1} / ${pages.length}) Tj ET`);
    kids.push(add(new Map([['Type', new Name('Page')], ['Parent', tree], ['MediaBox', [0, 0, width, height]],
      ['Resources', new Map([['Font', new Map([['F1', font]])]])], ['Contents', add(stream(new Map(), new TextEncoder().encode(commands.join('\n'))))]])));
  }
  objects[catalog.num - 1][2] = new Map([['Type', new Name('Catalog')], ['Pages', tree]]);
  objects[tree.num - 1][2] = new Map([['Type', new Name('Pages')], ['Count', kids.length], ['Kids', kids]]);
  const info = newInfo(null, PRODUCER());
  if (title) info.set('Title', textBytes(title));
  return serialize(objects, new Map([['Size', objects.length + 1], ['Root', catalog], ['Info', add(info)]]), '1.4').arrayBuffer().then(buffer => new Uint8Array(buffer));
}

// A page with a photograph, the way a camera's picture is kept in a PDF: as a JPEG that is not redrawn.
async function photoPDF() {
  const c = canvas(2400, 1600), x = c.getContext('2d');
  const sky = x.createLinearGradient(0, 0, 0, 1600);
  sky.addColorStop(0, '#7fb6d9');
  sky.addColorStop(0.55, '#f6d9a8');
  sky.addColorStop(1, '#ef9d5c');
  x.fillStyle = sky;
  x.fillRect(0, 0, 2400, 1600);
  x.fillStyle = '#ffe9b0';
  x.beginPath();
  x.arc(1650, 560, 190, 0, 2 * Math.PI);
  x.fill();
  for (const [color, base, swell] of [['#5d8f7a', 900, 120], ['#3f7365', 1060, 90], ['#2b5a50', 1200, 70], ['#1c4640', 1380, 50]]) {
    x.fillStyle = color;
    x.beginPath();
    x.moveTo(0, 1600);
    for (let px = 0; px <= 2400; px += 40) x.lineTo(px, base + Math.sin(px / 260 + base) * swell);
    x.lineTo(2400, 1600);
    x.fill();
  }
  // Fine grain over everything, as a photograph has, so that the picture does not shrink by itself.
  const grain = x.getImageData(0, 0, 2400, 1600), d = grain.data;
  let seed = 11;
  for (let i = 0; i < d.length; i += 4) {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    d[i] ^= seed & 15;
    d[i + 1] ^= seed >> 4 & 15;
    d[i + 2] ^= seed >> 8 & 15;
  }
  x.putImageData(grain, 0, 0);
  const jpeg = new Uint8Array(await (await encode(c, 'image/jpeg', 0.95)).arrayBuffer());
  c.width = c.height = 1;
  const objects = [];
  const add = body => { const ref = new Ref(objects.length + 1); objects.push([ref.num, 0, body]); return ref; };
  const catalog = add(null), tree = add(null);
  const photo = add(stream(new Map([['Type', new Name('XObject')], ['Subtype', new Name('Image')], ['Width', 2400], ['Height', 1600],
    ['ColorSpace', new Name('DeviceRGB')], ['BitsPerComponent', 8], ['Filter', new Name('DCTDecode')]]), jpeg));
  const contents = add(stream(new Map(), new TextEncoder().encode('q 467 0 0 311 64 470 cm /Photo Do Q')));
  const page = add(new Map([['Type', new Name('Page')], ['Parent', tree], ['MediaBox', [0, 0, 595, 842]], ['Resources', new Map([['XObject', new Map([['Photo', photo]])]])],
    ['Contents', contents]]));
  objects[catalog.num - 1][2] = new Map([['Type', new Name('Catalog')], ['Pages', tree]]);
  objects[tree.num - 1][2] = new Map([['Type', new Name('Pages')], ['Count', 1], ['Kids', [page]]]);
  return new Uint8Array(await serialize(objects, new Map([['Size', objects.length + 1], ['Root', catalog], ['Info', add(newInfo(null, PRODUCER()))]]), '1.4').arrayBuffer());
}

// The samples: short, and different enough from each other to show what a tool does.
const SAMPLES = {
  report: () => textPDF([
    {title: 'Quarterly report', lines: ['Little Workshop: a sample made in the browser.', 'Nothing on this page was fetched from anywhere.']},
    {title: 'Merge and split', lines: ['Pages move between files without being drawn again.']},
    {title: 'Text and numbers', lines: ['The quick brown fox jumps over the lazy dog.', '0123456789 · 1,234.56 · 98% · Café']},
    {title: 'The last page', lines: ['Four pages in all.']}
  ], 'Quarterly report'),
  notes: () => textPDF([
    {title: 'Release notes', lines: ['Version 2.4 brings PDF tools that run offline.']},
    {title: 'Second page', lines: ['Made to be merged after another file.']}
  ], 'Release notes'),
  handbook: () => textPDF([
    {title: 'Getting started', lines: ['Six pages, one on each step of the way.']},
    {title: 'Choose a file', lines: ['A file is read in the browser and sent nowhere.']},
    {title: 'Set the options', lines: ['Every option says in its label what it does.']},
    {title: 'Run the tool', lines: ['The work is done on this device.']},
    {title: 'Check the result', lines: ['What was made is described before it is saved.']},
    {title: 'Keep or start over', lines: ['Nothing is kept after the page is closed.']}
  ], 'Handbook')
};
const sampleFile = (bytes, zh, en) => new File([bytes], tr(zh, en), {type: 'application/pdf'});
// The same document with its table of contents cut off, the way a file looks after a bad save.
async function spoiledPDF() {
  const whole = await SAMPLES.handbook(), at = latin(whole).lastIndexOf('xref');
  return concatBytes([whole.subarray(0, at), new TextEncoder().encode('%%EOF\n')]);
}

// ---- The tools: pages -----------------------------------------------------------------
// Each tool is a form, a sample and a run, written the way the other tools of the site are.

// What a failure inside the engine means to the person using the tool.
const REASONS = {
  notpdf: ['这不是 PDF 文件，请重新选择。', 'This is not a PDF file. Choose another one.'],
  encrypted: ['这个文件设有打开密码，请先用「PDF 解锁」去掉密码。', 'This file has a password. Take it off with "PDF 解锁" first.'],
  damaged: ['文件已损坏或结构不完整，读不出来。可以试试「修复 PDF」。', 'The file is damaged or incomplete, so it cannot be read. "Repair PDF" may help.'],
  pages: ['页码范围超出了文件的页数，或写法不对。可以写成 1-3,5。', 'The page range is outside the file or not written correctly, such as 1-3,5.'],
  number: ['有一个数字不合适，请检查后重试。', 'One of the numbers does not fit. Check it and try again.'],
  toolarge: ['文件太大，超过 2000 页或内存上限，请分批处理。', 'The file is too large, with more than 2,000 pages or beyond what the memory holds. Try it in parts.'],
  toomany: ['拆出来的文件超过 200 个，请调整范围或每份的页数。', 'That would make more than 200 files. Change the range or the pages per file.'],
  notext: ['请先填写文字。', 'Enter some text first.'],
  noimages: ['这个文件里没有可以取出的图片。', 'There is no picture in this file to take out.'],
  nosecure: ['加密功能需要通过 https 打开本站才能使用。', 'Sealing needs this site to be opened over https.'],
  wrongpass: ['这个密码打不开文件，请核对后重试。', 'That password does not open the file. Check it and try again.'],
  plain: ['这个文件本来就没有密码，不需要解除。', 'This file has no password, so there is nothing to take off.']
};
// Runs a step of a tool. A failure of the engine becomes a sentence; anything else is left as it is.
async function guarded(run) {
  try { return await run(); }
  catch (error) { if (REASONS[error?.code]) fail(tr(...REASONS[error.code])); throw error; }
}
// The file or files a tool works on.
function chosen(state) {
  const files = state.files[0];
  if (!files?.length) fail(tr('请先选择文件，或点击「试用样例」。', 'Choose a file or try the example first.'));
  return files;
}
// A line about a count of pages, with the plural the page language needs.
const pagesLine = n => tr(`${n} 页`, `${n} ${n === 1 ? 'page' : 'pages'}`);

// A list under the picker whose rows can be moved up or down, turned, copied or taken out. "Describe"
// gives the rows for the state as it is now and "act" changes the state and draws the list again. The
// button that was used keeps the focus, so the list can be worked through from the keyboard.
function reorderable(pick, state, describe, act) {
  const box = pick.parentElement;
  let list = box.querySelector('ol.picked');
  if (!list) box.append(list = Object.assign(document.createElement('ol'), {className: 'picked'}));
  const draw = () => {
    const rows = describe(state);
    list.replaceChildren();
    for (const [i, row] of rows.entries()) {
      const item = document.createElement('li');
      item.dataset.at = String(i);
      const name = document.createElement('span');
      name.className = 'name';
      name.append(text('strong', row.name));
      if (row.note) name.append(text('span', row.note));
      const moves = Object.assign(document.createElement('span'), {className: 'moves'});
      const buttons = [['up', '↑', tr('上移', 'Move up'), i === 0], ['down', '↓', tr('下移', 'Move down'), i === rows.length - 1]];
      if (row.turn) buttons.push(['turn', '⟳', tr('顺时针转 90°', 'Turn 90° clockwise'), false]);
      if (row.copy) buttons.push(['copy', '⧉', tr('再放一份这一页', 'Put this page in again'), false]);
      buttons.push(['out', '✕', tr('移除', 'Take out'), false]);
      for (const [kind, glyph, words, off] of buttons) {
        const button = Object.assign(document.createElement('button'), {type: 'button', className: 'move', textContent: glyph, disabled: off, title: words});
        button.dataset.move = kind;
        button.setAttribute('aria-label', `${words}: ${row.name}`);
        button.onclick = async () => {
          await busy(async () => act(state, i, kind, draw));
          // The row the work moved to: the next one after a copy, the one that took the place of a removed row.
          const to = kind === 'copy' ? i + 1 : kind === 'down' ? i + 1 : kind === 'out' ? Math.min(i, rows.length - 2) : i;
          list.querySelector(`li[data-at="${Math.max(0, to)}"] [data-move="${kind}"]:not(:disabled)`)?.focus();
        };
        moves.append(button);
      }
      item.append(text('b', String(i + 1)), name, moves);
      list.append(item);
    }
  };
  draw();
}
// Something to read under the picker in place of a list, such as what a file says about itself.
function under(pick, ...nodes) {
  const box = pick.parentElement;
  let note = box.querySelector('.picked-note');
  if (!note) box.append(note = Object.assign(document.createElement('div'), {className: 'picked-note'}));
  note.replaceChildren(...nodes);
}

const SPECS = {};
const A_PDF = ['PDF，最大 80 MB', 'PDF · up to 80 MB'];
const CHOOSE = ['选择 PDF 文件', 'Choose a PDF'];

// ---- Merging -----------------------------------------------------------------------------
SPECS['pdf-merge'] = {
  action: ['合并 PDF', 'Merge PDFs'],
  // The files are listed in the order they will be joined, which the buttons change.
  files: {mb: 80, total: 300, count: [2, 100], many: true, picked: (state, files, pick) => reorderable(pick, state, s => s.files[0].map(file => ({name: file.name, note: bytes(file.size)})), (s, at, kind, draw) => {
    const list = s.files[0];
    if (kind === 'out') list.splice(at, 1);
    else [list[at], list[kind === 'up' ? at - 1 : at + 1]] = [list[kind === 'up' ? at - 1 : at + 1], list[at]];
    draw();
  })},
  form: () => [drop(['选择 PDF 文件，可一次选多个', 'Choose PDF files, several at once'], '.pdf', ['每个最大 80 MB，合计不超过 300 MB，至多 100 个', 'up to 80 MB each, 300 MB and 100 files in all'], true)],
  sample: () => ({files: async () => [sampleFile(await SAMPLES.notes(), '样例-更新说明.pdf', 'sample-notes.pdf'), sampleFile(await SAMPLES.report(), '样例-季度报告.pdf', 'sample-report.pdf')]}),
  run: (v, state) => guarded(async () => {
    const files = chosen(state);
    if (files.length < 2) fail(tr('合并至少需要两个文件。', 'Merging needs at least two files.'));
    const items = [], rows = [];
    let first = null;
    for (const [i, file] of files.entries()) {
      if (i) message(tr(`正在读取第 ${i + 1} 个文件，共 ${files.length} 个…`, `Reading file ${i + 1} of ${files.length}…`));
      const doc = await openDoc(file);
      if (!first) first = await value(doc, doc.trailer.get('Info'));
      const list = await pages(doc);
      rows.push([file.name, list.length, `${items.length + 1}-${items.length + list.length}`]);
      for (const page of list) items.push({doc, page});
      if (items.length > 2000) throw new PDFError('toolarge');
    }
    const blob = await compose(items, newInfo(first, PRODUCER()));
    return {blob, name: 'merged.pdf', label: tr('下载合并后的 PDF', 'Download the merged PDF'),
      title: tr(`${files.length} 个文件 · ${pagesLine(items.length)} · ${bytes(blob.size)}`, `${files.length} ${files.length === 1 ? 'file' : 'files'} · ${pagesLine(items.length)} · ${bytes(blob.size)}`),
      view: table([tr('文件', 'File'), tr('页数', 'Pages'), tr('在结果中的页码', 'Pages in the result')], rows)};
  })
};
// ---- Splitting ----------------------------------------------------------------------------
SPECS['pdf-split'] = {
  action: ['拆分 PDF', 'Split PDF'],
  files: {mb: 80},
  form: () => [
    drop(CHOOSE, '.pdf', A_PDF),
    pick('mode', ['拆分方式', 'Split by'], [['pages', '只取指定页', 'Chosen pages only'], ['one', '每页一个文件', 'One file per page'], ['every', '每隔几页一份', 'One file every few pages'],
      ['at', '在指定页后切开', 'Cut after chosen pages']], 'pages'),
    line('pages', ['页码范围，如 1-3,5', 'Pages, such as 1-3,5'], '1-3'),
    count('step', ['每几页一个文件', 'Pages per file'], 2, 1, 2000)
  ],
  wire() {
    // The field that belongs to the chosen way is the only one shown, and the page field says what it takes.
    const show = () => {
      const mode = $('#mode').value;
      $('#pages').closest('.field').hidden = mode === 'every' || mode === 'one';
      $('#step').closest('.field').hidden = mode !== 'every';
      document.querySelector('label[for="pages"]').textContent = mode === 'at' ? tr('在第几页之后切开，如 3,6', 'Cut after these pages, such as 3,6') : tr('页码范围，如 1-3,5', 'Pages, such as 1-3,5');
      $('#inputs').dispatchEvent(new Event('input', {bubbles: true}));
    };
    $('#mode').onchange = show;
    show();
  },
  sample: () => ({values: {mode: 'every', pages: '1-3', step: '2'}, file: async () => sampleFile(await SAMPLES.handbook(), '样例-手册.pdf', 'sample-handbook.pdf')}),
  run: (v, state) => guarded(async () => {
    const [file] = chosen(state);
    const pieces = await splitPDF(file, v.mode, v.mode === 'every' ? v.step : v.pages);
    const where = piece => tr(`第 ${piece.from + 1} 页起，${pagesLine(piece.count)}`, `From page ${piece.from + 1}, ${pagesLine(piece.count)}`);
    if (pieces.length === 1) return {blob: pieces[0].blob, name: pieces[0].name, label: tr('下载 PDF', 'Download PDF'),
      title: tr(`1 个文件 · ${pagesLine(pieces[0].count)} · ${bytes(pieces[0].blob.size)}`, `1 file · ${pagesLine(pieces[0].count)} · ${bytes(pieces[0].blob.size)}`),
      view: table([tr('文件', 'File'), tr('页码', 'Pages')], [[pieces[0].name, where(pieces[0])]])};
    const blob = zipStore(await Promise.all(pieces.map(async piece => [piece.name, new Uint8Array(await piece.blob.arrayBuffer())])));
    return {blob, name: 'split.zip', label: tr(`下载 ZIP（${pieces.length} 个 PDF）`, `Download ZIP (${pieces.length} PDF${pieces.length === 1 ? '' : 's'})`),
      title: tr(`${pieces.length} 个文件 · 共 ${pagesLine(pieces.reduce((n, piece) => n + piece.count, 0))} · ${bytes(blob.size)}`, `${pieces.length} files · ${pagesLine(pieces.reduce((n, piece) => n + piece.count, 0))} in all · ${bytes(blob.size)}`),
      view: table([tr('文件', 'File'), tr('页码', 'Pages')], pieces.map(piece => [piece.name, where(piece)]))};
  })
};

// ---- Arranging, turning, sheets and repairing -------------------------------------------

// How a page begins, so that it can be told from the others without a picture of it.
async function opening(doc, page) {
  try {
    const resources = page.dict.has('Resources') ? await value(doc, page.dict.get('Resources')) : page.resources;
    const pieces = [];
    await readContent(doc, latin(await contentOf(doc, page)), IDENTITY, resources, pieces, 0);
    // Enough to tell one page from another, cut at the end of a word.
    const words = toLines(pieces).map(line => line.trim()).filter(Boolean).slice(0, 2).join(' · ');
    return words.length > 56 ? words.slice(0, 56).replace(/\S+$/, '').trimEnd() + '…' : words;
  } catch { return ''; }
}
// The pages in their new order. Each row says how large the page is and how it begins.
function organizeList(state, pick) {
  reorderable(pick, state, s => s.rows.map(row => {
    const page = s.doc.pageList[row.from], w = page.crop[2] - page.crop[0], h = page.crop[3] - page.crop[1];
    const turned = (page.rotate + row.turn) % 180 !== 0;
    return {name: tr(`第 ${row.from + 1} 页`, `Page ${row.from + 1}`), turn: true, copy: true,
      note: `${Math.round(turned ? h : w)} × ${Math.round(turned ? w : h)} pt${s.openings[row.from] ? ' · ' + s.openings[row.from] : ''}`};
  }), (s, at, kind, draw) => {
    if (kind === 'out') s.rows.splice(at, 1);
    else if (kind === 'turn') s.rows[at].turn = (s.rows[at].turn + 90) % 360;
    else if (kind === 'copy') s.rows.splice(at + 1, 0, {...s.rows[at]});
    else {
      const to = kind === 'up' ? at - 1 : at + 1;
      [s.rows[at], s.rows[to]] = [s.rows[to], s.rows[at]];
    }
    draw();
  });
}

SPECS['pdf-organize'] = {
  action: ['整理页面', 'Arrange pages'],
  files: {mb: 80, picked: async (state, files, pick) => {
    // The pages are read once here. The list shows how each one begins, and the run uses what was read.
    const doc = await guarded(() => openDoc(files[0]));
    const list = await pages(doc);
    if (list.length > 2000) throw new PDFError('toolarge');
    state.doc = doc;
    // One row for each place in the list: a page may be in it more than once, turned differently each time.
    state.rows = list.map((_, i) => ({from: i, turn: 0}));
    state.openings = [];
    // The first words are read from the first pages only, so that a long document does not hold up the list.
    for (const [i, page] of list.entries()) {
      if (i >= 300) break;
      if (i % 20 === 0) message(tr(`正在读取第 ${i + 1} 页，共 ${list.length} 页…`, `Reading page ${i + 1} of ${list.length}…`));
      state.openings.push(await opening(doc, page));
    }
    organizeList(state, pick);
  }},
  form: () => [drop(['选择 PDF 文件，然后在下方调整页面', 'Choose a PDF, then arrange its pages below'], '.pdf', ['PDF，最大 80 MB，至多 2000 页', 'PDF · up to 80 MB and 2,000 pages'])],
  sample: () => ({file: async () => sampleFile(await SAMPLES.report(), '样例-季度报告.pdf', 'sample-report.pdf')}),
  run: (v, state) => guarded(async () => {
    const [file] = chosen(state), rows = state.rows;
    if (!rows?.length) fail(tr('请至少保留一页。', 'Keep at least one page.'));
    const blob = await organizePDF(state.doc, rows.map(row => row.from), new Map(rows.map((row, at) => [at, row.turn]).filter(([, turn]) => turn)));
    const turned = rows.filter(row => row.turn).length, again = rows.length - new Set(rows.map(row => row.from)).size;
    return {blob, name: 'arranged.pdf', label: tr('下载整理后的 PDF', 'Download the arranged PDF'),
      title: tr(`共 ${pagesLine(rows.length)}${turned ? `，其中 ${turned} 页旋转过` : ''}${again ? `，${again} 页放了两次` : ''}`, `${pagesLine(rows.length)} in all${turned ? `, ${turned} of them turned` : ''}${again ? `, ${again} ${again === 1 ? 'page' : 'pages'} in twice` : ''}`),
      view: table([tr('新页码', 'New page'), tr('原页码', 'Was page'), tr('旋转', 'Turn')],
        rows.map((row, i) => [i + 1, row.from + 1, row.turn ? tr(`顺时针 ${row.turn}°`, `${row.turn}° clockwise`) : tr('不变', 'none')]))};
  })
};

SPECS['pdf-rotate'] = {
  action: ['旋转页面', 'Turn pages'],
  files: {mb: 80},
  form: () => [
    drop(CHOOSE, '.pdf', A_PDF),
    pick('degrees', ['旋转方向', 'Turn'], [['90', '顺时针 90°', '90° clockwise'], ['180', '转 180°', '180°'], ['270', '逆时针 90°', '90° counter-clockwise']], '90'),
    line('pages', ['页码范围（留空为全部页面）', 'Page range (leave empty for every page)'], '')
  ],
  sample: () => ({values: {degrees: '90', pages: '2'}, file: async () => sampleFile(await SAMPLES.handbook(), '样例-手册.pdf', 'sample-handbook.pdf')}),
  run: (v, state) => guarded(async () => {
    const [file] = chosen(state);
    const doc = await openDoc(file), total = (await pages(doc)).length;
    const count = v.pages.trim() ? pageSpec(v.pages, total).size : total;
    const blob = await rotatePDF(doc, Number(v.degrees), v.pages);
    return {blob, name: 'rotated.pdf', label: tr('下载旋转后的 PDF', 'Download the turned PDF'),
      title: tr(`已旋转 ${pagesLine(count)}，文件共 ${pagesLine(total)}`, `${pagesLine(count)} turned, in a file of ${pagesLine(total)}`)};
  })
};

SPECS['pdf-nup'] = {
  action: ['排印 PDF', 'Lay out'],
  files: {mb: 80},
  form: () => [
    drop(CHOOSE, '.pdf', A_PDF),
    pick('per', ['每张纸放几页', 'Pages per sheet'], [['2', '2 页', '2'], ['4', '4 页', '4'], ['6', '6 页', '6'], ['9', '9 页', '9'], ['16', '16 页', '16']], '4'),
    pick('paper', ['纸张大小', 'Paper size'], [['a4', 'A4', 'A4'], ['letter', 'Letter', 'Letter'], ['a3', 'A3', 'A3']], 'a4'),
    pick('direction', ['排列顺序', 'Order on the sheet'], [['down', '先从上到下', 'Down first'], ['across', '先从左到右', 'Across first']], 'down'),
    check('landscape', ['纸张横放', 'Sheet sideways'])
  ],
  wire() {
    // The order only matters where the sheet has two rows or two columns, not both.
    const show = () => {
      $('#direction').closest('.field').hidden = !['2', '6'].includes($('#per').value);
      $('#inputs').dispatchEvent(new Event('input', {bubbles: true}));
    };
    $('#per').onchange = show;
    show();
  },
  sample: () => ({values: {per: '2', paper: 'a4', direction: 'down', landscape: true}, file: async () => sampleFile(await SAMPLES.handbook(), '样例-手册.pdf', 'sample-handbook.pdf')}),
  run: (v, state) => guarded(async () => {
    const [file] = chosen(state);
    const doc = await openDoc(file), total = (await pages(doc)).length, per = Number(v.per);
    const blob = await nupPDF(doc, per, v.direction === 'across', v.paper, v.landscape);
    const sheets = Math.ceil(total / per);
    return {blob, name: 'handout.pdf', label: tr('下载排好的 PDF', 'Download the sheets'),
      title: tr(`${pagesLine(total)}排成 ${sheets} 张`, `${pagesLine(total)} on ${sheets} ${sheets === 1 ? 'sheet' : 'sheets'}`)};
  })
};

SPECS['pdf-repair'] = {
  action: ['修复 PDF', 'Repair PDF'],
  files: {mb: 80},
  form: () => [drop(CHOOSE, '.pdf', A_PDF)],
  sample: () => ({file: async () => sampleFile(await spoiledPDF(), '样例-已损坏.pdf', 'sample-damaged.pdf')}),
  run: (v, state) => guarded(async () => {
    const [file] = chosen(state);
    const out = await repairPDF(file);
    return {blob: out.blob, name: 'repaired.pdf', label: tr('下载修复后的 PDF', 'Download the repaired PDF'),
      title: out.rebuilt ? tr('文件的目录已重建', 'The table of contents was built anew') : tr('文件结构完整，已重新写出', 'The file was whole and was written out again'),
      view: table([tr('项目', 'Item'), tr('修复前', 'Before'), tr('修复后', 'After')], [
        [tr('目录', 'Table of contents'), out.rebuilt ? tr('缺失', 'missing') : tr('完整', 'whole'), tr('完整', 'whole')],
        [tr('对象', 'Objects'), out.known, out.written],
        [tr('文件大小', 'Size'), bytes(file.size), bytes(out.blob.size)]])};
  })
};

// ---- Smaller, words, pictures, marks and passwords ----------------------------------------

// The file is opened once for a tool; a step that counts pages passes what it opened on.
const PAGES = ['页码范围（留空为全部页面）', 'Page range (leave empty for every page)'];
const HOW_MANY = (total, spec) => spec.trim() ? pageSpec(spec, total).size : total;

SPECS['pdf-compress'] = {
  action: ['压缩 PDF', 'Compress PDF'],
  files: {mb: 80},
  form: () => [
    drop(CHOOSE, '.pdf', A_PDF),
    pick('level', ['压缩强度', 'How hard'], [['light', '轻：图片最长边 2400 像素，画质 82', 'Light: longest side 2,400 px, quality 82'],
      ['medium', '中：图片最长边 1600 像素，画质 72', 'Medium: longest side 1,600 px, quality 72'], ['strong', '强：图片最长边 1200 像素，画质 58', 'Strong: longest side 1,200 px, quality 58']], 'medium')
  ],
  sample: () => ({values: {level: 'medium'}, file: async () => sampleFile(await photoPDF(), '样例-照片.pdf', 'sample-photo.pdf')}),
  run: (v, state) => guarded(async () => {
    const [file] = chosen(state);
    const out = await compressPDF(file, v.level);
    const changed = out.rows.filter(row => row.state === 'smaller'), saved = file.size - out.blob.size;
    const outcome = {smaller: tr('已缩小', 'made smaller'), kept: tr('保持原样', 'left as it was'), skipped: tr('不处理', 'not handled')};
    const lead = changed.length
      ? tr(` ${changed.length} 张图片被重新保存。文字和线条没有变。`, ` ${changed.length} ${changed.length === 1 ? 'picture was' : 'pictures were'} saved again. Text and lines are as before.`)
      : tr(' 没有能缩小的图片。文字和线条占不了多少空间，这个文件已经很小。', ' There was no picture to make smaller. Text and lines take little room, so the file is already small.');
    return {blob: out.blob, name: 'compressed.pdf', label: tr('下载压缩后的 PDF', 'Download the compressed PDF'),
      title: tr(`${bytes(file.size)} → ${bytes(out.blob.size)}${saved > 0 ? `，少了 ${Math.round(saved / file.size * 100)}%` : ''}`, `${bytes(file.size)} to ${bytes(out.blob.size)}${saved > 0 ? `, ${Math.round(saved / file.size * 100)}% less` : ''}`),
      view: sectioned(lead.trim(), table([tr('页', 'Page'), tr('像素', 'Pixels'), tr('大小', 'Size'), tr('结果', 'Result')],
        out.rows.map(row => [row.page || tr('不在页面上', 'not on a page'), `${row.width}×${row.height}`, `${bytes(row.before)} → ${bytes(row.after)}`, outcome[row.state]])))};
  })
};

SPECS['pdf-text'] = {
  action: ['提取文字', 'Extract text'],
  files: {mb: 80},
  form: () => [drop(CHOOSE, '.pdf', A_PDF), line('pages', PAGES, '')],
  sample: () => ({values: {pages: '1-2'}, file: async () => sampleFile(await SAMPLES.report(), '样例-季度报告.pdf', 'sample-report.pdf')}),
  run: (v, state) => guarded(async () => {
    const [file] = chosen(state);
    const out = await textOfPDF(file, v.pages), found = [...out.text.trim()];
    if (!found.length) fail(tr('这个文件里没有读到文字。它可能是扫描件或纯图片，本工具不做文字识别。', 'No text was found in this file. It may be a scan or made of pictures only; this tool does not read writing in pictures.'));
    return {blob: textFile(out.text), name: 'text.txt', label: tr('下载文本', 'Download text'),
      title: tr(`${pagesLine(out.pages)} · ${found.length} 个字符`, `${pagesLine(out.pages)} · ${found.length} ${found.length === 1 ? 'character' : 'characters'}`), view: excerpt(out.text)};
  })
};

SPECS['pdf-images'] = {
  action: ['提取图片', 'Extract pictures'],
  files: {mb: 80},
  form: () => [drop(CHOOSE, '.pdf', A_PDF)],
  sample: () => ({file: async () => sampleFile(await photoPDF(), '样例-照片.pdf', 'sample-photo.pdf')}),
  run: (v, state) => guarded(async () => {
    const [file] = chosen(state);
    const out = await extractImages(file);
    const pictures = `${out.count} ${out.count === 1 ? 'picture' : 'pictures'}`;
    const left = out.skipped ? tr(`另有 ${out.skipped} 张图片的编码这里打不开，例如 JPEG 2000 或传真编码。`, ` ${out.skipped} ${out.skipped === 1 ? 'picture uses' : 'pictures use'} an encoding this site cannot open, such as JPEG 2000 or fax.`) : '';
    return {blob: out.blob, name: 'pictures.zip', label: tr(`下载 ZIP（${out.count} 张图片）`, `Download ZIP (${pictures})`),
      title: tr(`取出 ${out.count} 张图片 · ${bytes(out.blob.size)}`, `${pictures} taken out · ${bytes(out.blob.size)}`),
      view: sectioned(tr(`JPEG 原样取出，其余存为 PNG；自带透明遮罩的图片存为 PNG 并保留透明。${left}`, `JPEGs come out as they were stored, the rest as PNG; a picture with a mask of its own keeps its transparency.${left}`).trim(),
        table([tr('页', 'Page'), tr('像素', 'Pixels'), tr('大小', 'Size'), tr('文件', 'File')], out.rows.map(row => [row.page || tr('不在页面上', 'not on a page'), `${row.width}×${row.height}`, bytes(row.size), row.file || tr('未取出', 'not taken out')])))};
  })
};

// A colour as the page writes it: six hexadecimal digits after a hash.
function shade(value) {
  if (!/^#[0-9a-f]{6}$/i.test(value)) fail(tr('颜色请写成 #RRGGBB，例如 #808080。', 'Write the colour as #RRGGBB, such as #808080.'));
  return value.toUpperCase();
}

SPECS['pdf-watermark'] = {
  action: ['添加水印', 'Add watermark'],
  files: {mb: 80},
  form: () => [
    drop(CHOOSE, '.pdf', A_PDF),
    line('text', ['水印文字', 'Watermark text'], tr('内部资料', 'Internal use only'), false),
    pick('mode', ['铺法', 'Layout'], [['tile', '铺满整页', 'Tiled over the page'], ['center', '页面中间一个', 'One in the middle of the page']], 'tile'),
    count('opacity', ['不透明度（%）', 'Opacity (%)'], 20, 5, 100),
    count('angle', ['倾斜角度', 'Angle (degrees)'], 30, -90, 90),
    count('size', ['字号', 'Text size'], 32, 8, 200),
    colour('colour', ['颜色', 'Colour'], '#808080'),
    line('pages', PAGES, '')
  ],
  sample: () => ({values: {text: tr('内部资料', 'Internal use only'), mode: 'tile', opacity: '15', angle: '45', size: '32', colour: '#808080', pages: ''}, file: async () => sampleFile(await SAMPLES.report(), '样例-季度报告.pdf', 'sample-report.pdf')}),
  run: (v, state) => guarded(async () => {
    const [file] = chosen(state);
    const words = v.text.trim();
    if (!words) fail(tr('请填写水印文字。', 'Enter the watermark text.'));
    const doc = await openDoc(file), total = (await pages(doc)).length;
    const blob = await watermarkPDF(doc, {text: words, mode: v.mode, opacity: number(v.opacity, '不透明度', 'Opacity', 5, 100) / 100, angle: number(v.angle, '角度', 'Angle', -90, 90),
      size: number(v.size, '字号', 'Text size', 8, 200), colour: shade(v.colour), pages: v.pages});
    return {blob, name: 'watermarked.pdf', label: tr('下载 PDF', 'Download PDF'),
      title: tr(`${pagesLine(HOW_MANY(total, v.pages))}加了水印`, `A watermark on ${pagesLine(HOW_MANY(total, v.pages))}`)};
  })
};

SPECS['pdf-page-numbers'] = {
  action: ['添加页码', 'Add page numbers'],
  files: {mb: 80},
  form: () => [
    drop(CHOOSE, '.pdf', A_PDF),
    pick('position', ['位置', 'Position'], [['bottom-center', '底部居中', 'Bottom centre'], ['bottom-right', '底部居右', 'Bottom right'], ['bottom-left', '底部居左', 'Bottom left'],
      ['top-center', '顶部居中', 'Top centre'], ['top-right', '顶部居右', 'Top right'], ['top-left', '顶部居左', 'Top left']], 'bottom-center'),
    line('format', ['格式：n 是页码，N 是总页数', 'Format: n is the page number, N the count'], 'n / N'),
    count('start', ['从几开始编', 'First number'], 1, -99999, 99999),
    count('skip', ['前面几页不编号', 'Pages at the start without a number'], 0, 0, 9999),
    count('size', ['字号', 'Text size'], 12, 6, 72),
    colour('colour', ['颜色', 'Colour'], '#555555'),
    count('margin', ['离纸边的距离（磅）', 'Distance from the edge (points)'], 24, 0, 400)
  ],
  sample: () => ({values: {position: 'bottom-center', format: tr('第 n 页 / 共 N 页', 'Page n of N'), start: '1', skip: '2', size: '12', colour: '#555555', margin: '24'}, file: async () => sampleFile(await SAMPLES.handbook(), '样例-手册.pdf', 'sample-handbook.pdf')}),
  run: (v, state) => guarded(async () => {
    const [file] = chosen(state);
    if (!/[nN]/.test(v.format)) fail(tr('格式里要有 n（页码）或 N（总页数）。', 'The format needs an n (the page number) or an N (the count).'));
    const doc = await openDoc(file), total = (await pages(doc)).length;
    const skip = number(v.skip, '不编号的页数', 'Pages left out', 0, 9999);
    const blob = await numberPDF(doc, {position: v.position, format: v.format, start: number(v.start, '起始页码', 'First number', -99999, 99999), skip,
      size: number(v.size, '字号', 'Text size', 6, 72), colour: shade(v.colour), margin: number(v.margin, '距离', 'Distance', 0, 400)});
    return {blob, name: 'numbered.pdf', label: tr('下载 PDF', 'Download PDF'),
      title: tr(`${pagesLine(Math.max(0, total - skip))}编了号`, `${pagesLine(Math.max(0, total - skip))} numbered`)};
  })
};

SPECS['pdf-protect'] = {
  action: ['加密 PDF', 'Seal PDF'],
  files: {mb: 80},
  form: () => [drop(CHOOSE, '.pdf', A_PDF), line('password', ['打开密码', 'Password to open'], '', false, true), line('again', ['再输一次', 'Once more'], '', false, true)],
  sample: () => ({values: {password: 'sample-2026', again: 'sample-2026'}, file: async () => sampleFile(await SAMPLES.notes(), '样例-更新说明.pdf', 'sample-notes.pdf')}),
  run: (v, state) => guarded(async () => {
    const [file] = chosen(state);
    if (!v.password) fail(tr('请输入密码。', 'Enter a password.'));
    if (v.password !== v.again) fail(tr('两次输入的密码不一样。', 'The two passwords differ.'));
    if (new TextEncoder().encode(v.password).length > 127) fail(tr('密码最长 127 字节（一个汉字占 3 字节），请缩短一些。', 'A password can be at most 127 bytes, and a Chinese character takes three. Shorten it.'));
    const blob = await protectPDF(file, v.password);
    return {blob, name: 'protected.pdf', label: tr('下载 PDF', 'Download PDF'),
      title: tr('已加密（AES-256）· 请记好密码，忘了就无法打开', 'Sealed with AES-256 · keep the password: nothing opens the file without it')};
  })
};

SPECS['pdf-unlock'] = {
  action: ['PDF 解锁', 'Unlock PDF'],
  files: {mb: 80},
  form: () => [drop(['选择带密码的 PDF 文件', 'Choose a PDF that has a password'], '.pdf', A_PDF), line('password', ['现在的打开密码', 'Its password'], '', false, true)],
  sample: () => ({values: {password: 'sample'}, file: async () => sampleFile(await protectPDF(await SAMPLES.notes(), 'sample'), '样例-已加密.pdf', 'sample-locked.pdf')}),
  run: (v, state) => guarded(async () => {
    const [file] = chosen(state);
    // A file that only has restrictions opens without a password, so an empty one is tried as well.
    let blob;
    try { blob = await unlockPDF(file, v.password); }
    catch (error) {
      if (error?.code === 'wrongpass' && !v.password) fail(tr('这个文件需要密码才能打开，请输入密码。', 'This file needs its password. Enter it.'));
      throw error;
    }
    return {blob, name: 'unlocked.pdf', label: tr('下载 PDF', 'Download PDF'), title: tr('密码和限制已去除', 'The password and the restrictions are gone')};
  })
};

// What a file says about itself, which can be changed and saved.
const FACTS = [['Title', 'title', '标题', 'Title'], ['Author', 'author', '作者', 'Author'], ['Subject', 'subject', '主题', 'Subject'], ['Keywords', 'keywords', '关键词', 'Keywords'], ['Creator', 'creator', '创建者', 'Creator']];
SPECS['pdf-meta'] = {
  action: ['保存信息', 'Save information'],
  files: {mb: 80, picked: async (state, files, pick) => {
    // What the file says now fills the fields, so that one word can be changed and the rest kept.
    const info = await describe(await guarded(() => openDoc(files[0])));
    state.before = info;
    for (const [id, key] of FACTS) $('#' + id).value = info[key];
    const shapes = info.sizes.map(s => `${s.size} pt${info.sizes.length > 1 ? tr(`（${s.count} 页）`, ` (${s.count} ${s.count === 1 ? 'page' : 'pages'})`) : ''}`).join(' · ');
    const none = tr('未记录', 'not recorded');
    under(pick, sectioned(tr('这个文件现在的情况', 'What the file says now'), table([tr('项目', 'Item'), tr('内容', 'Value')], [
      [tr('页数', 'Pages'), pagesLine(info.pages)], [tr('页面大小', 'Page size'), shapes], [tr('PDF 版本', 'PDF version'), info.version.toFixed(1)],
      [tr('创建时间', 'Created'), info.created || none], [tr('修改时间', 'Modified'), info.modified || none],
      [tr('生成软件', 'Made by'), [info.creator, info.producer].filter(Boolean).join(' · ') || none]])));
  }},
  form: () => [drop(CHOOSE, '.pdf', A_PDF), ...FACTS.map(([id, , zh, en]) => line(id, [zh, en], '', false))],
  sample: () => ({values: {Title: 'Quarterly report', Author: '', Subject: '', Keywords: '', Creator: ''}, file: async () => sampleFile(await SAMPLES.report(), '样例-季度报告.pdf', 'sample-report.pdf')}),
  run: (v, state) => guarded(async () => {
    const [file] = chosen(state);
    const fields = Object.fromEntries(FACTS.map(([id]) => [id, v[id]]));
    const blob = await setInfoPDF(file, fields);
    const none = tr('（空）', '(none)'), before = state.before || {};
    return {blob, name: 'document.pdf', label: tr('下载 PDF', 'Download PDF'), title: tr('信息已保存', 'The information is saved'),
      view: table([tr('项目', 'Item'), tr('原来', 'Before'), tr('现在', 'Now')], FACTS.map(([id, key, zh, en]) => [tr(zh, en), before[key] || none, fields[id].trim() || none]))};
  })
};

return SPECS;
};
})();
