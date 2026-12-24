// Runs the real contracts, chain and cryptography. Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PilihanRaya, KUNCI, ALAMAT, ALAMAT_UNDI, ALAMAT_DANA, Undi, Dana, sulitUndi, semakUndi, bukaAudit, kodJejak, capJari } from "../js/election.js";
import { blockOpts, gantiBlok, meterai, rawTx, semakBlok } from "../js/chain.js";
import { RLP, createBlockFromRLP } from "../js/vendor/eth.js";
import { decode, encode, hex, unhex } from "../js/abi.js";
import { REKOD_AWAL, UNDI_CONTOH } from "../js/data.js";

const benih = JSON.parse(readFileSync("data/benih.json", "utf8"));
const baharu = () => PilihanRaya.daripada(benih);
const tolak = (nama) => (e) => e.message === nama;
const jangkaan = [0, 1, 2, 3].map((c) => UNDI_CONTOH.filter((x) => x === c).length);

test("ABI coder round-trips dynamic values", () => {
  const v = [7n, "Dato' Harun é", unhex("0x0102"), [1n, 2n]];
  const d = decode(["uint256", "string", "bytes", "uint256[]"], encode(["uint256", "string", "bytes", "uint256[]"], v));
  assert.deepEqual([d[0], d[1], hex(d[2]), d[3]], [7n, v[1], "0x0102", [1n, 2n]]);
});

test("seed chain replays, and totals match the written data", async () => {
  const p = await baharu();
  assert.equal(p.s.undi.length, 40);
  assert.equal(p.s.fasa, 1);
  const d = p.dana();
  for (const c of [0, 1, 2, 3]) for (const [k, j] of [["derma", 1], ["belanja", 2]]) {
    assert.equal(d[c][k], BigInt(REKOD_AWAL.filter((r) => r[0] === c && r[1] === j).reduce((t, r) => t + r[3], 0)) * 100n);
  }
assert.deepEqual([...new Set(p.s.amaran.map((a) => `${a.calon}:${a.kod}`))].sort(), ["1:1", "1:2", "1:3"]);
  assert.ok(d[1].belanja > 200_000_00n);
});

test("vote, close, two shares, declare: the count is right and individual votes stay closed", async () => {
  const p = await baharu();
  const { bytes } = sulitUndi(ALAMAT.pengundi[40], [0, 0, 0, 1]);
  await p.buangUndi(40, bytes);
  assert.ok(p.cari(kodJejak(bytes)));
  await assert.rejects(p.buangUndi(40, sulitUndi(ALAMAT.pengundi[40], [1, 0, 0, 0]).bytes), tolak("SudahMengundi"));
  await assert.rejects(p.hantar(KUNCI.hantu, ALAMAT_UNDI, Undi, Undi.data("undi", bytes)), tolak("TidakBerdaftar"));
  await assert.rejects(p.hantar(KUNCI.hantu, ALAMAT_UNDI, Undi, Undi.data("tutup")), tolak("BukanPegawai"));
  await p.tutup();
  await assert.rejects(p.buangUndi(41, bytes), tolak("FasaSalah"));
  const { jumlah, sah, ditolak } = await p.semakSemua();
  assert.deepEqual([sah, ditolak.length], [41, 0]);
  await p.hantarSyer(2, p.buatSyer(2, jumlah));
  assert.equal(p.kira(jumlah, 41), null, "one holder alone cannot open the count");
  await assert.rejects(p.isytihar([1, 1, 1, 1]), tolak("SyerTidakCukup"));
  await p.hantarSyer(0, p.buatSyer(0, jumlah));
  const k = p.kira(jumlah, 41);
  assert.deepEqual(k, jangkaan.map((x, i) => x + (i === 3 ? 1 : 0)));
  await p.isytihar(k);
  assert.deepEqual(p.s.keputusan, k);
  const q = await PilihanRaya.daripada(p.r.simpan());
  assert.deepEqual(q.s.keputusan, k);
});

test("every pair of key holders opens the same count; a lying holder is caught", async () => {
  const p = await baharu();
  const { jumlah } = await p.semakSemua();
  for (const [a, b] of [[0, 1], [0, 2], [1, 2]]) {
    p.s.syer = [a, b].map((i) => ({ n: i + 1, syer: p.buatSyer(i, jumlah) }));
    assert.deepEqual(p.kira(jumlah, 40), jangkaan);
  }
  assert.equal(p.semakSyer(1, jumlah, p.buatSyer(1, jumlah, true)), null);
});

test("bad ballots fail their proof", () => {
  const v = ALAMAT.pengundi[41];
  for (const isi of [[5, 0, 0, 0], [1, 1, 0, 0], [0, 0, 0, 0], [2, -1, 0, 0]]) assert.equal(semakUndi(v, sulitUndi(v, isi).bytes).sah, false, String(isi));
  const { bytes } = sulitUndi(v, [0, 1, 0, 0]);
  assert.equal(semakUndi(v, bytes).sah, true);
  assert.equal(semakUndi(ALAMAT.pengundi[42], bytes).sah, false, "copied from another voter");
  const rosak = bytes.slice(); rosak[100] ^= 1;
  assert.equal(semakUndi(v, rosak).sah, false);
});

test("audit exposes a device that swaps the vote", () => {
  const { bytes, rs } = sulitUndi(ALAMAT.pengundi[41], [0, 0, 1, 0]);
  assert.deepEqual(bukaAudit(bytes, rs), [0, 0, 1, 0]);
  assert.equal(bukaAudit(bytes, [rs[1], rs[0], rs[2], rs[3]]), null);
});

test("campaign money: only the agent writes, limits warn, corrections keep the original", async () => {
  const p = await baharu();
  await assert.rejects(p.hantar(KUNCI.ejen[0], ALAMAT_DANA, Dana, Dana.data("catat", 1, 1, "X", 100n, capJari("x"))), tolak("BukanEjenCalon"));
  await assert.rejects(p.catat(0, 1, "X", 0n, "x"), tolak("JumlahKosong"));
  const sebelum = p.dana()[2];
  await p.catat(2, 2, "UndiDiterima", 180_000_00n, "invois");
  assert.equal(p.s.undi.length, 40, "a supplier's name cannot pose as an event");
  assert.ok(p.s.amaran.some((a) => a.calon === 2 && a.kod === 1));
  const id = p.s.rekod.at(-1).id;
  await p.betulkan(2, id, 1_800_00n, "Tersilap taip");
  assert.equal(p.dana()[2].belanja, sebelum.belanja + 1_800_00n);
  assert.equal(p.s.rekod.find((r) => r.id === id).sen, 180_000_00n);
  await assert.rejects(p.betulkan(2, id, 1n, "lagi"), tolak("SudahDibetulkan"));
});

test("rewriting history: editing and rehashing are refused; three colluding nodes can delete, but the receipt shows it", async () => {
  const p = await baharu();
  const u = p.s.undi[12], i = p.r.blok[u.blok].block.transactions.findIndex((t) => hex(t.hash()) === u.tx);
  const padam = (txs) => txs.filter((_, k) => k !== i);
  const a = await p.ubahSejarah(u.blok, padam, 1), b = await p.ubahSejarah(u.blok, padam, 2), c = await p.ubahSejarah(u.blok, padam, 3);
  assert.deepEqual([a.diterima, a.kandungan, b.diterima, b.kandungan, b.meterai], [false, false, false, true, 1]);
  assert.equal(c.diterima, true);
  assert.equal(c.palsu.cari(u.kod), undefined);
  assert.equal(p.cari(u.kod), u);
});

test("changing an amount breaks the agent's signature even when nodes collude", async () => {
  const p = await baharu();
  const r = p.s.rekod[0], i = p.r.blok[r.blok].block.transactions.findIndex((t) => hex(t.hash()) === r.tx);
  const tukar = (txs) => txs.map((t, k) => { if (k !== i) return t; const x = [...t], d = x[5].slice(); d[4 + 32 * 4 - 2] ^= 1; x[5] = d; return x; });
  for (const tahap of [1, 2, 3]) assert.equal((await p.ubahSejarah(r.blok, tukar, tahap)).diterima, false);
  assert.equal((await p.ubahSejarah(r.blok, tukar, 3)).tandatangan, false);
});

test("a node refuses a tampered block when syncing", async () => {
  const p = await baharu();
  const x = p.r.blok[3], palsu = await gantiBlok(x.block, rawTx(x.block).slice(1), { cap: true });
  const s = await semakBlok(palsu, x.meterai, p.r.blok[2].block, p.r.nod);
  assert.equal(s.ok, false);
  const rosak = structuredClone(benih); rosak[2].rlp = hex(palsu.serialize());
  await assert.rejects(PilihanRaya.daripada(rosak));
});

test("a node re-executes: a fully sealed block with a false state is still refused", async () => {
  const [h, txs, u] = RLP.decode(unhex(benih[0].rlp));
  h[3] = new Uint8Array(32).fill(7);
  const block = createBlockFromRLP(RLP.encode([h, txs, u]), blockOpts);
  const palsu = { rlp: hex(block.serialize()), meterai: KUNCI.nod.map((sk) => meterai(block.hash(), sk)) };
  await assert.rejects(PilihanRaya.daripada([palsu]), /state/i);
});
