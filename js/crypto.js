// Ballot secrecy on secp256k1: exponential ElGamal, zero-knowledge proofs that a ballot is valid,
// a 2-of-3 distributed key, and decryption shares that carry their own proof. No DOM, no chain.
import { secp256k1, sha256 } from "./vendor/eth.js";
import { concat, toBig, utf8, word } from "./abi.js";

const P = secp256k1.Point, G = P.BASE, O = P.ZERO, N = P.Fn.ORDER;
export const mod = (a) => ((a % N) + N) % N;
const inv = (a) => P.Fn.inv(mod(a));
const mul = (p, k) => { k = mod(k); return k === 0n ? O : p.multiplyUnsafe(k); };
const g = (k) => { k = mod(k); return k === 0n ? O : G.multiply(k); };
const enc = (p) => p.toBytes(true);
const PT = 33, SC = 32;
/** Hash to a scalar. Everything a proof depends on goes in here. */
export const hashScalar = (label, ...parts) => mod(toBig(sha256(concat(utf8(`UndiRantai/${label}`), ...parts))));
export const rawak = () => { for (;;) { const k = mod(toBig(crypto.getRandomValues(new Uint8Array(32)))); if (k) return k; } };

// ---------- one encrypted 0 or 1 ----------
/** Encrypts m with randomness r and proves (Chaum-Pedersen OR) that m is 0 or 1, without saying which. */
function sulitBit(H, m, r, ctx, rng) {
  const A = g(r), B = g(BigInt(m)).add(mul(H, r));
  const w = rng(), cf = rng(), sf = rng(), f = m === 1 ? 0 : 1;
  const a = [], b = [];
  a[f] = g(sf).add(mul(A, -cf));
  b[f] = mul(H, sf).add(mul(B.subtract(g(BigInt(f))), -cf));
  const real = 1 - f;
  a[real] = g(w); b[real] = mul(H, w);
  const c = hashScalar("bit", ctx, enc(A), enc(B), enc(a[0]), enc(b[0]), enc(a[1]), enc(b[1]));
  const cs = [], ss = [];
  cs[f] = cf; ss[f] = sf;
  cs[real] = mod(c - cf); ss[real] = mod(w + cs[real] * r);
  return { A, B, bytes: concat(enc(A), enc(B), word(cs[0]), word(cs[1]), word(ss[0]), word(ss[1])) };
}
const BIT = PT * 2 + SC * 4;

function bacaBit(b) {
  const s = (i) => toBig(b.slice(PT * 2 + SC * i, PT * 2 + SC * (i + 1)));
  return { A: P.fromBytes(b.slice(0, PT)), B: P.fromBytes(b.slice(PT, PT * 2)), c: [s(0), s(1)], s: [s(2), s(3)] };
}
function semakBit(H, { A, B, c, s }, ctx) {
  const a = [], b = [];
  for (const v of [0, 1]) {
    a[v] = g(s[v]).add(mul(A, -c[v]));
    b[v] = mul(H, s[v]).add(mul(B.subtract(g(BigInt(v))), -c[v]));
    if (a[v].equals(O) || b[v].equals(O)) return false;
  }
  return mod(c[0] + c[1]) === hashScalar("bit", ctx, enc(A), enc(B), enc(a[0]), enc(b[0]), enc(a[1]), enc(b[1]));
}

// ---------- equality of discrete logs: X = xG and Y = xQ ----------
function buktiSama(label, x, X, Q, Y, ctx, rng) {
  const w = rng();
  const c = hashScalar(label, ctx, enc(X), enc(Q), enc(Y), enc(g(w)), enc(mul(Q, w)));
  return concat(word(c), word(mod(w + c * x)));
}
function semakSama(label, X, Q, Y, bytes, ctx) {
  const c = toBig(bytes.slice(0, SC)), s = toBig(bytes.slice(SC, SC * 2));
  const a = g(s).add(mul(X, -c)), b = mul(Q, s).add(mul(Y, -c));
  if (a.equals(O) || b.equals(O)) return false;
  return c === hashScalar(label, ctx, enc(X), enc(Q), enc(Y), enc(a), enc(b));
}

// ---------- ballots ----------
/**
 * Encrypts a ballot. `nilai` is one number per candidate; an honest device passes a single 1.
 * Returns the bytes for the chain and the randomness, which only an audit may reveal.
 */
export function sulitUndi(H, nilai, ctx, rng = rawak) {
  const rs = nilai.map(() => rng());
  const bits = nilai.map((m, i) => sulitBit(H, m, rs[i], concat(ctx, word(i)), rng));
  const R = rs.reduce((x, y) => mod(x + y), 0n);
  const sA = bits.reduce((x, b) => x.add(b.A), O), sB = bits.reduce((x, b) => x.add(b.B), O).subtract(G);
  return { bytes: concat(...bits.map((b) => b.bytes), buktiSama("sum", R, sA, H, sB, ctx, rng)), rs };
}
export const panjangUndi = (calon) => calon * BIT + SC * 2;

/** Checks a ballot's proofs: each entry is 0 or 1, and together they add to exactly one vote. */
export function semakUndi(H, calon, bytes, ctx) {
  if (bytes.length !== panjangUndi(calon)) return { sah: false, sebab: "Panjang undi salah" };
  try {
    const bits = Array.from({ length: calon }, (_, i) => bacaBit(bytes.slice(i * BIT, (i + 1) * BIT)));
    for (let i = 0; i < calon; i++) if (!semakBit(H, bits[i], concat(ctx, word(i)))) return { sah: false, sebab: "Ada petak yang bukan 0 atau 1" };
    const sA = bits.reduce((x, b) => x.add(b.A), O), sB = bits.reduce((x, b) => x.add(b.B), O).subtract(G);
    if (!semakSama("sum", sA, H, sB, bytes.slice(calon * BIT), ctx)) return { sah: false, sebab: "Jumlah pangkah bukan satu" };
    return { sah: true, bits };
  } catch { return { sah: false, sebab: "Undi tidak boleh dibaca" }; }
}

/** The audit: with the revealed randomness anyone can open each box. Returns the numbers inside, or null if they do not match. */
export function bukaAudit(H, calon, bytes, rs) {
  const isi = [];
  for (let i = 0; i < calon; i++) {
    const { A, B } = bacaBit(bytes.slice(i * BIT, (i + 1) * BIT));
    const M = B.subtract(mul(H, rs[i]));
    if (!A.equals(g(rs[i]))) return null;
    isi.push(M.equals(O) ? 0 : M.equals(G) ? 1 : null);
  }
  return isi;
}

/** Adds ciphertexts candidate by candidate. Adding encrypted votes gives the encrypted total. */
export function campur(calon, senaraiBits) {
  return Array.from({ length: calon }, (_, i) => senaraiBits.reduce((s, b) => ({ A: s.A.add(b[i].A), B: s.B.add(b[i].B) }), { A: O, B: O }));
}

// ---------- 2-of-3 key: each holder deals a random line; nobody ever holds the full key ----------
const DEAL = PT * 2 + SC * 2;
export function agihKunci(n, ctx, rng = rawak) {
  const garis = Array.from({ length: n }, () => [rng(), rng()]);
  const awam = concat(...garis.map(([a0, a1], i) => {
    const X = g(a0);
    return concat(enc(X), enc(g(a1)), buktiSama("deal", a0, X, G, X, concat(ctx, word(i + 1)), rng));
  }));
  const syer = Array.from({ length: n }, (_, j) => garis.reduce((s, [a0, a1]) => mod(s + a0 + a1 * BigInt(j + 1)), 0n));
  return { awam, syer };
}
export function bacaKunci(awam, ctx) {
  const n = awam.length / DEAL, deals = [];
  for (let i = 0; i < n; i++) {
    const b = awam.slice(i * DEAL, (i + 1) * DEAL), X = P.fromBytes(b.slice(0, PT));
    if (!semakSama("deal", X, G, X, b.slice(PT * 2), concat(ctx, word(i + 1)))) throw new Error("Bukti kunci tidak sah");
    deals.push([X, P.fromBytes(b.slice(PT, PT * 2))]);
  }
  return {
    H: deals.reduce((s, [a]) => s.add(a), O),
    pemegang: Array.from({ length: n }, (_, j) => deals.reduce((s, [a, b]) => s.add(a).add(mul(b, BigInt(j + 1))), O)),
  };
}

const SHARE = PT + SC * 2;
export function bukaSyer(syer, jumlah, ctx, rng = rawak) {
  const X = g(syer);
  return concat(...jumlah.map(({ A }, i) => {
    const D = mul(A, syer);
    return concat(enc(D), buktiSama("share", syer, X, A, D, concat(ctx, word(i)), rng));
  }));
}
export function semakSyer(X, jumlah, bytes, ctx) {
  if (bytes.length !== jumlah.length * SHARE) return null;
  try {
    const Ds = [];
    for (let i = 0; i < jumlah.length; i++) {
      const b = bytes.slice(i * SHARE, (i + 1) * SHARE), D = P.fromBytes(b.slice(0, PT));
      if (!semakSama("share", X, jumlah[i].A, D, b.slice(PT), concat(ctx, word(i)))) return null;
      Ds.push(D);
    }
    return Ds;
  } catch { return null; }
}

/** Combines two valid shares into totals. `syer` is [{ n, Ds }]; totals are found by counting up to `maks`. */
export function gabung(jumlah, syer, maks) {
  const [x, y] = syer.map((s) => BigInt(s.n));
  const lx = mod(y * inv(y - x)), ly = mod(x * inv(x - y));
  return jumlah.map(({ B }, i) => {
    const M = B.subtract(mul(syer[0].Ds[i], lx)).subtract(mul(syer[1].Ds[i], ly));
    let p = O;
    for (let k = 0; k <= maks; k++) { if (p.equals(M)) return k; p = p.add(G); }
    return null;
  });
}
export const titikHex = (p) => p.toHex(true);
