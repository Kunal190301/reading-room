// The Reading Board: a cork board on the wall that lays your reading out in time.
// Read books are pinned under the year you finished them, joined by a red thread,
// followed by what's on the table now and what's still waiting.

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const yearOf = (b) => (b.finishedOn ? b.finishedOn.slice(0, 4) : (b.finished && /^\d{4}$/.test(String(b.finished).trim()) ? String(b.finished).trim() : null));
const monthOf = (b) => (b.finishedOn ? new Date(b.finishedOn).toLocaleDateString('en-GB', { month: 'short' }) : '');

export function timeline(state) {
  const read = state.books.filter((b) => b.status === 'read');
  const years = {};
  const undated = [];
  for (const b of read) { const y = yearOf(b); if (y) (years[y] ||= []).push(b); else undated.push(b); }
  for (const y in years) years[y].sort((a, b) => (a.finishedOn || '').localeCompare(b.finishedOn || ''));
  return {
    undated,
    years: Object.keys(years).sort().map((y) => ({ year: y, books: years[y] })),
    reading: state.books.filter((b) => b.status === 'reading'),
    upNext: state.books.filter((b) => b.status === 'unread' && b.upNext),
    someday: state.books.filter((b) => b.status === 'unread' && !b.upNext),
  };
}

// Canvas for the cork board hanging in the room.
export function drawBoardCanvas(state, colorOf) {
  const W = 1300, H = 750, t = timeline(state);
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  g.fillStyle = '#a77b4a'; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 26000; i++) { g.fillStyle = Math.random() < 0.5 ? 'rgba(60,35,15,.25)' : 'rgba(230,190,140,.18)'; g.fillRect(Math.random() * W, Math.random() * H, 2, 2); }
  const v = g.createRadialGradient(W / 2, H / 2, 200, W / 2, H / 2, 800); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(40,20,5,.45)'); g.fillStyle = v; g.fillRect(0, 0, W, H);
  // title card
  g.save(); g.translate(W / 2, 70); g.rotate(-0.01);
  g.fillStyle = '#efe2c4'; g.fillRect(-260, -40, 520, 80);
  g.fillStyle = '#2b1d12'; g.font = '46px "IM Fell English SC", serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('Reading Timeline', 0, 2);
  g.restore();
  const cols = [];
  if (t.undated.length) cols.push({ label: 'Before', books: t.undated });
  t.years.forEach((y) => cols.push({ label: y.year, books: y.books }));
  if (t.reading.length) cols.push({ label: 'Now', books: t.reading, now: true });
  if (t.upNext.length + t.someday.length) cols.push({ label: 'Someday', books: [...t.upNext, ...t.someday], faded: true });
  const left = 70, right = W - 70, threadY = 175;
  const cw = (right - left) / Math.max(1, cols.length);
  // red thread
  g.strokeStyle = '#8e1c16'; g.lineWidth = 4; g.beginPath(); g.moveTo(left - 20, threadY);
  cols.forEach((col, i) => { const x = left + cw * (i + 0.5); g.quadraticCurveTo(x - cw / 2, threadY + 14, x, threadY); });
  g.lineTo(right + 20, threadY); g.stroke();
  cols.forEach((col, i) => {
    const x = left + cw * (i + 0.5);
    // brass year tag
    g.fillStyle = '#c89b45'; g.fillRect(x - 58, threadY - 24, 116, 48); g.strokeStyle = '#5a3c10'; g.lineWidth = 3; g.strokeRect(x - 58, threadY - 24, 116, 48);
    g.fillStyle = '#2a1b06'; g.font = '30px "IM Fell English SC", serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(col.label, x, threadY + 2);
    // pinned cards
    const per = Math.max(1, Math.floor((cw - 20) / 46));
    col.books.slice(0, per * 9).forEach((b, k) => {
      const cx = x - ((Math.min(per, col.books.length) - 1) * 46) / 2 + (k % per) * 46, cy = threadY + 70 + Math.floor(k / per) * 60;
      g.save(); g.translate(cx, cy); g.rotate(((b.id.length * 37) % 9 - 4) * 0.02);
      g.globalAlpha = col.faded ? 0.6 : 1;
      g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(-17, -23, 38, 52);
      g.fillStyle = colorOf(b); g.fillRect(-19, -26, 38, 52);
      g.strokeStyle = '#d6aa52'; g.lineWidth = 1.5; g.strokeRect(-15, -22, 30, 44);
      g.globalAlpha = 1;
      g.fillStyle = '#c0392b'; g.beginPath(); g.arc(0, -22, 4.5, 0, Math.PI * 2); g.fill();
      g.restore();
    });
  });
  return c;
}

export function initBoard(ctx) {
  const el = document.createElement('div');
  el.id = 'boardPanel'; el.className = 'overlay feature hidden';
  el.innerHTML = `
    <div class="board">
      <div class="board-head">
        <h2>The Reading Timeline</h2>
        <div class="board-stats"></div>
        <button class="btn primary bclose">Step back</button>
      </div>
      <div class="board-track"><svg class="thread"></svg><div class="board-cols"></div></div>
      <p class="board-hint">Pin a year on the books in "Before the ledger" to place them on the thread. Click any card to take the book down.</p>
    </div>`;
  document.body.appendChild(el);
  const cols = el.querySelector('.board-cols'), svg = el.querySelector('.thread'), track = el.querySelector('.board-track');
  el.querySelector('.bclose').onclick = () => ctx.closeOverlay(true);

  const card = (b, opts = {}) => {
    const tilt = (((b.id.length * 37) % 9) - 4) * 0.7;
    const prog = b.status === 'reading' && b.page && b.pages ? Math.min(100, Math.round((b.page / b.pages) * 100)) : null;
    const yearSel = opts.undated ? `<select class="pinyear" data-id="${b.id}"><option value="">Pin a year…</option>${Array.from({ length: 40 }, (_, i) => new Date().getFullYear() - i).map((y) => `<option>${y}</option>`).join('')}</select>` : '';
    const when = opts.dated && monthOf(b) ? `<span class="when">${monthOf(b)}</span>` : '';
    return `<div class="bcard${opts.faded ? ' faded' : ''}" data-id="${b.id}" style="--tilt:${tilt}deg">
      <span class="tack"></span>
      <img src="${ctx.coverSrc(b)}" alt="" onerror="this.onerror=null;this.src='${ctx.fallbackCover(b)}'">
      <div class="bt">${esc(b.title)}</div><div class="ba">${esc(b.author)}</div>${when}
      ${prog !== null ? `<div class="prog"><i style="width:${prog}%"></i></div>` : ''}${yearSel}
    </div>`;
  };
  function render() {
    const t = timeline(ctx.state);
    const col = (label, sub, books, opts = {}) => `<section class="bcol${opts.cls ? ' ' + opts.cls : ''}"><header><span class="plate">${esc(label)}</span>${sub ? `<small>${esc(sub)}</small>` : ''}</header><div class="cards">${books.map((b) => card(b, opts)).join('') || '<p class="none">—</p>'}</div></section>`;
    let html = '';
    if (t.undated.length) html += col('Before the ledger', 'read, year not yet pinned', t.undated, { undated: true, cls: 'undated' });
    t.years.forEach((y) => { html += col(y.year, `${y.books.length} book${y.books.length > 1 ? 's' : ''}`, y.books, { dated: true }); });
    html += col('On the table', 'reading now', t.reading, { cls: 'now' });
    if (t.upNext.length) html += col('Up next', '', t.upNext, { faded: true });
    html += col('Someday', 'waiting in the cabinet', t.someday, { faded: true, cls: 'someday' });
    cols.innerHTML = html;
    const counts = t.years.map((y) => y.books.length), max = Math.max(1, ...counts);
    el.querySelector('.board-stats').innerHTML = t.years.length
      ? t.years.map((y) => `<span title="${y.year}: ${y.books.length}"><i style="height:${(y.books.length / max) * 26 + 4}px"></i>${y.year.slice(2)}</span>`).join('')
      : '<em>Pin years on your books to see your reading by year.</em>';
    cols.querySelectorAll('.bcard').forEach((c) => c.addEventListener('click', (e) => { if (e.target.tagName === 'SELECT' || e.target.tagName === 'OPTION') return; ctx.takeOut(c.dataset.id); }));
    cols.querySelectorAll('.pinyear').forEach((s) => s.addEventListener('change', () => {
      const b = ctx.bookById(s.dataset.id); if (!b || !s.value) return;
      b.finished = s.value; ctx.save(); ctx.onBooksChanged(); render();
    }));
    requestAnimationFrame(drawThread);
  }
  // red thread through every dated card in order, then on to the table
  function drawThread() {
    const tr = track.getBoundingClientRect();
    const pts = [...cols.querySelectorAll('.bcol:not(.undated):not(.someday) .bcard:not(.faded) .tack')].map((t) => { const r = t.getBoundingClientRect(); return [r.left + r.width / 2 - tr.left + track.scrollLeft, r.top + r.height / 2 - tr.top]; });
    svg.setAttribute('width', cols.scrollWidth); svg.setAttribute('height', track.clientHeight);
    if (pts.length < 2) { svg.innerHTML = ''; return; }
    let d = `M${pts[0][0]},${pts[0][1]}`;
    for (let i = 1; i < pts.length; i++) { const [x0, y0] = pts[i - 1], [x1, y1] = pts[i]; d += ` Q${(x0 + x1) / 2},${Math.max(y0, y1) + 40} ${x1},${y1}`; }
    svg.innerHTML = `<path d="${d}" fill="none" stroke="#8e1c16" stroke-width="2.5" stroke-linecap="round" opacity=".85"/>`;
  }
  addEventListener('resize', () => { if (!el.classList.contains('hidden')) drawThread(); });
  return { open() { ctx.openOverlay('boardPanel'); render(); } };
}
