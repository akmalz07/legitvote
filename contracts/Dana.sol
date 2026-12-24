// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/// @title Dana: lejar derma dan perbelanjaan kempen
/// @notice Rekod yang melanggar had TETAP diterima dan ditanda dengan amaran. Menolaknya hanya akan menyembunyikan kesalahan.
///         Rekod tidak boleh dipadam: pembetulan ialah rekod baharu yang menunjuk kepada rekod asal.
contract Dana {
    uint256 internal constant DERMA = 1;
    uint256 internal constant BELANJA = 2;

    uint256 public constant AMARAN_HAD_BELANJA = 1;
    uint256 public constant AMARAN_HAD_PENDERMA = 2;
    uint256 public constant AMARAN_LEBIH_DANA = 3;

    error BukanEjenCalon();
    error JumlahKosong();
    error RekodTiada();
    error SudahDibetulkan();

    event Rekod(uint256 id, uint256 calon, uint256 jenis, string nama, uint256 sen, bytes32 dokumen);
    event Pembetulan(uint256 id, uint256 calon, uint256 rekodAsal, uint256 senBaharu, string sebab);
    event Amaran(uint256 id, uint256 calon, uint256 kod);

    struct Catatan {
        uint256 calon;
        uint256 jenis;
        uint256 sen;
        bytes32 penderma;
        bool dibetulkan;
    }

    uint256 public immutable hadBelanja;
    uint256 public immutable hadPenderma;
    uint256 public jumlahRekod;
    mapping(uint256 => address) public ejen;
    mapping(uint256 => uint256) public jumlahDerma;
    mapping(uint256 => uint256) public jumlahBelanja;
    mapping(uint256 => mapping(bytes32 => uint256)) public dermaOleh;
    mapping(uint256 => Catatan) internal catatan;

    constructor(uint256 hadBelanja_, uint256 hadPenderma_, address[] memory ejen_) {
        hadBelanja = hadBelanja_;
        hadPenderma = hadPenderma_;
        for (uint256 i = 0; i < ejen_.length; i++) ejen[i] = ejen_[i];
    }

    modifier hanyaEjen(uint256 calon) {
        if (ejen[calon] != msg.sender) revert BukanEjenCalon();
        _;
    }

    function catat(uint256 calon, uint256 jenis, string calldata nama, uint256 sen, bytes32 dokumen)
        external
        hanyaEjen(calon)
    {
        if (sen == 0) revert JumlahKosong();
        if (jenis != DERMA && jenis != BELANJA) revert RekodTiada();
        uint256 id = ++jumlahRekod;
        bytes32 siapa = keccak256(bytes(nama));
        catatan[id] = Catatan(calon, jenis, sen, siapa, false);
        emit Rekod(id, calon, jenis, nama, sen, dokumen);
        _ubah(id, calon, jenis, siapa, 0, sen);
    }

    function betulkan(uint256 rekodAsal, uint256 senBaharu, string calldata sebab) external {
        Catatan storage c = catatan[rekodAsal];
        if (c.jenis == 0) revert RekodTiada();
        if (ejen[c.calon] != msg.sender) revert BukanEjenCalon();
        if (c.dibetulkan) revert SudahDibetulkan();
        c.dibetulkan = true;
        uint256 id = ++jumlahRekod;
        catatan[id] = Catatan(c.calon, c.jenis, senBaharu, c.penderma, false);
        emit Pembetulan(id, c.calon, rekodAsal, senBaharu, sebab);
        _ubah(id, c.calon, c.jenis, c.penderma, c.sen, senBaharu);
    }

    function _ubah(uint256 id, uint256 calon, uint256 jenis, bytes32 siapa, uint256 lama, uint256 baharu) internal {
        if (jenis == DERMA) {
            jumlahDerma[calon] = jumlahDerma[calon] - lama + baharu;
            dermaOleh[calon][siapa] = dermaOleh[calon][siapa] - lama + baharu;
            if (dermaOleh[calon][siapa] > hadPenderma) emit Amaran(id, calon, AMARAN_HAD_PENDERMA);
        } else {
            jumlahBelanja[calon] = jumlahBelanja[calon] - lama + baharu;
            if (jumlahBelanja[calon] > hadBelanja) emit Amaran(id, calon, AMARAN_HAD_BELANJA);
        }
        if (jumlahBelanja[calon] > jumlahDerma[calon]) emit Amaran(id, calon, AMARAN_LEBIH_DANA);
    }
}
