// The election itself: who holds which key, what goes into each transaction, and how anyone can recheck everything.
import { sha256, keccak_256, createContractAddress, createAddressFromString } from "./vendor/eth.js";
import { concat, hex, Kontrak, unhex, utf8, word } from "./abi.js";
import { Rantai, alamat, semakBlok, gantiBlok, rawTx, meterai } from "./chain.js";
import * as K from "./crypto.js";
import { Undi as UndiABI, Dana as DanaABI } from "./contracts.js";
import { CALON, HAD_BELANJA, HAD_PENDERMA, MULA, NOD, PEMEGANG, PENGUNDI } from "./data.js";

export const Undi = new Kontrak(UndiABI), Dana = new Kontrak(DanaABI);
const n = CALON.length;

// Demo keys are derived from public labels so that everyone sees the same election. Never do this for real.
const kunci = (peranan, i = 0) => sha256(utf8(`undirantai-demo:${peranan}:${i}`));
const senarai = (peranan, j) => Array.from({ length: j }, (_, i) => kunci(peranan, i));
export const KUNCI = {
  pegawai: kunci("pegawai"), nod: senarai("nod", NOD.length), pemegang: senarai("pemegang", PEMEGANG.length),
  ejen: senarai("ejen", n), pengundi: senarai("pengundi", PENGUNDI), hantu: kunci("hantu"),
};
export const ALAMAT = Object.fromEntries(Object.entries(KUNCI).map(([k, v]) => [k, Array.isArray(v) ? v.map(alamat) : alamat(v)]));
const kontrakKe = (nonce) => createContractAddress(createAddressFromString(ALAMAT.pegawai), BigInt(nonce)).toString();
export const ALAMAT_UNDI = kontrakKe(0), ALAMAT_DANA = kontrakKe(1);

/** A repeatable stream of scalars, for the demo trustees' key and for building the seed. */
export function aliran(benih) { let i = 0; return () => K.hashScalar("demo", utf8(benih), word(i++)); }
const CTX_KUNCI = utf8("Kuala Rantai P.000");
const agihan = K.agihKunci(PEMEGANG.length, CTX_KUNCI, aliran("pemegang"));
export const kunciAwam = K.bacaKunci(agihan.awam, CTX_KUNCI);
const H = kunciAwam.H;

/** Ties a ballot to one contract and one voter, so nobody can copy another voter's ballot as their own. */
const konteks = (pengundi) => concat(unhex(ALAMAT_UNDI), unhex(pengundi));
export const sulitUndi = (pengundi, nilai, rng) => K.sulitUndi(H, nilai, konteks(pengundi), rng);
export const semakUndi = (pengundi, bytes) => K.semakUndi(H, n, bytes, konteks(pengundi));
export const bukaAudit = (bytes, rs) => K.bukaAudit(H, n, bytes, rs);
export const kodJejak = (bytes) => hex(keccak_256(bytes));
export const capJari = (teks) => hex(keccak_256(utf8(teks)));

const mulaRantai = () => Rantai.baharu({
  nod: ALAMAT.nod, masa: MULA,
  akaun: [ALAMAT.pegawai, ...ALAMAT.pemegang, ...ALAMAT.ejen, ...ALAMAT.pengundi, ALAMAT.hantu],
});

export class PilihanRaya {
  /** Builds a node from serialised blocks: each block is checked and executed again from scratch. */
  static async daripada(blok, lapor) {
    const p = new PilihanRaya();
    p.r = await mulaRantai();
    for (let i = 0; i < blok.length; i++) { await p.r.terima(blok[i]); await lapor?.(i + 1, blok.length); }
    p.indeks();
    return p;
  }

  async lombong(txs, masa = Math.floor(Date.now() / 1000)) {
    await this.r.lombong(txs, BigInt(masa), KUNCI.nod);
    this.indeks();
    return this.r.hujung;
  }
  /** Asks the contract first. Throws the contract's own error name if it refuses. */
  async hantar(sk, ke, kontrak, data, masa) {
    const tx = await this.r.tx(sk, ke, data);
    const gagal = await this.r.cuba(tx);
    if (gagal) throw Object.assign(new Error(kontrak.error(gagal)), { kontrak: true });
    await this.lombong([tx], masa);
    return hex(tx.hash());
  }

  /** Reads every event off the chain into plain lists. The page draws only from this. */
  indeks() {
    const s = { undi: [], rekod: [], amaran: [], syer: [], fasa: 0, keputusan: null, blok: [] };
    for (const { block, resit, meterai: m } of this.r.blok) {
      const nombor = Number(block.header.number), b = { nombor, hash: hex(block.hash()), induk: hex(block.header.parentHash), masa: Number(block.header.timestamp), meterai: m.length, tx: [] };
      block.transactions.forEach((tx, i) => {
        const dari = tx.getSenderAddress().toString(), ke = tx.to?.toString();
        const kon = ke === ALAMAT_UNDI ? Undi : ke === ALAMAT_DANA ? Dana : null;
        const t = { hash: hex(tx.hash()), dari, ke, blok: nombor, masa: b.masa, gas: Number(resit[i].cumulativeBlockGasUsed - (i ? resit[i - 1].cumulativeBlockGasUsed : 0n)), panggilan: kon?.parseCall(tx.data) || { nama: "kontrak baharu" } };
        b.tx.push(t);
        for (const [addr, topics, data] of resit[i].logs) {
          const dari = hex(addr), kon = dari === ALAMAT_UNDI ? Undi : dari === ALAMAT_DANA ? Dana : null;
          const e = kon?.parseLog([addr, topics, data]);
          if (e) catatAcara(s, e, { tx: t.hash, blok: nombor, masa: b.masa });
        }
      });
      s.blok.push(b);
    }
    this.s = s;
    return s;
  }

  // ---------- voting ----------
  buangUndi(i, bytes, masa) { return this.hantar(KUNCI.pengundi[i], ALAMAT_UNDI, Undi, Undi.data("undi", bytes), masa); }
  cari(kod) { return this.s.undi.find((u) => u.kod === kod.trim().toLowerCase()); }

  /** Checks every ballot's proofs. Slow on purpose: this is what an independent auditor would run. */
  async semakSemua(lapor) {
    const sah = [], ditolak = [];
    for (let i = 0; i < this.s.undi.length; i++) {
      const u = this.s.undi[i], h = semakUndi(u.pengundi, u.undi);
      if (h.sah) sah.push(h.bits); else ditolak.push({ ...u, sebab: h.sebab });
      await lapor?.(i + 1, this.s.undi.length);
    }
    return { sah: sah.length, ditolak, jumlah: K.campur(n, sah) };
  }
  tutup() { return this.hantar(KUNCI.pegawai, ALAMAT_UNDI, Undi, Undi.data("tutup")); }
  buatSyer(i, jumlah, tipu = false) { return K.bukaSyer(tipu ? K.mod(agihan.syer[i] + 1n) : agihan.syer[i], jumlah, unhex(ALAMAT_UNDI)); }
  semakSyer(i, jumlah, bytes) { return K.semakSyer(kunciAwam.pemegang[i], jumlah, bytes, unhex(ALAMAT_UNDI)); }
  hantarSyer(i, bytes) { return this.hantar(KUNCI.pemegang[i], ALAMAT_UNDI, Undi, Undi.data("hantarSyer", bytes)); }
  /** Opens only the totals, from whichever shares on the chain carry a valid proof. */
  kira(jumlah, maks) {
    const ok = this.s.syer.map((x) => ({ n: x.n, Ds: this.semakSyer(x.n - 1, jumlah, x.syer) })).filter((x) => x.Ds);
    return ok.length < 2 ? null : K.gabung(jumlah, ok.slice(0, 2), maks);
  }
  isytihar(jumlah) { return this.hantar(KUNCI.pegawai, ALAMAT_UNDI, Undi, Undi.data("isytihar", jumlah)); }

  // ---------- campaign money ----------
  catat(calon, jenis, nama, sen, teks, masa) { return this.hantar(KUNCI.ejen[calon], ALAMAT_DANA, Dana, Dana.data("catat", calon, jenis, nama, sen, capJari(teks)), masa); }
  betulkan(calon, id, sen, sebab) { return this.hantar(KUNCI.ejen[calon], ALAMAT_DANA, Dana, Dana.data("betulkan", id, sen, sebab)); }
  /** Per-candidate totals, recomputed from the events. */
  dana() {
    return CALON.map((_, c) => {
      const r = this.s.rekod.filter((x) => x.calon === c), sah = r.filter((x) => !x.diganti);
      const jum = (j) => sah.filter((x) => x.jenis === j).reduce((t, x) => t + x.sen, 0n);
      return { derma: jum(1), belanja: jum(2), rekod: r, amaran: this.s.amaran.filter((x) => x.calon === c) };
    });
  }

  // ---------- attacks. Each runs on a copy, so the real chain is never touched ----------
  /**
   * Someone rewrites block `nombor`. tahap 1: edits it. 2: also redoes every hash after it.
   * 3: also gets three of the four nodes to rebuild and seal the whole chain again.
   */
  async ubahSejarah(nombor, tukar, tahap) {
    if (tahap === 3) return this.binaSemula(nombor, tukar);
    const asal = this.r.blok[nombor], induk = this.r.blok[nombor - 1].block;
    const block = await gantiBlok(asal.block, tukar(rawTx(asal.block)), { cap: tahap === 2 });
    const m = tahap === 2 ? [meterai(block.hash(), KUNCI.nod[0]), ...asal.meterai.slice(1)] : asal.meterai;
    const s = await semakBlok(block, m, induk, this.r.nod);
    return { ...s, diterima: s.ok, blok: nombor, hash: hex(block.hash()) };
  }
  async binaSemula(nombor, tukar) {
    const r = await mulaRantai(), pakatan = KUNCI.nod.slice(0, 3);
    for (const [i, { block }] of this.r.blok.entries()) {
      if (!i) continue;
      const txs = i === nombor ? (await gantiBlok(block, tukar(rawTx(block)))).transactions : block.transactions;
      const pengirim = new Set(block.transactions.map((t) => t.getSenderAddress().toString()));
      if (!txs.every((t) => pengirim.has(t.getSenderAddress().toString()))) {
        return { diterima: false, blok: i, tandatangan: false, sebab: "Tandatangan digital pemilik transaksi itu tidak lagi sepadan. Nod tidak ada kunci mereka untuk menandatangani semula" };
      }
      await r.lombong(txs, block.header.timestamp, pakatan);
    }
    // The forged chain now goes through exactly the same checks as an honest one.
    const palsu = await PilihanRaya.daripada(r.simpan());
    return { diterima: true, palsu, hash: palsu.s.blok[nombor].hash };
  }
}

function catatAcara(s, e, di) {
  const id = Number(e.id), calon = Number(e.calon);
  switch (e.acara) {
    case "UndiDiterima": s.undi.push({ ...di, nombor: Number(e.nombor), pengundi: e.pengundi, kod: e.kod, undi: e.undi }); break;
    case "FasaBertukar": s.fasa = Number(e.fasa); break;
    case "SyerDihantar": s.syer.push({ ...di, n: Number(e.pemegang), syer: e.syer }); break;
    case "Keputusan": s.keputusan = e.jumlah.map(Number); s.fasa = 3; break;
    case "Rekod": s.rekod.push({ ...di, id, calon, jenis: Number(e.jenis), pihak: e.nama, sen: e.sen, dokumen: e.dokumen }); break;
    case "Pembetulan": {
      const lama = s.rekod.find((r) => r.id === Number(e.rekodAsal));
      lama.diganti = id;
      s.rekod.push({ ...di, id, calon, jenis: lama.jenis, pihak: lama.pihak, sen: e.senBaharu, dokumen: lama.dokumen, asal: lama.id, sebab: e.sebab });
      break;
    }
    case "Amaran": s.amaran.push({ ...di, id, calon, kod: Number(e.kod) }); break;
  }
}

/** Builds the opening chain. Used once by scripts/seed.mjs; the page replays the result. */
export async function binaBenih({ REKOD_AWAL, UNDI_CONTOH }) {
  const p = new PilihanRaya();
  p.r = await mulaRantai();
  const P = KUNCI.pegawai, r = p.r;
  let masa = MULA + 3600;
  const blok = async (txs, tambah) => { masa += tambah; await p.lombong(txs, masa); };
  await blok([
    await r.tx(P, null, Undi.deploy(n, ALAMAT.pemegang, agihan.awam), 0),
    await r.tx(P, null, Dana.deploy(HAD_BELANJA, HAD_PENDERMA, ALAMAT.ejen), 1),
    await r.tx(P, ALAMAT_UNDI, Undi.data("daftar", ALAMAT.pengundi), 2),
  ], 0);
  for (let i = 0; i < REKOD_AWAL.length; i += 6) {
    const kira = {}, txs = [];
    for (const [c, j, nama, rm, teks] of REKOD_AWAL.slice(i, i + 6)) {
      kira[c] = (kira[c] ?? -1) + 1;
      txs.push(await r.tx(KUNCI.ejen[c], ALAMAT_DANA, Dana.data("catat", c, j, nama, BigInt(rm) * 100n, capJari(teks)), kira[c]));
    }
    await blok(txs, 2 * 86400 + 5000);
  }
  await blok([await r.tx(P, ALAMAT_UNDI, Undi.data("buka"))], 3 * 86400);
  for (let i = 0; i < UNDI_CONTOH.length; i += 5) {
    const txs = [];
    for (let v = i; v < i + 5; v++) {
      const { bytes } = sulitUndi(ALAMAT.pengundi[v], CALON.map((_, c) => +(c === UNDI_CONTOH[v])));
      txs.push(await r.tx(KUNCI.pengundi[v], ALAMAT_UNDI, Undi.data("undi", bytes)));
    }
    await blok(txs, 2700);
  }
  return p;
}
