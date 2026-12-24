// A small ABI coder: enough for the two contracts in this project (words, bytes, string, dynamic word arrays).
import { keccak_256 } from "./vendor/eth.js";

export const hex = (b) => "0x" + Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
export const unhex = (h) => Uint8Array.from((h.replace(/^0x/, "").match(/../g) || []).map((x) => parseInt(x, 16)));
export const utf8 = (s) => new TextEncoder().encode(s);
export const concat = (...a) => {
  const out = new Uint8Array(a.reduce((n, x) => n + x.length, 0));
  let i = 0;
  for (const x of a) { out.set(x, i); i += x.length; }
  return out;
};
export const word = (v) => unhex(BigInt(v).toString(16).padStart(64, "0"));
export const toBig = (b) => b.length ? BigInt(hex(b)) : 0n;
const padRight = (b) => concat(b, new Uint8Array((32 - (b.length % 32)) % 32));

const isDynamic = (t) => t === "bytes" || t === "string" || t.endsWith("[]");

export function encode(types, values) {
  const head = [], tail = [];
  let off = types.length * 32;
  types.forEach((t, i) => {
    const v = values[i];
    if (!isDynamic(t)) return head.push(word(v));
    let body;
    if (t.endsWith("[]")) body = concat(word(v.length), ...v.map(word));
    else {
      const raw = t === "string" ? utf8(v) : v;
      body = concat(word(raw.length), padRight(raw));
    }
    head.push(word(off));
    tail.push(body);
    off += body.length;
  });
  return concat(...head, ...tail);
}

function one(t, w) {
  const n = toBig(w);
  if (t === "address") return hex(w.slice(12));
  if (t.startsWith("bytes")) return hex(w);
  if (t === "bool") return n === 1n;
  return n;
}

export function decode(types, data) {
  return types.map((t, i) => {
    const w = data.slice(i * 32, i * 32 + 32);
    if (!isDynamic(t)) return one(t, w);
    const at = Number(toBig(w)), len = Number(toBig(data.slice(at, at + 32)));
    if (t.endsWith("[]")) return Array.from({ length: len }, (_, k) => one(t.slice(0, -2), data.slice(at + 32 + k * 32, at + 64 + k * 32)));
    const raw = data.slice(at + 32, at + 32 + len);
    return t === "string" ? new TextDecoder().decode(raw) : raw;
  });
}

const typesOf = (f) => f.inputs.map((i) => i.type);
const topic = (f) => keccak_256(utf8(`${f.name}(${typesOf(f).join(",")})`));

/** Wraps a compiled contract: call data in, readable events, errors and results out. */
export class Kontrak {
  constructor({ abi, bytecode }) {
    this.bytecode = unhex(bytecode);
    this.fn = {}; this.byData = {}; this.events = {}; this.errors = {};
    for (const f of abi) {
      if (f.type === "function") { f.sel = topic(f).slice(0, 4); this.fn[f.name] = f; this.byData[hex(f.sel)] = f; }
      if (f.type === "event") this.events[hex(topic(f))] = f;
      if (f.type === "error") this.errors[hex(topic(f).slice(0, 4))] = f.name;
      if (f.type === "constructor") this.ctor = f;
    }
  }
  deploy(...args) { return concat(this.bytecode, encode(typesOf(this.ctor), args)); }
  data(name, ...args) { const f = this.fn[name]; return concat(f.sel, encode(typesOf(f), args)); }
  parseCall(data) {
    const f = this.byData[hex(data.slice(0, 4))];
    return f && { nama: f.name, args: decode(typesOf(f), data.slice(4)) };
  }
  result(name, ret) { return decode(this.fn[name].outputs.map((o) => o.type), ret)[0]; }
  parseLog([, topics, data]) {
    const f = this.events[hex(topics[0])];
    if (!f) return null;
    const v = decode(typesOf(f), data);
    return { acara: f.name, ...Object.fromEntries(f.inputs.map((x, i) => [x.name, v[i]])) };
  }
  error(ret) { return this.errors[hex(ret.slice(0, 4))] || "Ditolak"; }
}
