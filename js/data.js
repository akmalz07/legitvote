// The fictional election: a made-up seat, made-up parties, candidates, donors and suppliers.
export const KERUSI = { nama: "Kuala Rantai", kod: "P.000" };
export const CALON = [
  { nama: "Aisyah Rahmat", parti: "Parti Tapir", simbol: "tapir" },
  { nama: "Dinesh Kumaran", parti: "Parti Nanas", simbol: "nanas" },
  { nama: "Lim Siew Peng", parti: "Parti Penyu", simbol: "penyu" },
  { nama: "Jelani Untam", parti: "Bebas", simbol: "cawan" },
];
export const PENGUNDI = 45;      // registered voters
export const UNDI_AWAL = 40;     // already voted when the page opens; the last five are for visitors
export const PEMEGANG = ["Suruhanjaya", "Majlis Peguam Rantai", "Universiti Rantai"];
export const NOD = ["Suruhanjaya", "Universiti Rantai", "Persatuan Pemerhati", "Akhbar Rantai"];
export const HAD_BELANJA = 200_000_00n; // sen. RM200,000 is the real cap for a parliamentary candidate.
export const HAD_PENDERMA = 50_000_00n; // sen. This one is a rule of the simulation, not Malaysian law.
export const MULA = Math.floor(Date.UTC(2026, 10, 28, 1, 0) / 1000);

export const DERMA = 1, BELANJA = 2;
// [candidate, type, name, RM, document text]. The text stays off the chain; only its fingerprint goes on.
export const REKOD_AWAL = [
  [0, 1, "Koperasi Nelayan Kuala Rantai", 42000, "Resit derma 0101. Koperasi Nelayan Kuala Rantai. RM42,000.00. Pindahan bank."],
  [1, 1, "Syarikat Bina Jaya Rantai", 50000, "Resit derma 0201. Syarikat Bina Jaya Rantai. RM50,000.00. Pindahan bank."],
  [2, 1, "Persatuan Peniaga Pekan Rantai", 35000, "Resit derma 0301. Persatuan Peniaga Pekan Rantai. RM35,000.00. Cek."],
  [3, 1, "Kutipan orang ramai", 8400, "Resit derma 0401. Kutipan ceramah Kampung Hulu. RM8,400.00. Tunai, 212 penderma."],
  [0, 2, "Percetakan Seri Rantai", 28500, "Invois PSR-1182. 12,000 risalah dan 400 kain rentang. RM28,500.00."],
  [1, 2, "Media Luar Rantai", 64000, "Invois ML-0457. Papan iklan, 8 lokasi, 14 hari. RM64,000.00."],
  [2, 2, "Khemah Haji Salleh", 9800, "Invois KHS-77. Khemah, kerusi dan pembesar suara, 6 ceramah. RM9,800.00."],
  [1, 1, "Yayasan Tanah Hijau", 48000, "Resit derma 0202. Yayasan Tanah Hijau. RM48,000.00. Pindahan bank."],
  [0, 1, "Dato' Harun Embong", 30000, "Resit derma 0102. Harun Embong. RM30,000.00. Pindahan bank."],
  [3, 2, "Percetakan Seri Rantai", 5200, "Invois PSR-1190. 3,000 risalah. RM5,200.00."],
  [2, 1, "Dr. Wong Mei Lan", 25000, "Resit derma 0302. Wong Mei Lan. RM25,000.00. Pindahan bank."],
  [1, 2, "Studio Video Kapas", 52000, "Invois SVK-031. 6 video pendek dan iklan media sosial. RM52,000.00."],
  [1, 1, "Dagang Emas Enterprise", 45000, "Resit derma 0203. Dagang Emas Enterprise. RM45,000.00. Cek."],
  [0, 2, "Khemah Haji Salleh", 14200, "Invois KHS-81. Khemah dan pentas, 9 ceramah. RM14,200.00."],
  [2, 2, "Percetakan Seri Rantai", 22600, "Invois PSR-1201. 9,000 risalah dan 260 kain rentang. RM22,600.00."],
  [3, 1, "Cikgu Rosnah Daud", 6000, "Resit derma 0402. Rosnah Daud. RM6,000.00. Pindahan bank."],
  [1, 1, "Syarikat Bina Jaya Rantai", 25000, "Resit derma 0204. Syarikat Bina Jaya Rantai. RM25,000.00. Pindahan bank."],
  [1, 2, "Media Luar Rantai", 58000, "Invois ML-0463. Papan iklan digital, 5 lokasi, 10 hari. RM58,000.00."],
  [0, 2, "Radio Rantai FM", 18000, "Invois RFM-209. 60 slot iklan 30 saat. RM18,000.00."],
  [2, 2, "Radio Rantai FM", 12000, "Invois RFM-214. 40 slot iklan 30 saat. RM12,000.00."],
  [1, 1, "Kumpulan Pelabuhan Rantai", 40000, "Resit derma 0205. Kumpulan Pelabuhan Rantai. RM40,000.00. Pindahan bank."],
  [3, 2, "Sewa Van Pak Mat", 3400, "Invois SVM-15. Sewa van dan pembesar suara, 10 hari. RM3,400.00."],
  [1, 2, "Khemah Haji Salleh", 37500, "Invois KHS-90. Pentas, khemah dan skrin, 11 ceramah. RM37,500.00."],
  [2, 1, "Kutipan orang ramai", 11750, "Resit derma 0303. Kutipan dalam talian, 640 penderma. RM11,750.00."],
];
// Votes cast before the page opens, in candidate numbers.
export const UNDI_CONTOH = "0210120013021002110203120010220131002102".split("").map(Number);
