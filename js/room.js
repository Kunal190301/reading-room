import * as THREE from 'three';
import { PointerLockControls } from 'three/addons/controls/PointerLockControls.js';
import { initJournal } from './journal.js';
import { initBoard, drawBoardCanvas } from './board.js';
import { initGlobe, graphOf, layoutOf, globeCanvas } from './globe.js';

/* =========================================================================
   The Reading Room: a candlelit study you can walk through.
   Read books stand on genre shelves, the books in progress lie on the
   reading table, "up next" books are stacked beneath it, and unread books
   wait in a glass-fronted cabinet.
   ========================================================================= */

const $ = (id) => document.getElementById(id);
const PI = Math.PI;
const RX = 7, RZ = 5, RH = 4.4;           // half-width, half-depth, height of the room
const EYE = 1.65;

// ---------- small utilities ------------------------------------------------
function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; }
function rng(seed) { let s = seed || 1; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; }
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

function makeCanvas(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  return c;
}
function texFrom(canvas, repeat) {
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); }
  return t;
}
function shade(hex, amt) {
  const c = new THREE.Color(hex); const hsl = {}; c.getHSL(hsl);
  c.setHSL(hsl.h, hsl.s, clamp(hsl.l + amt, 0, 1)); return '#' + c.getHexString();
}
function grain(g, w, h, n, dark = 0.06, light = 0.03, r = Math.random) {
  for (let i = 0; i < n; i++) {
    g.fillStyle = r() < 0.6 ? `rgba(0,0,0,${dark * r()})` : `rgba(255,240,210,${light * r()})`;
    g.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 2);
  }
}

// ---------- state ----------------------------------------------------------
const STORE = 'reading-room-v1';
let state = loadState();
function withExtras(s) {
  s.journal ||= [];
  s.knowledge ||= { ideas: JSON.parse(JSON.stringify(window.SEED_IDEAS || [])) };
  return s;
}
function seedState() {
  return withExtras({
    v: 2, genres: window.GENRES.map((g) => ({ ...g })),
    books: window.SEED_BOOKS.map((b) => ({
      id: slug(b.title), notes: '', rating: 0, finished: '', page: 0, upNext: false, ...b,
    })),
  });
}
function loadState() {
  try {
    const s = JSON.parse(localStorage.getItem(STORE));
    if (s && Array.isArray(s.books)) {
      if ((s.v || 1) < 2) { s.books = s.books.filter((b) => b.id !== 'the-godfather'); s.v = 2; }   // removed from the catalogue
      return withExtras(s);
    }
  } catch (e) { /* ignore */ }
  return seedState();
}
function save() { try { localStorage.setItem(STORE, JSON.stringify(state)); } catch (e) { /* private mode */ } }
const bookById = (id) => state.books.find((b) => b.id === id);
const genreName = (gid) => (state.genres.find((g) => g.id === gid) || { name: gid }).name;
function whereIs(b) {
  if (b.status === 'reading') return 'on the reading table';
  if (b.status === 'unread') return b.upNext ? 'beneath the reading table, up next' : 'in the Yet-to-be-Read cabinet';
  return `on the ${genreName(b.genre)} shelves`;
}

// ---------- renderer / scene ----------------------------------------------
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;
$('stage').appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x2a1b10);
scene.fog = new THREE.FogExp2(0x2e1d10, 0.022);

const camera = new THREE.PerspectiveCamera(65, innerWidth / innerHeight, 0.03, 60);
camera.position.set(0, EYE, 2.2);
camera.lookAt(0, EYE, -5);
scene.add(camera);
const controls = new PointerLockControls(camera, document.body);

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

// ---------- procedural textures -------------------------------------------
function woodCanvas(base, seed, w = 512, h = 512) {
  const r = rng(seed);
  return makeCanvas(w, h, (g) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 260; i++) {
      const y = r() * h, amp = 2 + r() * 6, f = 0.005 + r() * 0.02;
      g.strokeStyle = r() < 0.7 ? `rgba(0,0,0,${0.05 + r() * 0.12})` : `rgba(255,220,170,${0.03 + r() * 0.05})`;
      g.lineWidth = 0.5 + r() * 1.8; g.beginPath();
      for (let x = 0; x <= w; x += 8) g.lineTo(x, y + Math.sin(x * f + i) * amp);
      g.stroke();
    }
    grain(g, w, h, 3000, 0.08, 0.03, r);
  });
}
function plankCanvas() {
  const r = rng(7), w = 1024, h = 1024;
  return makeCanvas(w, h, (g) => {
    g.fillStyle = '#2a1a0f'; g.fillRect(0, 0, w, h);
    const rows = 8, rh = h / rows;
    for (let i = 0; i < rows; i++) {
      let x = -r() * 300;
      while (x < w) {
        const len = 260 + r() * 360;
        const tone = shade('#4a2e18', (r() - 0.5) * 0.08);
        const c = woodCanvas(tone, (i * 97 + x) | 0, 256, 64);
        g.drawImage(c, x + 2, i * rh + 2, len - 4, rh - 4);
        x += len;
      }
    }
    grain(g, w, h, 6000, 0.1, 0.02, r);
  });
}
// Herringbone parquet: 4:1 planks on lattice vectors (1,1) and (4,-4); the pattern repeats every 8 units.
function parquetCanvas() {
  const U = 64, N = 8, S = U * N, r = rng(21);
  const tones = ['#7a4a22', '#6b3f1c', '#84522a', '#5e3818', '#734520'];
  return makeCanvas(S, S, (g) => {
    g.fillStyle = '#26140a'; g.fillRect(0, 0, S, S);
    for (let k = 0; k < N; k++) {
      for (const [x, y, w, h, horiz] of [[k, k, 4, 1, true], [k, (k + 1) % N, 1, 4, false]]) {
        const tone = shade(tones[Math.floor(r() * tones.length)], (r() - 0.5) * 0.06);
        const lines = Array.from({ length: 8 }, () => [r(), r() * 4 - 2, r() * 4 - 2, 0.1 + r() * 0.2]);
        for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) {
          const px = x * U + ox, py = y * U + oy, pw = w * U, ph = h * U;
          if (px >= S || py >= S || px + pw <= 0 || py + ph <= 0) continue;
          g.fillStyle = tone; g.fillRect(px + 1.5, py + 1.5, pw - 3, ph - 3);
          for (const [p, a, b, al] of lines) {
            g.strokeStyle = `rgba(35,18,6,${al})`; g.lineWidth = 1; g.beginPath();
            if (horiz) { const yy = py + 4 + p * (ph - 8); g.moveTo(px + 2, yy); g.bezierCurveTo(px + pw * 0.33, yy + a, px + pw * 0.66, yy + b, px + pw - 2, yy); }
            else { const xx = px + 4 + p * (pw - 8); g.moveTo(xx, py + 2); g.bezierCurveTo(xx + a, py + ph * 0.33, xx + b, py + ph * 0.66, xx, py + ph - 2); }
            g.stroke();
          }
          const sh = horiz ? g.createLinearGradient(px, py, px + pw, py) : g.createLinearGradient(px, py, px, py + ph);
          sh.addColorStop(0, 'rgba(255,225,180,.10)'); sh.addColorStop(1, 'rgba(0,0,0,.14)');
          g.fillStyle = sh; g.fillRect(px + 1.5, py + 1.5, pw - 3, ph - 3);
        }
      }
    }
  });
}
// Raised-panel mahogany walls: one bay is 1.25 m wide and the full wall height.
function panelCanvas() {
  const w = 256, h = 1024, pm = h / RH;
  return makeCanvas(w, h, (g) => {
    g.save(); g.translate(w, 0); g.rotate(PI / 2); g.drawImage(woodCanvas('#4f2412', 33, h, w), 0, 0); g.restore();
    const panel = (y0, y1) => {
      const top = h - y1 * pm, bot = h - y0 * pm, x0 = 24, x1 = w - 24;
      g.fillStyle = 'rgba(0,0,0,.38)'; g.fillRect(x0, top, x1 - x0, bot - top);
      g.fillStyle = 'rgba(255,215,160,.10)'; g.fillRect(x0 + 6, top + 6, x1 - x0 - 6, bot - top - 6);
      const gr = g.createLinearGradient(x0, top, x1, bot); gr.addColorStop(0, 'rgba(255,215,160,.12)'); gr.addColorStop(1, 'rgba(0,0,0,.2)');
      g.fillStyle = gr; g.fillRect(x0 + 14, top + 14, x1 - x0 - 28, bot - top - 28);
      g.strokeStyle = 'rgba(214,170,82,.45)'; g.lineWidth = 2; g.strokeRect(x0 + 16, top + 16, x1 - x0 - 32, bot - top - 32);
    };
    panel(0.22, 0.95); panel(1.25, 3.95);
  });
}
// Cream plaster coffers with a gilt rosette.
function ceilingCanvas() {
  const S = 512, c = S / 2, m = 56;
  return makeCanvas(S, S, (g) => {
    g.fillStyle = '#d8c9a8'; g.fillRect(0, 0, S, S); grain(g, S, S, 6000, 0.06, 0.04);
    g.fillStyle = 'rgba(80,55,25,.3)'; g.fillRect(m, m, S - 2 * m, S - 2 * m);
    g.fillStyle = '#cbbb98'; g.fillRect(m + 14, m + 14, S - 2 * m - 28, S - 2 * m - 28);
    const gr = g.createRadialGradient(c, c, 40, c, c, 240); gr.addColorStop(0, 'rgba(255,245,220,.25)'); gr.addColorStop(1, 'rgba(90,60,25,.28)');
    g.fillStyle = gr; g.fillRect(m + 14, m + 14, S - 2 * m - 28, S - 2 * m - 28);
    g.strokeStyle = '#b8903e'; g.lineWidth = 4; g.strokeRect(m + 24, m + 24, S - 2 * m - 48, S - 2 * m - 48);
    g.fillStyle = 'rgba(120,90,45,.45)';
    for (let i = m + 30; i < S - m - 30; i += 16) for (const [x, y] of [[i, m + 7], [i, S - m - 7], [m + 7, i], [S - m - 7, i]]) { g.beginPath(); g.arc(x, y, 4, 0, PI * 2); g.fill(); }
    for (let ring = 0; ring < 3; ring++) {
      const n = 12 - ring * 3, rr = 70 - ring * 22;
      for (let i = 0; i < n; i++) { const a = (i / n) * PI * 2 + ring * 0.3; g.fillStyle = ring % 2 ? '#ece0c4' : '#b8903e'; g.beginPath(); g.ellipse(c + Math.cos(a) * rr * 0.6, c + Math.sin(a) * rr * 0.6, rr * 0.42, rr * 0.16, a, 0, PI * 2); g.fill(); }
    }
    g.fillStyle = '#9a7430'; g.beginPath(); g.arc(c, c, 12, 0, PI * 2); g.fill();
  });
}
// Lapis-blue panels with gilt scrollwork, as on the painted library cases.
function paintedCanvas(w = 512, h = 128, seed = 3) {
  const r = rng(seed);
  return makeCanvas(w, h, (g) => {
    g.fillStyle = '#1c3263'; g.fillRect(0, 0, w, h); grain(g, w, h, (w * h) / 30, 0.2, 0.08, r);
    g.strokeStyle = '#d4a94c'; g.lineWidth = 6; g.strokeRect(6, 6, w - 12, h - 12); g.lineWidth = 2; g.strokeRect(16, 16, w - 32, h - 32);
    g.strokeStyle = '#d9b25a'; g.fillStyle = '#d9b25a'; g.lineWidth = 3;
    const n = Math.max(1, Math.round(w / h * 1.4)), s = Math.min(h, w / n) * 0.36;
    for (let i = 0; i < n; i++) {
      const cx = 20 + (i + 0.5) * (w - 40) / n, cy = h / 2, dir = i % 2 ? 1 : -1;
      g.beginPath(); for (let a = 0; a < PI * 3.2; a += 0.1) { const rr = s * (1 - a / (PI * 3.6)); g.lineTo(cx + Math.cos(a * dir) * rr * 1.2, cy + Math.sin(a * dir) * rr); } g.stroke();
      for (let k = 0; k < 6; k++) { const a = r() * PI * 2, rr = s * (0.5 + r() * 0.5); g.beginPath(); g.ellipse(cx + Math.cos(a) * rr * 1.2, cy + Math.sin(a) * rr, 7, 3, a, 0, PI * 2); g.fill(); }
    }
    g.fillStyle = 'rgba(150,40,30,.85)';
    for (let i = 0; i < n * 3; i++) { g.beginPath(); g.arc(24 + r() * (w - 48), 24 + r() * (h - 48), 3, 0, PI * 2); g.fill(); }
  });
}
function fluteCanvas() {
  return makeCanvas(64, 256, (g, w, h) => {
    g.drawImage(woodCanvas('#4a1f0e', 41, w, h), 0, 0);
    for (let i = 0; i < 4; i++) { const x = 8 + i * 13, gr = g.createLinearGradient(x, 0, x + 10, 0); gr.addColorStop(0, 'rgba(0,0,0,.5)'); gr.addColorStop(0.5, 'rgba(0,0,0,.1)'); gr.addColorStop(1, 'rgba(255,220,170,.2)'); g.fillStyle = gr; g.fillRect(x, 10, 10, h - 20); }
  });
}
function tileCanvas() {
  const r = rng(51);
  return makeCanvas(256, 256, (g, w, h) => {
    g.fillStyle = '#121a15'; g.fillRect(0, 0, w, h);
    const n = 4, s = w / n;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      g.fillStyle = shade('#2f4a36', (r() - 0.5) * 0.09); g.fillRect(i * s + 2, j * s + 2, s - 4, s - 4);
      const gr = g.createLinearGradient(i * s, j * s, i * s + s, j * s + s); gr.addColorStop(0, 'rgba(255,255,255,.14)'); gr.addColorStop(0.45, 'rgba(255,255,255,0)'); gr.addColorStop(1, 'rgba(0,0,0,.3)');
      g.fillStyle = gr; g.fillRect(i * s + 2, j * s + 2, s - 4, s - 4);
    }
  });
}
function ironCanvas() {
  const r = rng(61);
  return makeCanvas(256, 256, (g, w, h) => {
    g.fillStyle = '#1b1612'; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(175,140,95,.6)'; g.lineWidth = 3;
    for (let i = 0; i < 20; i++) { const cx = r() * w, cy = r() * h, s = 12 + r() * 24; g.beginPath(); for (let a = 0; a < PI * 3; a += 0.15) { const rr = s * (1 - a / (PI * 3.3)); g.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); } g.stroke(); }
    grain(g, w, h, 4000, 0.3, 0.08, r);
  });
}
function brickCanvas() {
  const r = rng(71);
  return makeCanvas(256, 256, (g, w, h) => {
    g.fillStyle = '#1a0f0a'; g.fillRect(0, 0, w, h);
    for (let y = 0, row = 0; y < h; y += 24, row++) for (let x = (row % 2) * -32; x < w; x += 64) { g.fillStyle = shade('#5a2a1a', (r() - 0.5) * 0.08); g.fillRect(x + 2, y + 2, 60, 20); }
    const s = g.createLinearGradient(0, 0, 0, h); s.addColorStop(0, 'rgba(0,0,0,.75)'); s.addColorStop(1, 'rgba(0,0,0,.1)'); g.fillStyle = s; g.fillRect(0, 0, w, h);
  });
}
// Dark wood with carved scrolls in relief.
function carvedCanvas(w = 512, h = 128, seed = 81) {
  return makeCanvas(w, h, (g) => {
    g.drawImage(woodCanvas('#2e170b', seed, w, h), 0, 0);
    const scroll = (cx, cy, s, dir, col, off) => { g.strokeStyle = col; g.lineWidth = 4; g.beginPath(); for (let a = 0; a < PI * 2.6; a += 0.12) { const rr = s * (1 - a / (PI * 3)); g.lineTo(cx + off + Math.cos(a * dir) * rr * 1.3, cy + off + Math.sin(a * dir) * rr); } g.stroke(); };
    const n = Math.max(1, Math.round(w / h * 1.2));
    for (let i = 0; i < n; i++) { const cx = (i + 0.5) * w / n, dir = i % 2 ? 1 : -1, s = h * 0.32; scroll(cx, h / 2, s, dir, 'rgba(0,0,0,.65)', 2); scroll(cx, h / 2, s, dir, 'rgba(235,185,120,.38)', 0); }
    g.strokeStyle = 'rgba(0,0,0,.5)'; g.lineWidth = 3; g.strokeRect(4, 4, w - 8, h - 8);
    g.strokeStyle = 'rgba(235,185,120,.28)'; g.strokeRect(8, 8, w - 16, h - 16);
  });
}
// Deep-green buttoned (tufted) leather.
function tuftCanvas() {
  return makeCanvas(256, 256, (g, w, h) => {
    g.fillStyle = '#21402d'; g.fillRect(0, 0, w, h);
    const s = 64;
    for (let row = -1; row * (s / 2) < h + s; row++) {
      const y = row * (s / 2);
      for (let x = (row % 2 ? s / 2 : 0) - s; x < w + s; x += s) {
        const gr = g.createRadialGradient(x, y, 2, x, y, s * 0.55);
        gr.addColorStop(0, 'rgba(0,0,0,.6)'); gr.addColorStop(0.25, 'rgba(0,0,0,.1)'); gr.addColorStop(0.7, 'rgba(170,230,190,.10)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = gr; g.fillRect(x - s, y - s, 2 * s, 2 * s);
        g.fillStyle = '#0c1810'; g.beginPath(); g.arc(x, y, 3, 0, PI * 2); g.fill();
      }
    }
    grain(g, w, h, 3000, 0.15, 0.06);
  });
}
function tapestryCanvas() {
  const r = rng(91);
  return makeCanvas(512, 680, (g, w, h) => {
    const sky = g.createLinearGradient(0, 0, 0, h); sky.addColorStop(0, '#8a7a55'); sky.addColorStop(1, '#3f3a26'); g.fillStyle = sky; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(${30 + r() * 30},${50 + r() * 30},${30 + r() * 20},.85)`; g.beginPath(); g.ellipse(r() * w, 120 + r() * 380, 30 + r() * 60, 40 + r() * 70, 0, 0, PI * 2); g.fill(); }
    for (let i = 0; i < 4; i++) { const x = 110 + i * 95 + r() * 30, y = 540; g.fillStyle = ['#6b2a1e', '#2c3a5a', '#7a5a2a', '#5a2a3a'][i]; g.beginPath(); g.ellipse(x, y - 60, 22, 70, 0, 0, PI * 2); g.fill(); g.fillStyle = '#c9a77a'; g.beginPath(); g.arc(x, y - 140, 14, 0, PI * 2); g.fill(); }
    g.fillStyle = '#3a4a2a'; g.fillRect(0, h - 110, w, 110);
    for (let i = 0; i < 300; i++) { g.fillStyle = `rgba(${150 + r() * 80},${120 + r() * 60},60,.5)`; g.fillRect(r() * w, h - 110 + r() * 100, 3, 3); }
    g.strokeStyle = '#4a1e16'; g.lineWidth = 40; g.strokeRect(20, 20, w - 40, h - 40);
    g.strokeStyle = '#b48a46'; g.lineWidth = 4; g.strokeRect(42, 42, w - 84, h - 84); g.strokeRect(4, 4, w - 8, h - 8);
    for (let y = 0; y < h; y += 3) { g.fillStyle = 'rgba(0,0,0,.07)'; g.fillRect(0, y, w, 1); }
    grain(g, w, h, 30000, 0.2, 0.08, r);
  });
}
function portraitCanvas(seed) {
  const r = rng(seed);
  return makeCanvas(300, 380, (g, w, h) => {
    const bg = g.createRadialGradient(w * 0.5, h * 0.35, 20, w * 0.5, h * 0.4, 260); bg.addColorStop(0, '#5a4628'); bg.addColorStop(1, '#140d07'); g.fillStyle = bg; g.fillRect(0, 0, w, h);
    g.fillStyle = ['#1a1410', '#2a1a14', '#16201a'][seed % 3]; g.beginPath(); g.moveTo(30, h); g.quadraticCurveTo(w / 2, 170, w - 30, h); g.fill();
    g.fillStyle = '#d8ccb0'; g.beginPath(); g.moveTo(w / 2 - 30, 215); g.lineTo(w / 2, 252); g.lineTo(w / 2 + 30, 215); g.fill();
    const sk = g.createRadialGradient(w / 2 - 10, 140, 5, w / 2, 150, 60); sk.addColorStop(0, '#c99a72'); sk.addColorStop(1, '#5e3d24'); g.fillStyle = sk; g.beginPath(); g.ellipse(w / 2, 150, 40, 54, 0, 0, PI * 2); g.fill();
    g.fillStyle = r() < 0.5 ? '#2a1a10' : '#6a6a64'; g.beginPath(); g.ellipse(w / 2, 118, 46, 32, 0, PI, 0); g.fill();
    const v = g.createRadialGradient(w / 2, h / 2, 80, w / 2, h / 2, 260); v.addColorStop(0, 'rgba(200,160,60,.08)'); v.addColorStop(1, 'rgba(0,0,0,.6)'); g.fillStyle = v; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(0,0,0,.2)'; g.lineWidth = 1; for (let i = 0; i < 120; i++) { const x = r() * w, y = r() * h; g.beginPath(); g.moveTo(x, y); g.lineTo(x + r() * 20 - 10, y + r() * 20 - 10); g.stroke(); }
  });
}
// Leaded Gothic glass: warm daylight, blurred trees beyond, diamond quarries and a trefoil.
function windowCanvas() {
  const r = rng(101);
  return makeCanvas(512, 1024, (g, w, h) => {
    const sky = g.createLinearGradient(0, 0, 0, h); sky.addColorStop(0, '#fff4da'); sky.addColorStop(0.5, '#f2d79e'); sky.addColorStop(1, '#a88e5e'); g.fillStyle = sky; g.fillRect(0, 0, w, h);
    g.filter = 'blur(12px)';
    for (let i = 0; i < 26; i++) { g.fillStyle = `rgba(${60 + r() * 50},${72 + r() * 40},${35 + r() * 20},${0.3 + r() * 0.35})`; g.beginPath(); g.ellipse(r() * w, h * 0.38 + r() * h * 0.6, 60 + r() * 120, 80 + r() * 160, 0, 0, PI * 2); g.fill(); }
    g.filter = 'none';
    g.strokeStyle = 'rgba(45,32,20,.8)'; g.lineWidth = 3;
    for (let k = -h; k < w + h; k += 46) { g.beginPath(); g.moveTo(k, 0); g.lineTo(k + h * 0.6, h); g.stroke(); g.beginPath(); g.moveTo(k, 0); g.lineTo(k - h * 0.6, h); g.stroke(); }
    const cx = w / 2, cy = h * 0.15, R = w * 0.16;
    g.strokeStyle = '#2a1d12'; g.lineWidth = 14; g.beginPath(); g.arc(cx, cy, R, 0, PI * 2); g.stroke();
    g.lineWidth = 9; for (let i = 0; i < 3; i++) { const a = -PI / 2 + i * PI * 2 / 3; g.beginPath(); g.arc(cx + Math.cos(a) * R * 0.45, cy + Math.sin(a) * R * 0.45, R * 0.42, 0, PI * 2); g.stroke(); }
  });
}
const BEAM = texFrom(makeCanvas(64, 256, (g, w, h) => {
  const gr = g.createLinearGradient(0, h, 0, 0); gr.addColorStop(0, 'rgba(255,220,160,0)'); gr.addColorStop(0.5, 'rgba(255,220,160,.5)'); gr.addColorStop(1, 'rgba(255,232,185,.95)');
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 9; i++) { g.fillStyle = `rgba(0,0,0,${0.15 + Math.random() * 0.25})`; g.fillRect(Math.random() * w, 0, 2 + Math.random() * 5, h); }
}));
const PATCH = texFrom(makeCanvas(256, 512, (g, w, h) => {
  g.filter = 'blur(8px)'; g.fillStyle = 'rgba(255,214,150,.95)'; g.fillRect(30, 30, w - 60, h - 60); g.filter = 'none';
  g.strokeStyle = 'rgba(0,0,0,.65)'; g.lineWidth = 9; g.beginPath(); g.moveTo(w / 2, 0); g.lineTo(w / 2, h); g.moveTo(0, h * 0.62); g.lineTo(w, h * 0.62); g.stroke();
  g.lineWidth = 2; g.strokeStyle = 'rgba(0,0,0,.35)';
  for (let k = -h; k < w + h; k += 26) { g.beginPath(); g.moveTo(k, 0); g.lineTo(k + h * 0.6, h); g.moveTo(k, 0); g.lineTo(k - h * 0.6, h); g.stroke(); }
}));
function porcelainCanvas() {
  const r = rng(111);
  return makeCanvas(256, 128, (g, w, h) => {
    g.fillStyle = '#ece6d6'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#2b4a8a'; g.lineWidth = 2;
    for (let i = 0; i < 14; i++) { const x = r() * w, y = 20 + r() * (h - 40); g.beginPath(); g.arc(x, y, 6 + r() * 10, 0, PI * 1.5); g.stroke(); g.beginPath(); g.ellipse(x + 10, y - 6, 6, 3, r() * 3, 0, PI * 2); g.stroke(); }
    g.fillStyle = '#2b4a8a'; g.fillRect(0, 8, w, 3); g.fillRect(0, h - 11, w, 3);
  });
}
function marbleCanvas() {
  const r = rng(121);
  return makeCanvas(256, 256, (g, w, h) => {
    g.fillStyle = '#2b2a28'; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(200,195,185,.25)';
    for (let i = 0; i < 18; i++) { g.lineWidth = 0.5 + r() * 2; g.beginPath(); let x = r() * w, y = 0; g.moveTo(x, y); while (y < h) { x += r() * 30 - 15; y += 10 + r() * 20; g.lineTo(x, y); } g.stroke(); }
    grain(g, w, h, 3000, 0.2, 0.06, r);
  });
}
function rugCanvas() {
  const w = 1024, h = 680, r = rng(11);
  return makeCanvas(w, h, (g) => {
    g.fillStyle = '#5a1714'; g.fillRect(0, 0, w, h);
    const band = (inset, col, lw) => { g.strokeStyle = col; g.lineWidth = lw; g.strokeRect(inset, inset, w - inset * 2, h - inset * 2); };
    band(18, '#1f2540', 34); band(42, '#b88a3e', 6); band(70, '#2b1a12', 20); band(88, '#b88a3e', 3);
    g.fillStyle = '#b88a3e';
    for (let x = 30; x < w; x += 34) { g.beginPath(); g.arc(x, 18, 6, 0, PI * 2); g.fill(); g.beginPath(); g.arc(x, h - 18, 6, 0, PI * 2); g.fill(); }
    const cx = w / 2, cy = h / 2;
    const star = (rad, pts, col) => {
      g.fillStyle = col; g.beginPath();
      for (let i = 0; i <= pts * 2; i++) { const a = (i / (pts * 2)) * PI * 2; const rr = i % 2 ? rad * 0.62 : rad; g.lineTo(cx + Math.cos(a) * rr * 1.5, cy + Math.sin(a) * rr); }
      g.fill();
    };
    star(190, 8, '#1f2540'); star(150, 8, '#b88a3e'); star(118, 8, '#7a1f1a'); star(60, 6, '#e3c98d');
    for (let i = 0; i < 70; i++) {
      const x = 120 + r() * (w - 240), y = 120 + r() * (h - 240);
      if (Math.hypot((x - cx) / 1.5, y - cy) < 210) continue;
      g.fillStyle = ['#b88a3e', '#1f2540', '#e3c98d'][i % 3]; g.save(); g.translate(x, y); g.rotate(PI / 4); g.fillRect(-6, -6, 12, 12); g.restore();
    }
    grain(g, w, h, 30000, 0.12, 0.05, r);
  });
}
function glowTexture(inner = 'rgba(255,210,140,1)') {
  return texFrom(makeCanvas(128, 128, (g) => {
    const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, inner); gr.addColorStop(0.25, 'rgba(255,170,80,0.45)'); gr.addColorStop(1, 'rgba(255,120,40,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  }));
}
const GLOW = glowTexture();
const FLAME = texFrom(makeCanvas(64, 128, (g) => {
  const gr = g.createRadialGradient(32, 92, 2, 32, 80, 60);
  gr.addColorStop(0, 'rgba(255,250,220,1)'); gr.addColorStop(0.3, 'rgba(255,190,80,0.9)');
  gr.addColorStop(0.7, 'rgba(230,90,20,0.4)'); gr.addColorStop(1, 'rgba(120,20,0,0)');
  g.fillStyle = gr; g.beginPath(); g.moveTo(32, 2); g.bezierCurveTo(60, 60, 58, 124, 32, 124); g.bezierCurveTo(6, 124, 4, 60, 32, 2); g.fill();
}));

// ---------- materials ------------------------------------------------------
const woodTex = (base, seed) => texFrom(woodCanvas(base, seed), [1, 1]);
const M = {
  oak: new THREE.MeshStandardMaterial({ map: woodTex('#5a2a14', 1), roughness: 0.5 }),          // mahogany
  oakDark: new THREE.MeshStandardMaterial({ map: woodTex('#3a180b', 2), roughness: 0.55 }),
  walnut: new THREE.MeshStandardMaterial({ map: woodTex('#6a3418', 3), roughness: 0.45 }),
  interior: new THREE.MeshStandardMaterial({ map: woodTex('#7a4524', 5), roughness: 0.6, emissive: 0x3a1a08, emissiveIntensity: 0.5 }),
  floor: new THREE.MeshStandardMaterial({ map: texFrom(parquetCanvas(), [RX * 2 / 0.75, RZ * 2 / 0.75]), roughness: 0.42, metalness: 0.05 }),
  ceiling: new THREE.MeshStandardMaterial({ map: texFrom(ceilingCanvas(), [RX * 2 / 2.2, RZ * 2 / 2.2]), roughness: 0.9 }),
  plaster: new THREE.MeshStandardMaterial({ color: 0xd6c7a4, roughness: 0.9 }),
  gilt: new THREE.MeshStandardMaterial({ color: 0xc89b45, metalness: 0.9, roughness: 0.32 }),
  brass: new THREE.MeshStandardMaterial({ color: 0xb08a3e, metalness: 0.85, roughness: 0.35 }),
  bronze: new THREE.MeshStandardMaterial({ color: 0x5c4a30, metalness: 0.7, roughness: 0.45 }),
  iron: new THREE.MeshStandardMaterial({ color: 0x1a1714, metalness: 0.7, roughness: 0.55 }),
  ironwork: new THREE.MeshStandardMaterial({ map: texFrom(ironCanvas(), [2, 2]), metalness: 0.6, roughness: 0.5 }),
  brick: new THREE.MeshStandardMaterial({ map: texFrom(brickCanvas(), [2, 2]), roughness: 1 }),
  tiles: new THREE.MeshStandardMaterial({ map: texFrom(tileCanvas(), [1, 1]), roughness: 0.22, metalness: 0.1 }),
  marble: new THREE.MeshStandardMaterial({ map: texFrom(marbleCanvas(), [2, 1]), roughness: 0.2 }),
  painted: new THREE.MeshStandardMaterial({ map: texFrom(paintedCanvas()), roughness: 0.45, metalness: 0.15 }),
  paintedDoor: new THREE.MeshStandardMaterial({ map: texFrom(paintedCanvas(192, 256, 9)), roughness: 0.45, metalness: 0.15 }),
  flute: new THREE.MeshStandardMaterial({ map: texFrom(fluteCanvas()), roughness: 0.5 }),
  carved: new THREE.MeshStandardMaterial({ map: texFrom(carvedCanvas()), roughness: 0.55 }),
  carvedSmall: new THREE.MeshStandardMaterial({ map: texFrom(carvedCanvas(256, 96, 83)), roughness: 0.55 }),
  leather: new THREE.MeshStandardMaterial({ map: texFrom(tuftCanvas(), [2, 2]), roughness: 0.4, metalness: 0.05 }),
  leatherPlain: new THREE.MeshStandardMaterial({ color: 0x1f3d2b, roughness: 0.42 }),
  porcelain: new THREE.MeshStandardMaterial({ map: texFrom(porcelainCanvas()), roughness: 0.25 }),
  leaf: new THREE.MeshStandardMaterial({ color: 0x3d5a2a, roughness: 0.7, flatShading: true }),
  wax: new THREE.MeshStandardMaterial({ color: 0xe9dcc0, roughness: 0.6, emissive: 0x2a1a08 }),
  velvet: new THREE.MeshStandardMaterial({ color: 0x23302a, roughness: 1 }),
  paper: new THREE.MeshStandardMaterial({ color: 0xe6d8b6, roughness: 0.95, side: THREE.DoubleSide }),
  glass: new THREE.MeshStandardMaterial({ color: 0x9fb4b0, transparent: true, opacity: 0.12, roughness: 0.05, metalness: 0.4, depthWrite: false }),
  black: new THREE.MeshStandardMaterial({ color: 0x080605, roughness: 1 }),
};
M.leatherChair = M.leather;

function box(w, h, d, mat, x = 0, y = 0, z = 0, parent = scene) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z); parent.add(m); return m;
}
function cyl(rt, rb, h, mat, x = 0, y = 0, z = 0, parent = scene, seg = 16) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat);
  m.position.set(x, y, z); parent.add(m); return m;
}

// ---------- flickering things ---------------------------------------------
const flickers = [];   // { light, base, sprite, spriteBase, phase }
function flame(parent, x, y, z, { light = false, intensity = 2.2, distance = 7, size = 0.05 } = {}) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: FLAME, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
  s.scale.set(size * 0.6, size, 1); s.position.set(x, y + size * 0.4, z); parent.add(s);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.55 }));
  halo.scale.setScalar(size * 6); halo.position.copy(s.position); parent.add(halo);
  let l = null;
  if (light) { l = new THREE.PointLight(0xffa955, intensity, distance, 1.6); l.position.set(x, y + 0.12, z); parent.add(l); }
  flickers.push({ light: l, base: intensity, sprite: s, halo, sx: s.scale.x, sy: s.scale.y, phase: Math.random() * 100 });
}
function candle(parent, x, y, z, h = 0.14, opts = {}) {
  cyl(0.045, 0.05, 0.02, M.brass, x, y + 0.01, z, parent);
  cyl(0.018, 0.02, h, M.wax, x, y + 0.02 + h / 2, z, parent);
  flame(parent, x, y + 0.02 + h, z, opts);
}

// ---------- the room shell -------------------------------------------------
function planarUV(geo, x0, y0, sx, sy) {
  const p = geo.attributes.position, uv = geo.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) - x0) / sx, (p.getY(i) - y0) / sy);
  uv.needsUpdate = true; return geo;
}
// A pointed Gothic arch: straight jambs from y0 up to hs, then two arcs of radius R meeting at the apex.
function archShape(w, hs, R = 0.8 * w, y0 = 0) {
  const s = new THREE.Shape(), cl = -w / 2 + R, cr = w / 2 - R;
  s.moveTo(-w / 2, y0); s.lineTo(-w / 2, hs);
  s.absarc(cl, hs, R, PI, Math.acos(-cl / R), true);
  s.absarc(cr, hs, R, Math.acos(-cr / R), 0, true);
  s.lineTo(w / 2, y0); s.lineTo(-w / 2, y0);
  return s;
}
const archApex = (w, hs, R = 0.8 * w) => hs + Math.sqrt(R * R - (R - w / 2) ** 2);
function giltFrame(parent, w, h, tex, x, y, z, ry = 0) {
  const f = new THREE.Group(); f.position.set(x, y, z); f.rotation.y = ry; parent.add(f);
  box(w + 0.2, h + 0.2, 0.06, M.gilt, 0, 0, 0.03, f);
  box(w + 0.06, h + 0.06, 0.07, M.bronze, 0, 0, 0.035, f);
  const art = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.75 }));
  art.position.z = 0.072; f.add(art);
  return f;
}
function buildRoom() {
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(RX * 2, RZ * 2), M.floor);
  floor.rotation.x = -PI / 2; scene.add(floor);
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(RX * 2, RZ * 2), M.ceiling);
  ceil.rotation.x = PI / 2; ceil.position.y = RH; scene.add(ceil);
  const panelC = panelCanvas();
  const walls = [
    { w: RX * 2, pos: [0, RH / 2, -RZ], ry: 0 },
    { w: RX * 2, pos: [0, RH / 2, RZ], ry: PI },
    { w: RZ * 2, pos: [-RX, RH / 2, 0], ry: PI / 2 },
    { w: RZ * 2, pos: [RX, RH / 2, 0], ry: -PI / 2 },
  ];
  for (const wl of walls) {
    const mat = new THREE.MeshStandardMaterial({ map: texFrom(panelC, [wl.w / 1.25, 1]), roughness: 0.5 });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(wl.w, RH), mat);
    m.position.set(...wl.pos); m.rotation.y = wl.ry; scene.add(m);
    const g = new THREE.Group(); g.position.set(wl.pos[0], 0, wl.pos[2]); g.rotation.y = wl.ry; scene.add(g);
    box(wl.w, 0.2, 0.06, M.oakDark, 0, 0.1, 0.03, g);                 // skirting
    box(wl.w, 0.06, 0.07, M.walnut, 0, 1.08, 0.035, g);               // chair rail
    box(wl.w, 0.26, 0.18, M.plaster, 0, RH - 0.13, 0.09, g);          // plaster cornice
    box(wl.w, 0.025, 0.025, M.gilt, 0, RH - 0.27, 0.17, g);           // gilt bead
  }
  for (const [x, z, w, d] of [[-0.4, 0.2, 6.2, 4.1], [2.6, 3.5, 2.8, 1.9]]) {
    const rug = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshStandardMaterial({ map: texFrom(rugCanvas()), roughness: 1 }));
    rug.rotation.x = -PI / 2; rug.position.set(x, 0.004 + (x > 0 ? 0.002 : 0), z); scene.add(rug);
  }
  scene.add(new THREE.HemisphereLight(0xffe2b8, 0x3a2414, 1.25));
  const sun = new THREE.DirectionalLight(0xffcf94, 2.2);
  sun.position.set(1.2, 7, 12); sun.target.position.set(0, 0, -1); scene.add(sun, sun.target);
}

// ---------- Gothic windows with shafts of afternoon sun ---------------------
let rain;   // kept as the name the main loop ticks
function buildWindow() {
  const W = 1.5, HS = 1.95, SILL = 0.85, apex = archApex(W, HS);
  const glassTex = texFrom(windowCanvas());
  const sunDir = new THREE.Vector3(-0.12, -0.5, -0.86).normalize();
  const beams = [];
  const curtTex = texFrom(makeCanvas(256, 64, (c, w, h) => { for (let x = 0; x < w; x++) { const v = 0.5 + 0.5 * Math.sin(x * 0.22); c.fillStyle = `rgb(${18 + v * 26},${26 + v * 30},${22 + v * 22})`; c.fillRect(x, 0, 1, h); } }));
  const curt = new THREE.MeshStandardMaterial({ map: curtTex, roughness: 1 });
  for (const cx of [-2.6, 2.6]) {
    const g = new THREE.Group(); g.position.set(cx, SILL, RZ - 0.01); g.rotation.y = PI; scene.add(g);
    const glass = new THREE.Mesh(planarUV(new THREE.ShapeGeometry(archShape(W, HS), 24), -W / 2, 0, W, apex),
      new THREE.MeshBasicMaterial({ map: glassTex, color: 0xf0e2c8, toneMapped: false, fog: false }));
    glass.position.z = 0.004; g.add(glass);
    const frameShape = archShape(W + 0.26, HS, 0.8 * (W + 0.26), -0.13);
    frameShape.holes.push(archShape(W, HS));
    const frame = new THREE.Mesh(new THREE.ExtrudeGeometry(frameShape, { depth: 0.28, bevelEnabled: false, curveSegments: 24 }), M.oakDark);
    g.add(frame);
    box(0.06, apex, 0.08, M.oakDark, 0, apex / 2, 0.04, g);                // central mullion
    box(W, 0.06, 0.08, M.oakDark, 0, HS * 0.62, 0.04, g);                  // transom
    box(W + 0.5, 0.07, 0.38, M.walnut, 0, -0.04, 0.2, g);                  // sill
    const ch = apex + 0.15 + SILL;
    for (const s of [-1, 1]) box(0.5, ch, 0.12, curt, s * (W / 2 + 0.36), ch / 2 - SILL, 0.34, g);
    cyl(0.025, 0.025, W + 1.7, M.brass, 0, apex + 0.15, 0.34, g).rotation.z = PI / 2;
    // a shaft of light through the haze, landing on the floor as a bright patch
    const top = new THREE.Vector3(cx, SILL + HS * 0.7, RZ - 0.05);
    const L = top.y / -sunDir.y;
    const beamMat = new THREE.MeshBasicMaterial({ map: BEAM, color: 0xffe2b4, transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.8, L, 4, 1, true).rotateY(PI / 4), beamMat);
    beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), sunDir.clone().negate());
    beam.position.copy(top).addScaledVector(sunDir, L / 2); scene.add(beam);
    const hit = top.clone().addScaledVector(sunDir, L);
    const patch = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 2.6), new THREE.MeshBasicMaterial({ map: PATCH, transparent: true, opacity: 0.38, blending: THREE.AdditiveBlending, depthWrite: false }));
    patch.rotation.x = -PI / 2; patch.position.set(hit.x, 0.012, hit.z + 0.5); scene.add(patch);
    beams.push(beamMat);
  }
  rain = { tick(t = 0) { beams.forEach((m, i) => { m.opacity = 0.2 * (0.85 + 0.15 * Math.sin(t * 0.35 + i * 2)); }); } };
}

// ---------- bookcases -------------------------------------------------------
const SHELF_YS = [0.12, 0.7, 1.28, 1.86, 2.44];
function makeCase({ W = 2.6, H = 3.1, D = 0.38, ys = SHELF_YS, mat = M.oak, glass = false } = {}) {
  const g = new THREE.Group();
  const t = 0.06;
  box(t, H, D, mat, -W / 2 + t / 2, H / 2, 0, g);
  box(t, H, D, mat, W / 2 - t / 2, H / 2, 0, g);
  box(W, H, 0.02, M.oakDark, 0, H / 2, -D / 2 + 0.01, g);
  box(W, 0.12, D, mat, 0, 0.06, 0, g);
  box(W + 0.16, 0.16, D + 0.1, M.oakDark, 0, H + 0.08, 0.03, g);       // crown
  box(W + 0.04, 0.03, D + 0.04, M.walnut, 0, H - 0.015, 0.01, g);
  const tops = [];
  for (const y of ys) { box(W - t * 2, 0.035, D - 0.02, mat, 0, y + 0.0175, 0.01, g); tops.push(y + 0.035); }
  for (let i = 0; i < ys.length; i++) box(W - t * 2, 0.025, 0.02, M.walnut, 0, ys[i] + 0.022, D / 2 + 0.005, g); // shelf lips
  if (glass) {
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(W / 2 - 0.08, H - 0.3), M.glass);
    for (const s of [-1, 1]) {
      const p = pane.clone(); p.position.set(s * (W / 4), H / 2 + 0.05, D / 2 + 0.02); g.add(p);
      box(0.04, H - 0.26, 0.03, M.oakDark, s * (W / 2 - 0.06), H / 2 + 0.05, D / 2 + 0.02, g);
      box(W / 2 - 0.04, 0.04, 0.03, M.oakDark, s * (W / 4), 0.22, D / 2 + 0.02, g);
      box(W / 2 - 0.04, 0.04, 0.03, M.oakDark, s * (W / 4), H - 0.1, D / 2 + 0.02, g);
      cyl(0.012, 0.012, 0.03, M.brass, s * 0.06, H / 2, D / 2 + 0.05, g).rotation.x = PI / 2;
    }
    box(0.03, H - 0.26, 0.03, M.oakDark, 0, H / 2 + 0.05, D / 2 + 0.02, g);
  }
  return { group: g, W, H, D, tops };
}
function plaque(group, text, W, y, z) {
  const c = makeCanvas(1024, 160, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, '#d9b462'); gr.addColorStop(0.5, '#a57a2f'); gr.addColorStop(1, '#6e4e1b');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#3d2a0e'; g.lineWidth = 6; g.strokeRect(10, 10, w - 20, h - 20);
    g.fillStyle = '#3d2a0e'; [[24, 24], [w - 24, 24], [24, h - 24], [w - 24, h - 24]].forEach(([x, yy]) => { g.beginPath(); g.arc(x, yy, 6, 0, PI * 2); g.fill(); });
    let fs = 76; g.font = `${fs}px "IM Fell English SC", serif`;
    while (g.measureText(text).width > w - 120 && fs > 30) { fs -= 2; g.font = `${fs}px "IM Fell English SC", serif`; }
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = 'rgba(255,235,180,.5)'; g.fillText(text, w / 2 + 1, h / 2 + 3);
    g.fillStyle = '#2e1f08'; g.fillText(text, w / 2, h / 2 + 2);
  });
  const pw = Math.min(W * 0.8, 2.0);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(pw, pw * 160 / 1024), new THREE.MeshStandardMaterial({ map: texFrom(c), metalness: 0.6, roughness: 0.4 }));
  m.position.set(0, y, z); group.add(m); return m;
}

function placeOnWall(group, wall, at, D) {
  const cfg = {
    back: { p: [at, -RZ], ry: 0 }, front: { p: [-at, RZ], ry: PI },
    left: { p: [-RX, at], ry: PI / 2 }, right: { p: [RX, -at], ry: -PI / 2 },
  }[wall];
  const n = [Math.sin(cfg.ry), Math.cos(cfg.ry)];
  group.position.set(cfg.p[0] + n[0] * D / 2, 0, cfg.p[1] + n[1] * D / 2);
  group.rotation.y = cfg.ry;
  scene.add(group);
}

// ---------- books ----------------------------------------------------------
const LEATHERS = ['#5c1a17', '#2e3f2a', '#1f2b44', '#6a4a2a', '#2a1d16', '#7a5a1e', '#4a2240', '#33302c', '#7b2f1d', '#24413f', '#5b3a1a', '#3d1f2e'];
const texCache = new Map();

function dims(b) {
  const r = rng(hash(b.title + b.author));
  const pages = b.pages || 180 + Math.floor(r() * 260);
  const t = clamp(0.02 + pages * 0.0001, 0.028, 0.085);
  const h = 0.25 + r() * 0.08 + (pages > 420 ? 0.02 : 0);
  const d = 0.15 + h * 0.2;
  const color = LEATHERS[hash(b.title) % LEATHERS.length];
  const bands = 2 + (hash(b.author) % 3);
  const labelled = hash(b.title + 'l') % 3 === 0;
  return { pages, t, h, d, color, bands, labelled, r };
}
function fitFont(g, text, family, start, maxW, min = 8) {
  let fs = start; g.font = `${fs}px ${family}`;
  while (g.measureText(text).width > maxW && fs > min) { fs -= 1; g.font = `${fs}px ${family}`; }
  return fs;
}
function wrapLines(g, text, maxW) {
  const words = text.split(' '); const lines = []; let line = '';
  for (const w of words) { const t = line ? line + ' ' + w : w; if (g.measureText(t).width > maxW && line) { lines.push(line); line = w; } else line = t; }
  if (line) lines.push(line); return lines;
}
const GILT = '#d6aa52';
function leatherBase(g, w, h, color, r) {
  g.fillStyle = color; g.fillRect(0, 0, w, h);
  grain(g, w, h, (w * h) / 40, 0.12, 0.04, r);
  for (let i = 0; i < 14; i++) { g.fillStyle = `rgba(0,0,0,${0.05 * r()})`; g.beginPath(); g.ellipse(r() * w, r() * h, 10 + r() * 40, 6 + r() * 30, r() * 3, 0, PI * 2); g.fill(); }
}
function spineCanvas(b, D) {
  const W = 96, H = Math.round(clamp(W * D.h / D.t, 300, 1024));
  return makeCanvas(W, H, (g) => {
    leatherBase(g, W, H, D.color, rng(hash(b.title) + 3));
    const sh = g.createLinearGradient(0, 0, W, 0);
    sh.addColorStop(0, 'rgba(0,0,0,.45)'); sh.addColorStop(0.45, 'rgba(255,230,190,.10)'); sh.addColorStop(1, 'rgba(0,0,0,.5)');
    g.fillStyle = sh; g.fillRect(0, 0, W, H);
    const bandAt = (y) => {
      g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(0, y - 6, W, 12);
      g.fillStyle = 'rgba(255,230,180,.12)'; g.fillRect(0, y - 6, W, 3);
      g.fillStyle = GILT; g.fillRect(0, y - 9, W, 2); g.fillRect(0, y + 8, W, 2);
    };
    const top = [0.05, 0.11, 0.17].slice(0, D.bands - 1), bot = [0.95, 0.89];
    top.forEach((f) => bandAt(H * f)); bandAt(H * bot[0]); if (D.bands > 2) bandAt(H * bot[1]);
    const t0 = H * (top[top.length - 1] + 0.035), t1 = H * 0.72;
    if (D.labelled) { g.fillStyle = shade(D.color, -0.08); g.fillRect(8, t0, W - 16, t1 - t0); g.strokeStyle = GILT; g.lineWidth = 2; g.strokeRect(12, t0 + 4, W - 24, t1 - t0 - 8); }
    g.save(); g.translate(W / 2, 0); g.rotate(PI / 2);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    const title = b.title.toUpperCase();
    fitFont(g, title, '"IM Fell English SC", serif', Math.round(W * 0.5), (t1 - t0) * 0.9, 10);
    g.fillStyle = 'rgba(0,0,0,.6)'; g.fillText(title, (t0 + t1) / 2 + 1, 2);
    g.fillStyle = GILT; g.fillText(title, (t0 + t1) / 2, 0);
    const a0 = H * 0.76, a1 = H * (D.bands > 2 ? 0.86 : 0.92);
    fitFont(g, b.author, '"IM Fell English", serif', Math.round(W * 0.34), (a1 - a0) * 0.95, 8);
    g.fillStyle = GILT; g.fillText(b.author, (a0 + a1) / 2, 0);
    g.restore();
  });
}
function coverCanvas(b, D, back = false) {
  const W = 320, H = 480;
  return makeCanvas(W, H, (g) => {
    leatherBase(g, W, H, D.color, rng(hash(b.title) + (back ? 9 : 5)));
    const v = g.createRadialGradient(W / 2, H / 2, 60, W / 2, H / 2, 300);
    v.addColorStop(0, 'rgba(255,230,190,.06)'); v.addColorStop(1, 'rgba(0,0,0,.45)');
    g.fillStyle = v; g.fillRect(0, 0, W, H);
    g.strokeStyle = GILT; g.lineWidth = 3; g.strokeRect(18, 18, W - 36, H - 36); g.lineWidth = 1; g.strokeRect(28, 28, W - 56, H - 56);
    g.fillStyle = GILT;
    [[28, 28], [W - 28, 28], [28, H - 28], [W - 28, H - 28]].forEach(([x, y]) => { g.save(); g.translate(x, y); g.rotate(PI / 4); g.fillRect(-6, -6, 12, 12); g.restore(); });
    g.textAlign = 'center'; g.textBaseline = 'middle';
    if (back) { g.font = '40px "IM Fell English", serif'; g.fillText('❦', W / 2, H / 2); return; }
    g.font = '34px "IM Fell English SC", serif';
    const lines = wrapLines(g, b.title, W - 90);
    const fs = lines.length > 3 ? 28 : 34; g.font = `${fs}px "IM Fell English SC", serif`;
    const L = wrapLines(g, b.title, W - 90);
    L.forEach((ln, i) => { g.fillStyle = 'rgba(0,0,0,.55)'; g.fillText(ln, W / 2 + 1, 150 + i * fs * 1.15 - (L.length - 1) * fs * 0.4 + 2); g.fillStyle = GILT; g.fillText(ln, W / 2, 150 + i * fs * 1.15 - (L.length - 1) * fs * 0.4); });
    g.font = '30px "IM Fell English", serif'; g.fillText('❦', W / 2, 285);
    fitFont(g, b.author, 'italic 0 "IM Fell English", serif'.replace('italic 0 ', ''), 22, W - 80);
    g.font = g.font.replace(/^(\d+px)/, 'italic $1'); g.fillText(b.author, W / 2, 370);
  });
}
const PAGES_TEX = texFrom(makeCanvas(64, 64, (g, w, h) => {
  g.fillStyle = '#e4d6b4'; g.fillRect(0, 0, w, h);
  for (let x = 0; x < w; x += 2) { g.fillStyle = `rgba(120,95,60,${0.08 + Math.random() * 0.12})`; g.fillRect(x, 0, 1, h); }
}));
function bookTextures(b, D) {
  const key = `${b.title}|${b.author}|${D.pages}`;
  if (!texCache.has(key)) {
    const coverC = coverCanvas(b, D);
    texCache.set(key, { spine: texFrom(spineCanvas(b, D)), cover: texFrom(coverC), back: texFrom(coverCanvas(b, D, true)), coverURL: coverC.toDataURL('image/jpeg', 0.85) });
  }
  return texCache.get(key);
}
// Box faces: +x front cover, -x back cover, +y/-y page tops, +z spine, -z fore-edge.
function makeBookMesh(b) {
  const D = dims(b), T = bookTextures(b, D);
  const mat = (map) => new THREE.MeshStandardMaterial({ map, roughness: 0.62, metalness: 0.05 });
  const pages = new THREE.MeshStandardMaterial({ map: PAGES_TEX, roughness: 0.95 });
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(D.t, D.h, D.d), [mat(T.cover), mat(T.back), pages, pages, mat(T.spine), pages]);
  mesh.userData.bookId = b.id; mesh.userData.dims = D;
  return mesh;
}
function pageTextTexture(header, seed) {
  const r = rng(seed);
  return texFrom(makeCanvas(256, 384, (g, w, h) => {
    g.fillStyle = '#eadcba'; g.fillRect(0, 0, w, h);
    const v = g.createRadialGradient(w / 2, h / 2, 40, w / 2, h / 2, 260); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(110,70,20,.25)');
    g.fillStyle = v; g.fillRect(0, 0, w, h);
    g.fillStyle = '#3a2a1a'; g.font = 'italic 12px "IM Fell English", serif'; g.textAlign = 'center'; g.fillText(header, w / 2, 26);
    g.fillStyle = 'rgba(40,28,16,.55)';
    for (let y = 46; y < h - 30; y += 9) { let x = 22; while (x < w - 26) { const ww = 6 + r() * 26; if (x + ww > w - 22) break; g.fillRect(x, y, ww, 3); x += ww + 4; } if (r() < 0.08) y += 6; }
  }));
}
function makeOpenBook(b) {
  const D = dims(b); const g = new THREE.Group();
  const prog = b.pages && b.page ? clamp(b.page / D.pages, 0.04, 0.96) : 0.42;
  const w = D.d;
  const leather = new THREE.MeshStandardMaterial({ map: bookTextures(b, D).back, roughness: 0.6 });
  const cream = new THREE.MeshStandardMaterial({ map: PAGES_TEX, roughness: 0.95 });
  const board = new THREE.Mesh(new THREE.BoxGeometry(2 * w + 0.03, 0.006, D.h + 0.016), leather); board.position.y = 0.003; g.add(board);
  const halves = [[-1, Math.max(0.004, D.t * prog), b.title], [1, Math.max(0.004, D.t * (1 - prog)), b.author]];
  for (const [s, th, head] of halves) {
    const top = new THREE.MeshStandardMaterial({ map: pageTextTexture(head, hash(b.title) + s), roughness: 0.95 });
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, th, D.h), [cream, cream, top, cream, cream, cream]);
    m.position.set(s * (w / 2 + 0.003), 0.006 + th / 2 + 0.004, 0); m.rotation.z = s * 0.06; g.add(m);
  }
  const ribbon = box(0.012, 0.001, 0.3, new THREE.MeshStandardMaterial({ color: 0x8a1c18, roughness: 0.7 }), 0.03, D.t * 0.6 + 0.012, D.h / 2 - 0.07, g);
  ribbon.rotation.x = 0.02;
  g.traverse((o) => { o.userData.bookId = b.id; });
  return g;
}

// ---------- ornaments for empty shelf space --------------------------------
const V2 = (pts) => pts.map(([a, b]) => new THREE.Vector2(a, b));
const VASE_GEO = new THREE.LatheGeometry(V2([[0, 0], [0.035, 0], [0.045, 0.03], [0.062, 0.08], [0.056, 0.13], [0.03, 0.17], [0.024, 0.2], [0.036, 0.225], [0, 0.225]]), 24);
const URN_GEO = new THREE.LatheGeometry(V2([[0, 0], [0.04, 0], [0.03, 0.03], [0.07, 0.09], [0.075, 0.14], [0.05, 0.19], [0.055, 0.21], [0, 0.21]]), 24);
const LEAF_GEO = new THREE.IcosahedronGeometry(0.03, 0);
function ornament(parent, kind, x, y, z) {
  if (kind === 0) { // hourglass
    cyl(0.05, 0.05, 0.012, M.walnut, x, y + 0.006, z, parent); cyl(0.05, 0.05, 0.012, M.walnut, x, y + 0.2, z, parent);
    const gl = new THREE.MeshStandardMaterial({ color: 0xd8c8a0, transparent: true, opacity: 0.35, roughness: 0.1 });
    cyl(0.005, 0.04, 0.09, gl, x, y + 0.06, z, parent); cyl(0.04, 0.005, 0.09, gl, x, y + 0.15, z, parent);
    cyl(0.003, 0.03, 0.04, new THREE.MeshStandardMaterial({ color: 0xc9a46a }), x, y + 0.035, z, parent);
    for (const a of [0, 2.1, 4.2]) cyl(0.004, 0.004, 0.19, M.brass, x + Math.cos(a) * 0.045, y + 0.103, z + Math.sin(a) * 0.045, parent);
  } else if (kind === 1) { // blue-and-white vase
    const v = new THREE.Mesh(VASE_GEO, M.porcelain); v.position.set(x, y, z); v.scale.setScalar(1.3); parent.add(v);
  } else if (kind === 2) { // scrolls
    for (let i = 0; i < 3; i++) { const c = cyl(0.022, 0.022, 0.26, M.paper, x, y + 0.022 + (i === 2 ? 0.038 : 0), z + (i === 2 ? 0 : (i - 0.5) * 0.046), parent); c.rotation.z = PI / 2; }
  } else if (kind === 3) { // small globe
    cyl(0.04, 0.05, 0.02, M.walnut, x, y + 0.01, z, parent); cyl(0.006, 0.006, 0.05, M.brass, x, y + 0.04, z, parent);
    const s = new THREE.Mesh(new THREE.SphereGeometry(0.07, 24, 16), globeMat()); s.position.set(x, y + 0.12, z); s.rotation.z = 0.4; parent.add(s);
  } else if (kind === 4) { // trailing potted plant
    cyl(0.05, 0.04, 0.09, M.porcelain, x, y + 0.045, z, parent);
    const r = rng(hash(`${x}${y}`));
    for (let i = 0; i < 14; i++) { const l = new THREE.Mesh(LEAF_GEO, M.leaf); l.position.set(x + (r() - 0.5) * 0.14, y + 0.1 + r() * 0.12, z + (r() - 0.5) * 0.12); l.rotation.set(r() * 3, r() * 3, 0); l.scale.set(1, 0.4, 1.4); parent.add(l); }
    for (let k = 0; k < 2; k++) for (let i = 0; i < 6; i++) { const l = new THREE.Mesh(LEAF_GEO, M.leaf); l.position.set(x + (k ? 0.06 : -0.05) + i * 0.004, y + 0.08 - i * 0.05, z + 0.07); l.scale.set(0.7, 0.35, 1); l.rotation.set(r() * 3, r() * 3, 0); parent.add(l); }
  } else if (kind === 5) { // bronze bust
    box(0.09, 0.04, 0.08, M.marble, x, y + 0.02, z, parent);
    const chest = new THREE.Mesh(new THREE.SphereGeometry(0.07, 20, 14), M.bronze); chest.scale.set(1.25, 0.75, 0.65); chest.position.set(x, y + 0.1, z); parent.add(chest);
    cyl(0.02, 0.025, 0.05, M.bronze, x, y + 0.165, z, parent);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.042, 20, 14), M.bronze); head.scale.set(0.9, 1.15, 1); head.position.set(x, y + 0.22, z); parent.add(head);
  } else if (kind === 6) { // urn
    const v = new THREE.Mesh(URN_GEO, M.bronze); v.position.set(x, y, z); parent.add(v);
  } else { // brass-bound box
    box(0.2, 0.09, 0.13, M.walnut, x, y + 0.045, z, parent); box(0.205, 0.012, 0.135, M.brass, x, y + 0.09, z, parent);
    box(0.02, 0.03, 0.005, M.brass, x, y + 0.07, z + 0.067, parent);
  }
}
let _globeMat;
function globeMat() {
  if (_globeMat) return _globeMat;
  const r = rng(42);
  _globeMat = new THREE.MeshStandardMaterial({ roughness: 0.6, map: texFrom(makeCanvas(512, 256, (g, w, h) => {
    g.fillStyle = '#c8b27e'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#7d6a3e';
    for (let i = 0; i < 9; i++) { const cx = r() * w, cy = 40 + r() * (h - 80); g.beginPath(); for (let a = 0; a < PI * 2; a += 0.3) { const rr = 20 + r() * 40; g.lineTo(cx + Math.cos(a) * rr * 1.4, cy + Math.sin(a) * rr); } g.fill(); }
    g.strokeStyle = 'rgba(60,40,20,.4)'; for (let x = 0; x < w; x += 32) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); } for (let y = 0; y < h; y += 32) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    grain(g, w, h, 8000, 0.15, 0.05, r);
  })) });
  return _globeMat;
}
function awaitingCard(parent, y, z) {
  const c = makeCanvas(400, 240, (g, w, h) => {
    g.fillStyle = '#e6d6b0'; g.fillRect(0, 0, w, h); grain(g, w, h, 4000, 0.1, 0.05);
    g.strokeStyle = '#6b4a2a'; g.strokeRect(10, 10, w - 20, h - 20);
    g.fillStyle = '#3a2614'; g.textAlign = 'center';
    g.font = 'italic 34px "IM Fell English", serif'; g.fillText('Awaiting its', w / 2, 100); g.fillText('first volume', w / 2, 145);
    g.font = '30px "IM Fell English", serif'; g.fillText('❦', w / 2, 195);
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.18), new THREE.MeshStandardMaterial({ map: texFrom(c), roughness: 1 }));
  m.position.set(0, y + 0.1, z); m.rotation.x = -0.15; parent.add(m);
  box(0.02, 0.1, 0.06, M.walnut, 0, y + 0.05, z - 0.04, parent);
}

// ---------- dynamic layout (rebuilt whenever books change) ------------------
let dynamic = [];          // objects removed on rebuild
const pickables = [];      // meshes carrying userData.bookId
const meshesById = new Map();
let cabinet, tableTop, tableShelf;

function track(obj, parent) { parent.add(obj); dynamic.push(obj); return obj; }
function registerBook(obj) {
  obj.traverse((o) => { if (o.isMesh) { pickables.push(o); const arr = meshesById.get(o.userData.bookId) || []; arr.push(o); meshesById.set(o.userData.bookId, arr); } });
}
function authorKey(b) { const p = b.author.split(' '); return (p[p.length - 1] + ' ' + b.title).toLowerCase(); }

// One grand bookcase on the back wall. Each genre gets its own section (upper row at
// eye level, lower row beneath) with a brass name tag on the shelf edge under it.
// Section widths follow the books, so nothing looks empty.
const ROW_Y = [1.18, 0.64];
function nameTag(parent, text, cw, x, y, z) {
  const tw = Math.min(cw - 0.06, 0.62), th = 0.068;
  const c = makeCanvas(1024, Math.round(1024 * th / tw), (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, '#dcb866'); gr.addColorStop(0.55, '#a87c31'); gr.addColorStop(1, '#73521d');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#3d2a0e'; g.lineWidth = 5; g.strokeRect(6, 6, w - 12, h - 12);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    fitFont(g, text, '"IM Fell English SC", serif', Math.round(h * 0.62), w - 60, 20);
    g.fillStyle = 'rgba(255,235,180,.5)'; g.fillText(text, w / 2 + 1, h / 2 + 3);
    g.fillStyle = '#2a1b06'; g.fillText(text, w / 2, h / 2 + 2);
  });
  const tx = texFrom(c);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(tw, th), new THREE.MeshStandardMaterial({ map: tx, emissiveMap: tx, emissive: 0xffffff, emissiveIntensity: 0.45, metalness: 0.3, roughness: 0.5 }));
  m.position.set(x, y, z); parent.add(m);
}
// The gilt crest that crowns the bookcase: scrollwork drawn on a transparent canvas.
let _crestTex;
function crestTexture() {
  if (_crestTex) return _crestTex;
  _crestTex = texFrom(makeCanvas(1024, 320, (g, w, h) => {
    g.lineCap = 'round';
    const gold = g.createLinearGradient(0, 0, 0, h); gold.addColorStop(0, '#f0d080'); gold.addColorStop(0.6, '#b8862e'); gold.addColorStop(1, '#7a5418');
    const scroll = (cx, cy, s, dir) => { g.beginPath(); for (let a = 0; a < PI * 2.4; a += 0.08) { const rr = s * (1 - a / (PI * 2.8)); g.lineTo(cx + Math.cos(PI + a * dir) * rr * dir, cy - Math.sin(a) * rr); } g.stroke(); };
    for (const [col, lw] of [['rgba(60,35,5,.7)', 30], [gold, 20]]) {
      g.strokeStyle = col; g.lineWidth = lw;
      for (const s of [-1, 1]) {
        g.beginPath(); g.moveTo(w / 2 + s * 120, h - 30); g.bezierCurveTo(w / 2 + s * 300, h - 30, w / 2 + s * 380, h - 150, w / 2 + s * 470, h - 40); g.stroke();
        scroll(w / 2 + s * 300, h - 140, 70, s);
      }
      g.beginPath(); g.moveTo(w / 2 - 120, h - 30); g.lineTo(w / 2 + 120, h - 30); g.stroke();
    }
    g.fillStyle = gold; g.strokeStyle = 'rgba(60,35,5,.8)'; g.lineWidth = 6;
    g.beginPath(); g.moveTo(w / 2 - 110, 40); g.lineTo(w / 2 + 110, 40); g.lineTo(w / 2 + 110, 170); g.quadraticCurveTo(w / 2, 290, w / 2 - 110, 170); g.closePath(); g.fill(); g.stroke();
    g.beginPath(); g.arc(w / 2, 22, 22, 0, PI * 2); g.fill(); g.stroke();
  }));
  return _crestTex;
}
function buildGrandCase() {
  const D = 0.42, t = 0.06, H = 2.85, BASE = 0.6;
  const groups = state.genres.map((gn) => {
    const books = state.books.filter((b) => b.genre === gn.id && b.status === 'read').sort((a, b) => authorKey(a).localeCompare(authorKey(b)));
    const meshes = books.map(makeBookMesh);
    const total = meshes.reduce((s, m) => s + m.userData.dims.t + 0.003, 0);
    return { gn, meshes, total, need: Math.max(0.66, total + 0.24) };
  });
  const gcols = Math.max(1, Math.ceil(groups.length / 2));
  // genre columns in the middle, a display-only wing column at each end
  const columns = [{ w: 1.1, decor: true },
    ...Array.from({ length: gcols }, (_, c) => ({ w: Math.max(...[groups[c], groups[c + gcols]].filter(Boolean).map((g) => g.need)), rows: [groups[c], groups[c + gcols]] })),
    { w: 1.1, decor: true }];
  const cols = columns.length, colW = columns.map((c) => c.w);
  const W = colW.reduce((a, b) => a + b, 0) + t * (cols + 1);
  const SCALE = 1.15;
  const g = new THREE.Group(); g.position.set(0, 0, -RZ + D * SCALE / 2); g.scale.setScalar(SCALE); track(g, scene);
  const r = rng(77);
  // carcass: panelled cupboard base, lit interior, painted frieze, cornice and gilt crest
  box(W, BASE, D, M.oakDark, 0, BASE / 2, 0, g);
  box(W + 0.08, 0.1, D + 0.06, M.oakDark, 0, 0.05, 0.02, g);
  box(W, H, 0.02, M.interior, 0, H / 2, -D / 2 + 0.01, g);
  box(W + 0.1, 0.3, D + 0.06, M.oakDark, 0, H + 0.15, 0.02, g);
  const frieze = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.04, 0.22), M.painted.clone());
  frieze.material.map = M.painted.map.clone(); frieze.material.map.wrapS = THREE.RepeatWrapping; frieze.material.map.repeat.set(Math.max(1, Math.round(W / 1.2)), 1);
  frieze.position.set(0, H + 0.15, D / 2 + 0.052); g.add(frieze);
  box(W + 0.26, 0.1, D + 0.2, M.walnut, 0, H + 0.35, 0.05, g);
  box(W + 0.2, 0.025, D + 0.16, M.gilt, 0, H + 0.29, 0.05, g);
  const crest = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.37), new THREE.MeshStandardMaterial({ map: crestTexture(), transparent: true, alphaTest: 0.3, metalness: 0.7, roughness: 0.35, emissive: 0x3a2a08 }));
  crest.position.set(0, H + 0.58, D / 2 - 0.02); g.add(crest);
  plaque(g, 'Volumes Read', 1.35, H + 0.15, D / 2 + 0.056);
  // shelves: two book rows (deep lips carry the genre tags) and two display rows above
  for (const y of [BASE + 0.04, ROW_Y[0], 1.72, 2.28]) {
    box(W - 0.02, 0.035, D - 0.02, M.oak, 0, y - 0.0175, 0.01, g);
    const deep = y < 1.5;
    box(W - 0.02, deep ? 0.09 : 0.04, 0.025, M.walnut, 0, y - (deep ? 0.045 : 0.02), D / 2 + 0.0125, g);
    if (!deep) box(W - 0.02, 0.008, 0.01, M.gilt, 0, y - 0.004, D / 2 + 0.026, g);
  }
  const tops = [ROW_Y[1], ROW_Y[0], 1.72, 2.28, H];
  let x = -W / 2;
  for (let c = 0; c <= cols; c++) {
    // divider with a fluted pilaster and gilt capital
    box(t, H - BASE, D, M.oak, x + t / 2, BASE + (H - BASE) / 2, 0, g);
    box(t + 0.03, H - BASE - 0.14, 0.03, M.flute, x + t / 2, BASE + (H - BASE) / 2, D / 2 + 0.015, g);
    box(t + 0.08, 0.08, 0.06, M.gilt, x + t / 2, H - 0.04, D / 2 + 0.02, g);
    box(t + 0.08, 0.06, 0.06, M.gilt, x + t / 2, BASE + 0.03, D / 2 + 0.02, g);
    if (c === cols) break;
    const cw = colW[c], cx = x + t + cw / 2;
    // painted cupboard doors
    for (const s of [-1, 1]) {
      const dx = cx + s * cw / 4;
      box(cw / 2 - 0.025, 0.46, 0.016, M.oak, dx, BASE / 2 + 0.02, D / 2 + 0.008, g);
      const p = new THREE.Mesh(new THREE.PlaneGeometry(cw / 2 - 0.1, 0.36), M.paintedDoor); p.position.set(dx, BASE / 2 + 0.02, D / 2 + 0.017); g.add(p);
      cyl(0.01, 0.01, 0.03, M.brass, cx + s * 0.025, BASE / 2 + 0.02, D / 2 + 0.03, g).rotation.x = PI / 2;
    }
    // little lamps tucked under each shelf, warming the back panel
    for (let k = 0; k < 4; k++) {
      const yTop = tops[k + 1] - 0.036;
      const disc = new THREE.Mesh(new THREE.CircleGeometry(0.02, 12), new THREE.MeshBasicMaterial({ color: 0xfff0c8 })); disc.rotation.x = PI / 2; disc.position.set(cx, yTop - 0.001, 0.08); g.add(disc);
      const wash = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.28 }));
      wash.scale.set(0.5, 0.4, 1); wash.position.set(cx, yTop - 0.12, -D / 2 + 0.04); g.add(wash);
    }
    if (columns[c].decor) {
      for (const y of ROW_Y) for (const k of [-1, 1]) { const h = new THREE.Group(); h.position.x = cx + k * cw * 0.24; g.add(h); ornament(h, Math.floor(r() * 8), 0, y, 0); }
    }
    for (let row = 0; row < 2; row++) {
      const grp = columns[c].rows?.[row]; if (!grp) continue;
      const y = ROW_Y[row];
      nameTag(g, grp.gn.name, cw, cx, y - 0.045, D / 2 + 0.027);
      if (!grp.meshes.length) { const h = new THREE.Group(); h.position.x = cx; g.add(h); awaitingCard(h, y, 0.02); continue; }
      let bx = cx - grp.total / 2;
      bookend(g, bx - 0.004, y, D, -1);
      for (const mesh of grp.meshes) {
        const Dm = mesh.userData.dims;
        mesh.position.set(bx + Dm.t / 2, y + Dm.h / 2, D / 2 - Dm.d / 2 - 0.035);
        mesh.rotation.y = (r() - 0.5) * 0.03;
        g.add(mesh); registerBook(mesh); bx += Dm.t + 0.003;
      }
      bookend(g, bx + 0.004, y, D, 1);
    }
    // curios on the two display rows
    for (const y of [1.72, 2.28]) {
      const n = cw > 0.8 ? 2 : 1;
      for (let k = 0; k < n; k++) {
        const h = new THREE.Group(); h.position.x = cx + (n === 1 ? (r() - 0.5) * cw * 0.3 : (k ? 0.22 : -0.22) * cw); g.add(h);
        ornament(h, Math.floor(r() * 8), 0, y, 0);
      }
    }
    x += t + cw;
  }
  // library ladder hooked onto a brass rail
  box(0.02, 0.02, 0.1, M.brass, -W / 2 + 0.05, H - 0.1, D / 2 + 0.07, g); box(0.02, 0.02, 0.1, M.brass, W / 2 - 0.05, H - 0.1, D / 2 + 0.07, g);
  cyl(0.016, 0.016, W, M.brass, 0, H - 0.1, D / 2 + 0.13, g).rotation.z = PI / 2;
  const L = H, tilt = 0.2;
  const lad = new THREE.Group(); lad.position.set(W / 2 - 0.5, 0, D / 2 + 0.13 + Math.sin(tilt) * (H - 0.1)); lad.rotation.x = -tilt; g.add(lad);
  for (const s of [-1, 1]) { box(0.045, L, 0.06, M.oak, s * 0.22, L / 2, 0, lad); cyl(0.012, 0.012, L * 0.8, M.brass, s * 0.27, L * 0.45, 0.05, lad); }
  for (let y = 0.3; y < L - 0.2; y += 0.3) box(0.44, 0.03, 0.07, M.oak, 0, y, 0, lad);
  box(0.03, 0.06, 0.06, M.brass, -0.22, L - 0.05, -0.04, lad); box(0.03, 0.06, 0.06, M.brass, 0.22, L - 0.05, -0.04, lad);
  return W * SCALE;
}
function shelveInto(info, books, seed, order = [2, 1, 3, 0], decorate = false) {
  const parent = info.group, inner = info.W / 2 - 0.1, cap = inner * 2 - 0.12;
  const r = rng(seed);
  // split into rows that fit, then centre each row between a pair of bookends
  const rows = [[]]; let w = 0;
  for (const b of books) {
    const mesh = makeBookMesh(b); const t = mesh.userData.dims.t + 0.003;
    if (w + t > cap && rows[rows.length - 1].length && rows.length < order.length) { rows.push([]); w = 0; }
    rows[rows.length - 1].push(mesh); w += t;
  }
  const used = new Set();
  rows.forEach((row, ri) => {
    if (!row.length) return;
    const si = order[ri], y = info.tops[si]; used.add(si);
    const total = row.reduce((s, m) => s + m.userData.dims.t + 0.003, 0);
    let x = -total / 2;
    bookend(parent, x - 0.004, y, info.D, -1);
    for (const mesh of row) {
      const D = mesh.userData.dims;
      mesh.position.set(x + D.t / 2, y + D.h / 2, info.D / 2 - D.d / 2 - 0.035);
      mesh.rotation.y = (r() - 0.5) * 0.03;
      track(mesh, parent); registerBook(mesh); x += D.t + 0.003;
    }
    bookend(parent, x + 0.004, y, info.D, 1);
    if (decorate) {   // a curio on each side of the row when there's room
      const room = inner - total / 2 - 0.12;
      if (room > 0.2) for (const s of [-1, 1]) { const h = new THREE.Group(); track(h, parent); ornament(h, Math.floor(r() * 6), s * (total / 2 + 0.06 + room / 2), y, 0); }
    }
  });
  if (!decorate) return used;
  info.tops.forEach((y, i) => {
    if (used.has(i)) return;
    const n = 1 + Math.floor(r() * 2);
    for (let k = 0; k < n; k++) {
      const holder = new THREE.Group(); track(holder, parent);
      const ox = (n === 1 ? (r() - 0.5) * 0.6 : (k === 0 ? -0.4 : 0.35)) * (info.W / 2);
      ornament(holder, Math.floor(r() * 6), ox, y, 0.0);
    }
  });
  return used;
}
function bookend(parent, x, y, D, side) {
  const g = new THREE.Group(); track(g, parent);
  box(0.012, 0.2, 0.13, M.brass, x + side * 0.006, y + 0.1, D / 2 - 0.1, g);
  box(0.09, 0.006, 0.13, M.brass, x + side * 0.05, y + 0.003, D / 2 - 0.1, g);
}

function rebuildBooks() {
  for (const o of dynamic) { o.parent && o.parent.remove(o); o.traverse((c) => { if (c.isMesh) c.geometry.dispose(); }); }
  dynamic = []; pickables.length = 0; meshesById.clear();
  const W = buildGrandCase();
  for (const s of sconces) s.position.x = Math.sign(s.position.x) * (W / 2 + 0.45);
  // cabinet: unread, not up next
  const unread = state.books.filter((b) => b.status === 'unread' && !b.upNext).sort((a, b) => authorKey(a).localeCompare(authorKey(b)));
  shelveInto(cabinet, unread, 99, [2, 1, 3, 0], false);
  // reading table
  const reading = state.books.filter((b) => b.status === 'reading');
  reading.forEach((b, i) => {
    if (i === 0) {
      const ob = makeOpenBook(b); ob.position.set(0.05, 0, 0.0); ob.rotation.y = PI + 0.08;
      track(ob, tableTop); registerBook(ob);
    } else {
      const m = makeBookMesh(b); const D = m.userData.dims;
      m.rotation.set(0, 0, PI / 2); m.rotateX(0);
      const g = new THREE.Group(); g.rotation.y = -0.35 + i * 0.5; g.position.set(0.55 + (i - 1) * 0.06, D.t / 2 + (i - 1) * 0.08, 0.12 - (i - 1) * 0.05);
      g.add(m); track(g, tableTop); registerBook(m); applyRealCover(m, b);
    }
  });
  // up next: stacked under the table
  let sy = 0;
  state.books.filter((b) => b.status === 'unread' && b.upNext).forEach((b, i) => {
    const m = makeBookMesh(b); const D = m.userData.dims;
    m.rotation.set(0, 0, PI / 2);
    const g = new THREE.Group(); g.position.set(-0.25, sy + D.t / 2, 0); g.rotation.y = (hash(b.id) % 100) / 100 * 0.5 - 0.25;
    g.add(m); track(g, tableShelf); registerBook(m); sy += D.t + 0.002;
  });
  updateLedgerLine();
  if (boardTex) { boardTex.image = drawBoardCanvas(state, (b) => dims(b).color); boardTex.needsUpdate = true; }
}

// ---------- furniture -------------------------------------------------------
const CANDLESTICK_GEO = new THREE.LatheGeometry(V2([[0, 0], [0.05, 0], [0.05, 0.012], [0.022, 0.03], [0.014, 0.08], [0.024, 0.1], [0.012, 0.16], [0.02, 0.2], [0.032, 0.21], [0.032, 0.222], [0, 0.222]]), 20);
function candlestick(parent, x, y, z, { lit = true, light = false, intensity = 4 } = {}) {
  const c = new THREE.Mesh(CANDLESTICK_GEO, M.brass); c.position.set(x, y, z); parent.add(c);
  cyl(0.013, 0.014, 0.11, M.wax, x, y + 0.277, z, parent);
  if (lit) flame(parent, x, y + 0.333, z, { light, intensity, distance: 4.5, size: 0.04 });
}
// A deep-green tufted leather wingback with carved mahogany feet.
function wingback(x, z, ry) {
  const c = new THREE.Group(); c.position.set(x, 0, z); c.rotation.y = ry; scene.add(c);
  for (const [lx, lz] of [[-0.33, -0.3], [0.33, -0.3], [-0.33, 0.3], [0.33, 0.3]]) { const l = cyl(0.032, 0.02, 0.2, M.oak, lx, 0.1, lz, c); l.rotation.x = lz > 0 ? -0.15 : 0.12; }
  box(0.84, 0.05, 0.76, M.oak, 0, 0.2, 0, c);
  box(0.8, 0.24, 0.74, M.leatherPlain, 0, 0.34, 0, c);
  box(0.6, 0.1, 0.6, M.leather, 0, 0.51, 0.05, c);
  box(0.8, 0.92, 0.16, M.leather, 0, 0.92, -0.3, c);
  const crest = cyl(0.4, 0.4, 0.16, M.leather, 0, 1.36, -0.3, c, 28); crest.rotation.x = PI / 2; crest.scale.set(1, 1, 0.3);
  const top = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.018, 8, 16, PI), M.oak); top.position.set(0, 1.49, -0.24); c.add(top);
  for (const s of [-1, 1]) {
    const wing = box(0.1, 0.55, 0.42, M.leather, s * 0.38, 0.98, -0.12, c); wing.rotation.y = s * 0.22;
    const arm = cyl(0.075, 0.075, 0.66, M.leatherPlain, s * 0.37, 0.62, 0.03, c); arm.rotation.x = PI / 2;
    box(0.12, 0.24, 0.66, M.leatherPlain, s * 0.37, 0.5, 0.03, c);
    const cap = cyl(0.08, 0.08, 0.03, M.oak, s * 0.37, 0.62, 0.37, c); cap.rotation.x = PI / 2;
  }
  return c;
}
function buildCabinet() {
  cabinet = makeCase({ W: 2.0, H: 2.5, D: 0.42, ys: [0.12, 0.62, 1.12, 1.62], mat: M.oak, glass: true });
  placeOnWall(cabinet.group, 'right', -3.2, cabinet.D);
  const cg = cabinet.group;
  const fr = new THREE.Mesh(new THREE.PlaneGeometry(cabinet.W + 0.1, 0.14), M.painted); fr.position.set(0, cabinet.H + 0.08, cabinet.D / 2 + 0.082); cg.add(fr);
  box(1.6, 0.26, 0.04, M.oakDark, 0, cabinet.H + 0.3, cabinet.D / 2 - 0.06, cg);
  plaque(cg, 'Yet to be Read', 1.7, cabinet.H + 0.3, cabinet.D / 2 - 0.035);
  for (const s of [-1, 1]) { box(0.08, 0.07, 0.06, M.gilt, s * (cabinet.W / 2 - 0.03), cabinet.H - 0.04, cabinet.D / 2 + 0.02, cg); box(0.04, cabinet.H - 0.2, 0.02, M.flute, s * (cabinet.W / 2 - 0.03), cabinet.H / 2, cabinet.D / 2 + 0.01, cg); }
  candlestick(cg, -0.7, cabinet.H + 0.16, 0.05, { light: true, intensity: 5 });
  ornament(cg, 1, 0.7, cabinet.H + 0.16, 0.05);
  box(cabinet.W - 0.2, 0.02, cabinet.D - 0.06, M.oakDark, 0, 2.12, 0, cg);
}
// The carved writing desk by the Gothic window: papers, quill, candlesticks, a globe and a brass reading lamp.
function buildTable() {
  const g = new THREE.Group(); g.position.set(2.6, 0, 3.75); scene.add(g);
  const legGeo = new THREE.LatheGeometry(V2([[0, 0], [0.03, 0], [0.036, 0.04], [0.024, 0.1], [0.042, 0.2], [0.046, 0.32], [0.03, 0.42], [0.04, 0.5], [0.03, 0.56], [0.042, 0.6], [0.042, 0.645], [0, 0.645]]), 18);
  for (const [x, z] of [[-0.78, -0.36], [0.78, -0.36], [-0.78, 0.36], [0.78, 0.36]]) { const l = new THREE.Mesh(legGeo, M.oak); l.position.set(x, 0, z); g.add(l); }
  box(1.72, 0.045, 0.87, M.oak, 0, 0.7675, 0, g);
  box(1.74, 0.012, 0.89, M.gilt, 0, 0.742, 0, g);
  box(1.62, 0.1, 0.8, M.oakDark, 0, 0.69, 0, g);
  for (const dx of [-0.52, 0, 0.52]) { box(0.48, 0.075, 0.012, M.carvedSmall, dx, 0.69, -0.405, g); cyl(0.012, 0.012, 0.025, M.brass, dx, 0.69, -0.418, g).rotation.x = PI / 2; }
  box(1.5, 0.03, 0.68, M.oak, 0, 0.17, 0, g);                                   // stretcher shelf for "up next"
  // raised gallery at the back with little drawers and a gilt rail
  box(1.5, 0.2, 0.18, M.oak, 0, 0.89, 0.31, g);
  for (let i = 0; i < 4; i++) { const dx = -0.54 + i * 0.36; box(0.3, 0.13, 0.01, M.carvedSmall, dx, 0.88, 0.215, g); cyl(0.008, 0.008, 0.02, M.brass, dx, 0.88, 0.205, g).rotation.x = PI / 2; }
  box(1.52, 0.015, 0.2, M.gilt, 0, 0.997, 0.31, g);
  tableTop = new THREE.Group(); tableTop.position.set(0, 0.79, 0); g.add(tableTop);
  tableShelf = new THREE.Group(); tableShelf.position.set(0, 0.185, 0); g.add(tableShelf);
  // candlesticks and a desk globe on the gallery
  candlestick(g, -0.3, 1.0, 0.31, { light: true, intensity: 4 }); candlestick(g, 0.25, 1.0, 0.31);
  const gl = new THREE.Group(); gl.position.set(0.6, 1.005, 0.31); g.add(gl);
  cyl(0.06, 0.07, 0.02, M.walnut, 0, 0.01, 0, gl); cyl(0.008, 0.008, 0.08, M.brass, 0, 0.06, 0, gl);
  const gs = new THREE.Mesh(new THREE.SphereGeometry(0.1, 28, 20), globeMat()); gs.position.y = 0.2; gs.rotation.z = 0.4; gl.add(gs);
  const mer = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.006, 6, 32), M.brass); mer.position.y = 0.2; mer.rotation.z = 0.4; gl.add(mer);
  // brass swing-arm lamp with a parchment shade
  const lamp = new THREE.Group(); lamp.position.set(-0.72, 0.79, 0.05); g.add(lamp);
  cyl(0.07, 0.08, 0.02, M.brass, 0, 0.01, 0, lamp); cyl(0.008, 0.008, 0.46, M.brass, 0, 0.24, 0, lamp);
  const arm = cyl(0.007, 0.007, 0.26, M.brass, 0.11, 0.44, 0, lamp); arm.rotation.z = -1.2;
  const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.13, 0.13, 28, 1, true), new THREE.MeshStandardMaterial({ color: 0xe8c48a, side: THREE.DoubleSide, emissive: 0xffa850, emissiveIntensity: 0.65, roughness: 0.8 }));
  shade.position.set(0.24, 0.42, 0); lamp.add(shade);
  const bulb = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.8 })); bulb.scale.setScalar(0.18); bulb.position.set(0.24, 0.38, 0); lamp.add(bulb);
  const ll = new THREE.PointLight(0xffc27a, 7, 6, 1.5); ll.position.set(0.24, 0.33, 0); lamp.add(ll);
  // papers, inkwell and quill, spectacles
  buildJournalProp(g);
  [[0.66, -0.22, 0.15]].forEach(([px, pz, rz], i) => {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(0.21, 0.29), M.paper); p.rotation.set(-PI / 2, 0, rz); p.position.set(px, 0.792 + i * 0.001, pz); g.add(p);
  });
  const crumple = new THREE.Mesh(new THREE.IcosahedronGeometry(0.035, 0), M.paper); crumple.position.set(0.32, 0.815, -0.3); g.add(crumple);
  cyl(0.03, 0.036, 0.045, M.brass, -0.12, 0.812, 0.16, g);
  const quillTex = texFrom(makeCanvas(32, 256, (c, w, h) => { c.fillStyle = '#f3ede0'; c.beginPath(); c.ellipse(w / 2, h * 0.42, w * 0.45, h * 0.4, 0, 0, PI * 2); c.fill(); c.strokeStyle = '#8a7a60'; c.lineWidth = 2; c.beginPath(); c.moveTo(w / 2, 0); c.lineTo(w / 2, h); c.stroke(); }));
  const quill = new THREE.Mesh(new THREE.PlaneGeometry(0.04, 0.3), new THREE.MeshStandardMaterial({ map: quillTex, transparent: true, alphaTest: 0.4, side: THREE.DoubleSide }));
  quill.position.set(-0.08, 0.95, 0.16); quill.rotation.set(0, 0.5, -0.35); g.add(quill);
  const spec = new THREE.Group(); spec.position.set(0.3, 0.795, -0.22); spec.rotation.y = 0.3; g.add(spec);
  for (const s of [-1, 1]) { const ring = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.0035, 8, 24), M.brass); ring.rotation.x = PI / 2; ring.position.x = s * 0.036; spec.add(ring); box(0.004, 0.003, 0.12, M.brass, s * 0.066, 0, -0.06, spec); }
  box(0.014, 0.003, 0.004, M.brass, 0, 0.004, 0, spec);
  wingback(2.6, 2.72, 0);
}
// Carved dark-wood mantel with fluted columns, green tiles and an arched cast-iron insert.
function buildFireplace() {
  const g = new THREE.Group(); scene.add(g);
  placeOnWall(g, 'right', -0.6, 0);
  box(2.5, 0.05, 0.62, M.marble, 0, 0.025, 0.31, g);                          // hearth
  // firebox
  box(0.82, 1.0, 0.05, M.brick, 0, 0.55, 0.18, g);
  box(0.03, 1.0, 0.18, M.brick, -0.41, 0.55, 0.27, g); box(0.03, 1.0, 0.18, M.brick, 0.41, 0.55, 0.27, g);
  // green tile surround with an arched opening
  const op = new THREE.Shape(); op.moveTo(-0.4, 0.05); op.lineTo(-0.4, 0.66); op.absarc(0, 0.66, 0.4, PI, 0, true); op.lineTo(0.4, 0.05); op.lineTo(-0.4, 0.05);
  const tile = new THREE.Shape(); tile.moveTo(-0.76, 0.05); tile.lineTo(0.76, 0.05); tile.lineTo(0.76, 1.24); tile.lineTo(-0.76, 1.24); tile.lineTo(-0.76, 0.05); tile.holes.push(op);
  const tm = new THREE.Mesh(planarUV(new THREE.ShapeGeometry(tile, 24), -0.76, 0.05, 0.4, 0.4), M.tiles); tm.position.z = 0.36; g.add(tm);
  M.tiles.map.wrapS = M.tiles.map.wrapT = THREE.RepeatWrapping;
  const iron = new THREE.Shape(); iron.moveTo(-0.5, 0.05); iron.lineTo(-0.5, 0.66); iron.absarc(0, 0.66, 0.5, PI, 0, true); iron.lineTo(0.5, 0.05); iron.lineTo(-0.5, 0.05); iron.holes.push(op);
  const im = new THREE.Mesh(new THREE.ExtrudeGeometry(iron, { depth: 0.035, bevelEnabled: false, curveSegments: 24 }), M.ironwork); im.position.z = 0.36; g.add(im);
  // columns, frieze, corbels and mantel shelf
  for (const s of [-1, 1]) {
    box(0.3, 1.3, 0.26, M.oakDark, s * 0.92, 0.65, 0.23, g);
    box(0.28, 0.24, 0.3, M.oakDark, s * 0.92, 0.17, 0.32, g);
    cyl(0.075, 0.08, 0.92, M.flute, s * 0.92, 0.75, 0.38, g, 20);
    box(0.24, 0.07, 0.24, M.oakDark, s * 0.92, 1.24, 0.36, g);
    box(0.32, 0.3, 0.32, M.carvedSmall, s * 0.92, 1.43, 0.3, g);
  }
  box(1.54, 0.3, 0.26, M.carved, 0, 1.43, 0.28, g);
  box(2.5, 0.07, 0.44, M.oak, 0, 1.615, 0.3, g);
  box(2.4, 0.03, 0.38, M.gilt, 0, 1.575, 0.31, g);
  // fire: logs, grate and andirons
  for (const [x, rz] of [[-0.12, 0.25], [0.12, -0.2], [0, 0]]) { const l = cyl(0.055, 0.055, 0.55, new THREE.MeshStandardMaterial({ color: 0x2b1a0f, roughness: 1, emissive: 0x501400, emissiveIntensity: 0.7 }), x, 0.14 + (x === 0 ? 0.08 : 0), 0.26, g); l.rotation.z = PI / 2 + rz; }
  for (let i = 0; i < 6; i++) box(0.012, 0.012, 0.18, M.iron, -0.25 + i * 0.1, 0.09, 0.26, g);
  for (const s of [-1, 1]) { cyl(0.012, 0.02, 0.22, M.brass, s * 0.33, 0.16, 0.36, g); const f = new THREE.Mesh(new THREE.SphereGeometry(0.03, 12, 8), M.brass); f.position.set(s * 0.33, 0.29, 0.36); g.add(f); }
  for (let i = 0; i < 4; i++) {
    const f = new THREE.Sprite(new THREE.SpriteMaterial({ map: FLAME, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
    f.position.set(-0.2 + i * 0.13, 0.4, 0.27); f.scale.set(0.26, 0.5, 1); g.add(f);
    flickers.push({ light: null, sprite: f, sx: 0.26, sy: 0.45 + Math.random() * 0.2, phase: Math.random() * 100, fire: true });
  }
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.5 }));
  glow.position.set(0, 0.4, 0.36); glow.scale.setScalar(1.2); g.add(glow);
  const fl = new THREE.PointLight(0xff7a30, 18, 9, 1.5); fl.position.set(0, 0.5, 0.75); g.add(fl);
  flickers.push({ light: fl, base: 18, phase: 3, fire: true });
  // the mantel: candlesticks, a carriage clock, a vase, and an oil painting in a gilt frame
  candlestick(g, -0.95, 1.65, 0.3, { light: true, intensity: 4 }); candlestick(g, 0.95, 1.65, 0.3);
  box(0.16, 0.2, 0.1, M.brass, -0.45, 1.75, 0.3, g);
  const face = new THREE.Mesh(new THREE.CircleGeometry(0.05, 24), new THREE.MeshStandardMaterial({ color: 0xe9dcbc })); face.position.set(-0.45, 1.76, 0.351); g.add(face);
  ornament(g, 1, 0.5, 1.65, 0.3);
  giltFrame(g, 1.05, 1.35, texFrom(portraitCanvas(4)), 0, 2.6, 0.01);
}
function buildDecor() {
  wingback(4.9, 1.9, 2.13);                                                // fireside chair
  buildKnowledgeGlobeProp();
  buildBoardProp();
  // candle sconces: two flank the bookcase (moved to its edges on rebuild), one on the left wall
  const sconce = (x, z, ry, light) => {
    const s2 = new THREE.Group(); s2.position.set(x, 1.95, z); s2.rotation.y = ry; scene.add(s2);
    box(0.1, 0.2, 0.02, M.gilt, 0, 0, 0.01, s2); box(0.02, 0.02, 0.16, M.brass, 0, -0.04, 0.09, s2);
    candle(s2, 0, -0.03, 0.17, 0.12, { light, intensity: 10, distance: 7 });
    return s2;
  };
  sconces.push(sconce(-2.5, -RZ, 0, true), sconce(2.5, -RZ, 0, true));
  sconce(-RX, 0.4, PI / 2, true);
  // a tapestry and gilt-framed portraits
  const tap = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 2.25), new THREE.MeshStandardMaterial({ map: texFrom(tapestryCanvas()), roughness: 1 }));
  tap.position.set(-5.4, 2.45, RZ - 0.02); tap.rotation.y = PI; scene.add(tap);
  cyl(0.02, 0.02, 1.9, M.gilt, -5.4, 3.6, RZ - 0.05).rotation.z = PI / 2;
  giltFrame(scene, 0.8, 1.0, texFrom(portraitCanvas(1)), -RX + 0.01, 2.2, 2.4, PI / 2);
  giltFrame(scene, 0.8, 1.0, texFrom(portraitCanvas(2)), -5.1, 2.2, -RZ + 0.01);
  giltFrame(scene, 0.8, 1.0, texFrom(portraitCanvas(5)), 5.1, 2.2, -RZ + 0.01);
  giltFrame(scene, 1.0, 1.3, texFrom(portraitCanvas(3)), 0, 2.3, RZ - 0.01, PI);
}
const sconces = [];

// ---------- the three new features, as objects in the room --------------------
let journal, board, globe, boardTex, globeTex, globeSphere;
// A tooled-leather journal with a fountain pen lying beside it, on the desk.
function buildJournalProp(desk) {
  const jg = new THREE.Group(); jg.position.set(-0.38, 0.79, -0.22); jg.rotation.y = 0.18; desk.add(jg);
  const coverTex = texFrom(makeCanvas(256, 340, (c, w, h) => {
    c.fillStyle = '#3a1a0c'; c.fillRect(0, 0, w, h); grain(c, w, h, 9000, 0.25, 0.04);
    c.strokeStyle = '#c89b45'; c.lineWidth = 4; c.strokeRect(14, 14, w - 28, h - 28); c.lineWidth = 1.5; c.strokeRect(24, 24, w - 48, h - 48);
    c.fillStyle = '#d6aa52'; c.textAlign = 'center'; c.font = '44px "Pinyon Script", "IM Fell English", serif'; c.fillText('Journal', w / 2, h / 2 - 6);
    c.font = '26px "IM Fell English", serif'; c.fillText('❦', w / 2, h / 2 + 40);
  }));
  const leather = new THREE.MeshStandardMaterial({ color: 0x3a1a0c, roughness: 0.7 });
  const pages = new THREE.MeshStandardMaterial({ map: PAGES_TEX, roughness: 0.9 });
  const top = new THREE.MeshStandardMaterial({ map: coverTex, color: 0x9a8070, roughness: 0.75 });
  box(0.17, 0.034, 0.235, [leather, leather, top, leather, leather, leather], 0, 0.017, 0, jg);
  box(0.162, 0.026, 0.226, pages, 0.005, 0.017, 0, jg);
  box(0.172, 0.036, 0.022, new THREE.MeshStandardMaterial({ color: 0x2a140a, roughness: 0.7 }), 0, 0.018, 0.05, jg);   // strap
  box(0.008, 0.001, 0.12, new THREE.MeshStandardMaterial({ color: 0x8a1c18 }), 0.04, 0.001, 0.15, jg);                   // ribbon
  // the fountain pen
  const pen = new THREE.Group(); pen.position.set(0.13, 0.012, -0.02); pen.rotation.set(0, 0.35, PI / 2); jg.add(pen);
  const lacquer = new THREE.MeshStandardMaterial({ color: 0x0c0c10, roughness: 0.15, metalness: 0.3 });
  cyl(0.011, 0.01, 0.1, lacquer, 0, 0.02, 0, pen); cyl(0.012, 0.012, 0.012, M.gilt, 0, -0.035, 0, pen);
  cyl(0.009, 0.006, 0.03, lacquer, 0, -0.056, 0, pen); cyl(0.005, 0.0005, 0.022, M.gilt, 0, -0.082, 0, pen);
  cyl(0.003, 0.003, 0.05, M.gilt, 0.012, 0.03, 0, pen);
  registerProp('journal', 'Your Journal', 'Click to write by fountain pen', jg, () => journal.open());
}
// A cork board in a gilt frame on the left wall, showing the reading timeline.
function buildBoardProp() {
  const bg = new THREE.Group(); bg.position.set(-RX + 0.03, 1.95, -2.0); bg.rotation.y = PI / 2; scene.add(bg);
  const W = 2.6, H = 1.5;
  boardTex = texFrom(drawBoardCanvas(state, (b) => dims(b).color));
  const cork = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshStandardMaterial({ map: boardTex, roughness: 0.95 }));
  cork.position.z = 0.04; bg.add(cork);
  box(W + 0.16, 0.08, 0.06, M.gilt, 0, H / 2 + 0.04, 0.03, bg); box(W + 0.16, 0.08, 0.06, M.gilt, 0, -H / 2 - 0.04, 0.03, bg);
  box(0.08, H, 0.06, M.gilt, -W / 2 - 0.04, 0, 0.03, bg); box(0.08, H, 0.06, M.gilt, W / 2 + 0.04, 0, 0.03, bg);
  box(W, H, 0.03, M.oakDark, 0, 0, 0.015, bg);
  registerProp('board', 'The Reading Timeline', 'Click to study your reading through the years', bg, () => board.open());
}
// The celestial knowledge globe on a brass-and-mahogany stand.
function buildKnowledgeGlobeProp() {
  const gl = new THREE.Group(); gl.position.set(-5.7, 0, 3.7); scene.add(gl);
  for (const ang of [0, 2.1, 4.2]) { const l = cyl(0.025, 0.02, 0.85, M.oak, Math.cos(ang) * 0.2, 0.42, Math.sin(ang) * 0.2, gl); l.rotation.set(Math.sin(ang) * 0.22, 0, -Math.cos(ang) * 0.22); }
  cyl(0.05, 0.07, 0.06, M.gilt, 0, 0.85, 0, gl);
  const horizon = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.02, 10, 64), M.gilt); horizon.position.y = 1.2; horizon.rotation.x = PI / 2; gl.add(horizon);
  const meri = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.012, 8, 64), M.brass); meri.position.y = 1.2; meri.rotation.z = 0.41; gl.add(meri);
  globeTex = new THREE.CanvasTexture(document.createElement('canvas')); globeTex.colorSpace = THREE.SRGBColorSpace;
  globeSphere = new THREE.Mesh(new THREE.SphereGeometry(0.37, 48, 32), new THREE.MeshStandardMaterial({ map: globeTex, emissiveMap: globeTex, emissive: 0xffffff, emissiveIntensity: 0.55, roughness: 0.35, metalness: 0.1 }));
  globeSphere.position.y = 1.2; globeSphere.rotation.z = 0.41; gl.add(globeSphere);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW, color: 0x8fb0ff, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.25 }));
  halo.scale.setScalar(1.3); halo.position.y = 1.2; gl.add(halo);
  registerProp('globe', 'The Knowledge Globe', 'Click to trace ideas from book to book', gl, () => globe.open());
}
function refreshGlobeProp() {
  const G = graphOf(state), P = layoutOf(G);
  globeTex.image = globeCanvas(G, P, (b) => dims(b).color); globeTex.needsUpdate = true;
}
const ctx = {
  get state() { return state; },
  save, bookById, genreName, toast,
  coverSrc: (b) => coverURL(b, 'M') || bookTextures(b, dims(b)).coverURL,
  fallbackCover: (b) => bookTextures(b, dims(b)).coverURL,
  leatherColor: (b) => dims(b).color,
  takeOut: (id) => { hideOverlay(); takeOut(id); },
  openOverlay, closeOverlay: (relock) => closeOverlay(relock),
  onBooksChanged: () => { rebuildBooks(); },
  onKnowledgeChange: () => refreshGlobeProp(),
};

// ---------- dust in the lamplight ------------------------------------------
let dust;
function buildDust() {
  const n = 300, pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { pos[i * 3] = (Math.random() * 2 - 1) * RX; pos[i * 3 + 1] = Math.random() * RH; pos[i * 3 + 2] = (Math.random() * 2 - 1) * RZ; }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  dust = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xffe2b0, size: 0.016, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false }));
  scene.add(dust);
}

// ---------- real covers (Open Library) -------------------------------------
async function fetchMeta(b) {
  if (b.metaTried) return false;
  try {
    const fields = '&limit=5&fields=cover_i,number_of_pages_median,first_publish_year';
    const title = encodeURIComponent(b.title.replace('F*ck', 'F'));
    const surname = encodeURIComponent(b.author.split(' ').pop());
    let doc = null;
    for (const url of [
      `https://openlibrary.org/search.json?title=${title}&author=${encodeURIComponent(b.author)}${fields}`,
      `https://openlibrary.org/search.json?title=${title}&author=${surname}${fields}`,
      `https://openlibrary.org/search.json?q=${title}+${surname}${fields}`,
    ]) {
      const res = await fetch(url); if (!res.ok) return false;
      const docs = (await res.json()).docs || [];
      doc = docs.find((d) => d.cover_i) || docs[0];
      if (doc && doc.cover_i) break;
    }
    b.metaTried = true;
    if (doc) { if (doc.cover_i) b.coverId = doc.cover_i; if (doc.number_of_pages_median) b.pages = doc.number_of_pages_median; if (doc.first_publish_year) b.year = doc.first_publish_year; }
    return true;
  } catch (e) { return false; }
}
async function fetchAllMeta() {
  const todo = state.books.filter((b) => !b.metaTried);
  if (!todo.length) return;
  let changed = false, i = 0;
  const worker = async () => { while (i < todo.length) { const b = todo[i++]; if (await fetchMeta(b)) changed = true; } };
  await Promise.all([worker(), worker(), worker(), worker()]);
  if (changed) { save(); if (!held) rebuildBooks(); else pendingRebuild = true; }
}
const coverURL = (b, size = 'L') => (b.coverId ? `https://covers.openlibrary.org/b/id/${b.coverId}-${size}.jpg` : null);
const texLoader = new THREE.TextureLoader(); texLoader.setCrossOrigin('anonymous');
function applyRealCover(mesh, b) {
  const url = coverURL(b, 'M'); if (!url) return;
  texLoader.load(url, (t) => { t.colorSpace = THREE.SRGBColorSpace; if (t.image && t.image.width > 2) { mesh.material[0] = mesh.material[0].clone(); mesh.material[0].map = t; mesh.material[0].needsUpdate = true; } }, undefined, () => {});
}

// ---------- interaction: hover, take out, inspect ---------------------------
const ray = new THREE.Raycaster(); ray.far = 3.4;
const center = new THREE.Vector2(0, 0);
let hovered = null, held = null, heldSource = null, anim = null, pendingRebuild = false, openingPanel = false;
const handLight = new THREE.PointLight(0xffc98a, 0, 2.5, 1.5); handLight.position.set(0.2, 0.25, -0.2); camera.add(handLight);

// Interactive objects that aren't books (journal, reading board, knowledge globe): hovered ids start with "@".
const props = new Map(), propMeshes = [];
function registerProp(name, label, sub, obj, onClick) {
  const meshes = [];
  obj.traverse((o) => {
    if (!o.isMesh) return;
    o.material = Array.isArray(o.material) ? o.material.map((m) => m.clone()) : o.material.clone();
    o.userData.action = name; propMeshes.push(o); meshes.push(o);
  });
  props.set(name, { label, sub, meshes, onClick });
}
function setGlow(id, v) {
  const list = id && id[0] === '@' ? props.get(id.slice(1))?.meshes : meshesById.get(id);
  (list || []).forEach((m) => [].concat(m.material).forEach((mt) => {
    if (!mt.emissive) return;
    mt.userData.baseE ??= { c: mt.emissive.getHex(), i: mt.emissiveIntensity };
    if (v > 0) { mt.emissive.setHex(0xffb060); mt.emissiveIntensity = v; } else { mt.emissive.setHex(mt.userData.baseE.c); mt.emissiveIntensity = mt.userData.baseE.i; }
  }));
}
function updateHover() {
  if (!controls.isLocked || held) { if (hovered) { setGlow(hovered, 0); hovered = null; } $('hoverLabel').classList.add('hidden'); return; }
  ray.setFromCamera(center, camera);
  const hit = ray.intersectObjects([...pickables, ...propMeshes], false)[0];
  const id = hit ? (hit.object.userData.bookId || '@' + hit.object.userData.action) : null;
  if (id !== hovered) {
    if (hovered && hovered !== searchGlow?.id) setGlow(hovered, 0);
    hovered = id;
    const lab = $('hoverLabel');
    if (id && id[0] === '@') { const p = props.get(id.slice(1)); setGlow(id, 0.18); lab.innerHTML = `${esc(p.label)}<small>${esc(p.sub)}</small>`; lab.classList.remove('hidden'); }
    else if (id) { setGlow(id, 0.12); const b = bookById(id); lab.innerHTML = `${esc(b.title)}<small>${esc(b.author)}</small>`; lab.classList.remove('hidden'); }
    else lab.classList.add('hidden');
  }
}
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function sourceMesh(id) { return (meshesById.get(id) || [])[0]; }
function heldTarget() {
  const narrow = innerWidth < 760;
  const p = narrow ? new THREE.Vector3(0, 0.1, -0.62) : new THREE.Vector3(-0.2, -0.01, -0.58);
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.08, -PI / 2 + 0.38, 0.03));
  return { p, q };
}
function localTransformOf(obj) {
  camera.updateMatrixWorld(); obj.updateMatrixWorld();
  const m = new THREE.Matrix4().copy(camera.matrixWorld).invert().multiply(obj.matrixWorld);
  const p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(); m.decompose(p, q, s);
  if (meshesById.get(obj.userData.bookId)?.length > 1) q.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, PI / 2))); // open book: start lying flat
  return { p, q };
}
function takeOut(id) {
  const b = bookById(id); if (!b || held) return;
  const src = sourceMesh(id);
  held = makeBookMesh(b); applyRealCover(held, b);
  held.material = held.material.map((m) => { const c = m.clone(); c.fog = false; return c; });
  camera.add(held);
  const from = src ? localTransformOf(src) : { p: new THREE.Vector3(0, -0.6, -0.8), q: new THREE.Quaternion() };
  held.position.copy(from.p); held.quaternion.copy(from.q);
  (meshesById.get(id) || []).forEach((m) => { m.visible = false; });
  heldSource = id;
  anim = { from, to: heldTarget(), t: 0, dur: 0.75, done: null };
  handLight.intensity = 3;
  setGlow(id, 0); hovered = null;
  $('hoverLabel').classList.add('hidden'); $('crosshair').classList.add('hidden');
  $('menu').classList.add('hidden'); $('searchPanel').classList.add('hidden');
  if (controls.isLocked) controls.unlock();
  fillPanel(b); $('bookPanel').classList.remove('hidden');
  playPageSound();
}
function putBack(relock = true) {
  if (!held) return;
  $('bookPanel').classList.add('hidden');
  const id = heldSource;
  if (pendingRebuild) { pendingRebuild = false; rebuildBooks(); (meshesById.get(id) || []).forEach((m) => { m.visible = false; }); }
  const dst = sourceMesh(id);
  const to = dst ? localTransformOf(dst) : { p: new THREE.Vector3(0, -0.8, -0.5), q: held.quaternion.clone() };
  anim = { from: { p: held.position.clone(), q: held.quaternion.clone() }, to, t: 0, dur: 0.7, done: () => {
    camera.remove(held); held.geometry.dispose(); held = null; heldSource = null; handLight.intensity = 0;
    (meshesById.get(id) || []).forEach((m) => { m.visible = true; });
  } };
  if (relock) controls.lock(); else showMenu();
}
function dropHeld() { // book removed from the library: it simply fades away
  if (!held) return;
  camera.remove(held); held.geometry.dispose(); held = null; heldSource = null; anim = null; handLight.intensity = 0;
  $('bookPanel').classList.add('hidden');
}

// drag to turn the held book
let drag = null;
renderer.domElement.addEventListener('pointerdown', (e) => { if (held && !anim) drag = { x: e.clientX, y: e.clientY }; });
addEventListener('pointerup', () => { drag = null; });
addEventListener('pointermove', (e) => {
  if (!drag || !held) return;
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag = { x: e.clientX, y: e.clientY };
  const qy = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), dx * 0.01);
  const qx = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), dy * 0.01);
  held.quaternion.premultiply(qy).premultiply(qx);
});
document.addEventListener('mousedown', (e) => {
  if (e.button !== 0 || !controls.isLocked || held) return;
  if (hovered && hovered[0] === '@') { const id = hovered; setGlow(id, 0); hovered = null; props.get(id.slice(1)).onClick(); }
  else if (hovered) takeOut(hovered);
});

// ---------- the open-book panel ---------------------------------------------
const MOVES = [
  { label: 'Read shelf', apply: (b) => { b.status = 'read'; b.upNext = false; b.finishedOn ||= today(); if (!b.finished) b.finished = b.finishedOn.slice(0, 4); } },
  { label: 'Reading table', apply: (b) => { b.status = 'reading'; b.upNext = false; b.startedOn ||= today(); } },
  { label: 'Up next', apply: (b) => { b.status = 'unread'; b.upNext = true; } },
  { label: 'Unread cabinet', apply: (b) => { b.status = 'unread'; b.upNext = false; } },
];
const today = () => new Date().toISOString().slice(0, 10);
const niceDate = (iso) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
function currentMove(b) { return b.status === 'read' ? 0 : b.status === 'reading' ? 1 : b.upNext ? 2 : 3; }
function fillPanel(b) {
  const D = dims(b), T = bookTextures(b, D);
  const img = $('bpCover'); img.onerror = () => { img.onerror = null; img.src = T.coverURL; };
  img.src = coverURL(b) || T.coverURL;
  $('bpTitle').textContent = b.title; $('bpAuthor').textContent = b.author;
  $('bpMeta').innerHTML = `${esc(genreName(b.genre))}<br>${b.year ? 'First published ' + b.year + ' · ' : ''}${D.pages} pages<br>${b.startedOn ? 'Begun ' + niceDate(b.startedOn) + '<br>' : ''}${b.finishedOn ? 'Finished ' + niceDate(b.finishedOn) + '<br>' : ''}<i>Kept ${esc(whereIs(b))}</i>`;
  renderStars(b);
  $('bpFinished').value = b.finished || ''; $('bpFinishedWrap').classList.toggle('hidden', b.status !== 'read');
  $('bpPage').value = b.page || ''; $('bpOf').textContent = `of ${D.pages}`; $('bpProgressWrap').classList.toggle('hidden', b.status !== 'reading');
  $('bpNotes').value = b.notes || '';
  const mv = $('bpMove'); mv.innerHTML = '';
  MOVES.forEach((m, i) => {
    const btn = document.createElement('button'); btn.className = 'btn' + (i === currentMove(b) ? ' on' : ''); btn.textContent = m.label;
    btn.onclick = () => { if (i === currentMove(b)) return; m.apply(b); save(); pendingRebuild = true; fillPanel(b); toast(`It will go ${whereIs(b)}.`); };
    mv.appendChild(btn);
  });
}
function renderStars(b) {
  const el = $('bpStars'); el.innerHTML = '';
  for (let i = 1; i <= 5; i++) { const s = document.createElement('span'); s.textContent = '★'; if (i <= (b.rating || 0)) s.className = 'on'; s.onclick = () => { b.rating = b.rating === i ? 0 : i; save(); renderStars(b); }; el.appendChild(s); }
}
const heldBook = () => heldSource && bookById(heldSource);
$('bpNotes').addEventListener('input', (e) => { const b = heldBook(); if (b) { b.notes = e.target.value; save(); } });
$('bpFinished').addEventListener('input', (e) => { const b = heldBook(); if (b) { b.finished = e.target.value; save(); } });
$('bpPage').addEventListener('input', (e) => { const b = heldBook(); if (b) { b.page = Number(e.target.value) || 0; save(); pendingRebuild = true; } });
$('bpBack').onclick = () => putBack(true);
$('bpRemove').onclick = () => {
  const b = heldBook(); if (!b) return;
  if (!confirm(`Remove "${b.title}" from your library? This can't be undone (unless you've exported the ledger).`)) return;
  state.books = state.books.filter((x) => x !== b); save(); dropHeld(); rebuildBooks(); toast(`"${b.title}" has been removed.`); showMenu();
};

// ---------- menu, search, add, ledger ---------------------------------------
function showMenu() { $('menu').classList.remove('hidden'); $('crosshair').classList.add('hidden'); updateLedgerLine(); }
function updateLedgerLine() {
  const c = (s) => state.books.filter((b) => b.status === s).length;
  $('ledgerLine').textContent = `${c('read')} volumes read · ${c('reading')} on the table · ${c('unread')} waiting to be read`;
}
controls.addEventListener('lock', () => {
  for (const id of ['menu', 'searchPanel', 'addPanel', 'ledgerPanel']) $(id).classList.add('hidden');
  if (activeOverlay) hideOverlay();
  $('crosshair').classList.remove('hidden');
});

// ---------- full-screen features: journal, reading board, knowledge globe ----
let activeOverlay = null;
const overlayClosers = {};
function openOverlay(id) {
  if (activeOverlay && activeOverlay !== id) hideOverlay();
  for (const p of ['menu', 'searchPanel', 'addPanel', 'ledgerPanel']) $(p).classList.add('hidden');
  $('crosshair').classList.add('hidden'); $('hoverLabel').classList.add('hidden');
  activeOverlay = id; $(id).classList.remove('hidden');
  if (controls.isLocked) { openingPanel = true; controls.unlock(); }
}
function hideOverlay() {
  if (!activeOverlay) return;
  $(activeOverlay).classList.add('hidden');
  overlayClosers[activeOverlay]?.();
  activeOverlay = null;
}
function closeOverlay(relock = true) {
  hideOverlay();
  if (relock) controls.lock(); else showMenu();
}
controls.addEventListener('unlock', () => {
  if (held || openingPanel) { openingPanel = false; return; }
  showMenu();
});
document.addEventListener('pointerlockerror', () => { if (!held) showMenu(); });

$('enterBtn').onclick = () => controls.lock();
function openPanel(id) {
  for (const p of ['menu', 'searchPanel', 'addPanel', 'ledgerPanel']) $(p).classList.add('hidden');
  $(id).classList.remove('hidden');
  if (controls.isLocked) { openingPanel = true; controls.unlock(); }
}
document.querySelectorAll('[data-close]').forEach((b) => { b.onclick = () => { $(b.dataset.close).classList.add('hidden'); showMenu(); }; });

$('searchBtn').onclick = () => { openPanel('searchPanel'); $('searchInput').focus(); renderSearch(); };
$('searchInput').addEventListener('input', renderSearch);
function renderSearch() {
  const q = $('searchInput').value.trim().toLowerCase();
  const list = state.books.filter((b) => !q || `${b.title} ${b.author} ${genreName(b.genre)}`.toLowerCase().includes(q)).slice(0, 40);
  const ul = $('searchResults'); ul.innerHTML = '';
  for (const b of list) {
    const li = document.createElement('li');
    li.innerHTML = `<div><div class="t">${esc(b.title)}</div><div class="a">${esc(b.author)} · ${esc(whereIs(b))}</div></div><div class="acts"><button class="btn light">Light it</button><button class="btn take">Take it out</button></div>`;
    li.querySelector('.light').onclick = () => { lightBook(b.id); controls.lock(); };
    li.querySelector('.take').onclick = () => { $('searchPanel').classList.add('hidden'); takeOut(b.id); };
    ul.appendChild(li);
  }
  if (!list.length) ul.innerHTML = '<li><i>No such volume in the library.</i></li>';
}
let searchGlow = null;
const beacon = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 }));
beacon.scale.setScalar(0.5); scene.add(beacon);
function lightBook(id) {
  if (searchGlow) setGlow(searchGlow.id, 0);
  const m = sourceMesh(id); if (!m) return;
  searchGlow = { id, until: performance.now() + 12000 };
  m.getWorldPosition(beacon.position); beacon.position.y += 0.22;
  const b = bookById(id); toast(`"${b.title}" glows ${whereIs(b)}.`);
}

$('addBtn').onclick = () => {
  const sel = $('genreSelect'); sel.innerHTML = state.genres.map((g) => `<option value="${g.id}">${esc(g.name)}</option>`).join('') + '<option value="__new">A new genre…</option>';
  $('newGenreLabel').classList.add('hidden'); $('addForm').reset(); openPanel('addPanel');
};
$('genreSelect').addEventListener('change', (e) => $('newGenreLabel').classList.toggle('hidden', e.target.value !== '__new'));
$('addForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = new FormData(e.target);
  let genre = f.get('genre');
  if (genre === '__new') {
    const name = String(f.get('newGenre') || '').trim(); if (!name) return;
    genre = slug(name); if (!state.genres.find((g) => g.id === genre)) state.genres.push({ id: genre, name });
  }
  const title = String(f.get('title')).trim();
  let id = slug(title); while (bookById(id)) id += '-x';
  const b = { id, title, author: String(f.get('author')).trim(), genre, status: f.get('status'), notes: '', rating: 0, finished: '', page: 0, upNext: false };
  state.books.push(b); save(); rebuildBooks();
  $('addPanel').classList.add('hidden'); showMenu(); toast(`"${title}" now rests ${whereIs(b)}.`);
  if (await fetchMeta(b)) { save(); if (!held) rebuildBooks(); }
});

$('ledgerBtn').onclick = () => {
  const c = (s) => state.books.filter((b) => b.status === s).length;
  const rows = state.genres.map((g) => {
    const r = state.books.filter((b) => b.genre === g.id && b.status === 'read').length;
    const u = state.books.filter((b) => b.genre === g.id && b.status !== 'read').length;
    return { g, r, u };
  });
  const max = Math.max(1, ...rows.map((x) => x.r));
  const authors = {}; state.books.filter((b) => b.status === 'read').forEach((b) => { authors[b.author] = (authors[b.author] || 0) + 1; });
  const top = Object.entries(authors).sort((a, b) => b[1] - a[1]).slice(0, 5);
  $('ledgerBody').innerHTML = `
    <div class="big"><div><b>${c('read')}</b>read</div><div><b>${c('reading')}</b>in hand</div><div><b>${c('unread')}</b>awaiting</div></div>
    <table><tr><th>Genre</th><th class="num">Read</th><th class="num">To come</th><th style="width:35%"></th></tr>
    ${rows.map((x) => `<tr><td>${esc(x.g.name)}</td><td class="num">${x.r}</td><td class="num">${x.u}</td><td><div class="bar" style="width:${(x.r / max) * 100}%"></div></td></tr>`).join('')}
    </table>
    <p style="margin-top:14px"><b style="font-family:'IM Fell English SC'">Most-read authors:</b> ${top.map(([a, n]) => `${esc(a)} (${n})`).join(', ')}</p>`;
  openPanel('ledgerPanel');
};

$('exportBtn').onclick = () => {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `reading-room-ledger-${new Date().toISOString().slice(0, 10)}.json`; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};
$('importFile').addEventListener('change', async (e) => {
  const file = e.target.files[0]; if (!file) return;
  try { const s = JSON.parse(await file.text()); if (!Array.isArray(s.books) || !Array.isArray(s.genres)) throw 0; state = s; save(); location.reload(); }
  catch (err) { toast('That file is not a Reading Room ledger.'); }
});

let toastTimer;
function toast(msg) { const t = $('toast'); t.textContent = msg; t.classList.remove('hidden'); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.add('hidden'), 3800); }

// ---------- music: optional background track, looping softly in the room ----
// Drop any MP3 you have the rights to at assets/music/theme.mp3 (see README).
// If the file is missing, the room simply stays quiet.
const music = new Audio('assets/music/theme.mp3');
music.addEventListener('error', () => { music.dataset.missing = '1'; });
music.loop = true; music.volume = 0.15; music.preload = 'auto';
let musicOn = true;
try { musicOn = localStorage.getItem('reading-room-music') !== '0'; } catch (e) { /* default on */ }
function startMusic() { if (musicOn && music.paused && !music.dataset.missing) music.play().catch(() => {}); }
function syncSoundBtn() { $('soundBtn').textContent = `Music: ${musicOn ? 'on' : 'off'}`; }
function playPageSound() {}
$('soundBtn').onclick = () => {
  musicOn = !musicOn;
  if (musicOn) startMusic(); else music.pause();
  try { localStorage.setItem('reading-room-music', musicOn ? '1' : '0'); } catch (e) { /* ignore */ }
  syncSoundBtn();
};
syncSoundBtn();
$('enterBtn').addEventListener('click', startMusic);
controls.addEventListener('lock', startMusic);

// ---------- movement ---------------------------------------------------------
const keys = {};
addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && activeOverlay) { e.preventDefault(); closeOverlay(false); return; }
  if (e.target.matches && e.target.matches('input, textarea, select')) { if (e.key === 'Escape') e.target.blur(); return; }
  keys[e.code] = true;
  if (e.key === '/' && controls.isLocked) { e.preventDefault(); $('searchBtn').click(); }
  if (e.key === 'Escape' && held) putBack(false);
});
addEventListener('keyup', (e) => { keys[e.code] = false; });
const OBSTACLES = [
  [1.55, 3.65, 2.35, 4.4],      // reading table and chair
  [4.3, 5.5, 1.3, 2.5],         // armchair
  [-6.1, -5.3, 3.3, 4.1],       // globe
  [6.0, 7, -0.6, 1.8],          // hearth
];
function collide(p) {
  const m = 0.75;
  p.x = clamp(p.x, -RX + m, RX - m); p.z = clamp(p.z, -RZ + m, RZ - m);
  const r = 0.25;
  for (const [x0, x1, z0, z1] of OBSTACLES) {
    if (p.x > x0 - r && p.x < x1 + r && p.z > z0 - r && p.z < z1 + r) {
      const d = [p.x - (x0 - r), (x1 + r) - p.x, p.z - (z0 - r), (z1 + r) - p.z]; const k = d.indexOf(Math.min(...d));
      if (k === 0) p.x = x0 - r; else if (k === 1) p.x = x1 + r; else if (k === 2) p.z = z0 - r; else p.z = z1 + r;
    }
  }
}

// ---------- main loop --------------------------------------------------------
const clock = new THREE.Clock();
let frame = 0, bob = 0;
function loop() {
  const dt = Math.min(clock.getDelta(), 0.05), t = clock.elapsedTime; frame++;
  if (controls.isLocked && !held) {
    const sp = (keys.ShiftLeft || keys.ShiftRight ? 3.6 : 1.9) * dt;
    const f = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0);
    const s = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
    if (f || s) { const n = Math.hypot(f, s); controls.moveForward((f / n) * sp); controls.moveRight((s / n) * sp); bob += dt * 9; }
    collide(camera.position); camera.position.y = EYE + Math.sin(bob) * 0.015;
  }
  for (const fl of flickers) {
    const n = Math.sin(t * 9 + fl.phase) * 0.5 + Math.sin(t * 23 + fl.phase * 2) * 0.3 + Math.sin(t * 3.1 + fl.phase) * 0.2;
    if (fl.light) fl.light.intensity = fl.base * (1 + n * (fl.fire ? 0.18 : 0.08));
    if (fl.sprite) { fl.sprite.scale.set(fl.sx * (1 + n * 0.08), fl.sy * (1 + n * (fl.fire ? 0.25 : 0.12)), 1); }
  }
  rain.tick(t);
  if (globeSphere) globeSphere.rotation.y += dt * 0.06;
  const pos = dust.geometry.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let y = pos.getY(i) - dt * 0.02; if (y < 0) y = RH;
    pos.setXYZ(i, pos.getX(i) + Math.sin(t * 0.3 + i) * dt * 0.02, y, pos.getZ(i) + Math.cos(t * 0.25 + i * 1.3) * dt * 0.02);
  }
  pos.needsUpdate = true;
  if (searchGlow) {
    const left = searchGlow.until - performance.now();
    if (left <= 0) { setGlow(searchGlow.id, 0); beacon.material.opacity = 0; searchGlow = null; }
    else { const v = 0.35 + 0.3 * Math.sin(t * 4); setGlow(searchGlow.id, v); beacon.material.opacity = Math.min(1, left / 1500) * (0.6 + 0.3 * Math.sin(t * 4)); }
  }
  if (anim) {
    anim.t = Math.min(1, anim.t + dt / anim.dur);
    const e = anim.t < 0.5 ? 4 * anim.t ** 3 : 1 - (-2 * anim.t + 2) ** 3 / 2;
    held.position.lerpVectors(anim.from.p, anim.to.p, e);
    held.quaternion.slerpQuaternions(anim.from.q, anim.to.q, e);
    if (anim.t >= 1) { const d = anim.done; anim = null; if (d) d(); }
  }
  updateHover();
  if (activeOverlay !== 'globePanel') renderer.render(scene, camera);
  requestAnimationFrame(loop);
}

// ---------- boot -------------------------------------------------------------
(async function boot() {
  try {
    await Promise.race([
      Promise.all(['48px "IM Fell English"', '48px "IM Fell English SC"', 'italic 22px "IM Fell English"', '44px "Pinyon Script"', '24px "Petit Formal Script"'].map((f) => document.fonts.load(f))),
      new Promise((r) => setTimeout(r, 3500)),
    ]);
  } catch (e) { /* fall back to serif */ }
  buildRoom(); buildWindow(); buildCabinet(); buildTable(); buildFireplace(); buildDecor(); buildDust();
  journal = initJournal(ctx); board = initBoard(ctx); globe = initGlobe(ctx);
  overlayClosers.globePanel = () => globe.close();
  rebuildBooks(); refreshGlobeProp();
  $('loading').classList.add('hidden');
  loop();
  fetchAllMeta();
})();

// handy for debugging from the console
window.readingRoom = { state, camera, controls, takeOut, rebuildBooks, open: (n) => props.get(n).onClick(), render: () => renderer.render(scene, camera), reset: () => { localStorage.removeItem(STORE); location.reload(); } };
