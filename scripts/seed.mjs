// Builds the opening chain (funding records and the first 40 votes) into data/benih.json. Run: npm run seed
import { writeFileSync, mkdirSync } from "node:fs";
import { binaBenih, PilihanRaya } from "../js/election.js";
import * as data from "../js/data.js";
const p = await binaBenih(data);
const blok = p.r.simpan();
const q = await PilihanRaya.daripada(blok);
if (q.s.blok.at(-1).hash !== p.s.blok.at(-1).hash) throw new Error("Replay does not match");
mkdirSync("data", { recursive: true });
writeFileSync("data/benih.json", "[\n" + blok.map((b) => JSON.stringify(b)).join(",\n") + "\n]\n");
console.log(`${blok.length} blocks, ${q.s.undi.length} votes, ${q.s.rekod.length} records, ${q.s.amaran.length} warnings`);
