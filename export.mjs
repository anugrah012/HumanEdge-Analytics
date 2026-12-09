// Builds HumanEdge-Dashboard.html: the whole dashboard as one self-contained file (CSS and JS inlined).
// Run after `npm run build` (or use `npm run export`, which does both).
import fs from "node:fs";
let h = fs.readFileSync("dist/index.html", "utf8");
h = h.replace(/<link rel="stylesheet"[^>]*href="\/?(assets\/[^"]+\.css)"[^>]*>/, (_, p) => `<style>${fs.readFileSync(`dist/${p}`, "utf8")}</style>`);
h = h.replace(/<script type="module"[^>]*src="\/?(assets\/[^"]+\.js)"[^>]*><\/script>/, (_, p) => `<script type="module">${fs.readFileSync(`dist/${p}`, "utf8").replace(/<\/script/g, "<\\/script")}</script>`);
if (/(src|href)="\/?assets\/|"\/assets\//.test(h)) throw new Error("An asset link was not inlined");
fs.writeFileSync("HumanEdge-Dashboard.html", h);
console.log(`HumanEdge-Dashboard.html written (${Math.round(h.length / 1024)} KB)`);
