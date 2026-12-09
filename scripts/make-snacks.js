// Generates Snackify's snack doodles:
//   src/assets/snacks/<name>.svg  - full-colour, for the confetti and the home page
//   src/assets/snack-pattern.svg  - faint outline-only tile for the page background
const fs = require('fs');
// Run from the project folder: node scripts/make-snacks.js
const out = process.argv[2] || "src/assets";

const INK = '#2b2118';
const circle = (cx, cy, r) => `M${cx - r} ${cy} a${r} ${r} 0 1 0 ${2 * r} 0 a${r} ${r} 0 1 0 ${-2 * r} 0 Z`;

// Each shape: d (path), fill, optional own stroke colour (for lines), evenodd for rings
const SNACKS = {
  hotdog: [
    { d: 'M10 31 C10 22 17 19 24 19 H40 C47 19 54 22 54 31 Z', fill: '#e8a54b' },
    { d: 'M10.5 28 H53.5 A5.5 5.5 0 0 1 53.5 39 H10.5 A5.5 5.5 0 0 1 10.5 28 Z', fill: '#c94a3a' },
    { d: 'M10 36 C10 45 17 47 24 47 H40 C47 47 54 45 54 36 Z', fill: '#e8a54b' },
    { d: 'M13 33 l4 -2.5 l4 2.5 l4 -2.5 l4 2.5 l4 -2.5 l4 2.5 l4 -2.5 l4 2.5 l4 -2.5 l4 2.5', line: '#ffd23f' }
  ],
  donut: [
    { d: circle(32, 32, 21) + circle(32, 32, 7), fill: '#e8a54b', evenodd: true },
    { d: circle(32, 32, 17) + circle(32, 32, 8.5), fill: '#ff7aa8', evenodd: true },
    { d: 'M24 19.5 l3 2', line: '#ffffff' }, { d: 'M40 18.5 l-2 3', line: '#ffd23f' },
    { d: 'M45.5 30 l1 3.5', line: '#5bc0eb' }, { d: 'M20 37 l-3 1', line: '#ffd23f' },
    { d: 'M37 44.5 l3 -1', line: '#ffffff' }, { d: 'M26.5 45 l-1 -3', line: '#5bc0eb' },
    { d: 'M18.5 27 l3 -2', line: '#5bc0eb' }, { d: 'M43 41 l-2.5 2', line: '#ffd23f' }
  ],
  pretzel: [
    { d: 'M22 47 C8 41 8 20 20 16 C30 13 36 24 32 33 C28 24 34 13 44 16 C56 20 56 41 42 47 M23 47 L38 29 M41 47 L26 29', pretzel: true }
  ],
  chips: [
    { d: 'M17 12 H47 L44 19 C47 30 47 42 44 50 L47 54 H17 L20 50 C17 42 17 30 20 19 Z', fill: '#e63946' },
    { d: 'M19 16 H45', line: INK }, { d: 'M19 50.5 H45', line: INK },
    { d: circle(32, 34, 8.5), fill: '#ffd23f' },
    { d: 'M27.5 38 L32 29.5 L36.5 38 Z', fill: '#f4a261' }
  ],
  soda: [
    { d: 'M24 11 H40 A5 5 0 0 1 45 16 V48 A5 5 0 0 1 40 53 H24 A5 5 0 0 1 19 48 V16 A5 5 0 0 1 24 11 Z', fill: '#3a86ff' },
    { d: 'M19 31 C26 26 38 36 45 31 V38 C38 43 26 33 19 38 Z', fill: '#ffffff' },
    { d: 'M19 17 H45', line: INK }, { d: 'M19 47 H45', line: INK },
    { d: 'M29 7.5 H35', line: INK }
  ],
  popcorn: [
    { d: circle(21, 25, 6), fill: '#fff6d5' }, { d: circle(44, 26, 5.5), fill: '#fff6d5' },
    { d: circle(29, 20, 6.5), fill: '#fff6d5' }, { d: circle(37, 20, 6), fill: '#fff6d5' },
    { d: circle(32, 26, 6), fill: '#fff6d5' },
    { d: 'M16 29 H48 L44 55 H20 Z', fill: '#ffffff' },
    { d: 'M23 29 H29 L28.6 55 H24.2 Z', fill: '#e63946' },
    { d: 'M35 29 H41 L39.8 55 H35.4 Z', fill: '#e63946' }
  ],
  cookie: [
    { d: circle(32, 32, 20), fill: '#d9a066' },
    { d: circle(25, 25, 3), fill: '#5a3825' }, { d: circle(38.5, 23.5, 2.6), fill: '#5a3825' },
    { d: circle(42, 35, 3), fill: '#5a3825' }, { d: circle(30, 39, 3.2), fill: '#5a3825' },
    { d: circle(21.5, 35.5, 2.4), fill: '#5a3825' }, { d: circle(34, 30.5, 2), fill: '#5a3825' }
  ],
  pizza: [
    { d: 'M12 18 Q32 9 52 18 L32 56 Z', fill: '#ffd23f' },
    { d: 'M12 18 Q32 9 52 18 L49.5 23.5 Q32 15.5 14.5 23.5 Z', fill: '#d98c3f' },
    { d: circle(27, 29, 3.6), fill: '#c94a3a' }, { d: circle(37, 31, 3.4), fill: '#c94a3a' },
    { d: circle(31, 41, 3), fill: '#c94a3a' }
  ]
};

// Full-colour: flat fills with a dark outline, like a sticker
function colourSvg(shapes) {
  const body = shapes.map(s => {
    if (s.pretzel) {
      return `<path d="${s.d}" fill="none" stroke="${INK}" stroke-width="9"/>` +
             `<path d="${s.d}" fill="none" stroke="#b8732e" stroke-width="5.5"/>` +
             `<path d="M17 24 h.1 M27 19 h.1 M44 22 h.1 M48 33 h.1 M15 36 h.1 M35 41 h.1" stroke="#ffffff" stroke-width="2.2"/>`;
    }
    if (s.line) {
      return `<path d="${s.d}" fill="none" stroke="${s.line}" stroke-width="2.5"/>`;
    }
    return `<path d="${s.d}" fill="${s.fill}"${s.evenodd ? ' fill-rule="evenodd"' : ''} stroke="${INK}" stroke-width="2.5"/>`;
  }).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64" stroke-linecap="round" stroke-linejoin="round">${body}</svg>\n`;
}

// Outline only, for the background pattern
function outlineGroup(shapes, colour, opacity, x, y, scale, rotate) {
  const body = shapes.map(s => `<path d="${s.d}"/>`).join('');
  return `<g transform="translate(${x} ${y}) rotate(${rotate}) scale(${scale}) translate(-32 -32)" fill="none" stroke="${colour}" stroke-opacity="${opacity}" stroke-width="2.6">${body}</g>`;
}

fs.mkdirSync(`${out}/snacks`, { recursive: true });
for (const [name, shapes] of Object.entries(SNACKS)) {
  fs.writeFileSync(`${out}/snacks/${name}.svg`, colourSvg(shapes));
}

// 360px tile, doodles scattered and tilted; mostly white, a few butter yellow
const TILE = 360;
const placements = [
  ['hotdog', 60, 55, -12, 'w'], ['donut', 190, 40, 10, 'b'], ['soda', 305, 80, 14, 'w'],
  ['popcorn', 110, 160, 6, 'w'], ['pretzel', 250, 175, -10, 'b'], ['cookie', 30, 255, 0, 'w'],
  ['pizza', 160, 290, -18, 'w'], ['chips', 300, 300, 8, 'w']
];
const groups = placements.map(([name, x, y, r, c]) =>
  outlineGroup(SNACKS[name], c === 'b' ? '#f2d675' : '#ffffff', c === 'b' ? 0.07 : 0.045, x, y, 0.75, r)).join('');
fs.writeFileSync(`${out}/snack-pattern.svg`,
  `<svg xmlns="http://www.w3.org/2000/svg" width="${TILE}" height="${TILE}" viewBox="0 0 ${TILE} ${TILE}" stroke-linecap="round" stroke-linejoin="round">${groups}</svg>\n`);

console.log('wrote', Object.keys(SNACKS).join(', '), '+ snack-pattern.svg');
