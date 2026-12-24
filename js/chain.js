// A small permissioned chain: real Ethereum blocks and transactions, executed by EthereumJS, sealed by 4 simulated nodes.
import {
  createVM, runBlock, runTx, buildBlock, createBlockFromRLP, createLegacyTx, createCustomCommon, Mainnet, Hardfork,
  createAddressFromPrivateKey, createAddressFromString, createAccount, secp256k1, keccak_256, createBlock, RLP,
} from "./vendor/eth.js";
import { hex, unhex } from "./abi.js";

const common = createCustomCommon({ chainId: 13370, name: "undirantai" }, Mainnet, { hardfork: Hardfork.Paris });
export const KUORUM = 3;
const GAS_LIMIT = 30_000_000n, GAS_PRICE = 1_000_000_000n;
export const blockOpts = { common, setHardfork: false };
export const alamat = (sk) => createAddressFromPrivateKey(sk).toString();

export class Rantai {
  /** `nod` are the addresses allowed to seal blocks; `akaun` get test money for gas. */
  static async baharu({ nod, akaun, masa }) {
    const r = new Rantai();
    r.nod = nod.map((a) => a.toLowerCase());
    r.konfig = { nod, akaun, masa };
    r.vm = await createVM({ common });
    for (const a of akaun) await r.vm.stateManager.putAccount(createAddressFromString(a), createAccount({ balance: 10n ** 24n }));
    const stateRoot = await r.vm.stateManager.getStateRoot();
    r.genesis = createBlock({ header: { number: 0, timestamp: masa, gasLimit: GAS_LIMIT, stateRoot, baseFeePerGas: 7n } }, blockOpts);
    r.blok = [{ block: r.genesis, meterai: [], resit: [] }];
    return r;
  }
  get hujung() { return this.blok[this.blok.length - 1].block; }

  async tx(sk, ke, data, nonceTambah = 0) {
    const acc = await this.vm.stateManager.getAccount(createAddressFromPrivateKey(sk));
    return createLegacyTx({ nonce: (acc?.nonce ?? 0n) + BigInt(nonceTambah), gasPrice: GAS_PRICE, gasLimit: 6_000_000n, to: ke ? createAddressFromString(ke) : undefined, data }, { common }).sign(sk);
  }

  /** Runs a transaction on a throwaway copy. Returns the revert data, or null if it would succeed. */
  async cuba(tx) {
    const vm = await this.vm.shallowCopy();
    const res = await runTx(vm, { tx, skipBalance: true, skipHardForkValidation: true, block: this.hujung, skipBlockGasLimitValidation: true });
    return res.execResult.exceptionError ? res.execResult.returnValue : null;
  }

  async baca(ke, data) {
    const vm = await this.vm.shallowCopy();
    const res = await vm.evm.runCall({ to: createAddressFromString(ke), data, gasLimit: 10_000_000n });
    if (res.execResult.exceptionError) throw new Error("Bacaan gagal");
    return res.execResult.returnValue;
  }

  /** Executes the transactions, builds the next block and collects seals from the given node keys. */
  async lombong(txs, masa, kunciNod) {
    const induk = this.hujung;
    const b = await buildBlock(this.vm, {
      parentBlock: induk,
      headerData: { number: induk.header.number + 1n, timestamp: masa > induk.header.timestamp ? masa : induk.header.timestamp + 1n, gasLimit: GAS_LIMIT },
      blockOpts: { ...blockOpts, putBlockIntoBlockchain: false },
    });
    const resit = [];
    for (const tx of txs) resit.push((await b.addTransaction(tx)).receipt);
    const { block } = await b.build();
    const rekod = { block, resit, meterai: kunciNod.map((sk) => meterai(block.hash(), sk)) };
    this.blok.push(rekod);
    return rekod;
  }

  /** What a node does with a block it receives: check the links and seals, then re-execute every transaction itself. */
  async terima({ rlp, meterai: m }) {
    const block = createBlockFromRLP(unhex(rlp), blockOpts);
    const s = await semakBlok(block, m, this.hujung, this.nod);
    if (!s.ok) throw Object.assign(new Error(s.sebab), { semakan: s });
    const res = await runBlock(this.vm, { block, skipBlockValidation: true, skipHardForkValidation: true, setHardfork: false });
    this.blok.push({ block, meterai: m, resit: res.receipts });
  }

  simpan(dari = 1) { return this.blok.slice(dari).map(({ block, meterai: m }) => ({ rlp: hex(block.serialize()), meterai: m })); }
}

export function meterai(hash, sk) { return hex(secp256k1.sign(hash, sk, { prehash: false, format: "recovered" })); }
function penandatangan(hash, m) {
  const pub = secp256k1.recoverPublicKey(unhex(m), hash, { prehash: false });
  return hex(pubToAddress(pub));
}

function pubToAddress(pub) { return keccak_256(secp256k1.Point.fromBytes(pub).toBytes(false).slice(1)).slice(12); }

/** Structural checks on one block. Each result is computed, never assumed. */
export async function semakBlok(block, m, induk, nod) {
  const pautan = hex(block.header.parentHash) === hex(induk.hash()) && block.header.number === induk.header.number + 1n;
  const kandungan = await block.transactionsTrieIsValid();
  const sah = new Set(m.map((x) => { try { return penandatangan(block.hash(), x); } catch { return ""; } }).filter((a) => nod.includes(a)));
  const ok = pautan && kandungan && sah.size >= KUORUM;
  const sebab = !kandungan ? "Isi blok tidak sepadan dengan cap jari dalam kepala blok"
    : !pautan ? "Blok tidak bersambung dengan blok sebelumnya"
      : sah.size < KUORUM ? `Hanya ${sah.size} daripada ${nod.length} nod memeterai blok ini` : "";
  return { ok, pautan, kandungan, meterai: sah.size, sebab };
}

/** Rebuilds a block with other transactions. With `cap` false the old header is kept, so the change is left bare. */
export async function gantiBlok(block, txs, { cap, induk } = {}) {
  const [header] = RLP.decode(block.serialize());
  const raw = (h) => createBlockFromRLP(RLP.encode([h, txs, []]), blockOpts);
  if (!cap) return raw(header);
  const h = [...header];
  h[4] = await raw(header).genTxTrie();
  if (induk) h[0] = induk.hash();
  return raw(h);
}
export const rawTx = (block) => RLP.decode(block.serialize())[1];
