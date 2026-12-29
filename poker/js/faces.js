/* The sixteen Diamond Bid characters, copied from web/app.js (face, PEOPLE) so this game stands alone.
 * style: how each one plays as a bot. loose = plays more hands, aggro = bets instead of calling, bluff = bets with nothing. */
function face(o) {
  const H = o.hair, S = o.skin, D = o.shade;
  const back = {
    long: `<path d="M22 52 C20 26 36 17 50 17 C66 17 80 26 78 52 L80 84 C70 90 30 90 20 84Z" fill="${H}"/>`,
    wavy: `<path d="M21 52 C19 25 36 16 50 16 C66 16 81 25 79 52 C83 62 77 68 81 78 C74 88 62 86 50 88 C38 86 26 88 19 78 C23 68 17 62 21 52Z" fill="${H}"/>`,
    afro: `<circle cx="50" cy="40" r="30" fill="${H}"/><circle cx="26" cy="50" r="12" fill="${H}"/><circle cx="74" cy="50" r="12" fill="${H}"/>`,
    braids2: `<path d="M24 50 C22 70 26 84 22 92 L30 92 C32 80 30 66 30 52Z M76 50 C78 70 74 84 78 92 L70 92 C68 80 70 66 70 52Z" fill="${H}"/>`,
    braid: `<path d="M68 44 C80 56 74 70 78 84 C80 90 72 94 70 88 C66 74 72 62 64 50Z" fill="${H}"/>`,
    hijab: `<path d="M50 15 C73 15 84 34 84 57 C84 76 74 92 50 96 C26 92 16 76 16 57 C16 34 27 15 50 15Z" fill="${H}"/>`,
  }[o.back] || "";
  const front = {
    short: `<path d="M26 50 C23 27 39 20 52 21 C67 22 79 31 74 50 C71 39 62 33 51 33 C40 33 30 39 26 50Z" fill="${H}"/>`,
    side: `<path d="M26 50 C23 27 39 20 52 21 C67 22 79 31 74 50 C72 40 66 34 56 32 C48 36 36 38 26 50Z" fill="${H}"/><path d="M56 32 C62 26 70 28 74 36" fill="none" stroke="${o.hairHi || H}" stroke-width="2" stroke-linecap="round" opacity=".5"/>`,
    buzz: `<path d="M27 46 C28 28 41 23 50 23 C60 23 72 28 73 46 C66 37 58 34 50 34 C42 34 34 37 27 46Z" fill="${H}"/>`,
    fringe: `<path d="M25 50 C24 28 38 21 52 21 C66 21 78 30 75 50 C71 40 66 35 60 33 C54 38 40 40 25 50Z" fill="${H}"/>`,
    parted: `<path d="M26 54 C22 28 38 20 50 20 C62 20 78 28 74 54 C72 40 62 30 50 28 C38 30 28 40 26 54Z" fill="${H}"/>`,
    afro: `<path d="M27 48 C24 34 34 24 50 24 C66 24 76 34 73 48 C68 40 60 37 50 37 C40 37 32 40 27 48Z" fill="${H}"/>`,
    puff: `<circle cx="50" cy="19" r="12" fill="${H}"/><path d="M27 47 C26 30 38 25 50 25 C62 25 74 30 73 47 C67 38 59 35 50 35 C41 35 33 38 27 47Z" fill="${H}"/>`,
    bun: `<circle cx="50" cy="18" r="8" fill="${H}"/><path d="M27 47 C26 30 38 24 50 24 C62 24 74 30 73 47 C67 38 59 35 50 35 C41 35 33 38 27 47Z" fill="${H}"/>`,
    hijab: `<path d="M27 46 C28 30 38 24 50 24 C62 24 72 30 73 46 C67 37 59 33 50 33 C41 33 33 37 27 46Z" fill="${H}"/><path d="M27 46 C33 37 41 33 50 33 C59 33 67 37 73 46" fill="none" stroke="${o.trim || "#fff"}" stroke-width="1.6" opacity=".55"/>`,
    kumma: `<path d="M26 40 C27 25 39 20 50 20 C61 20 73 25 74 40Z" fill="${H}"/><path d="M27 37 L73 37" stroke="${o.trim}" stroke-width="3"/><g fill="${o.trim}"><circle cx="38" cy="29" r="1.6"/><circle cx="46" cy="25" r="1.6"/><circle cx="54" cy="25" r="1.6"/><circle cx="62" cy="29" r="1.6"/><circle cx="50" cy="31" r="1.6"/><circle cx="42" cy="32" r="1.4"/><circle cx="58" cy="32" r="1.4"/></g>`,
  }[o.front] || "";
  const beard = o.beard ? `<path d="M27 56 C28 76 39 86 50 86 C61 86 72 76 73 56 C70 66 64 71 50 73 C36 71 30 66 27 56Z" fill="${o.beardColor || H}"/>` : "";
  const stache = o.stache || o.beard ? `<path d="M41 67 C45 63 55 63 59 67 C55 66 45 66 41 67Z" fill="${o.beardColor || H}" stroke="${o.beardColor || H}" stroke-width="2.4" stroke-linejoin="round"/>` : "";
  const glasses = o.glasses ? `<g fill="none" stroke="${o.glasses}" stroke-width="2"><circle cx="40.5" cy="54" r="6.5"/><circle cx="59.5" cy="54" r="6.5"/><path d="M47 53.5 Q50 51.5 53 53.5 M34 53 L27 51 M66 53 L73 51"/></g>` : "";
  const ear = o.back === "hijab" ? "" : `<circle cx="27" cy="56" r="5" fill="${S}"/><circle cx="73" cy="56" r="5" fill="${S}"/>`;
  const rings = o.earrings ? `<circle cx="27" cy="63" r="2.6" fill="none" stroke="${o.earrings}" stroke-width="1.6"/><circle cx="73" cy="63" r="2.6" fill="none" stroke="${o.earrings}" stroke-width="1.6"/>` : "";
  const band = o.band ? `<path d="M27 40 C33 30 42 27 50 27 C58 27 67 30 73 40" fill="none" stroke="${o.band}" stroke-width="4" stroke-linecap="round"/>` : "";
  const bow = o.bow ? `<path d="M50 84 L41 79 L41 89Z M50 84 L59 79 L59 89Z" fill="${o.bow}"/><circle cx="50" cy="84" r="2.2" fill="${o.bow}"/>` : "";
  const collar = o.collar ? `<path d="M36 82 L50 92 L64 82" fill="none" stroke="${o.collar}" stroke-width="3"/>` : "";
  const mouth = o.beard ? `<path d="M44 70 Q50 75 56 70 Q50 72 44 70Z" fill="#d98b7a" stroke="#d98b7a" stroke-width="1.6" stroke-linejoin="round"/>` : `<path d="M43 68 Q50 74 57 68" fill="none" stroke="#7a2e2e" stroke-width="2.2" stroke-linecap="round"/>`;
  return `<rect width="100" height="100" fill="${o.bg}"/>${back}
<path d="M12 100 C15 85 30 79 50 79 C70 79 85 85 88 100Z" fill="${o.shirt}"/>${collar}
<path d="M43 70 L43 82 C46 85 54 85 57 82 L57 70Z" fill="${D}"/>${ear}
<ellipse cx="50" cy="54" rx="23" ry="27" fill="${S}"/>${front}${band}
<path d="M36 47 Q41 44.5 45 46.5 M55 46.5 Q59 44.5 64 47" fill="none" stroke="${o.brow || H}" stroke-width="2.2" stroke-linecap="round"/>
<circle cx="41" cy="54" r="3.1" fill="#24170f"/><circle cx="59" cy="54" r="3.1" fill="#24170f"/><circle cx="42" cy="53" r="1" fill="#fff"/><circle cx="60" cy="53" r="1" fill="#fff"/>
<path d="M50 56 Q47.5 62 51 63" fill="none" stroke="${D}" stroke-width="1.8" stroke-linecap="round"/>
<circle cx="35" cy="63" r="4" fill="#f08a8a" opacity=".22"/><circle cx="65" cy="63" r="4" fill="#f08a8a" opacity=".22"/>${beard}${stache}${mouth}${glasses}${rings}${bow}`;
}
const PEOPLE = {
  fox:     { bg: "#f6dcc4", skin: "#7a4a2c", shade: "#5e3720", hair: "#1c120d", back: "afro", front: "puff", earrings: "#e8c050", shirt: "#e8732f" },
  owl:     { bg: "#d8e3ef", skin: "#f1cfa8", shade: "#d9ad85", hair: "#18181c", front: "side", glasses: "#2b2b33", shirt: "#4f6d8f" },
  bear:    { bg: "#efe0c8", skin: "#c68b5e", shade: "#a8704a", hair: "#2a1a12", front: "short", beard: true, shirt: "#a8693a" },
  cat:     { bg: "#e7ddf2", skin: "#e8bf9a", shade: "#cc9f7a", hair: "#2a1a16", back: "wavy", front: "fringe", earrings: "#d9ab4f", shirt: "#7d68a8" },
  frog:    { bg: "#d9eedf", skin: "#a8724c", shade: "#8a5a38", hair: "#141012", back: "braid", front: "parted", earrings: "#e8c050", shirt: "#3f9a6a" },
  panda:   { bg: "#f2e6dc", skin: "#f3d6b4", shade: "#dbb894", hair: "#15151a", front: "buzz", shirt: "#3a3a44", collar: "#e9e6dc" },
  penguin: { bg: "#d9e6f4", skin: "#f6d7c3", shade: "#e0b8a0", hair: "#6a4a32", front: "side", stache: true, shirt: "#23262e", bow: "#c8283c" },
  robot:   { bg: "#dfe6ea", skin: "#f4d9c6", shade: "#dcbca6", hair: "#d8b46a", brow: "#b8924a", front: "buzz", shirt: "#5b6770" },
  raccoon: { bg: "#f2e2d2", skin: "#cf9a70", shade: "#b07c52", hair: "#4a2c1a", back: "long", front: "parted", band: "#e05c7c", shirt: "#c95a7e" },
  dragon:  { bg: "#f6e6cf", skin: "#f7dccb", shade: "#e2bca6", hair: "#e8c070", brow: "#c8a050", back: "braids2", front: "parted", shirt: "#c8402c" },
  bunny:   { bg: "#f6e1ea", skin: "#5c3a26", shade: "#45291a", hair: "#120c0a", front: "afro", earrings: "#f2a7bd", shirt: "#f08aa8" },
  monkey:  { bg: "#e9e0d0", skin: "#9c6844", shade: "#7e5032", hair: "#16100c", front: "bun", beard: true, shirt: "#2f6f78" },
  octopus: { bg: "#e6dcf3", skin: "#d9a982", shade: "#bd8c66", hair: "#5a3a8c", back: "hijab", front: "hijab", trim: "#d9c3f2", shirt: "#5a3a8c" },
  unicorn: { bg: "#f1e3f4", skin: "#b9805a", shade: "#9a6440", hair: "#121014", back: "long", front: "parted", earrings: "#3fb8b0", shirt: "#3fb8b0" },
  shark:   { bg: "#dbe9f2", skin: "#b07650", shade: "#925c3a", hair: "#f4f1ea", trim: "#2f6f9c", front: "kumma", beard: true, beardColor: "#1a120e", brow: "#1a120e", shirt: "#f4f1ea", collar: "#d9c08a" },
  lion:    { bg: "#f5e4c3", skin: "#4e301e", shade: "#3a2214", hair: "#100a08", front: "buzz", beard: true, shirt: "#e8a93a", collar: "#2f8a4a" },
};
const CHARS = {
  fox:     { name: "Amara",   ring: "#e8732f", title: "Picks her moments",        style: { loose: .35, aggro: .65, bluff: .35 } },
  owl:     { name: "Hiroshi", ring: "#4f6d8f", title: "Does the maths",           style: { loose: .30, aggro: .55, bluff: .25 } },
  bear:    { name: "Mateo",   ring: "#a8693a", title: "Bets big, bets often",     style: { loose: .75, aggro: .85, bluff: .55 } },
  cat:     { name: "Leila",   ring: "#7d68a8", title: "Impossible to read",       style: { loose: .55, aggro: .60, bluff: .60 } },
  frog:    { name: "Priya",   ring: "#3f9a6a", title: "Loves to see a flop",      style: { loose: .85, aggro: .35, bluff: .25 } },
  panda:   { name: "Wei",     ring: "#9aa0ab", title: "Waits, and waits",         style: { loose: .15, aggro: .45, bluff: .10 } },
  penguin: { name: "Olivier", ring: "#c8283c", title: "Polite until the river",   style: { loose: .35, aggro: .50, bluff: .30 } },
  robot:   { name: "Dmitri",  ring: "#8fa3b0", title: "No tells at all",          style: { loose: .30, aggro: .70, bluff: .30 } },
  raccoon: { name: "Sofia",   ring: "#c95a7e", title: "Steals the small pots",    style: { loose: .60, aggro: .80, bluff: .70 } },
  dragon:  { name: "Ingrid",  ring: "#c8402c", title: "Guards her chips",         style: { loose: .20, aggro: .60, bluff: .15 } },
  bunny:   { name: "Nia",     ring: "#f08aa8", title: "Chases every draw",        style: { loose: .80, aggro: .45, bluff: .30 } },
  monkey:  { name: "Tane",    ring: "#2f6f78", title: "Up to something",          style: { loose: .60, aggro: .65, bluff: .65 } },
  octopus: { name: "Fatima",  ring: "#8a5cc8", title: "Never shows her hand",     style: { loose: .40, aggro: .60, bluff: .45 } },
  unicorn: { name: "Aiyana",  ring: "#3fb8b0", title: "Believes in the river",    style: { loose: .75, aggro: .40, bluff: .30 } },
  shark:   { name: "Salim",   ring: "#2f6f9c", title: "Smells weakness",          style: { loose: .40, aggro: .85, bluff: .50 } },
  lion:    { name: "Kwame",   ring: "#e8a93a", title: "Plays like he owns it",    style: { loose: .50, aggro: .80, bluff: .45 } },
};
if (typeof module !== "undefined") module.exports = { CHARS, PEOPLE, face };
