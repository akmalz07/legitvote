// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/// @title Undi: peti undi sulit yang boleh disemak sesiapa
/// @notice Kontrak ini menjaga SIAPA boleh mengundi, BILA, dan sekali sahaja. Ia tidak pernah melihat pilihan pengundi:
///         undi sampai dalam bentuk sulit (ElGamal) bersama bukti matematik yang disemak di luar rantaian oleh sesiapa.
contract Undi {
    enum Fasa { Pendaftaran, Buka, Tutup, Selesai }

    error BukanPegawai();
    error FasaSalah();
    error TidakBerdaftar();
    error SudahMengundi();
    error BukanPemegangKunci();
    error SyerSudahDihantar();
    error SyerTidakCukup();
    error JumlahTidakSepadan();

    event Mula(uint256 calon, bytes kunci);
    event UndiDiterima(uint256 nombor, address pengundi, bytes32 kod, bytes undi);
    event FasaBertukar(uint256 fasa);
    event SyerDihantar(uint256 pemegang, bytes syer);
    event Keputusan(uint256[] jumlah);

    uint256 public constant SYER_MINIMUM = 2;

    address public immutable pegawai;
    uint256 public immutable bilanganCalon;
    Fasa public fasa;
    uint256 public jumlahBerdaftar;
    uint256 public jumlahUndi;
    uint256 public jumlahSyer;
    mapping(address => bool) public berdaftar;
    mapping(address => bool) public sudahUndi;
    mapping(address => uint256) public nomborPemegang;
    mapping(uint256 => bool) public syerDihantar;

    modifier hanyaPegawai() {
        if (msg.sender != pegawai) revert BukanPegawai();
        _;
    }

    modifier semasa(Fasa f) {
        if (fasa != f) revert FasaSalah();
        _;
    }

    /// @param kunci komitmen awam pemegang kunci, untuk mengira kunci awam pilihan raya
    constructor(uint256 calon, address[] memory pemegang, bytes memory kunci) {
        pegawai = msg.sender;
        bilanganCalon = calon;
        for (uint256 i = 0; i < pemegang.length; i++) nomborPemegang[pemegang[i]] = i + 1;
        emit Mula(calon, kunci);
    }

    function daftar(address[] calldata pengundi) external hanyaPegawai semasa(Fasa.Pendaftaran) {
        for (uint256 i = 0; i < pengundi.length; i++) {
            if (!berdaftar[pengundi[i]]) {
                berdaftar[pengundi[i]] = true;
                jumlahBerdaftar++;
            }
        }
    }

    function buka() external hanyaPegawai semasa(Fasa.Pendaftaran) {
        fasa = Fasa.Buka;
        emit FasaBertukar(uint256(fasa));
    }

    function undi(bytes calldata undiSulit) external semasa(Fasa.Buka) {
        if (!berdaftar[msg.sender]) revert TidakBerdaftar();
        if (sudahUndi[msg.sender]) revert SudahMengundi();
        sudahUndi[msg.sender] = true;
        jumlahUndi++;
        emit UndiDiterima(jumlahUndi, msg.sender, keccak256(undiSulit), undiSulit);
    }

    function tutup() external hanyaPegawai semasa(Fasa.Buka) {
        fasa = Fasa.Tutup;
        emit FasaBertukar(uint256(fasa));
    }

    function hantarSyer(bytes calldata syer) external semasa(Fasa.Tutup) {
        uint256 n = nomborPemegang[msg.sender];
        if (n == 0) revert BukanPemegangKunci();
        if (syerDihantar[n]) revert SyerSudahDihantar();
        syerDihantar[n] = true;
        jumlahSyer++;
        emit SyerDihantar(n, syer);
    }

    /// @notice Kontrak hanya menyemak jumlahnya. Betul atau tidak keputusan ini disemak semula oleh sesiapa daripada syer.
    function isytihar(uint256[] calldata jumlah) external hanyaPegawai semasa(Fasa.Tutup) {
        if (jumlahSyer < SYER_MINIMUM) revert SyerTidakCukup();
        uint256 n;
        for (uint256 i = 0; i < jumlah.length; i++) n += jumlah[i];
        if (jumlah.length != bilanganCalon || n > jumlahUndi) revert JumlahTidakSepadan();
        fasa = Fasa.Selesai;
        emit Keputusan(jumlah);
    }
}
