# LegitVote

**Simulasi pilihan raya di atas blockchain.** Undi sulit yang boleh disemak oleh pengundi, dan lejar dana kempen yang terbuka. Kedua-duanya masuk ke rantaian blok yang sama, terus dalam pelayar.

Live demo: https://akmalz07.github.io/legitvote/

Semua parti, calon, penderma dan jumlah adalah rekaan. Ini projek pembelajaran, bukan sistem untuk pilihan raya sebenar.

## Apa yang ia buat

| Bahagian | Fungsi |
|---|---|
| Undi | Pangkah calon, sulitkan, uji sama ada peranti jujur, buang undi, kemudian semak dengan kod jejak |
| Dana kempen | Derma dan belanja setiap calon, amaran had, semakan cap jari dokumen, pembetulan tanpa memadam rekod asal |
| Kiraan | Semak bukti setiap undi, campur undi dalam keadaan sulit, buka jumlahnya dengan 2 daripada 3 pemegang kunci |
| Rantaian | Lihat setiap blok dan transaksi, atau jalankan semula seluruh rantaian dari blok 0 |
| Cuba tipu | Undi dua kali, pengundi hantu, lima undi sekali gus, undi salinan, syer palsu, dan menulis semula sejarah |

## Cara ia berfungsi

- **Kontrak pintar** ([`contracts/`](contracts)): `Undi.sol` menjaga daftar pemilih, satu undi seorang, fasa dan syer. `Dana.sol` menjaga siapa boleh menulis, jumlah berjalan dan amaran. Disusun dengan solc 0.8.30.
- **Rantaian** ([`js/chain.js`](js/chain.js)): blok dan transaksi Ethereum sebenar melalui EthereumJS. Blok perlu meterai 3 daripada 4 nod. Nod yang menerima blok menjalankan semula semua transaksinya.
- **Undi sulit** ([`js/crypto.js`](js/crypto.js)): ElGamal eksponen pada secp256k1, bukti Chaum-Pedersen OR bagi setiap petak, bukti jumlah tepat satu, penjanaan kunci teragih 2 daripada 3, dan syer pembuka yang berbukti. Bukti terikat kepada kontrak dan alamat pengundi.
- **Uji atau buang** (cabaran Benaloh): selepas kod jejak ditunjukkan, pengundi boleh memaksa peranti membuka undi itu. Undi yang dibuka dibatalkan.

## Had

- Empat nod disimulasi oleh empat kunci dalam satu pelayar. Tiada rangkaian awam.
- Kunci demo dijana daripada label awam, jadi undi demo tidak benar-benar rahsia.
- Bukti undi disemak di luar rantaian. Kontrak menyimpan undi, tetapi tidak menyemak matematiknya kerana kos gas.
- Alamat yang sudah mengundi boleh dilihat. Dua pemegang kunci yang berpakat boleh membuka undi individu.
- Tiga nod yang berpakat boleh memadam undi. Kod jejak mendedahkannya, tetapi tidak menghalangnya.
- Paksaan, beli undi dan derma yang tidak direkodkan tidak diselesaikan.
- Kod kriptografi ini ditulis untuk demo dan belum diaudit.

Had belanja RM200,000 ialah had semasa bagi calon Parlimen Malaysia. Had RM50,000 bagi setiap penderma ialah peraturan demo.

## Jalankan

```bash
npm install
npm start        # http://localhost:8000
npm test         # kontrak, rantaian, undi, kiraan dan serangan
npm run build    # susun kontrak, pustaka dan rantaian permulaan semula
```

`npm run seed` menjana undi permulaan dengan rawak baharu, jadi cap jari blok berubah setiap kali.

## Nama

Projek ini tiada kaitan dengan kertas IEEE [LegitVote: A Blockchain-Based System to Facilitate E-Voting Process](https://ieeexplore.ieee.org/abstract/document/10039527), yang kebetulan memakai nama sama.

## Lesen

MIT untuk kod projek ini. Pustaka dalam `js/vendor/eth.js` mempunyai lesen sendiri (MPL-2.0 dan MIT), lihat [`js/vendor/LICENSES.txt`](js/vendor/LICENSES.txt).
