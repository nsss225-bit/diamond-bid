// Packs the whole game into one HTML file that opens from disk with no server and no internet:
//   node tools/standalone.mjs out.html
// Needs npx (esbuild) and, for the font, access to Google Fonts while building.
import { readFileSync as read, writeFileSync, readdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { gzipSync } from "node:zlib";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url)), out = process.argv[2] || "kish.html";
const HOME = "https://kish.invalid/"; // stands in for the game's folder; the shim below answers for it
const swap = (s, a, b) => { if (s.split(a).length !== 2) throw new Error("expected exactly once: " + a); return s.replace(a, () => b); };

const code = execFileSync("npx", ["--yes", "esbuild@0.25", root + "js/main.js", "--bundle", "--format=iife", "--target=es2022", "--charset=utf8",
  `--define:import.meta.url="${HOME}js/main.js"`], { maxBuffer: 1 << 28 }).toString();

const files = ["engine/stockfish-18-lite-single.js", "engine/stockfish-18-lite-single.wasm", "lib/openings.txt", ...readdirSync(root + "models").map(f => "models/" + f)];
const packed = files.map(f => `<script type="text/plain" data-file="${f}">${gzipSync(read(root + f), { level: 9 }).toString("base64")}</script>`).join("\n");

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36";
const get = u => execFileSync("curl", ["-sSf", "-A", UA, u], { maxBuffer: 1 << 26 });
const faces = get("https://fonts.googleapis.com/css2?family=Alexandria:wght@400..800&display=swap").toString()
  .split("/* ").filter(x => /^(arabic|latin) \*\//.test(x))
  .map(x => x.slice(x.indexOf("@font-face")).replace(/url\((https:[^)]+)\)/, (_, u) => `url(data:font/woff2;base64,${get(u).toString("base64")})`)).join("");
if (!faces.includes("base64")) throw new Error("no font");

// Runs before the game: hands it the packed files instead of the network.
function shim(HOME) {
  const unpack = async f => {
    const el = document.querySelector(`[data-file="${f}"]`), raw = atob(el.textContent), b = new Uint8Array(raw.length);
    for (let i = 0; i < b.length; i++) b[i] = raw.charCodeAt(i);
    return new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
  };
  const net = window.fetch.bind(window), Real = window.Worker;
  window.fetch = (u, o) => String(u).startsWith(HOME) ? unpack(String(u).slice(HOME.length)).then(b => new Response(b)) : net(u, o);
  // The engine asks for its .wasm by fetch; inside the worker that is answered with the bytes sent to it first.
  const inside = `const bytes=new Promise(r=>addEventListener("message",function f(e){if(e.data instanceof ArrayBuffer){e.stopImmediatePropagation();removeEventListener("message",f);r(e.data)}}));self.fetch=()=>bytes.then(b=>new Response(b,{headers:{"Content-Type":"application/wasm"}}));\n`;
  window.Worker = class {
    constructor(url) {
      const wait = []; this.postMessage = m => wait.push(m);
      const js = url.split("#")[0].slice(HOME.length);
      Promise.all([unpack(js), unpack(js.replace(/js$/, "wasm"))]).then(([src, wasm]) => {
        const w = new Real(URL.createObjectURL(new Blob([inside, src], { type: "text/javascript" })) + "#engine.wasm");
        w.onmessage = e => this.onmessage && this.onmessage(e); w.onerror = e => this.onerror && this.onerror(e);
        w.postMessage(wasm, [wasm]); wait.forEach(m => w.postMessage(m)); this.postMessage = m => w.postMessage(m);
      }).catch(e => this.onerror && this.onerror(e));
    }
  };
}

const notice = `<!--
Kish, a chess game. This file contains third-party work under its own licences:
Stockfish.js 18 (GPL-3.0; source https://github.com/nmrugg/stockfish.js, licence https://www.gnu.org/licenses/gpl-3.0.html), chess.js (BSD-2-Clause, Jeff Hlywa),
three.js (MIT, three.js authors), chess-opening-info (ISC), chess pieces by Colin M.L. Burnett (BSD), Alexandria font (SIL OFL 1.1).
-->`;
let html = read(root + "index.html", "utf8");
html = html.replace(/<meta name="claude:search".*\n/, "").replace(/<link rel="stylesheet" href="https:.*\n/, "");
html = swap(html, "<!DOCTYPE html>", "<!DOCTYPE html>\n" + notice);
html = swap(html, '<link rel="stylesheet" href="style.css">', `<style>${faces}\n${read(root + "style.css", "utf8")}</style>`);
html = swap(html, 'src="mod.webp"', `src="data:image/webp;base64,${read(root + "mod.webp").toString("base64")}"`);
html = swap(html, '<script type="module" src="js/main.js"></script>', `${packed}\n<script>(${shim})(${JSON.stringify(HOME)})</script>\n<script>${code}</script>`);
writeFileSync(out, html);
console.log(out, (html.length / 1048576).toFixed(1) + " MB");
