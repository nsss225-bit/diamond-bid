'use strict';
/* Words in both languages, menus, plates, name tags and the three kinds of controls. */
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const T = {
  en: { dir: 'ltr', title: 'Rust Bowl', lead: 'Four scrap cars. One ring. Last engine running wins.', players: 'Players', wins: 'Rounds to win', bots: 'Bot drivers', easy: 'Easy', mid: 'Normal', hard: 'Hard', play: 'Start engines', other: 'العربية', sndOn: 'Sound on', sndOff: 'Sound off', nitro: 'Nitro', brake: 'Brake', paused: 'Paused', resume: 'Keep driving', quit: 'Leave match', garage: 'Back to garage', again: 'Rematch', car: 'Car', won: 'Rounds', wrecks: 'Wrecks', damage: 'Damage', bot: 'Bot', p: 'P', ps: 'P', kmh: 'km/h', pick1: 'Choose your car', pickN: n => `Player ${n}, choose your car`, speed: 'Speed', weight: 'Weight', armour: 'Armour',
    ripper: 'Ripper', fang: 'Fang', hauler: 'Hauler', quill: 'Quill', charge: 'Charge', mines: 'Mines', flame: 'Flames', harpoon: 'Harpoon', d_charge: 'Charge: a supercharged ram that hits nearly twice as hard', d_mines: 'Mines: drops three behind it', d_flame: 'Flames: burns everything in front', d_harpoon: 'Harpoon: hooks a car and drags it in. Spikes hurt anyone who touches it',
    go: 'Wreck them', round: n => `Round ${n}`, win: c => `${c} survives`, draw: 'Nobody survives', ring: 'The fire closes in', endw: c => `${c} rules the bowl`, by: (a, b) => `${a} wrecked ${b}`, self: a => `${a} is wrecked`, crunch: 'Crunch!', stomp: 'Landed on them!', hooked: 'Hooked!', fix: 'Repaired', nit: 'Nitro and weapon full', drive: 'drive', pads: 'Gamepads work too: the first pad drives player 1', touch: 'Slide on the left to steer. The car drives itself forward.', touch1: 'One player on a touch screen. Add gamepads or a keyboard for more.', nogl: 'This device or browser cannot run the 3D graphics (WebGL 2).', nonet: 'Could not load the 3D engine. Check your connection and reload.' },
  ar: { dir: 'rtl', title: 'حلبة الصدأ', lead: 'أربع سيارات خردة، حلبة وحدة، وآخر محرك شغّال يفوز.', players: 'اللاعبين', wins: 'جولات الفوز', bots: 'سائقو الكمبيوتر', easy: 'سهل', mid: 'وسط', hard: 'صعب', play: 'شغّل المحركات', other: 'English', sndOn: 'الصوت شغّال', sndOff: 'الصوت مطفي', nitro: 'نيترو', brake: 'فرامل', paused: 'إيقاف مؤقت', resume: 'كمّل', quit: 'اطلع من المباراة', garage: 'رجوع للكراج', again: 'مباراة ثانية', car: 'السيارة', won: 'جولات', wrecks: 'تحطيم', damage: 'ضرر', bot: 'كمبيوتر', p: 'لاعب ', ps: 'ل', kmh: 'كم/س', pick1: 'اختر سيارتك', pickN: n => `لاعب ${n}، اختر سيارتك`, speed: 'السرعة', weight: 'الوزن', armour: 'الدرع',
    ripper: 'الممزّق', fang: 'الناب', hauler: 'الجرّار', quill: 'القنفذ', charge: 'اندفاع', mines: 'ألغام', flame: 'لهب', harpoon: 'رمح', d_charge: 'اندفاع: نطحة بقوة مضاعفة تقريباً', d_mines: 'ألغام: يرمي ثلاثة وراه', d_flame: 'لهب: يحرق كل شي قدامه', d_harpoon: 'رمح: يصيد سيارة ويسحبها. وأشواكه تؤذي كل من يلمسه',
    go: 'حطّموهم', round: n => `الجولة ${n}`, win: c => `${c} نجا`, draw: 'ما نجا أحد', ring: 'النار تضيق', endw: c => `${c} سيد الحلبة`, by: (a, b) => `${a} حطّم ${b}`, self: a => `${a} تحطّم`, crunch: 'ضربة قوية!', stomp: 'نزلت فوقه!', hooked: 'صدته!', fix: 'تصلّحت', nit: 'النيترو والسلاح جاهزين', drive: 'قيادة', pads: 'أذرع التحكم تشتغل: الأولى للاعب ١', touch: 'اسحب يسار الشاشة للتوجيه، والسيارة تمشي لحالها.', touch1: 'لاعب واحد على شاشة اللمس. وصّل أذرع تحكم أو كيبورد لأكثر.', nogl: 'جهازك أو متصفحك ما يدعم رسومات اللعبة (WebGL 2).', nonet: 'ما قدرنا نحمّل محرك الرسم. تأكد من الاتصال وحدّث الصفحة.' },
};
const tr = (k, ...a) => { const v = (T[SET.lang] || T.en)[k] ?? k; return typeof v === 'function' ? v(...a) : v; };
/* left, right, gas, brake, nitro, weapon */
const KEYS = [['KeyA', 'KeyD', 'KeyW', 'KeyS', 'KeyQ', 'KeyE'], ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'ShiftRight', 'Enter'], ['KeyJ', 'KeyL', 'KeyI', 'KeyK', 'KeyU', 'KeyO'], ['Numpad4', 'Numpad6', 'Numpad8', 'Numpad5', 'Numpad7', 'Numpad9']];
const KSHOW = [['WASD', 'Q', 'E'], ['↑←↓→', 'Shift', 'Enter'], ['IJKL', 'U', 'O'], ['8456', '7', '9']];
const INPUT = {
  k: new Set(), b: {}, st: 0, touch: matchMedia('(pointer:coarse)').matches,
  init() {
    document.body.classList.toggle('touch', this.touch);
    addEventListener('keydown', e => { if (document.body.dataset.s === 'play') { if (/^(Arrow|Space|Tab|Slash|Quote)/.test(e.code)) e.preventDefault(); if (e.code === 'Escape' || e.code === 'KeyP') return UI.pause(true); } else if (document.body.dataset.s === 'pause' && e.code === 'Escape') return UI.pause(false); if (!e.repeat) this.k.add(e.code); });
    addEventListener('keyup', e => this.k.delete(e.code)); addEventListener('blur', () => { this.k.clear(); this.b = {}; }); addEventListener('contextmenu', e => e.preventDefault());
    const s = $('#stick'), kn = s.firstElementChild; let id = null, x0 = 0; const mv = x => { this.st = clamp((x - x0) / 52, -1, 1); kn.style.transform = `translateX(${this.st * 52}px)`; };
    $('#c').addEventListener('pointerdown', e => { if (e.pointerType === 'mouse' || id !== null || e.clientX > innerWidth * .55) return; id = e.pointerId; const r = s.getBoundingClientRect(), c = r.left + r.width / 2; x0 = Math.abs(e.clientX - c) < 100 ? c : e.clientX; mv(e.clientX); });
    addEventListener('pointermove', e => { if (e.pointerId === id) mv(e.clientX); }); for (const n of ['pointerup', 'pointercancel']) addEventListener(n, e => { if (e.pointerId === id) { id = null; this.st = 0; kn.style.transform = ''; } });
    for (const b of $$('#btns button')) { const a = b.dataset.a, on = v => e => { e.preventDefault(); this.b[a] = v; b.classList.toggle('dn', v); if (v) try { b.setPointerCapture(e.pointerId); } catch (x) { } }; b.addEventListener('pointerdown', on(true)); for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(n, on(false)); }
  },
  read(c) {
    const h = c.human, k = this.k, has = i => k.has(KEYS[h][i]) || (SET.n === 1 && [['ArrowLeft'], ['ArrowRight'], ['ArrowUp'], ['ArrowDown'], ['ShiftLeft', 'ShiftRight'], ['Space', 'Enter']][i].some(x => k.has(x))), I = { st: (has(0) ? 1 : 0) - (has(1) ? 1 : 0), th: (has(2) ? 1 : 0) - (has(3) ? 1 : 0), nit: has(4), fire: has(5) };
    if (h === 0 && this.touch) { if (this.st) I.st = -Math.sign(this.st) * Math.pow(Math.abs(this.st), 1.3); if (!I.th) I.th = this.b.brake ? -1 : 1; I.nit ||= !!this.b.nit; I.fire ||= !!this.b.fire; }
    const g = this.pads()[h]; if (g) { const a = Math.abs(g.axes[0]) > .14 ? g.axes[0] : 0, B = i => g.buttons[i]?.pressed, V = i => g.buttons[i]?.value || 0; if (a) I.st = -a; if (B(14)) I.st = 1; if (B(15)) I.st = -1; const t = V(7) - V(6) + (B(12) ? 1 : 0) - (B(13) ? 1 : 0); if (Math.abs(t) > .05) I.th = clamp(t, -1, 1); I.nit ||= B(0); I.fire ||= B(2) || B(1) || B(5); if (B(9) && !this.st9) UI.pause(true); this.st9 = B(9); }
    c.in = I;
  },
  pads() { try { return [...navigator.getGamepads()].filter(g => g && g.connected && g.mapping === 'standard'); } catch (e) { return []; } },
};
const UI = {
  sel: 0, paused: false,
  state(s) { document.body.dataset.s = s; this.paused = s === 'pause'; },
  name(c) { return tr(c.def.id); },
  init() {
    $('#plates').innerHTML = DEFS.map(d => `<div class="pl" style="--k:${d.col}"><b><span></span><em></em></b><i></i><i class="n"></i><i class="w"></i></div>`).join(''); $('#tags').innerHTML = DEFS.map(d => `<div class="tag" style="--k:${d.col}"><span></span><i></i></div>`).join('');
    this.pl = $$('.pl').map(e => ({ e, n: e.querySelector('span'), w: e.querySelector('em'), b: [...e.querySelectorAll('i')] })); this.tg = $$('.tag').map(e => ({ e, n: e.querySelector('span'), b: e.querySelector('i') }));
    if (INPUT.touch && !INPUT.pads().length) SET.n = 1;
    const seg = (id, key, num) => $(id).addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; const v = num ? +b.dataset.v : b.dataset.v; if (key === 'n' && v > 1 && INPUT.touch && !INPUT.pads().length) { this.note = 'touch1'; this.menu(); return; } SET[key] = v; if (key === 'n') { this.sel = 0; this.note = null; } this.menu(); }); seg('#pn', 'n', 1); seg('#wn', 'wins', 1); seg('#lv', 'lvl');
    $('#cards').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; const i = +b.dataset.i, P = SET.pick, at_ = P.indexOf(i); P[at_] = P[this.sel]; P[this.sel] = i; G.spot = this.sel; this.sel = (this.sel + 1) % SET.n; this.note = null; SND.init(); SND.burst({ f: 500, f2: 90, d: .5, g: .3, tone: DEFS[i].eng * 2, tg: 1 }); this.menu(); $(`#cards [data-i="${i}"]`).focus({ preventScroll: true }); });
    $('#play').onclick = $('#again').onclick = () => { SND.init(); document.body.classList.toggle('shared', SET.n > 1); G.start(); this.names(); this.state('play'); document.activeElement?.blur(); };
    $('#lang').onclick = () => { SET.lang = SET.lang === 'en' ? 'ar' : 'en'; this.menu(); }; for (const b of $$('.snd')) b.onclick = () => { SET.snd = !SET.snd; SND.init(); SND.set(SET.snd); this.menu(); };
    $('#resume').onclick = () => this.pause(false); $('#pb').onclick = () => this.pause(true); for (const b of $$('.quit')) b.onclick = () => { this.state('menu'); G.menuPose(); this.menu(); };
    SND.on = SET.snd; addEventListener('gamepadconnected', () => this.menu()); this.menu();
  },
  menu() {
    saveSet(); const L = T[SET.lang] || T.en; document.documentElement.lang = SET.lang; document.documentElement.dir = L.dir; for (const e of $$('[data-t]')) e.textContent = tr(e.dataset.t); $('#title').textContent = tr('title'); $('#lang').textContent = tr('other'); for (const b of $$('.snd')) b.textContent = tr(SET.snd ? 'sndOn' : 'sndOff');
    for (const [id, v] of [['#pn', SET.n], ['#wn', SET.wins], ['#lv', SET.lvl]]) for (const b of $(id).children) b.setAttribute('aria-pressed', String(b.dataset.v) === String(v));
    $('#hint').textContent = this.note ? tr(this.note) : SET.n > 1 ? tr('pickN', this.sel + 1) : tr('pick1');
    $('#cards').innerHTML = DEFS.map((d, i) => { const h = SET.pick.indexOf(i), me = h < SET.n; return `<button data-i="${i}" class="${me ? 'on' : ''}" style="--k:${d.col}"><b>${tr(d.id)}<i>${me ? tr('p') + (h + 1) : tr('bot')}</i></b><small>${tr('d_' + d.wp)}</small><span class="st">${['speed', 'weight', 'armour'].map((s, k) => `<span>${tr(s)}</span><i style="--v:${d.bars[k] * 10}%"></i>`).join('')}</span></button>`; }).join('');
    const K = SET.n === 1 ? [['WASD', 'Shift', 'Space']] : KSHOW.slice(0, SET.n); $('#keys').innerHTML = INPUT.touch && SET.n === 1 ? tr('touch') : K.map((k, i) => `<span>${SET.n > 1 ? tr('p') + (i + 1) + ' ' : ''}<kbd>${k[0]}</kbd> ${tr('drive')} <kbd>${k[1]}</kbd> ${tr('nitro')} <kbd>${k[2]}</kbd> ${tr(DEFS[SET.pick[i]].wp)}</span>`).join('') + (SET.n > 1 ? `<span>${tr('pads')}</span>` : '');
  },
  names() { G.cars.forEach((c, i) => { const s = c.human >= 0 ? tr('ps') + (c.human + 1) : ''; this.pl[i].n.textContent = (s ? s + ' ' : '') + this.name(c); this.tg[i].n.textContent = s && G.shared ? s : this.name(c); }); const w = tr(G.humans[0].def.wp); $('#mw').textContent = w; $('#fw').textContent = w; $('#feed').replaceChildren(); this.plates(); },
  plates() { G.cars.forEach((c, i) => { this.pl[i].e.classList.toggle('dead', !c.alive); this.pl[i].w.textContent = '★'.repeat(c.wins); }); },
  big(k, d = .75, c) { const b = $('#big'); b.classList.remove('in'); void b.offsetWidth; b.textContent = /^\d$/.test(k) ? k : k === 'win' ? tr('win', this.name(c)) : tr(k); b.classList.toggle('long', b.textContent.length > 12); b.style.color = c ? c.def.col : ''; if (this.sub) { const s = document.createElement('small'); s.textContent = this.sub; b.append(s); if (k === 'go') this.sub = null; } b.classList.add('in'); clearTimeout(this.bt); this.bt = setTimeout(() => b.classList.remove('in'), d * 1000); },
  round(n) { this.sub = tr('round', n); this.plates(); },
  toast(k) { const t = $('#toast'); t.textContent = tr(k); t.classList.add('in'); clearTimeout(this.tt); this.tt = setTimeout(() => t.classList.remove('in'), 900); },
  wrecked(c, by) { const d = document.createElement('div'); d.textContent = by && by !== c ? tr('by', this.name(by), this.name(c)) : tr('self', this.name(c)); $('#feed').append(d); setTimeout(() => d.remove(), 4500); },
  end(w) { $('#et').textContent = tr('endw', this.name(w)); $('#end').style.setProperty('--k', w.def.col); $('#eb').innerHTML = [...G.cars].sort((a, b) => b.wins - a.wins || b.dealt - a.dealt).map(c => `<tr><td style="--k:${c.def.col}">${this.name(c)} ${c.human >= 0 ? tr('p') + (c.human + 1) : ''}</td><td>${c.wins}</td><td>${c.wrecks}</td><td>${Math.round(c.dealt)}</td></tr>`).join(''); this.state('end'); $('#again').focus({ preventScroll: true }); },
  pause(on) { const s = document.body.dataset.s; if (on && s === 'play') { this.state('pause'); $('#resume').focus(); } else if (!on && s === 'pause') { this.state('play'); INPUT.k.clear(); document.activeElement?.blur(); } },
  tick(cam) {
    if (document.body.dataset.s !== 'play') return; const v = this.v ||= new V3(), W = innerWidth, H = innerHeight, solo = !G.shared, me = G.humans[0];
    G.cars.forEach((c, i) => {
      const p = this.pl[i], S = (e, x) => { const t = clamp(x * 100, 0, 100).toFixed(1) + '%'; if (e.v_ !== t) { e.v_ = t; e.style.setProperty('--v', t); } }; S(p.b[0], c.hp / c.def.hp); S(p.b[1], c.nit); S(p.b[2], 1 - c.cd / c.def.cd);
      const t = this.tg[i], hide = !c.alive || (solo && c === me); t.e.hidden = hide; if (hide) return; S(t.b, c.hp / c.def.hp); v.set(c.x, c.y + (c.def.id === 'hauler' ? 4.4 : 3), c.z); v.applyMatrix4(cam.matrixWorldInverse); const back = v.z > 0; v.applyMatrix4(cam.projectionMatrix); let x = (v.x * .5 + .5) * W, y = (.5 - v.y * .5) * H; const off = back || x < 0 || x > W || y < 0 || y > H; if (off) { if (back) x = v.x > 0 ? 0 : W; x = clamp(x, 16, W - 16); y = back ? H * .5 : clamp(y, 90, H - 90); } t.e.classList.toggle('off', off); t.e.style.transform = `translate(${x.toFixed(1)}px,${Math.max(80, y).toFixed(1)}px) translate(-50%,-100%)`;
    });
    if (solo) { $('#spd').textContent = Math.round(Math.hypot(me.vx, me.vz) * 4.2); $('#mn').style.setProperty('--v', me.nit * 100 + '%'); const w = (1 - me.cd / me.def.cd) * 100; $('#mc').style.setProperty('--v', w + '%'); if (INPUT.touch) { $('#btns [data-a=fire]').style.setProperty('--v', w + '%'); $('#btns [data-a=nit]').style.setProperty('--v', me.nit * 100 + '%'); } }
  },
};
