import { PilihanRaya, KUNCI, ALAMAT, ALAMAT_UNDI, ALAMAT_DANA, Undi, Dana, sulitUndi, semakUndi, bukaAudit, kodJejak, capJari } from "./election.js";
import { hex } from "./abi.js";
import { CALON, HAD_BELANJA, NOD, PEMEGANG, PENGUNDI, REKOD_AWAL } from "./data.js";
import { simbol } from "./simbol.js";

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const rm = (sen) => "RM" + (Number(sen) / 100).toLocaleString("ms-MY", { minimumFractionDigits: Number(sen) % 100 ? 2 : 0 });
const pendek = (h) => `${h.slice(0, 10)}…${h.slice(-6)}`;
const masa = (t) => new Date(t * 1000).toLocaleString("ms-MY", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
const rehat = () => new Promise((r) => setTimeout(r));
const cop = (baik, teks) => `<span class="cop ${baik ? "baik" : "buruk"}">${teks}</span>`;
const fakta = (o) => `<dl class="fakta">${o.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join("")}</dl>`;
const RALAT = {
  SudahMengundi: "Alamat ini sudah mengundi", TidakBerdaftar: "Alamat ini tiada dalam daftar pemilih", FasaSalah: "Pengundian belum dibuka atau sudah ditutup",
  BukanEjenCalon: "Hanya ejen calon itu boleh menulis rekod", JumlahKosong: "Jumlah mesti lebih daripada sifar", SudahDibetulkan: "Rekod ini sudah dibetulkan",
};
const AMARAN = { 1: "Belanja melebihi had RM200,000", 2: "Derma daripada satu pihak melebihi RM50,000", 3: "Belanja melebihi derma yang direkodkan" };

// ---------- saved state: only what this visitor added ----------
const STOR = "undirantai-v1";
const kosong = () => ({ blok: [], dok: {}, resit: null, hujung: "" });
let simpanan = kosong();
try { simpanan = { ...kosong(), ...JSON.parse(localStorage.getItem(STOR)) }; } catch { /* a private window still works, it just forgets */ }
const tulis = () => { try { localStorage.setItem(STOR, JSON.stringify(simpanan)); } catch { /* same */ } };

let p, benih, dok = {}, sibuk = false;
let peti = null;          // the ballot being prepared: { i, pilihan, bytes, rs, kod, audit }
let blokDipilih = null, rekodDipilih = 17, audit = null, tapis = "semua";

const simpan = () => {
  simpanan.blok = p.r.simpan(benih.length + 1);
  simpanan.hujung = benih.at(-1).rlp.slice(0, 80);
  tulis();
};

/** Runs one slow or fallible action at a time and always redraws after it. */
async function buat(kerja, ralat) {
  if (sibuk || !p) return;
  sibuk = true;
  try { await kerja(); } catch (e) {
    if (!e.kontrak) console.error(e);
    if (ralat) ralat(RALAT[e.message] || (e.kontrak ? "Kontrak menolak transaksi ini" : "Tidak berjaya. Cuba sekali lagi."));
  } finally { sibuk = false; }
}
const selepasBlok = () => { simpan(); audit = null; blokDipilih = p.s.blok.length - 1; lukis(true); };

// ---------- start ----------
async function mula() {
  try {
    benih = await (await fetch("data/benih.json")).json();
    const lapor = async (i, n) => { $("#status").textContent = `Menyemak blok ${i} daripada ${n}…`; if (i % 2 === 0) await rehat(); };
    const milikIni = simpanan.hujung === benih.at(-1).rlp.slice(0, 80);
    if (!milikIni) simpanan = kosong();
    try { p = await PilihanRaya.daripada([...benih, ...simpanan.blok], lapor); } catch (e) {
      console.error(e);
      simpanan = kosong(); tulis();
      p = await PilihanRaya.daripada(benih, lapor);
    }
    dok = { ...Object.fromEntries(REKOD_AWAL.map((r) => [capJari(r[4]), r[4]])), ...simpanan.dok };
    blokDipilih = p.s.blok.length - 1;
    lukis();
  } catch (e) {
    console.error(e);
    $("#status").textContent = "Rantaian tidak dapat dimuatkan. Muat semula halaman ini.";
  }
}

// ---------- navigation ----------
const BAHAGIAN = ["undi", "dana", "kiraan", "rantaian", "tipu", "cara"];
function pergi() {
  const id = BAHAGIAN.includes(location.hash.slice(1)) ? location.hash.slice(1) : "undi";
  document.querySelectorAll(".pane").forEach((x) => x.classList.toggle("buka", x.id === `p-${id}`));
  document.querySelectorAll("#nav a").forEach((a) => {
    if (a.hash === `#${id}`) { a.setAttribute("aria-current", "page"); a.parentNode.scrollLeft = a.offsetLeft - a.parentNode.offsetLeft - 60; } else a.removeAttribute("aria-current");
  });
}
addEventListener("hashchange", () => { pergi(); scrollTo(0, 0); });

function lukis(baru = false) {
  lukisRantai(baru); lukisAliran(); lukisDana(); lukisKiraan(); lukisBlok(); lukisSejarah();
}

// ---------- chain strip and explorer ----------
const jenisTx = (t) => t.panggilan.nama === "undi" ? "undi" : ["catat", "betulkan"].includes(t.panggilan.nama) ? "dana" : "urus";
function lukisRantai(baru) {
  const b = p.s.blok;
  $("#rantai").innerHTML = b.map((x, i) => `<button class="kiub${baru && i === b.length - 1 ? " baru" : ""}" data-blok="${i}" aria-pressed="${i === blokDipilih}" aria-label="Blok ${i}, ${x.tx.length} transaksi">${i}<span>${x.tx.slice(0, 6).map((t) => `<i class="t-${jenisTx(t)}"></i>`).join("")}</span></button>`).join("");
  $("#rantai").scrollLeft = 1e6;
  $("#status").textContent = `${b.length} blok sah. ${p.s.undi.length} undi, ${p.s.rekod.length} rekod dana.`;
}
$("#rantai").addEventListener("click", (e) => {
  const k = e.target.closest("[data-blok]");
  if (!k) return;
  blokDipilih = +k.dataset.blok;
  document.querySelectorAll(".kiub").forEach((x) => x.setAttribute("aria-pressed", x === k));
  lukisBlok();
  if (location.hash !== "#rantaian") location.hash = "rantaian";
});

const namaAlamat = (a) => {
  for (const [k, label] of [["pengundi", "Pengundi"], ["ejen", "Ejen"], ["pemegang", "Pemegang kunci"]]) {
    const i = ALAMAT[k].indexOf(a);
    if (i >= 0) return k === "ejen" ? `Ejen ${CALON[i].nama}` : k === "pemegang" ? PEMEGANG[i] : `Pengundi ${i + 1}`;
  }
  return a === ALAMAT.pegawai ? "Pegawai pengurus" : pendek(a);
};
function huraian(t) {
  const { nama, args: a } = t.panggilan, siapa = namaAlamat(t.dari);
  switch (nama) {
    case "undi": return `${siapa} membuang satu undi sulit`;
    case "catat": return `${siapa} mencatat ${Number(a[1]) === 1 ? "derma daripada" : "belanja kepada"} ${a[2]}, ${rm(a[3])}`;
    case "betulkan": return `${siapa} membetulkan rekod ${a[0]} kepada ${rm(a[1])}: ${a[2]}`;
    case "daftar": return `${siapa} mendaftarkan ${a[0].length} pengundi`;
    case "buka": return `${siapa} membuka pengundian`;
    case "tutup": return `${siapa} menutup pengundian`;
    case "hantarSyer": return `${siapa} menghantar syer pembuka jumlah`;
    case "isytihar": return `${siapa} mengisytiharkan keputusan ${a[0].join(", ")}`;
    default: return `${siapa} memasang kontrak baharu`;
  }
}
function lukisBlok() {
  const b = p.s.blok[blokDipilih], hujung = p.s.blok.at(-1);
  $("#nod").innerHTML = NOD.map((x) => `<div><b>${x}</b><small>Blok ${hujung.nombor}, <span class="mono">${hujung.hash.slice(0, 12)}…</span></small></div>`).join("");
  $("#blok-butir").innerHTML = `<h2>Blok ${b.nombor}</h2>${fakta([
    ["Cap jari", `<span class="mono">${b.hash}</span>`], ["Blok sebelum", b.nombor ? `<span class="mono">${b.induk}</span>` : "Tiada, ini blok pertama"],
    ["Masa", masa(b.masa)], ["Meterai", b.nombor ? `${b.meterai} daripada ${NOD.length} nod` : "Tidak perlu"],
  ])}<ul class="txs">${b.tx.map((t) => `<li>${esc(huraian(t))}<small>${t.hash} · ${t.gas.toLocaleString("ms-MY")} gas</small></li>`).join("") || "<li>Blok permulaan tidak membawa transaksi.</li>"}</ul>`;
}
$("#main-semula").addEventListener("click", () => buat(async () => {
  const h = $("#hasil-semula"), t0 = performance.now(), semua = p.r.simpan();
  const q = await PilihanRaya.daripada(semua, async (i, n) => { h.innerHTML = `<div class="kemajuan"><i style="width:${i / n * 100}%"></i></div>`; await rehat(); });
  const sama = q.s.blok.at(-1).hash === p.s.blok.at(-1).hash, tx = q.s.blok.reduce((s, b) => s + b.tx.length, 0);
  h.innerHTML = `${cop(sama, sama ? "Semua sepadan" : "Tidak sepadan")}<p style="margin-top:12px">${semua.length} blok dan ${tx} transaksi dijalankan semula dalam ${((performance.now() - t0) / 1000).toFixed(1)} saat.</p>`;
}, (m) => { $("#hasil-semula").innerHTML = `<p class="ralat">${m}</p>`; }));

// ---------- voting ----------
$("#calon").innerHTML = CALON.map((c, i) => `<label class="calon"><input type="radio" name="calon" id="calon-${i}" value="${i}"><span>${simbol(c.simbol, c.parti)}</span><span><b>${c.nama}</b>${c.parti}</span><span class="kotak"><svg viewBox="0 0 60 60" aria-hidden="true"><path d="M12 13C24 24 36 36 49 48"/><path d="M48 11C37 23 24 37 11 50"/></svg></span></label>`).join("");
const belumUndi = () => { const s = new Set(p.s.undi.map((u) => u.pengundi)); return Array.from({ length: PENGUNDI }, (_, i) => i).filter((i) => !s.has(ALAMAT.pengundi[i])); };
let pengundi = null, jahat = false;
const pilihan = () => { const x = document.querySelector("[name=calon]:checked"); return x ? +x.value : null; };
const kunciKertas = (ya) => { $("#kertas").classList.toggle("terkunci", ya); document.querySelectorAll("[name=calon]").forEach((x) => { x.disabled = ya; }); };

function lukisAliran() {
  const kotak = $("#aliran"), baki = belumUndi(), r = simpanan.resit;
  if (pengundi === null || !baki.includes(pengundi)) pengundi = baki[0] ?? null;
  $("#siri").textContent = peti ? `Kod jejak ${pendek(peti.kod)}` : pengundi !== null ? `Pengundi ${pengundi + 1}  ${pendek(ALAMAT.pengundi[pengundi])}` : "";
  kunciKertas(!!peti || p.s.fasa !== 1 || pengundi === null);

  if (peti?.dibuang) {
    kotak.innerHTML = `${cop(true, "Undi diterima")}<h2>Simpan kod jejak ini</h2><code class="kodbesar">${peti.kod}</code>
      <p>Undi pengundi ${peti.i + 1} kini dalam blok ${peti.blok}. Kod ini membuktikan undi itu wujud, tetapi tidak mendedahkan pilihannya.</p>
      <div class="baris"><button class="btn" data-a="semak">Semak sekarang</button><button class="btn2" data-a="salin">Salin kod</button>${baki.length && p.s.fasa === 1 ? `<button class="btn2" data-a="lagi">Undi sebagai pengundi lain</button>` : ""}</div>`;
  } else if (peti?.audit) {
    const a = peti.audit, betul = a.isi && a.isi[peti.pilihan] === 1;
    kotak.innerHTML = `${cop(betul, betul ? "Peranti jujur" : "Peranti menipu")}
      <h2>${betul ? "Undi dibuka, isinya sama" : "Undi dibuka, isinya lain"}</h2>
      ${fakta([["Anda pangkah", CALON[peti.pilihan].nama], ["Peranti sulitkan", a.isi ? CALON[a.isi.indexOf(1)]?.nama : "Tidak sepadan"]])}
      <p>Undi yang sudah dibuka dibatalkan kerana pilihannya kini diketahui. Peranti tidak tahu lebih awal undi mana akan diuji, jadi ia tidak boleh menipu dengan selamat.</p>
      <div class="baris"><button class="btn" data-a="semula">Isi kertas undi baharu</button></div>`;
  } else if (peti) {
    kotak.innerHTML = `<h2>Undi anda sudah disulitkan</h2><div class="sulit" aria-label="Kandungan sulit">${hex(peti.bytes).slice(0, 460)}…</div>
      <div><span>Kod jejak</span><code class="kodbesar">${peti.kod}</code></div>
      <p>Tidak percaya peranti ini? Uji dahulu: ia mesti membuka undi ini dan menunjukkan isinya. Atau terus buang undi.</p>
      <div class="baris"><button class="btn" data-a="buang">Buang undi</button><button class="btn2" data-a="uji">Uji peranti</button><button class="pautan" data-a="semula">Batal</button></div><p class="ralat" role="alert"></p>`;
  } else if (p.s.fasa !== 1) {
    kotak.innerHTML = `<h2>Pengundian sudah ditutup</h2><p>${p.s.undi.length} daripada ${PENGUNDI} pengundi telah mengundi. ${r ? "Kod jejak anda masih boleh disemak di bawah." : ""}</p><div class="baris"><a class="btn" href="#kiraan" style="text-decoration:none">Pergi ke kiraan</a></div>`;
  } else if (pengundi === null) {
    kotak.innerHTML = `<h2>Semua pengundi sudah mengundi</h2><p>Tutup pengundian dan mulakan kiraan.</p><div class="baris"><a class="btn" href="#kiraan" style="text-decoration:none">Pergi ke kiraan</a></div>`;
  } else {
    kotak.innerHTML = `<h2>${pilihan() === null ? "Pangkah satu calon" : `Anda pilih ${CALON[pilihan()].nama}`}</h2>
      <p>${p.s.undi.length} daripada ${PENGUNDI} pengundi sudah mengundi. Ambil tempat salah seorang yang belum.</p>
      <label>Anda ialah<select id="siapa">${baki.map((i) => `<option value="${i}"${i === pengundi ? " selected" : ""}>Pengundi ${i + 1}</option>`).join("")}</select></label>
      <label class="pilih"><input type="checkbox" id="jahat"${jahat ? " checked" : ""}><span>Jadikan peranti ini jahat. Ia akan menukar pilihan tanpa memberitahu anda.</span></label>
      <div class="baris"><button class="btn" data-a="sulit"${pilihan() === null ? " disabled" : ""}>Sulitkan undi</button></div>`;
  }
}
$("#kertas").addEventListener("change", lukisAliran);
$("#kertas").addEventListener("submit", (e) => e.preventDefault());
$("#aliran").addEventListener("change", (e) => {
  if (e.target.id === "siapa") { pengundi = +e.target.value; lukisAliran(); }
  if (e.target.id === "jahat") jahat = e.target.checked;
});
const kertasBaharu = () => { peti = null; document.querySelectorAll("[name=calon]").forEach((x) => { x.checked = false; }); lukisAliran(); };
$("#aliran").addEventListener("click", (e) => {
  const b = e.target.closest("[data-a]"), a = b?.dataset.a;
  if (!a) return;
  if (a === "sulit") {
    const pil = pilihan(), sebenar = jahat ? (pil + 1) % CALON.length : pil;
    const u = sulitUndi(ALAMAT.pengundi[pengundi], CALON.map((_, i) => +(i === sebenar)));
    peti = { i: pengundi, pilihan: pil, ...u, kod: kodJejak(u.bytes) };
    lukisAliran();
  }
  if (a === "uji") { peti.audit = { isi: bukaAudit(peti.bytes, peti.rs) }; lukisAliran(); }
  if (a === "semula" || a === "lagi") kertasBaharu();
  if (a === "buang") buat(async () => {
    b.disabled = true;
    await p.buangUndi(peti.i, peti.bytes);
    peti = { i: peti.i, kod: peti.kod, blok: p.s.blok.length - 1, dibuang: true };
    simpanan.resit = peti.kod; $("#kod").value = peti.kod; $("#hasil-semak").innerHTML = "";
    selepasBlok();
  }, (m) => { b.disabled = false; $("#aliran .ralat").textContent = m; });
  if (a === "semak") { $("#kod").value = peti.kod; semakKod(); $("#semak").scrollIntoView({ behavior: "smooth" }); }
  if (a === "salin") navigator.clipboard.writeText(peti.kod).then(() => { b.textContent = "Disalin"; }, () => { b.textContent = "Pilih dan salin kod di atas"; });
});

function semakKod() {
  const kod = $("#kod").value, h = $("#hasil-semak");
  if (!p) return;
  if (!/^\s*0x[0-9a-f]{64}\s*$/i.test(kod)) { h.innerHTML = `<p class="ralat">Kod jejak bermula dengan 0x dan mempunyai 64 aksara selepasnya.</p>`; return; }
  const u = p.cari(kod);
  if (!u) { h.innerHTML = `${cop(false, "Tidak dijumpai")}<p style="margin-top:12px">Kod ini tiada dalam ${p.s.blok.length} blok rantaian. Jika ia daripada resit sebenar, undi itu telah hilang dan resit anda ialah buktinya.</p>`; return; }
  const s = semakUndi(u.pengundi, u.undi);
  h.innerHTML = `${cop(s.sah, s.sah ? "Ada dan sah" : "Ada tetapi tidak sah")}<div style="margin-top:16px">${fakta([
    ["Kedudukan", `Undi ke-${u.nombor}, dalam blok ${u.blok}`], ["Diterima", masa(u.masa)],
    ["Bukti undi", s.sah ? "Tepat satu pangkah, disemak sekarang" : s.sebab], ["Pilihan", "Sulit. Hanya jumlah semua undi akan dibuka"],
  ])}</div>`;
}
$("#semak").addEventListener("submit", (e) => { e.preventDefault(); semakKod(); });

// ---------- campaign money ----------
const pilihCalon = CALON.map((c, i) => `<option value="${i}">${c.nama}</option>`).join("");
$("#rb-calon").innerHTML = pilihCalon;
$("#dana-tapis").innerHTML = `<option value="semua">Semua calon</option>${pilihCalon}`;
$("#dana-tapis").addEventListener("change", (e) => { tapis = e.target.value; lukisDana(); });

function lukisDana() {
  const d = p.dana(), lebih = d.map((x, i) => [x, CALON[i]]).filter(([x]) => x.belanja > HAD_BELANJA);
  $("#dana-tajuk").textContent = lebih.length === 1 ? `${lebih[0][1].nama} berbelanja ${rm(lebih[0][0].belanja - HAD_BELANJA)} lebih daripada had`
    : lebih.length ? `${lebih.length} calon berbelanja lebih daripada had` : "Semua calon masih di bawah had belanja";
  $("#dana-sub").textContent = "Setiap derma dan belanja ditandatangani oleh ejen calon dan dicatat oleh kontrak. Rekod yang melanggar had tetap disimpan, bersama amarannya.";
  const maks = Number(d.reduce((m, x) => [x.derma, x.belanja].reduce((a, b) => (b > a ? b : a), m), HAD_BELANJA)) * 1.06;
  const bar = (l, v, k) => `<div class="bar"><span>${l}</span><span class="trek"><i class="${k}" style="width:${Number(v) / maks * 100}%"></i></span><b>${rm(v)}</b></div>`;
  $("#dana-calon").style.setProperty("--had", `${Number(HAD_BELANJA) / maks * 100}%`);
  $("#dana-calon").innerHTML = CALON.map((c, i) => {
    const kod = [...new Set(d[i].amaran.map((a) => a.kod))].sort();
    return `<div class="dc">${simbol(c.simbol, c.parti)}<div><b>${c.nama}</b><small>${c.parti}</small></div><div class="bars">${bar("Derma", d[i].derma, "d")}${bar("Belanja", d[i].belanja, "b")}</div>${kod.map((k) => `<div class="amar">${AMARAN[k]} (rekod ${[...new Set(d[i].amaran.filter((a) => a.kod === k).map((a) => a.id))].join(", ")})</div>`).join("")}</div>`;
  }).join("") + `<p class="had-nota">Garis tegak ialah had belanja RM200,000 bagi seorang calon Parlimen. Amaran lama kekal walaupun rekodnya sudah dibetulkan.</p>`;

  const baris = p.s.rekod.filter((r) => tapis === "semua" || r.calon === +tapis).reverse();
  $("#lejar tbody").innerHTML = baris.map((r) => {
    const am = p.s.amaran.filter((a) => a.id === r.id);
    return `<tr class="${r.id === rekodDipilih ? "pilihan" : ""} ${r.diganti ? "ganti" : ""}"><td data-l="No.">${r.id}</td><td data-l="Calon">${CALON[r.calon].nama}</td><td data-l="Pihak">${esc(r.pihak)}${am.map((a) => `<small>${AMARAN[a.kod]}</small>`).join("")}</td><td class="n" data-l="Jumlah">${r.jenis === 1 ? "+" : "−"}${rm(r.sen)}</td><td data-l="Dokumen"><button class="pautan" data-rekod="${r.id}" aria-label="Buka rekod ${r.id}">Buka</button></td></tr>`;
  }).join("");
  lukisRekod();
}
function lukisRekod() {
  const r = p.s.rekod.find((x) => x.id === rekodDipilih) || p.s.rekod[0], teks = dok[r.dokumen];
  $("#rekod-butir").innerHTML = `<h2>Rekod ${r.id}: ${r.jenis === 1 ? "derma" : "belanja"} ${rm(r.sen)}</h2>
    ${fakta([["Calon", CALON[r.calon].nama], [r.jenis === 1 ? "Penderma" : "Pembekal", esc(r.pihak)], ["Dicatat", `Blok ${r.blok}, ${masa(r.masa)}`], ...(r.asal ? [["Membetulkan", `Rekod ${r.asal}: ${esc(r.sebab)}`]] : []), ...(r.diganti ? [["Status", `Diganti oleh rekod ${r.diganti}`]] : [])])}
    ${teks === undefined ? "<p>Dokumen asal tidak disimpan dalam pelayar ini. Hanya cap jarinya ada pada rantaian.</p>" : `<label>Dokumen. Cuba ubah satu huruf.<textarea id="dok-teks" rows="3">${esc(teks)}</textarea></label><div id="dok-hasil" aria-live="polite"></div>`}
    ${r.diganti ? "" : `<form id="betul"><div class="grid2"><label>Jumlah betul (RM)<input id="betul-rm" inputmode="decimal" required></label><label>Sebab<input id="betul-sebab" maxlength="80" required></label></div><button class="btn2" style="margin-top:12px">Betulkan rekod ini</button><p class="ralat" role="alert"></p></form>`}`;
  const semakDok = () => {
    const ok = capJari($("#dok-teks").value) === r.dokumen;
    $("#dok-hasil").innerHTML = `${cop(ok, ok ? "Dokumen asli" : "Dokumen telah diubah")}<p class="mono" style="margin-top:10px;overflow-wrap:anywhere">Cap jari ${pendek(capJari($("#dok-teks").value))}<br>Rantaian ${pendek(r.dokumen)}</p>`;
  };
  if (teks !== undefined) { semakDok(); $("#dok-teks").addEventListener("input", semakDok); }
  $("#betul")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const ralat = (m) => { $("#betul .ralat").textContent = m; }, sen = keSen($("#betul-rm").value, true);
    if (sen === null) return ralat("Tulis jumlah seperti 1250 atau 1250.50");
    buat(async () => { await p.betulkan(r.calon, r.id, sen, $("#betul-sebab").value.trim()); rekodDipilih = p.s.rekod.at(-1).id; selepasBlok(); }, ralat);
  });
}
function keSen(s, sifar = false) {
  const m = s.replace(/[,\s]|^RM/gi, "").match(/^(\d{1,9})(?:\.(\d{1,2}))?$/);
  if (!m) return null;
  const v = BigInt(m[1]) * 100n + BigInt((m[2] || "0").padEnd(2, "0"));
  return v || sifar ? v : null;
}
$("#lejar").addEventListener("click", (e) => {
  const b = e.target.closest("[data-rekod]");
  if (!b) return;
  rekodDipilih = +b.dataset.rekod;
  lukisDana();
  if (innerWidth <= 900) $("#rekod-butir").scrollIntoView({ behavior: "smooth" });
});
$("#rekod-baharu").addEventListener("submit", (e) => {
  e.preventDefault();
  const ralat = (m) => { $("#rb-ralat").textContent = m; }, sen = keSen($("#rb-rm").value), teks = $("#rb-teks").value, nama = $("#rb-nama").value.trim();
  if (!nama) return ralat("Isi nama penderma atau pembekal");
  if (sen === null) return ralat("Tulis jumlah lebih daripada sifar, seperti 1250 atau 1250.50");
  ralat("");
  buat(async () => {
    await p.catat(+$("#rb-calon").value, +$("#rb-jenis").value, nama, sen, teks);
    dok[capJari(teks)] = simpanan.dok[capJari(teks)] = teks;
    rekodDipilih = p.s.rekod.at(-1).id; tapis = $("#dana-tapis").value = "semua";
    selepasBlok();
  }, ralat);
});

// ---------- counting ----------
function lukisKiraan() {
  const s = p.s, f = s.fasa, sudah = new Set(s.syer.map((x) => x.n - 1));
  const undiMenang = s.keputusan && Math.max(...s.keputusan), menang = s.keputusan?.flatMap((v, i) => (v === undiMenang ? [i] : []));
  $("#kira-tajuk").textContent = !menang ? "Kira tanpa membuka satu undi pun" : menang.length > 1 ? `Seri di tempat pertama, ${undiMenang} undi setiap calon` : `${CALON[menang[0]].nama} menang dengan ${undiMenang} undi`;
  const hasil = audit && f >= 2 && s.syer.length >= 2 ? p.kira(audit.jumlah, audit.sah) : null;
  const papar = s.keputusan || hasil;
  $("#kira").innerHTML = `
  <li><div><h2>Tutup peti undi</h2><p>Selepas ini kontrak menolak semua undi baharu.</p></div><div class="isi">
    <p><b>${s.undi.length} daripada ${PENGUNDI}</b> pengundi sudah mengundi.</p>${f === 1 ? `<button class="btn" data-k="tutup">Tutup pengundian</button>` : `<p>Peti sudah ditutup.</p>`}</div></li>
  <li class="${f < 2 ? "belum" : ""}"><div><h2>Semak setiap undi</h2><p>Bukti setiap undi disemak tanpa melihat pilihannya. Undi yang gagal diketepikan.</p></div><div class="isi">
    ${audit ? `<p><b>${audit.sah} undi sah</b>, ${audit.ditolak.length} ditolak.</p>` : `<button class="btn" data-k="semak"${f < 2 ? " disabled" : ""}>Semak ${s.undi.length} undi</button><div class="penuh" id="kemajuan"></div>`}</div></li>
  <li class="${!audit || f < 2 ? "belum" : ""}"><div><h2>Buka jumlahnya</h2><p>Setiap pemegang menyumbang satu syer dan bukti bahawa syer itu betul. Satu syer sahaja tidak mendedahkan apa-apa.</p></div>
    <div class="pemegang">${PEMEGANG.map((x, i) => `<div class="${sudah.has(i) ? "sudah" : ""}"><b>${x}</b>${sudah.has(i) ? `<span>Syer ${!audit ? "ada pada rantaian" : p.semakSyer(i, audit.jumlah, s.syer.find((y) => y.n === i + 1).syer) ? "sah" : "tidak sah"}</span>` : `<button class="btn2" data-k="syer" data-i="${i}"${!audit || f !== 2 ? " disabled" : ""}>Beri syer</button>`}</div>`).join("")}</div></li>
  <li class="${papar ? "" : "belum"}"><div><h2>Keputusan</h2><p>Sesiapa boleh mengira semula jumlah ini daripada data pada rantaian.</p></div><div class="isi">
    ${papar ? CALON.map((c, i) => `<div class="kep">${simbol(c.simbol, c.parti)}<span><b>${c.nama}</b></span><span class="trek"><i style="width:${papar[i] / Math.max(...papar, 1) * 100}%"></i></span><b class="j">${papar[i]}</b></div>`).join("") : "<p>Menunggu dua syer yang sah.</p>"}
    ${hasil && f === 2 ? `<button class="btn" data-k="isytihar">Isytihar pada rantaian</button>` : ""}${f === 3 ? `<p>Diisytiharkan dan disimpan dalam rantaian.${hasil ? (hasil.join() === s.keputusan.join() ? " Kiraan semula sepadan." : " Kiraan semula TIDAK sepadan.") : ""}</p>` : ""}<p class="ralat" id="kira-ralat" role="alert"></p></div></li>`;
}
$("#kira").addEventListener("click", (e) => {
  const b = e.target.closest("[data-k]");
  if (!b) return;
  buat(async () => {
    b.disabled = true;
    const k = b.dataset.k, a = audit;
    if (k === "tutup") { await p.tutup(); peti = null; }
    if (k === "semak") {
      audit = await p.semakSemua(async (i, n) => { $("#kemajuan").innerHTML = `<div class="kemajuan"><i style="width:${i / n * 100}%"></i></div>`; await rehat(); });
      return lukisKiraan();
    }
    if (k === "syer") await p.hantarSyer(+b.dataset.i, p.buatSyer(+b.dataset.i, a.jumlah));
    if (k === "isytihar") await p.isytihar(p.kira(a.jumlah, a.sah));
    selepasBlok();
    if (k !== "tutup") { audit = a; lukisKiraan(); } // no new votes since, so the check still holds
  }, (m) => { b.disabled = false; $("#kira-ralat").textContent = m; });
});

// ---------- attacks ----------
function lukisSejarah() {
  const milik = simpanan.resit && p.cari(simpanan.resit), u = milik || p.s.undi[12], r = p.s.rekod.find((x) => x.id === 17);
  const kini = $("#sj-apa").value;
  $("#sj-apa").innerHTML = `<option value="undi">Padam ${milik ? "undi anda" : `undi ke-${u.nombor}`} daripada blok ${u.blok}</option><option value="dana">Kecilkan derma ${rm(r.sen)} daripada ${esc(r.pihak)} kepada RM500</option>`;
  if (kini) $("#sj-apa").value = kini;
}
const tukarDana = (id, sen) => (raw) => {
  const r = p.s.rekod.find((x) => x.id === id), i = p.s.blok[r.blok].tx.findIndex((t) => t.hash === r.tx);
  return raw.map((t, k) => {
    if (k !== i) return t;
    const { args } = Dana.parseCall(t[5]), x = [...t];
    args[3] = sen; x[5] = Dana.data("catat", ...args);
    return x;
  });
};
$("#sejarah").addEventListener("change", () => { $("#sj-hasil").innerHTML = ""; });
$("#sejarah").addEventListener("submit", (e) => {
  e.preventDefault();
  const h = $("#sj-hasil"), undi = $("#sj-apa").value === "undi", tahap = +document.querySelector("[name=tahap]:checked").value;
  const u = (simpanan.resit && p?.cari(simpanan.resit)) || p?.s.undi[12];
  buat(async () => {
    h.innerHTML = "<p>Menjalankan serangan pada salinan rantaian…</p>"; await rehat(); await rehat();
    const sasaran = undi ? u : p.s.rekod.find((x) => x.id === 17);
    const i = p.s.blok[sasaran.blok].tx.findIndex((t) => t.hash === sasaran.tx);
    const s = await p.ubahSejarah(sasaran.blok, undi ? (raw) => raw.filter((_, k) => k !== i) : tukarDana(17, 500_00n), tahap);
    if (!s.diterima) {
      h.innerHTML = `${cop(true, "Serangan gagal")}<h3>${s.sebab}.</h3>${fakta([["Blok", s.blok], ...(s.hash ? [["Cap jari asal", `<span class="mono">${pendek(p.s.blok[s.blok].hash)}</span>`], ["Selepas diubah", `<span class="mono">${pendek(s.hash)}</span>`], ["Meterai sah", `${s.meterai} daripada ${NOD.length}, perlu 3`]] : [])])}
        <p>${tahap === 1 ? "Nod lain mengira cap jari sendiri dan terus nampak perbezaannya." : tahap === 2 ? "Penyerang boleh mengira semula cap jari, tetapi nod lain tidak menandatangani blok palsu itu." : "Pakatan nod mengawal blok, bukan kunci peribadi ejen. Mereka boleh memadam rekod, tetapi tidak boleh mengubah isinya."}</p>`;
    } else {
      const ada = s.palsu.cari(u.kod);
      h.innerHTML = `${cop(false, "Serangan berjaya")}<h3>Rantaian palsu lulus semua semakan nod.</h3>${fakta([["Undi dalam rantaian asal", p.s.undi.length], ["Undi dalam rantaian palsu", s.palsu.s.undi.length], ["Cari kod jejak", ada ? "Dijumpai" : `<span class="mono">${pendek(u.kod)}</span> tidak dijumpai`]])}
        <p>Blockchain sahaja tidak cukup apabila kebanyakan nod berpakat. Yang menangkapnya ialah pengundi yang menyemak kod jejak, dan nod keempat yang masih menyimpan rantaian asal.</p>`;
    }
  }, (m) => { h.innerHTML = `<p>${m}</p>`; });
});

const cubaKontrak = async (sk, ke, kon, data) => {
  const gagal = await p.r.cuba(await p.r.tx(sk, ke, data));
  if (!gagal) throw new Error("Contract accepted an attack");
  const nama = kon.error(gagal);
  return { oleh: "kontrak", kata: `<code>${nama}</code>. ${RALAT[nama] || ""}` };
};
const bukti = (u, bytes) => { const s = semakUndi(u, bytes); if (s.sah) throw new Error("Proof accepted an attack"); return { oleh: "bukti matematik", kata: s.sebab }; };
const SERANGAN = [
  ["Undi dua kali", "Pengundi 1 sudah mengundi. Dia menghantar undi kedua yang sah dari alamat sama.", () => cubaKontrak(KUNCI.pengundi[0], ALAMAT_UNDI, Undi, Undi.data("undi", sulitUndi(ALAMAT.pengundi[0], [1, 0, 0, 0]).bytes))],
  ["Pengundi hantu", "Alamat yang tidak pernah didaftarkan cuba mengundi.", () => cubaKontrak(KUNCI.hantu, ALAMAT_UNDI, Undi, Undi.data("undi", sulitUndi(ALAMAT.hantu, [1, 0, 0, 0]).bytes))],
  ["Lima undi dalam satu kertas", "Undi disulitkan sebagai 5 dan bukan 1. Dari luar ia kelihatan biasa.", () => bukti(ALAMAT.pengundi[44], sulitUndi(ALAMAT.pengundi[44], [5, 0, 0, 0]).bytes)],
  ["Tiru undi orang lain", "Salin undi sulit pengundi 1 dan hantar sebagai undi pengundi 45.", () => { const r = bukti(ALAMAT.pengundi[44], p.s.undi[0].undi); return { ...r, kata: "Bukti dalam undi itu terikat kepada alamat pengundi 1" }; }],
  ["Pemegang kunci menipu", "Seorang pemegang memberi syer palsu untuk mengubah jumlah.", () => {
    const beberapa = p.s.undi.slice(0, 1).map((u) => semakUndi(u.pengundi, u.undi).bits)[0];
    if (p.semakSyer(1, beberapa, p.buatSyer(1, beberapa, true))) throw new Error("False share accepted");
    return { oleh: "bukti matematik", kata: "Syer itu tidak sepadan dengan kunci awam pemegang" };
  }],
  ["Ejen parti lawan", "Ejen calon pertama cuba menulis rekod belanja atas nama calon kedua.", () => cubaKontrak(KUNCI.ejen[0], ALAMAT_DANA, Dana, Dana.data("catat", 1, 2, "Pembekal palsu", 99_000_00n, capJari("palsu")))],
];
$("#serangan").innerHTML = SERANGAN.map(([t, d], i) => `<div class="srg"><div><h3>${t}</h3><p>${d}</p></div><button class="btn2" data-s="${i}" aria-label="Cuba: ${t}">Cuba</button><div class="h" aria-live="polite"></div></div>`).join("");
$("#serangan").addEventListener("click", (e) => {
  const b = e.target.closest("[data-s]"), h = b?.nextElementSibling;
  if (!b) return;
  buat(async () => { const r = await SERANGAN[+b.dataset.s][2](); h.innerHTML = `${cop(true, `Ditolak oleh ${r.oleh}`)}<p>${r.kata}.</p>`; }, (m) => { h.innerHTML = `<p class="ralat">${m}</p>`; });
});

// ---------- reset ----------
$("#reset-kotak").addEventListener("click", (e) => {
  const id = e.target.id;
  if (id === "reset") $("#reset-kotak").innerHTML = `Padam undi dan rekod yang anda tambah? <button class="pautan" id="reset-ya">Ya, mula semula</button> &nbsp; <button class="pautan" id="reset-tidak">Tidak</button>`;
  if (id === "reset-ya") { simpanan = kosong(); try { localStorage.removeItem(STOR); } catch { /* nothing saved */ } location.reload(); }
  if (id === "reset-tidak") $("#reset-kotak").innerHTML = `<button class="pautan" id="reset">Mula semula simulasi</button>`;
});

pergi();
mula();
