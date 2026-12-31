// The page side of the daily plan and the weakness report: the card on the home page, the report screen, and checking older games.
import { Chess } from "../lib/chess.js";
import { due } from "./train.js";
import { lessonById } from "./lessons.js";
import { ltr } from "./coach.js";
import { THEMES, PHASES, weaknesses, lessonsFor, nextLesson, checkable } from "./report.js";
import { makeDay, dayKey, dayBefore, isDone, allDone, fit, count, streak } from "./daily.js";
import { me, save, saveSettings } from "./store.js";

const days = n => n === 1 ? "يوم واحد" : n === 2 ? "يومين" : `${n} ${n < 11 ? "أيام" : "يوم"}`;
const times = n => n === 1 ? "مرة وحدة" : n === 2 ? "مرتين" : `${n} ${n < 11 ? "مرات" : "مرة"}`;
const inGames = n => n === 1 ? "مباراة وحدة" : n === 2 ? "مباراتين" : `${n} ${n < 11 ? "مباريات" : "مباراة"}`;
const TICK = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 13l4.500 4.500L19 7" fill="none" stroke="currentColor" stroke-width="3.400" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

export function today({ $, esc, mini, show, home, train, newGame, review, foeOf, check, engineOk, lesson, ping }) {
  let run = null, weak = null; // run: older games being checked now
  const unseen = () => me.games.filter(g => !g.rep && checkable(g));
  const report = () => weak = weaknesses(me.games);

  // ---------- the plan ----------
  function plan() {
    if (!me.day || me.day.d !== dayKey()) {
      const u = unseen()[0]; report();
      me.day = makeDay({ due: due(me.puz).length, lesson: nextLesson(weak, me.learn), unseen: u ? u.id : null }); saveSettings();
    }
    return me.day;
  }
  // Counts a finished piece of work and says so, or returns the words when the caller shows them itself.
  function did(k, own) {
    const day = plan(), t = count(day, k); let text = "";
    if (t && !me.done.includes(day.d)) {
      const all = allDone(day); if (all) me.done = [...me.done, day.d].slice(-400);
      const n = streak(me.done).now;
      text = all ? `خلّصت تمرين اليوم! ${n > 1 ? `${days(n)} ورا بعض.` : "نشوفك بكرة."}` : `${TASK[k](t)[0]}: تم. باقي ${day.t.filter(x => !isDone(x)).length} من تمرين اليوم.`;
      if (!own) { toast(text); if (all) ping("win"); }
    }
    save(); return text;
  }
  function toast(text) {
    $("toast").innerHTML = `<div>${TICK}<span>${text}</span></div>`; clearTimeout(toast.t); toast.t = setTimeout(() => { $("toast").innerHTML = ""; }, 4500);
  }
  const TASK = { // title, detail
    puz: t => ["ألغاز من أخطائك", `حل ${t.n === 1 ? "لغز واحد" : t.n === 2 ? "لغزين" : `${t.n} ألغاز`}${t.c && !isDone(t) ? `، خلّصت ${t.c}` : ""}`],
    review: t => { const g = me.games.find(g => g.id === t.id); return ["راجع مباراة", g ? `ضد <bdi>${foeOf(g).name}</bdi>، ومنها تطلع ألغازك` : "تمت"]; },
    lesson: t => ["درس اليوم", `${lessonById(t.id) ? lessonById(t.id).name : ""}${t.why === "plays" ? "، افتتاحية تلعبها" : THEMES[t.why] ? `، لأن عندك: ${THEMES[t.why].name}` : ""}`],
    game: () => ["العب مباراة", "ضد أي بوت، ولا تنسحب من بدايتها"],
  };
  function card() {
    $("toast").innerHTML = ""; // the card says the same
    const day = plan(); fit(day, due(me.puz).length, id => me.games.some(g => g.id === id));
    if (allDone(day) && !me.done.includes(day.d)) { me.done = [...me.done, day.d]; save(); } // deleting a game can remove the last open task
    const s = streak(me.done), all = allDone(day), next = day.t.findIndex(t => !isDone(t)), k = dayKey();
    const week = [6, 5, 4, 3, 2, 1, 0].map(n => dayBefore(k, n));
    report();
    const top = weak.themes[0], left = unseen().length;
    $("daily").innerHTML = `<div class="plan"><div class="bar2"><h2>تمرين اليوم</h2><b class="streak">${s.now ? `${days(s.now)} ورا بعض` : "ابدأ سلسلتك"}</b></div>
<ol class="week" aria-label="آخر سبع أيام">${week.map(d => `<li class="${me.done.includes(d) ? "on" : ""}${d === k ? " now" : ""}"><i>${me.done.includes(d) ? TICK : ""}</i>${new Date(d + "T12:00").toLocaleDateString("ar", { weekday: "short" })}<span class="sr">${me.done.includes(d) ? "تم" : "ما تم"}</span></li>`).join("")}</ol>
<div class="tasks">${day.t.map((t, i) => { const [a, b] = TASK[t.k](t); return `<button data-t="${i}" class="${isDone(t) ? "did" : i === next ? "next" : ""}"><i>${isDone(t) ? TICK : i + 1}</i><span><b>${a}</b><small>${b}</small></span>${isDone(t) ? `<em>تم</em>` : i === next ? `<em>ابدأ</em>` : ""}</button>`; }).join("")}</div>
<p>${all ? "خلّصت تمرين اليوم. ارجع بكرة عشان تكمّل السلسلة." : s.now && !me.done.includes(k) ? "كمّل الثلاث اليوم عشان ما تنقطع سلسلتك." : "شوي كل يوم أحسن من كثير مرة وحدة."}${s.best > 1 ? ` أطول سلسلة لك: ${days(s.best)}.` : ""}</p></div>
<div class="gist"><h2>نقاط ضعفك</h2>${top ? `<p>أكثر شي يخسّرك: <b>${THEMES[top.k].name}</b></p><p>${times(top.count)} في ${inGames(top.in)}. ${THEMES[top.k].tip}</p>${weak.themes.length > 1 ? `<ul>${weak.themes.slice(1, 4).map(t => `<li>${THEMES[t.k].name}<b>${t.count}</b></li>`).join("")}</ul>` : ""}` : weak.games ? "<p>ما لقينا أخطاء كبيرة في مبارياتك المفحوصة. كفو!</p>" : left ? "<p>عندك مباريات ما انفحصت. افتح التقرير ونفحصها لك.</p>" : "<p>العب أول مباراة وراجعها، وبعدها نقول لك وين تخسر ووش تتعلّم.</p>"}<button class="cta" id="weakGo">افتح التقرير</button></div>`;
    $("weakGo").onclick = () => { screen(); scrollTo(0, 0); $("weak").querySelector("h1").focus({ preventScroll: true }); };
  }
  $("daily").onclick = e => {
    const b = e.target.closest("[data-t]"); if (!b) return;
    const t = me.day.t[b.dataset.t];
    if (t.k === "puz") train(); else if (t.k === "lesson") lesson(t.id); else if (t.k === "game") newGame();
    else { const g = me.games.find(g => g.id === t.id); if (g) review(g); }
  };

  // ---------- the report ----------
  const lessonBtn = id => id ? `<button class="ghost" data-l="${id}">درس: ${lessonById(id).name}</button>` : "";
  function screen() {
    report(); const w = weak, left = unseen().length, now = left && !run;
    const worst = w.themes.slice(0, 3), rest = w.themes.slice(3);
    $("weakBody").innerHTML = `
${run ? `<div class="scan"><p id="scanTxt" role="status"></p><div class="prog"><i id="scanBar"></i></div><button class="ghost" data-r="stop">وقّف الفحص</button></div>`
      : now ? `<div class="scan"><p>${left === 1 ? "عندك مباراة وحدة ما انفحصت." : `عندك ${inGames(left)} ما انفحصت.`} كل ما فحصنا أكثر صار التقرير أدق.</p><button class="${w.games < 3 ? "cta" : "ghost"}" data-r="scan">${left === 1 ? "افحصها" : `افحص ${left > 10 ? "آخر 10" : "كلها"}`}</button></div>` : ""}
${!w.games ? run ? "" : `<p class="empty">${left ? "ما فيه تقرير للحين. افحص مبارياتك ونطلّع لك وين تخسر." : "ما فيه مباريات نفحصها للحين. العب مباراة كاملة وارجع."}</p>` : `
<p class="empty">من ${inGames(w.games)}${w.games < 3 ? ". العدد قليل، فخذها كبداية مو حكم." : "."}</p>
<section><h2>وش يخسّرك أكثر</h2>${worst.length ? `<div class="worst">${worst.map(t => { const T = THEMES[t.k], g = me.games.find(g => g.id === t.ex.id); return `<article><button class="ex" data-g="${Number(t.ex.id)}" data-i="${t.ex.i}" aria-label="شوف مثال من مباراتك">${mini(fenOf(g, t.ex.i), g.color === "b")}<span>شوف المثال</span></button><div><h3>${T.name}</h3><b>${times(t.count)} في ${inGames(t.in)}</b><p>${T.what} ${T.tip}</p>${lessonBtn(lessonsFor(t.k, w, me.learn))}</div></article>`; }).join("")}</div>` : `<p class="empty">ما لقينا أخطاء كبيرة. كفو!</p>`}
${rest.length ? `<p class="rest">وبعدها: ${rest.map(t => `${THEMES[t.k].name} (${t.count})`).join("، ")}.</p>` : ""}</section>
<section><h2>دقتك في كل مرحلة</h2><div class="phases">${Object.keys(PHASES).map(p => { const q = w.phases[p]; return `<div class="${p === w.weak ? "low" : ""}"><span>${PHASES[p]}</span><i><u style="width:${q ? q.acc : 0}%"></u></i><b>${q ? q.acc.toFixed(0) : "-"}</b></div>`; }).join("")}</div>
<p class="rest">${w.weak ? `أضعف مرحلة عندك ${PHASES[w.weak]}.` : "المراحل متقاربة، أو النقلات قليلة للحكم."}</p></section>
${w.openings.length ? `<section><h2>افتتاحياتك</h2><div class="ops">${w.openings.slice(0, 5).map(o => `<div><span><b>${o.ar || ltr(esc(o.name))}</b><small>${o.ar ? ltr(esc(o.name)) + "، " : ""}${o.color === "w" ? "بالأبيض" : "بالأسود"}</small></span><span>${inGames(o.n)}<small>فوز ${o.won}، خسارة ${o.lost}${o.drawn ? `، تعادل ${o.drawn}` : ""}</small></span><span>${o.acc === null ? "-" : o.acc.toFixed(0)}<small>دقة البداية</small></span>${o.lesson ? lessonBtn(o.lesson) : "<span></span>"}</div>`).join("")}</div></section>` : ""}`}`;
    show("weak"); $("opn").textContent = ""; tellScan();
  }
  const fenOf = (g, i) => { const ch = new Chess(g.start || undefined); g.moves.split(" ").slice(0, i + 1).forEach(m => ch.move(m)); return ch.fen(); };
  const back = () => { home(); $("daily").scrollIntoView({ block: "center" }); $("weakGo").focus({ preventScroll: true }); };
  $("weakBack").onclick = back;
  $("weakBody").onclick = e => {
    const l = e.target.closest("[data-l]"), x = e.target.closest("[data-g]"), r = e.target.closest("[data-r]");
    if (l) { stop(); lesson(l.dataset.l); }
    else if (x) { stop(); review(me.games.find(g => g.id === +x.dataset.g), null, +x.dataset.i + 1); }
    else if (r) { if (r.dataset.r === "stop") { stop(); screen(); } else scan(); }
  };
  const stop = () => { run = null; };
  function tellScan() { if (run && $("scanTxt")) { $("scanTxt").textContent = `أفحص المباراة ${run.k + 1} من ${run.n}…`; $("scanBar").style.width = `${(run.k + run.part) / run.n * 100}%`; } }
  // Reviews older games one after another; each is saved as it finishes, and leaving the screen stops it.
  async function scan() {
    const list = unseen().slice(0, 10), my = run = { k: 0, n: list.length, part: 0 }; screen();
    if (!await engineOk()) { if (run === my) { run = null; screen(); $("weakBody").insertAdjacentHTML("afterbegin", `<p class="empty" role="alert">ما قدرنا نشغّل محرك الشطرنج. حدّث الصفحة وجرّب مرة ثانية.</p>`); } return; }
    const going = () => run === my && !$("weak").hidden;
    for (const g of list) {
      const ok = await check(g, p => { my.part = p; if (going()) tellScan(); return going(); });
      if (!going()) { if (run === my) run = null; return; }
      if (!ok) break;
      did("review"); my.k++; my.part = 0; if (my.k < my.n) { const f = document.activeElement?.dataset.r; screen(); if (f) $("weakBody").querySelector("[data-r=stop]").focus(); }
    }
    run = null; screen(); ping("good");
  }
  return { card, did, screen, back };
}
