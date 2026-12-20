// Builds the animated ASCII space SVGs for the GitHub profile README.
// The scene is a port of the ascii-space mod's shader (same hash, noise, planet,
// ring, moon, comet, stars and nebula), drawn as rows of monospace text.
// Run: node assets/build.mjs  → rewrites banner.svg and footer.svg next to this file
import { writeFileSync, readFileSync } from 'node:fs';

// ---------- hash + noise (same as the shader) ----------
const u32 = (x) => x >>> 0;
function mixr(x, y) {
  let h = u32(Math.imul(u32(x), 0x1f35a7bd) + Math.imul(u32(y), 0x5c9e2d43) + 7919);
  h = u32(h ^ (h >>> 15)); h = u32(Math.imul(h, 0x2c1b3c6d));
  h = u32(h ^ (h >>> 12)); h = u32(Math.imul(h, 0x297a2d39));
  h = u32(h ^ (h >>> 15)); return h;
}
const lo = (h) => (h & 0xffff) / 65536, hi = (h) => (h >>> 16) / 65536;
const mix = (a, b, t) => a + (b - a) * t;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const smooth = (e0, e1, x) => { const t = clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); };
function noise(px, py) {
  const ix = Math.floor(px), iy = Math.floor(py); let fx = px - ix, fy = py - iy;
  fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
  return mix(mix(lo(mixr(ix, iy)), lo(mixr(ix + 1, iy)), fx), mix(lo(mixr(ix, iy + 1)), lo(mixr(ix + 1, iy + 1)), fx), fy);
}
function fbm(px, py) {
  let s = 0, a = 0.5;
  for (let k = 0; k < 4; k++) { s += a * noise(px, py); [px, py] = [px * 1.6 - py * 1.2 + 3.7, px * 1.2 + py * 1.6 + 3.7]; a *= 0.5; }
  return s;
}
function ringD(rr) {
  const a = smooth(1.34, 1.42, rr) * smooth(2.25, 2.15, rr);
  return a * (0.45 + 0.55 * noise(rr * 11, 3)) * (1 - 0.95 * smooth(0.07, 0.04, Math.abs(rr - 1.84)));
}
const RAMP = ' .:-=+*o%#@|';
const ramp = (l, ink) => [Math.floor(clamp(l, 0, 1) * 10 + 0.5), ink];
const L = [-0.73, 0.30, 0.61];
const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

// ---------- the scene ----------
// Coordinates are y-up, like the shader. `S` describes one picture.
function makeField(S) {
  const { W, H, CW, CH } = S;
  return function field(cx, cy, opt = {}) {
    const time = opt.time ?? 0;
    const rawx = (cx + 0.5) * CW, rawy = (cy + 0.5) * CH;
    let px = rawx, py = rawy;
    const dith = lo(mixr(cx, cy)) - 0.5;
    const centerx = W / 2;
    const calm = 1 - 0.5 * smooth(520, 300, Math.abs(rawx - centerx)) * (S.calmCenter ?? 1);
    // black hole: lensing pull + spinning disk
    if (S.hole) {
      const [Ax, Ay] = S.hole, dx = px - Ax, dy = py - Ay, r = Math.hypot(dx, dy);
      const pull = (5200 / (r * r + 500)) * smooth(300, 70, r);
      px -= dx * pull; py -= dy * pull;
      const hr = 24;
      if (r < hr) return [0, 0, 'hole'];
      const spin = 0.5 + 0.5 * Math.sin(Math.atan2(dy, dx) - (opt.phase ?? 0));
      const disk = Math.exp(-(r - hr) / 10) * (0.35 + 0.65 * spin);
      if (opt.diskOnly !== false && disk > 0.16) return [...ramp(0.25 + disk * 0.75 + dith * 0.1, 0.45 + 0.55 * disk), 'disk'];
    }
    // ringed planet
    if (S.planet) {
      const [Cx, Cy, PR] = S.planet;
      const bx = (px - Cx) / PR, by = (py - Cy) / PR, bl = Math.hypot(bx, by);
      const ax = [0.36, 0.933];
      const rcx = bx * ax[1] - by * ax[0], rcy = bx * ax[0] + by * ax[1];
      const sq = S.ringSq ?? 0.27, rr = Math.hypot(rcx, rcy / sq);
      const k = Math.sqrt(1 - sq * sq);
      const N = [ax[0] * k, ax[1] * k, sq], e1 = [ax[1], -ax[0], 0], e2 = cross(N, e1);
      const P3 = [e1[0] * rcx + e2[0] * rcy / sq, e1[1] * rcx + e2[1] * rcy / sq, e1[2] * rcx + e2[2] * rcy / sq];
      const al = dot3(P3, L);
      const shad = al < 0 ? smooth(0.95, 1.05, Math.hypot(P3[0] - L[0] * al, P3[1] - L[1] * al, P3[2] - L[2] * al)) : 1;
      const ring = ringD(rr), front = rcy < 0;
      if (ring > 0.10 && (front || bl > 1.07)) {
        const l = ring * (0.10 + 0.90 * shad);
        return [clamp(Math.floor(l * 4.6 + dith * 0.5) + 1, 1, 4), 0.12 + 0.50 * l, 'planet'];
      }
      if (front && bl < 1 && rr > 1.24 && rr < 1.40) return [0, 0, "planet"];
      if (bl < 1) {
        const n = [bx, by, Math.sqrt(1 - bl * bl)];
        const lat = dot3(n, N), lon = Math.atan2(dot3(n, e1), dot3(n, e2));
        const wob = noise(lon * 2.2, lat * 6) - 0.5;
        const bd = noise(lat * 6.5 + wob * 0.9, 5);
        const df = dot3(n, L), tt = -dot3(n, N) / dot3(L, N);
        const rs = tt > 0 ? ringD(Math.hypot(n[0] + L[0] * tt, n[1] + L[1] * tt, n[2] + L[2] * tt)) : 0;
        let l = smooth(-0.15, 0.95, df) * (0.52 + 0.70 * bd) * (1 - 0.45 * rs);
        l = Math.max(l, 0.13 * (bl >= 0.9 ? 1 : 0), 0.10 * (0.6 + 0.8 * bd));
        if (l < 0.04) return [0, 0, 'planet'];
        return [...ramp(0.12 + l * 0.9 + dith * 0.06, 0.16 + 0.84 * l), 'planet'];
      }
      if (bl < 1.07) return [0, 0, 'planet'];
    }
    // moon
    if (S.moon) {
      const [mx0, my0, MR] = S.moon;
      const mx = (px - mx0) / MR, my = (py - my0) / MR, ml = Math.hypot(mx, my);
      if (ml < 1) {
        const n = [mx, my, Math.sqrt(1 - ml * ml)];
        const l = smooth(-0.1, 0.9, dot3(n, L)) * (0.7 + 0.4 * noise(mx * 2.5 + 7, my * 2.5 + 7));
        return l < 0.04 ? [0, 0, 'moon'] : [...ramp(l, 0.2 + 0.65 * l), 'moon'];
      }
    }
    // sprite stars (twinkle separately)
    {
      const qx = Math.floor(px / CW), qy = Math.floor(py / CH), Bx = 17, By = 11;
      const kx = Math.floor(qx / Bx), ky = Math.floor(qy / By);
      const h = mixr(kx + 311 + (S.seed ?? 0), ky - 97), g = mixr(h >>> 9, 5);
      if (lo(g) < 0.62) {
        const atx = Math.floor(2 + (Bx - 4) * lo(h)), aty = Math.floor(2 + (By - 4) * hi(h));
        const ex = qx - kx * Bx - atx, ey = qy - ky * By - aty, m = Math.abs(ex) + Math.abs(ey);
        const big = lo(g) < 0.26;
        const id = `s${kx}_${ky}`;
        if (m < 0.5) return [big ? 6 : 5, 0.75 * calm, 'star', id, g];
        if (big && m < 1.5) return [Math.abs(ex) > 0.5 ? 3 : 11, 0.45 * calm, 'star', id, g];
      }
    }
    // dust of small stars
    {
      const qx = Math.floor(px / CW), qy = Math.floor(py / CH);
      const h = mixr(qx - 83 + (S.seed ?? 0), qy + 41), x = lo(h);
      if (x < 0.030) return [x < 0.004 ? 5 : x < 0.012 ? 2 : 1, (0.28 + 0.5 * hi(h)) * calm, 'dust'];
    }
    // nebula
    {
      const qx = (px + (S.nebShift ?? 0)) / 330, qy = py / 330;
      const w = fbm(qx + 3.1, qy + 3.1);
      const n = fbm(qx * 1.15 + w * 1.7, qy * 1.15 + w * 1.7);
      const ux = (rawx - centerx) / H, uy = (rawy - H / 2) / H;
      const bn = ux * S.band[0] + uy * S.band[1] + S.band[2];
      const env = Math.exp(-bn * bn / 0.10);
      const l = smooth(0.42, 0.70, n) * (0.25 + 0.85 * env) + dith * 0.10;
      if (l > 0.12) return [clamp(Math.floor(l * 6), 1, 5), (0.13 + 0.30 * l) * calm, 'nebula'];
    }
    return [0, 0, 'sky'];
  };
}

// ---------- drawing helpers ----------
const BG = [0.038, 0.038, 0.041];
const INK_LEVELS = 10;
function inkColor(ink) {
  const c = [0, 1, 2].map((i) => BG[i] + ink * mix([0.30, 0.30, 0.31][i], [0.93, 0.92, 0.89][i], ink));
  return '#' + c.map((v) => Math.round(clamp(v, 0, 1) * 255).toString(16).padStart(2, '0')).join('');
}
const q = (ink) => clamp(Math.round(ink * INK_LEVELS), 1, INK_LEVELS);
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const FONT = `ui-monospace,SFMono-Regular,'SF Mono',Menlo,Consolas,'Liberation Mono','DejaVu Sans Mono',monospace`;

// cells: Map key "cx,cy" -> [glyph, ink]. Writes rows of text grouped by ink level.
function rows(S, cells, attrs = '') {
  const { CW, CH, ROWS } = S;
  const byLevel = new Map();
  for (const [key, [gl, ink]] of cells) {
    if (!gl || ink <= 0.02) continue;
    const [cx, cy] = key.split(',').map(Number);
    const lv = q(ink);
    if (!byLevel.has(lv)) byLevel.set(lv, new Map());
    const m = byLevel.get(lv);
    if (!m.has(cy)) m.set(cy, []);
    m.get(cy).push([cx, RAMP[gl]]);
  }
  let out = '';
  for (const [lv, m] of [...byLevel].sort((a, b) => a[0] - b[0])) {
    out += `<g fill="${inkColor(lv / INK_LEVELS)}"${attrs}>`;
    for (const [cy, list] of [...m].sort((a, b) => a[0] - b[0])) {
      list.sort((a, b) => a[0] - b[0]);
      const x0 = list[0][0], x1 = list[list.length - 1][0];
      const line = Array(x1 - x0 + 1).fill(' ');
      for (const [cx, ch] of list) line[cx - x0] = ch;
      const yTop = (ROWS - 1 - cy) * CH; // y-up cell row → SVG y-down
      out += `<text x="${x0 * CW}" y="${(yTop + CH * 0.78).toFixed(1)}" textLength="${(x1 - x0 + 1) * CW}" lengthAdjust="spacing">${esc(line.join(''))}</text>`;
    }
    out += '</g>';
  }
  return out;
}

function picture(S, { overlay = '', panel = null, label }) {
  const { W, H, CW, CH } = S;
  const COLS = Math.ceil(W / CW), ROWS = Math.ceil(H / CH);
  S.ROWS = ROWS;
  const field = makeField(S);
  const inPanel = (cx, cy) => {
    if (!panel) return false;
    const x = (cx + 0.5) * CW, y = H - (cy + 0.5) * CH; // y-down
    return x > panel.x && x < panel.x + panel.w && y > panel.y && y < panel.y + panel.h;
  };
  const statik = new Map(), stars = new Map();
  const diskCells = [];
  for (let cy = 0; cy < ROWS; cy++) for (let cx = 0; cx < COLS; cx++) {
    const f = field(cx, cy);
    const dim = inPanel(cx, cy) ? (panel.dim ?? 0.22) : 1;
    if (S.hole && Math.hypot((cx + 0.5) * CW - S.hole[0], (cy + 0.5) * CH - S.hole[1]) < 24 + 70) { diskCells.push([cx, cy, dim]); continue; }
    if (f[2] === 'star') {
      if (!stars.has(f[3])) stars.set(f[3], { g: f[4], cells: new Map() });
      stars.get(f[3]).cells.set(`${cx},${cy}`, [f[0], f[1] * dim]);
    } else statik.set(`${cx},${cy}`, [f[0], f[1] * dim]);
  }
  let body = rows(S, statik);
  // twinkling stars: each its own group with its own rhythm
  let tw = '';
  for (const [, st] of stars) {
    const d = (2.4 + 3.6 * hi(st.g)).toFixed(2), del = (-7 * lo(mixr(st.g, 9))).toFixed(2);
    tw += `<g class="tw" style="animation-duration:${d}s;animation-delay:${del}s">${rows(S, st.cells)}</g>`;
  }
  body += tw;
  // spinning accretion disk: N frames shown in turn
  let disk = '';
  if (S.hole) {
    const N = 12;
    for (let k = 0; k < N; k++) {
      const cells = new Map();
      for (const [cx, cy, dim] of diskCells) {
        const f = field(cx, cy, { phase: (2 * Math.PI * k) / N });
        cells.set(`${cx},${cy}`, [f[0], f[1] * dim]);
      }
      disk += `<g class="fr" style="animation-delay:${(-(N - k) * 0.2).toFixed(1)}s">${rows(S, cells)}</g>`;
    }
  }
  body += disk ? `<g>${disk}</g>` : '';
  // comet: a short streak flying across now and then
  let comet = '';
  if (S.comet) {
    const cells = new Map();
    const dir = [1, -0.42], dl = Math.hypot(...dir); dir[0] /= dl; dir[1] /= dl;
    for (let cy = -6; cy <= 6; cy++) for (let cx = -24; cx <= 3; cx++) {
      const qx = cx * CW, qy = cy * CH;
      const back = -(qx * dir[0] + qy * dir[1]), ac = Math.abs(qx * -dir[1] + qy * dir[0]);
      const g = (back >= -7 ? 1 : 0) * smooth(6 + back * 0.07, 2, ac - 2) * Math.exp(-Math.max(back, 0) / 85);
      const dith = lo(mixr(cx + 40, cy + 40)) - 0.5;
      if (g > 0.12) cells.set(`${cx + 30},${cy + 10}`, ramp(g * 0.9 + dith * 0.15, 0.25 + 0.7 * g));
    }
    const sub = { ...S, ROWS: 21 };
    comet = `<g class="comet"><g transform="translate(${-30 * CW} ${-(20 - 10) * CH})">${rows(sub, cells)}</g></g>`;
  }
  body += comet;

  let pane = '';
  if (panel && !panel.ascii) pane = `<rect x="${panel.x}" y="${panel.y}" width="${panel.w}" height="${panel.h}" rx="10" fill="#0b0b0c" fill-opacity=".55" stroke="#2a2a2d"/>`;

  const css = `
text{white-space:pre}
.tw{animation:tw 4s ease-in-out infinite alternate}
@keyframes tw{0%{opacity:1}100%{opacity:.18}}
.fr{opacity:0;animation:fr 2.4s steps(1,end) infinite}
@keyframes fr{0%{opacity:1}8.33%{opacity:0}100%{opacity:0}}
.comet{opacity:0;animation:comet 16s linear infinite;animation-delay:-11s}
@keyframes comet{0%{opacity:0;transform:translate(${S.comet?.[0] ?? 0}px,${S.comet?.[1] ?? 0}px)}3%{opacity:1}17%{opacity:1}22%{opacity:0;transform:translate(${(S.comet?.[0] ?? 0) + 640}px,${(S.comet?.[1] ?? 0) + 640 * 0.42}px)}100%{opacity:0;transform:translate(${(S.comet?.[0] ?? 0) + 640}px,${(S.comet?.[1] ?? 0) + 640 * 0.42}px)}}
.cur{animation:blink 1.1s steps(1,end) infinite}
@keyframes blink{0%{opacity:1}50%{opacity:0}}
.ln{opacity:0;animation:ln 10.5s infinite}
.ty{animation:ty .01s linear backwards}
@keyframes ty{from{opacity:0}to{opacity:0}}
.tp{opacity:0;animation:tp 1s linear 1 none}
@keyframes tp{0%{opacity:1}100%{opacity:1}}
.pl{opacity:.55;animation:pl 9s ease-in-out infinite}
@keyframes pl{0%{opacity:.55}6%{opacity:1}14%{opacity:.55}100%{opacity:.55}}
.ln:first-child,.fr:first-child{opacity:1}
@keyframes ln{0%{opacity:0}3%{opacity:1}30%{opacity:1}33.3%{opacity:0}100%{opacity:0}}
@media (prefers-reduced-motion:reduce){.tw,.fr,.comet,.cur,.ln,.pl{animation:none}.ty{opacity:1;animation:none}.tp{display:none}.pl{opacity:.8}.fr:first-child{opacity:1}.ln:first-of-type{opacity:1}}
`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" xml:space="preserve" role="img" aria-label="${esc(label)}" font-family="${FONT}" font-size="${(CH * 0.9).toFixed(1)}">
<title>${esc(label)}</title>
<style>${css}</style>
<rect width="${W}" height="${H}" rx="12" fill="${inkColor(0).replace(/^#/, '#')}"/>
<defs><clipPath id="clip"><rect width="${W}" height="${H}" rx="12"/></clipPath></defs>
<g clip-path="url(#clip)">
${body}
${pane}
${overlay}
</g></svg>`;
}

// ---------- banner ----------
const CW = 9, CH = 13.5;
const banner = {
  W: 1200, H: 420, CW, CH,
  hole: [655, 120],
  planet: [985, 215, 122],
  moon: [700, 340, 26],
  comet: [90, 30],
  band: [0.55, 0.835, 0.30],
  calmCenter: 0,
  ringSq: 0.16,
  seed: 3,
};
const P = { x: 56, y: 92, w: 520, h: 236 };
const lines = ['informatics engineering', 'i build ai agent tooling', 'having fun, always learning'];
const overlay = () => frame(P.x, P.y, P.w, P.h, '~/vallykrie') + `
<text x="${P.x + P.w - 28}" y="${P.y + 42}" font-size="15" fill="#6f6d68" text-anchor="end">[ ascii-space ]</text>
<text x="${P.x + 28}" y="${P.y + 104}" font-size="40" font-weight="600" fill="#ebe9e3">&gt; hi, i'm nathan<tspan class="cur">_</tspan></text>
<g font-size="19" fill="#bfbdb6">${lines.map((t, i) => `<text class="ln" x="${P.x + 28}" y="${P.y + 154}" style="animation-delay:${(i * 3.5).toFixed(1)}s">$ ${esc(t)}</text>`).join('')}</g>
<text x="${P.x + 28}" y="${P.y + 202}" font-size="14" fill="#6f6d68">// nathansudiara.com</text>`;

// ---------- footer ----------
const footer = { W: 1200, H: 120, CW, CH, band: [0, 1.4, -0.1], seed: 11, calmCenter: 1 };


// ---------- shared pieces for the panels ----------
const ICONS = JSON.parse(readFileSync(new URL('./icons.json', import.meta.url), 'utf8'));
const DIM = '#4a4946', MUTED = '#6f6d68', GREY = '#989690', SOFT = '#bfbdb6', BRIGHT = '#ebe9e3';
function icon(slug, x, y, size, attrs = '') {
  const ic = ICONS[slug];
  const vb = ic.viewBox.split(' ').map(Number);
  return `<g transform="translate(${x} ${y}) scale(${(size / vb[2]).toFixed(4)})"${attrs}>${ic.d.map((d) => `<path d="${d}"/>`).join('')}</g>`;
}
// An ASCII box: +-- title ---+, | sides |, +------+  (fw = character width of the frame font)
function frame(x, y, w, h, title = '', { fw = 9, fs = 15, step = 13.5, color = DIM, tcolor = GREY } = {}) {
  const cols = Math.round(w / fw);
  const head = title ? `+-- ${title} ` : '+';
  const top = head + '-'.repeat(Math.max(0, cols - head.length - 1)) + '+';
  const bot = '+' + '-'.repeat(cols - 2) + '+';
  let o = `<g font-size="${fs}" fill="${color}">`;
  o += `<text x="${x}" y="${y}" textLength="${cols * fw}" lengthAdjust="spacing">${title ? `+-- <tspan fill="${tcolor}">${esc(title)}</tspan> ${'-'.repeat(Math.max(0, cols - head.length - 1))}+` : esc(top)}</text>`;
  for (let yy = y + step; yy < y + h - step * 0.5; yy += step) {
    o += `<text x="${x}" y="${yy.toFixed(1)}">|</text><text x="${x + (cols - 1) * fw}" y="${yy.toFixed(1)}">|</text>`;
  }
  o += `<text x="${x}" y="${y + h}" textLength="${cols * fw}" lengthAdjust="spacing">${esc(bot)}</text></g>`;
  return o;
}
// Text that types itself out once. Each prefix ("$", "$ w", "$ wh"...) is its own <text>,
// shown only for its moment; the full text then stays. (Animating opacity on <tspan>
// is not repainted reliably, so only whole <text> elements are animated.)
function typed(text, x, y, start, attrs = '', cps = 18) {
  let svg = '';
  const n = text.length;
  for (let k = 1; k < n; k++) {
    if (text[k - 1] === ' ') continue; // a prefix ending in a space looks like the one before it
    const t0 = start + (k - 1) / cps;
    let k2 = k + 1; while (k2 < n && text[k2 - 1] === ' ') k2++;
    const t1 = start + (k2 - 1) / cps;
    svg += `<text class="tp" x="${x}" y="${y}"${attrs} style="animation-delay:${t0.toFixed(2)}s;animation-duration:${(t1 - t0).toFixed(2)}s">${esc(text.slice(0, k))}</text>`;
  }
  const end = start + (n - 1) / cps;
  svg += `<text class="ty" x="${x}" y="${y}"${attrs} style="animation-delay:${end.toFixed(2)}s">${esc(text)}</text>`;
  return { svg, end };
}
const appear = (text, x, y, at, attrs = '') => `<text class="ty" x="${x}" y="${y}"${attrs} style="animation-delay:${at.toFixed(2)}s">${esc(text)}</text>`;
const sky = (W, H, seed, extra = {}) => ({ W, H, CW, CH, band: [0.2, 1, 0.9], seed, calmCenter: 0, ...extra });

// ---------- link buttons ----------
const BUTTONS = [
  ['portfolio', 'vercel', 'portfolio'],
  ['instagram', 'instagram', 'instagram'],
  ['discord', 'discord', 'discord'],
  ['linkedin', 'linkedin', 'linkedin'],
];
const buttonSvgs = BUTTONS.map(([file, slug, label], i) => {
  const W = 288, H = 66;
  const ov = frame(8, 16, 272, 40, '', { fs: 15 }) +
    `<g fill="${SOFT}">${icon(slug, 30, 22, 22)}</g>` +
    `<text x="66" y="40" font-size="18" fill="${BRIGHT}">&gt; ${label}</text>` +
    `<text x="258" y="40" font-size="16" fill="${GREY}" text-anchor="end">-&gt;<tspan class="cur" style="animation-delay:${(i * 0.27).toFixed(2)}s">_</tspan></text>`;
  return [file, picture(sky(W, H, 20 + i), { overlay: ov, panel: { x: 8, y: 8, w: 272, h: 50, ascii: true, dim: 0.3 }, label: `${label}` })];
});

// ---------- whoami ----------
let who;
{
  const W = 1200, H = 236, x = 76;
  const c1 = typed('$ whoami', x, 74, 0.6, ` font-size="20" fill="${BRIGHT}"`);
  const out = ['nathan · informatics engineering', 'i build ai agent tooling', 'status: having fun, always learning'];
  let o = frame(40, 34, 1120, 180, '~/vallykrie') + c1.svg;
  out.forEach((t, i) => { o += appear(t, x, 110 + i * 30, c1.end + 0.35 + i * 0.25, ` font-size="19" fill="${SOFT}"`); });
  const lastAt = c1.end + 0.35 + out.length * 0.25 + 0.2;
  o += `<text class="ty" x="${x}" y="${110 + out.length * 30 + 6}" font-size="19" fill="${GREY}" style="animation-delay:${lastAt.toFixed(2)}s">$ </text><text class="ty" x="${x + 23}" y="${110 + out.length * 30 + 6}" font-size="19" fill="${BRIGHT}" style="animation-delay:${lastAt.toFixed(2)}s"><tspan class="cur">_</tspan></text>`;
  who = picture(sky(W, H, 31, { moon: [1010, 120, 40] }), {
    overlay: o, panel: { x: 40, y: 34, w: 760, h: 180, ascii: true, dim: 0.25 },
    label: 'whoami: nathan, informatics engineering. I build AI agent tooling. Status: having fun, always learning.',
  });
}

// ---------- toolbox ----------
let tool;
{
  const groups = [
    ['languages/', [['typescript', 'typescript'], ['javascript', 'javascript'], ['python', 'python'], ['swift', 'swift'], ['openjdk', 'java'], ['kotlin', 'kotlin'], ['go', 'go'], ['dotnet', 'c#/.net'], ['gnubash', 'bash']]],
    ['frontend+design/', [['react', 'react'], ['nextdotjs', 'next.js'], ['tailwindcss', 'tailwind'], ['threedotjs', 'three.js'], ['greensock', 'gsap'], ['html5', 'html5'], ['css', 'css'], ['figma', 'figma']]],
    ['data+mobile+infra/', [['jupyter', 'jupyter'], ['pandas', 'pandas'], ['tensorflow', 'tensorflow'], ['fastapi', 'fastapi'], ['redis', 'redis'], ['mongodb', 'mongodb'], ['docker', 'docker'], ['unity', 'unity'], ['vercel', 'vercel'], ['git', 'git']]],
  ];
  const W = 1200, H = 520, x0 = 76, stepX = 104;
  let o = frame(40, 34, 1120, 466, '~/toolbox');
  o += typed('$ ls ~/toolbox', x0, 74, 0.4, ` font-size="20" fill="${BRIGHT}"`).svg;
  let n = 0; const total = groups.reduce((a, g) => a + g[1].length, 0);
  groups.forEach(([name, items], gi) => {
    const gy = 120 + gi * 128;
    o += `<text x="${x0}" y="${gy}" font-size="15" fill="${GREY}">${esc(name)}</text>`;
    items.forEach(([slug, label], i) => {
      const cx = x0 + 22 + i * stepX;
      const delay = (n / total) * 9; n++;
      o += `<g class="pl" style="animation-delay:${delay.toFixed(2)}s">` +
        `<g fill="${SOFT}">${icon(slug, cx - 18, gy + 16, 36)}</g>` +
        `<text x="${cx}" y="${gy + 74}" font-size="12.5" fill="${GREY}" text-anchor="middle">${esc(label)}</text></g>`;
    });
  });
  tool = picture(sky(W, H, 47), { overlay: o, panel: { x: 40, y: 34, w: 1120, h: 466, ascii: true, dim: 0.25 }, label: 'Toolbox. Languages: TypeScript, JavaScript, Python, Swift, Java, Kotlin, Go, C#/.NET, Bash. Frontend and design: React, Next.js, Tailwind CSS, Three.js, GSAP, HTML5, CSS, Figma. Data, mobile and infra: Jupyter, pandas, TensorFlow, FastAPI, Redis, MongoDB, Docker, Unity, Vercel, Git.' });
}

// ---------- latest ----------
let latest;
{
  const W = 1200, H = 226, x = 76;
  let o = frame(40, 34, 1120, 170, '~/latest.txt');
  o += `<text x="${x}" y="74" font-size="17" fill="${GREY}">$ cat ~/latest.txt</text>`;
  o += `<text x="${x}" y="116" font-size="28" font-weight="600" fill="${BRIGHT}">claude-ascii-space<tspan class="cur">_</tspan></text>`;
  o += `<text x="${x}" y="148" font-size="17" fill="${SOFT}">the theme on this page, as a background mod for the claude desktop app</text>`;
  o += `<text x="${x}" y="180" font-size="15" fill="${MUTED}">-&gt; github.com/Vallykrie/claude-ascii-space</text>`;
  latest = picture(sky(W, H, 53, { hole: [1000, 113] }), {
    overlay: o, panel: { x: 40, y: 34, w: 820, h: 170, ascii: true, dim: 0.22 },
    label: 'Latest: claude-ascii-space, the theme on this page, as a background mod for the Claude desktop app.',
  });
}

const out1 = picture(banner, { overlay: overlay(), panel: { ...P, ascii: true, dim: 0.2 }, label: "Hi, I'm Nathan. An ASCII space scene: a ringed planet, a black hole, a moon, twinkling stars and a comet." });
const fpanel = { x: 300, y: 32, w: 600, h: 54 };
const fover = frame(fpanel.x, fpanel.y, fpanel.w, fpanel.h) + `<text x="600" y="66" text-anchor="middle" font-size="16" fill="#bfbdb6">still learning, still shipping · thanks for stopping by<tspan class="cur" fill="#ebe9e3">_</tspan></text>`;
const out2 = picture(footer, { overlay: fover, panel: { ...fpanel, ascii: true, dim: 0.2 }, label: 'Still learning, still shipping. Thanks for stopping by.' });

const OUT = { 'banner.svg': out1, 'footer.svg': out2, 'whoami.svg': who, 'toolbox.svg': tool, 'latest.svg': latest };
for (const [f, svg] of buttonSvgs) OUT[`btn-${f}.svg`] = svg;
for (const [f, svg] of Object.entries(OUT)) { writeFileSync(new URL(`./${f}`, import.meta.url), svg); console.log(f.padEnd(18), svg.length, 'bytes'); }
