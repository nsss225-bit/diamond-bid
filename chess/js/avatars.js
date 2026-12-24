// Draws a bot's portrait from its look: {skin, hair, style, cloth, beard, glasses, bg}.
const shade = (hex, k) => "#" + [1, 3, 5].map(i => Math.max(0, Math.min(255, Math.round(parseInt(hex.slice(i, i + 2), 16) * k))).toString(16).padStart(2, "0")).join("");

const BACK = {
  curly: h => `<g fill="${h}"><circle cx="58" cy="88" r="24"/><circle cx="142" cy="88" r="24"/><circle cx="66" cy="60" r="24"/><circle cx="134" cy="60" r="24"/><circle cx="100" cy="46" r="28"/><circle cx="56" cy="116" r="20"/><circle cx="144" cy="116" r="20"/></g>`,
  long: h => `<path d="M52 92C50 40 150 40 148 92L156 164H44Z" fill="${h}"/>`,
  bun: h => `<circle cx="100" cy="30" r="19" fill="${shade(h, .88)}"/>`,
  hijab: (h, c) => `<path d="M46 100C40 34 160 34 154 100C156 132 164 150 160 172H40C36 150 44 132 46 100Z" fill="${c}"/>`,
  shemagh: () => `<path d="M46 74L34 158H166L154 74Z" fill="#e9dfd6"/><path d="M46 74L34 158H60L58 84Z" fill="#d9c9be"/>`,
  ghutra: () => `<path d="M46 74L34 158H166L154 74Z" fill="#fbfaf6"/><path d="M46 74L34 158H60L58 84Z" fill="#dde3e6"/>`,
};
const wrap = (fill, dots) => `<path d="M48 82C46 34 154 34 152 82C136 62 64 62 48 82Z" fill="${fill}"/>${dots ? `<g fill="#c8443c"><circle cx="70" cy="58" r="3"/><circle cx="86" cy="52" r="3"/><circle cx="102" cy="50" r="3"/><circle cx="118" cy="52" r="3"/><circle cx="133" cy="59" r="3"/><circle cx="78" cy="65" r="3"/><circle cx="94" cy="61" r="3"/><circle cx="110" cy="61" r="3"/><circle cx="126" cy="66" r="3"/><circle cx="43" cy="104" r="3"/><circle cx="41" cy="122" r="3"/><circle cx="39" cy="140" r="3"/><circle cx="157" cy="104" r="3"/><circle cx="159" cy="122" r="3"/><circle cx="161" cy="140" r="3"/></g>` : ""}<path d="M54 60C74 40 126 40 146 60" fill="none" stroke="#1d1a1c" stroke-width="7"/><path d="M53 69C74 49 126 49 147 69" fill="none" stroke="#1d1a1c" stroke-width="5"/>`;
const FRONT = {
  kid: h => `<path d="M58 88C48 36 100 34 108 40C142 36 150 62 142 88C136 72 124 66 116 70C104 78 76 66 58 88Z" fill="${h}"/><path d="M98 42C94 28 104 22 112 24C106 28 108 34 110 42Z" fill="${h}"/>`,
  short: h => `<path d="M58 84C50 38 88 34 104 38C138 34 150 60 142 84C138 70 130 62 118 62C98 66 74 58 66 66C60 72 60 78 58 84Z" fill="${h}"/>`,
  curly: h => `<path d="M60 78C62 48 138 48 140 78C124 60 112 72 100 62C88 72 74 62 60 78Z" fill="${h}"/>`,
  long: h => `<path d="M57 94C52 42 148 42 143 94C138 72 118 58 98 56C86 74 66 74 57 94Z" fill="${h}"/>`,
  bun: h => `<path d="M58 86C54 42 146 42 142 86C132 64 116 58 100 58C84 58 68 64 58 86Z" fill="${h}"/>`,
  bald: h => `<path d="M58 98C50 84 54 72 60 70L62 98ZM142 98C150 84 146 72 140 70L138 98Z" fill="${h}"/>`,
  cap: (h, c) => `<path d="M59 90L58 76H66V92ZM141 90L142 76H134V92Z" fill="${h}"/><path d="M55 74C52 34 148 34 145 74Z" fill="${c}"/><path d="M52 72C78 62 136 62 168 76C170 84 160 82 150 80C120 74 80 74 54 80Z" fill="${shade(c, .72)}"/><circle cx="100" cy="43" r="4" fill="${shade(c, .72)}"/>`,
  hijab: (h, c) => `<path d="M57 104C50 48 150 48 143 104C140 74 122 64 100 64C78 64 60 74 57 104Z" fill="${c}"/><path d="M57 102C60 138 84 148 100 148C116 148 140 138 143 102C152 134 146 160 128 170C104 176 74 172 60 158C52 146 52 122 57 102Z" fill="${shade(c, .9)}"/><path d="M62 152C86 168 118 164 140 146" stroke="${shade(c, .76)}" stroke-width="3" fill="none" stroke-linecap="round"/>`,
  shemagh: () => wrap("#f1e8df", 1),
  ghutra: () => wrap("#ffffff"),
};
export function avatar(look) {
  const { skin, hair = "#222", style, cloth, beard, glasses } = look;
  const dark = shade(skin, .84), body = `<path d="M22 204C24 160 62 150 100 150C138 150 176 160 178 204Z" fill="${cloth}"/><path d="M100 150C138 150 176 160 178 204H128C134 184 124 162 100 150Z" fill="${shade(cloth, .85)}"/>`;
  if (style === "robot") return `<svg viewBox="0 0 200 200" aria-hidden="true">${body}<path d="M82 132H118V160H82Z" fill="#3a4c55"/><path d="M100 22V42" stroke="#cfdbe0" stroke-width="5"/><circle cx="100" cy="19" r="8" fill="#ff7a59"/><rect x="48" y="40" width="104" height="98" rx="30" fill="${skin}"/><path d="M100 40H122A30 30 0 0 1 152 70V108A30 30 0 0 1 122 138H112C128 110 126 66 100 40Z" fill="${dark}"/><rect x="58" y="62" width="84" height="36" rx="18" fill="#142a31"/><circle cx="80" cy="80" r="9" fill="#7df0e0"/><circle cx="120" cy="80" r="9" fill="#7df0e0"/><path d="M66 56L92 64M134 56L108 64" stroke="#142a31" stroke-width="6" stroke-linecap="round"/><path d="M92 102L100 120L108 102Z" fill="#f2b544"/><circle cx="100" cy="180" r="9" fill="#7df0e0"/></svg>`;
  const collar = ["shemagh", "ghutra"].includes(style) ? `<path d="M84 152L100 172L116 152V204H84Z" fill="${shade(cloth, .93)}"/><path d="M100 172V204" stroke="${shade(cloth, .8)}" stroke-width="2"/>` : style === "hijab" ? "" : `<path d="M82 151C86 170 114 170 118 151Z" fill="${dark}"/>`;
  const kid = style === "kid", ey = 98;
  return `<svg viewBox="0 0 200 200" aria-hidden="true">${(BACK[style] || (() => ""))(hair, cloth)}${body}<path d="M84 128H116V154C112 164 88 164 84 154Z" fill="${dark}"/>${collar}
<circle cx="57" cy="100" r="9" fill="${dark}"/><circle cx="143" cy="100" r="9" fill="${dark}"/>
<path d="M58 88C58 50 142 50 142 88C143 122 124 144 100 144C76 144 57 122 58 88Z" fill="${skin}"/>
<path d="M142 88C143 122 124 144 100 144C122 132 132 104 124 66C136 70 142 78 142 88Z" fill="${dark}" opacity=".55"/>
${beard ? `<path d="M58 96C64 116 78 112 86 114C94 110 106 110 114 114C122 112 136 116 142 96C146 132 122 152 100 152C78 152 54 132 58 96Z" fill="${beard}"/><path d="M88 124C94 129 106 129 112 124" stroke="${shade(skin, .6)}" stroke-width="4" fill="none" stroke-linecap="round"/>` : `<path d="M${kid ? "82 116C90 132 110 132 118 116Z" : "86 121C93 130 107 130 114 121"}" ${kid ? 'fill="#fff" stroke="#8a3b32" stroke-width="3" stroke-linejoin="round"' : 'fill="none" stroke="#8a3b32" stroke-width="4" stroke-linecap="round"'}/>`}
<path d="M100 98C98 106 95 110 101 111" fill="none" stroke="${shade(skin, .66)}" stroke-width="3" stroke-linecap="round"/>
<g fill="#fff"><ellipse cx="81" cy="${ey}" rx="8.5" ry="7.5"/><ellipse cx="119" cy="${ey}" rx="8.5" ry="7.5"/></g><g fill="#241a18"><circle cx="82" cy="${ey}" r="5"/><circle cx="118" cy="${ey}" r="5"/></g><g fill="#fff"><circle cx="84" cy="96" r="1.6"/><circle cx="120" cy="96" r="1.6"/></g>
<path d="M71 86C76 81 86 81 91 85M109 85C114 81 124 81 129 86" fill="none" stroke="${["hijab", "bun", "bald", "ghutra"].includes(style) && !beard ? "#3a2a26" : shade(beard || hair, .8)}" stroke-width="4.5" stroke-linecap="round"/>
${(FRONT[style] || (() => ""))(hair, cloth)}
${glasses ? `<g fill="none" stroke="#22252b" stroke-width="3.5"><rect x="67" y="87" width="28" height="23" rx="10"/><rect x="105" y="87" width="28" height="23" rx="10"/><path d="M95 97H105"/></g>` : ""}</svg>`;
}
export const YOU = { skin: "#d8a67c", hair: "#2a1f1c", style: "short", cloth: "#ff7a59", bg: "#ffd2c2" };
