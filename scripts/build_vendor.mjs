// Bundles the third-party Ethereum and curve libraries (nothing of ours) into js/vendor/eth.js. Run: npm run vendor
import { build } from "esbuild";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
const r = await build({
  entryPoints: ["scripts/vendor.entry.js"], outfile: "js/vendor/eth.js", bundle: true, minify: true, format: "esm",
  platform: "browser", target: "es2022", legalComments: "none", metafile: true, define: { "process.env.DEBUG": '""', global: "globalThis" },
});
console.log(Object.entries(r.metafile.outputs).map(([f, o]) => `${f} ${(o.bytes / 1024).toFixed(0)} KB`).join("\n"));

// Keep every bundled package's licence next to the bundle.
const root = (f) => f.match(/^(.*node_modules\/(?:@[^/]+\/)?[^/]+)/)?.[1];
const pkgs = [...new Set(Object.keys(r.metafile.inputs).map(root).filter(Boolean))].sort();
writeFileSync("js/vendor/LICENSES.txt", pkgs.map((d) => {
  const p = JSON.parse(readFileSync(`${d}/package.json`, "utf8")), f = ["LICENSE", "LICENSE.md", "LICENSE.txt"].find((x) => existsSync(`${d}/${x}`));
  return `${p.name} ${p.version} (${p.license})\nSource: https://www.npmjs.com/package/${p.name}/v/${p.version}\n\n${f ? readFileSync(`${d}/${f}`, "utf8").trim() : ""}`;
}).join("\n\n" + "=".repeat(72) + "\n\n") + "\n");
