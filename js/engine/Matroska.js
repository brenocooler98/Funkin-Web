const SEGMENT = 0x18538067;
const INFO = 0x1549a966;
const TIMESTAMP_SCALE = 0x2ad7b1;
const TRACKS = 0x1654ae6b;
const TRACK_ENTRY = 0xae;
const TRACK_NUMBER = 0xd7;
const TRACK_TYPE = 0x83;
const CLUSTER = 0x1f43b675;
const CLUSTER_TIME = 0xe7;
const BLOCK_GROUP = 0xa0;
const BLOCK = 0xa1;
const BLOCK_DURATION = 0x9b;
const SUBTITLE_TRACK = 0x11;
const FIELDS_BEFORE_TEXT = 8;

class Reader {
  constructor(bytes) {
    this.bytes = bytes;
  }

  variable(at, keepMarker) {
    const first = this.bytes[at];
    const length = Math.clz32(first) - 23;
    let value = keepMarker ? first : first & (0xff >> length);
    let unknown = !keepMarker && value === 0xff >> length;
    for (let index = 1; index < length; index++) {
      const byte = this.bytes[at + index];
      value = value * 256 + byte;
      unknown &&= byte === 0xff;
    }
    return { value: unknown ? Infinity : value, next: at + length };
  }

  *children(start, end) {
    let at = start;
    while (at < end) {
      const id = this.variable(at, true);
      const size = this.variable(id.next, false);
      const stop = Math.min(end, size.next + size.value);
      yield { id: id.value, start: size.next, end: stop };
      at = stop;
    }
  }

  number({ start, end }) {
    let value = 0;
    for (let at = start; at < end; at++) value = value * 256 + this.bytes[at];
    return value;
  }
}

function plainText(data) {
  const fields = data.split(',');
  return fields.slice(FIELDS_BEFORE_TEXT).join(',').replace(/\{[^}]*\}/g, '').replace(/\\[Nn]/g, '\n').replace(/\\h/g, ' ').trim();
}

export function readSubtitles(buffer) {
  const reader = new Reader(new Uint8Array(buffer));
  const decoder = new TextDecoder();
  const entries = [];
  let scale = 1;
  let track = null;
  for (const segment of reader.children(0, buffer.byteLength)) {
    if (segment.id !== SEGMENT) continue;
    for (const part of reader.children(segment.start, segment.end)) {
      if (part.id === INFO) {
        for (const item of reader.children(part.start, part.end)) if (item.id === TIMESTAMP_SCALE) scale = reader.number(item) / 1e6;
      } else if (part.id === TRACKS) {
        for (const entry of reader.children(part.start, part.end)) {
          if (entry.id !== TRACK_ENTRY) continue;
          const items = new Map([...reader.children(entry.start, entry.end)].map((item) => [item.id, item]));
          if (reader.number(items.get(TRACK_TYPE)) === SUBTITLE_TRACK) track ??= reader.number(items.get(TRACK_NUMBER));
        }
      } else if (part.id === CLUSTER && track != null) {
        let time = 0;
        for (const item of reader.children(part.start, part.end)) {
          if (item.id === CLUSTER_TIME) time = reader.number(item);
          if (item.id !== BLOCK_GROUP) continue;
          const group = new Map([...reader.children(item.start, item.end)].map((child) => [child.id, child]));
          const block = group.get(BLOCK);
          const number = reader.variable(block.start, false);
          if (number.value !== track || !group.has(BLOCK_DURATION)) continue;
          const offset = new DataView(buffer, number.next, 2).getInt16(0);
          const start = (time + offset) * scale;
          const text = plainText(decoder.decode(new Uint8Array(buffer, number.next + 3, block.end - number.next - 3)));
          if (text) entries.push({ start, end: start + reader.number(group.get(BLOCK_DURATION)) * scale, text });
        }
      }
    }
  }
  return entries;
}
