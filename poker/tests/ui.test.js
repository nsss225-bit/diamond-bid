// Run: node poker/tests/ui.test.js [folder for screenshots]   (needs Playwright)
const { chromium } = require("playwright"), path = require("path"), shots = process.argv[2];
const url = "file://" + path.join(__dirname, "../index.html");
const SIZES = [["phone", 390, 844], ["small", 360, 640], ["pane", 720, 800], ["desktop", 1280, 720]];
let failures = 0;
const ok = (c, m) => { if (!c) { failures++; console.log("FAIL:", m); } };

async function run(browser, [name, width, height], k) {
  const page = await browser.newPage({ viewport: { width, height } }), errors = []; page.setDefaultTimeout(5000);
  page.on("pageerror", e => errors.push(e.message));
  if (!process.env.FONTS) await page.route(/^https/, r => r.abort());
  // Shorten the table's pauses so whole matches fit in a few seconds.
  await page.addInitScript(() => { const st = window.setTimeout; window.setTimeout = (f, ms, ...a) => st(f, window.slow ? ms : Math.min(ms, 2), ...a); });
  await page.goto(url);
  const shot = async t => { if (shots) { await page.evaluate(() => new Promise(r => requestAnimationFrame(() => r()))); await page.screenshot({ path: `${shots}/${name}-${t}.png`, animations: "disabled" }); } };
  await shot("lobby");
  await page.locator(`label:has(#rivals-${[5, 3, 5, 1][k]})`).click();
  await page.getByRole("button", { name: "Take 200" }).click();
  ok(await page.locator(".purse .coins").innerText() === "1,200", name + ": the daily gift adds chips");
  if (k === 3) { await page.locator("label:has(#room-friendly)").click(); await page.locator("label:has(#level-easy)").click(); }
  await page.getByRole("button", { name: /Deal me in/ }).click();
  const seen = new Set(), once = async t => { if (!seen.has(t)) { seen.add(t); await shot(t); return true; } };
  const crowded = new Map(); let turns = 0;
  for (let n = 0; n < 3000; n++) {
    await page.waitForFunction(() => document.querySelector("dialog[open], [data-do=call], [data-do=next]"));
    if (await page.locator("dialog[open]").count()) break;
    if (await page.locator("[data-do=next]").count()) { await once(await page.locator(".seat .hand.open").count() ? "showdown" : "folded-out"); await page.keyboard.press("Space"); continue; }
    turns++;
    const board = await page.locator(".board .card").count();
    await once("board" + board);
    {
      const bad = await page.evaluate(() => {
        const out = [], box = e => e.getBoundingClientRect(), hit = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
        if (document.documentElement.scrollWidth > innerWidth) out.push("page scrolls sideways");
        const parts = [...document.querySelectorAll(".seat .plate, .seat .plate em, .seat .face, .seat .card, .board, .pot, .bet, .controls, header")];
        for (const p of parts) { const r = box(p); if (r.left < -1 || r.right > innerWidth + 1 || r.top < -1 || r.bottom > innerHeight + 1) out.push(p.className + " off screen"); }
        const own = p => p.closest(".seat") || p;
        parts.forEach((a, i) => parts.slice(i + 1).forEach(b => { if (own(a) !== own(b) && hit(box(a), box(b))) out.push(`${a.className || a.tagName} "${a.textContent.trim().slice(0, 12)}" overlaps ${b.className} "${b.textContent.trim().slice(0, 12)}"`); }));
        return out;
      });
      bad.forEach(b => crowded.set(b.replace(/[\d,]+/g, "#"), b));
    }
    if (turns === 3) { // leaving and reloading keeps the hand
      const before = await page.locator(".seat.me").innerText(); await page.reload();
      await page.getByRole("button", { name: /Continue hand/ }).click(); await page.waitForSelector("[data-do=call]");
      ok(before === await page.locator(".seat.me").innerText(), name + ": reload keeps the hand");
    }
    const x = turns % 9, can = await page.locator("#raise-go").count();
    if (x === 4 && can) { if (await page.locator("#raise").count()) await page.locator("[data-size]").nth(turns > 60 ? -1 : 0).click(); await page.keyboard.press("r"); }
    else if (x === 7 && await page.locator("[data-do=fold]").count()) { await page.keyboard.press("f"); const sk = page.locator("[data-do=skip]"); if (await sk.count()) await sk.click({ timeout: 300 }).catch(() => {}); }
    else await page.keyboard.press("c");
  }
  ok(await page.locator("dialog[open]").count() === 1, name + ": the match reaches a result");
  ok(!crowded.size, `${name}, things overlap: ${[...crowded.values()].join("; ")}`);
  await shot("result");
  await page.getByRole("button", { name: "Back to the lobby" }).click();
  ok(await page.getByText(/of 1 played/).count() === 1, name + ": the record is kept");
  const wide = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth); ok(!wide, name + ": the lobby fits the width");
  if (shots) { const h = await page.evaluate(() => document.querySelector(".lobby").scrollHeight); await page.setViewportSize({ width, height: h }); await shot("lobby-full"); await page.setViewportSize({ width, height }); }
  await page.getByRole("button", { name: /Deal me in/ }).click(); await page.waitForSelector("[data-do=call]");
  await page.getByRole("button", { name: "Leave the table" }).click(); await page.getByRole("button", { name: /New game/ }).click();
  await page.getByRole("button", { name: "Go back to it" }).click(); await page.waitForSelector("[data-do=call]");
  await page.getByRole("button", { name: "How to play" }).click(); ok(await page.evaluate(() => document.querySelector("dialog").scrollTop) === 0, name + ": help opens at the top"); await shot("help");
  await page.getByRole("button", { name: "Got it" }).click();
  ok(!errors.length, `${name}: ${errors.join("; ")}`);
  console.log(`${name}: ${turns} turns played`);
  await page.close();
}
(async () => {
  const browser = await chromium.launch();
  const done = await Promise.allSettled(SIZES.map((z, k) => run(browser, z, k)));
  done.forEach((d, k) => { if (d.status === "rejected") { failures++; console.log("FAIL:", SIZES[k][0], d.reason.message); } });
  await browser.close();
  console.log(failures ? failures + " failed" : "All UI checks passed"); process.exit(failures ? 1 : 0);
})();
