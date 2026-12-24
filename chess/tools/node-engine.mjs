// Runs the game's engine wrapper on Stockfish in Node, for calibration and tests.
import { createRequire } from "module";
import { fileURLToPath } from "url";
import { Engine } from "../js/engine.js";
export async function nodeEngine() {
  const js = fileURLToPath(new URL("../engine/stockfish-18-lite-single.js", import.meta.url));
  const { spawn } = createRequire(import.meta.url)("child_process");
  const p = spawn(process.execPath, [js], { stdio: ["pipe", "pipe", "ignore"] });
  const e = new Engine(m => p.stdin.write(m + "\n"));
  let buf = "";
  p.stdout.on("data", d => { buf += d; const l = buf.split("\n"); buf = l.pop(); l.forEach(x => e.onLine(x.trim())); });
  e.start(); await e.ready; e.quit = () => p.kill();
  return e;
}
