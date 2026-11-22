// The Journal: a leather notebook on the desk. Whatever you type is written onto the page
// by a fountain pen, one inked letter at a time, in a flowing cursive hand.

const PEN_SVG = `
<svg viewBox="0 0 60 260" width="38" height="164" aria-hidden="true">
  <defs>
    <linearGradient id="lacquer" x1="0" x2="1"><stop offset="0" stop-color="#0d0d10"/><stop offset=".45" stop-color="#3a3a44"/><stop offset=".6" stop-color="#15151a"/><stop offset="1" stop-color="#050506"/></linearGradient>
    <linearGradient id="goldp" x1="0" x2="1"><stop offset="0" stop-color="#7a5418"/><stop offset=".5" stop-color="#f0d080"/><stop offset="1" stop-color="#8a6220"/></linearGradient>
  </defs>
  <path d="M30 258 L22 214 Q30 206 38 214 Z" fill="url(#goldp)" stroke="#5a3c10" stroke-width="1"/>
  <line x1="30" y1="256" x2="30" y2="222" stroke="#3a2608" stroke-width="1.2"/>
  <circle cx="30" cy="222" r="2" fill="#3a2608"/>
  <rect x="20" y="196" width="20" height="20" rx="4" fill="url(#lacquer)"/>
  <rect x="18" y="186" width="24" height="10" rx="2" fill="url(#goldp)"/>
  <rect x="16" y="40" width="28" height="148" rx="12" fill="url(#lacquer)"/>
  <rect x="16" y="96" width="28" height="6" fill="url(#goldp)"/>
  <rect x="40" y="44" width="4" height="70" rx="2" fill="url(#goldp)"/>
  <rect x="18" y="8" width="24" height="36" rx="11" fill="url(#lacquer)"/>
  <circle cx="30" cy="10" r="6" fill="url(#goldp)"/>
</svg>`;

export function initJournal(ctx) {
  const el = document.createElement('div');
  el.id = 'journalPanel'; el.className = 'overlay feature hidden';
  el.innerHTML = `
    <div class="journal">
      <div class="jpage jleft">
        <div class="jfleuron">❦</div>
        <h2 class="jtitle">Journal</h2>
        <p class="jsub">Thoughts kept between the covers</p>
        <button class="btn primary jnew">Begin a new page</button>
        <ul class="jentries"></ul>
      </div>
      <div class="jpage jright">
        <div class="jhead">
          <div class="jdate"></div>
          <label class="jabout">Musing on
            <select class="jbook"><option value="">nothing in particular</option></select>
          </label>
        </div>
        <div class="jsheet" tabindex="-1">
          <div class="jink"></div>
          <div class="jpen">${PEN_SVG}</div>
          <div class="jhint">Start typing, and the pen will write.</div>
        </div>
        <div class="jfoot">
          <button class="btn ghost jsound">Nib sound: off</button>
          <button class="btn ghost danger jdel">Tear out this page</button>
          <button class="btn primary jclose">Close the journal</button>
        </div>
      </div>
    </div>
    <textarea class="jinput" aria-label="Journal entry" autocomplete="off" spellcheck="false"></textarea>`;
  document.body.appendChild(el);

  const $q = (s) => el.querySelector(s);
  const ink = $q('.jink'), sheet = $q('.jsheet'), pen = $q('.jpen'), input = $q('.jinput'), hint = $q('.jhint');
  let entry = null, rendered = '', word = null, idleTimer = null, saveTimer = null, nibSound = false, audio = null;

  const journal = () => (ctx.state.journal ||= []);
  const fmtDate = (iso) => new Date(iso).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const rand = (a, b) => a + Math.random() * (b - a);

  // ----- rendering letters as ink -------------------------------------------
  function makeChar(ch, animate) {
    const s = document.createElement('span');
    s.className = 'ch' + (animate ? ' wet' : '');
    s.textContent = ch;
    s.style.setProperty('--r', `${rand(-2.5, 2.5).toFixed(2)}deg`);
    s.style.setProperty('--dy', `${rand(-1.2, 1.2).toFixed(2)}px`);
    s.style.setProperty('--ink', `${Math.round(rand(14, 30))}%`);
    return s;
  }
  function append(ch, animate) {
    if (ch === '\n') { ink.appendChild(document.createElement('br')); word = null; return; }
    if (ch === ' ' || ch === '\t') { ink.appendChild(document.createTextNode(' ')); word = null; return; }
    if (!word) { word = document.createElement('span'); word.className = 'word'; ink.appendChild(word); }
    word.appendChild(makeChar(ch, animate));
  }
  function renderAll(text) {
    ink.innerHTML = ''; word = null;
    for (const ch of text) append(ch, false);
    rendered = text;
  }
  function removeLast() {
    let last = ink.lastChild;
    if (!last) return;
    if (last.nodeType === 1 && last.classList.contains('word')) {
      const c = last.lastChild; if (c) c.remove();
      if (!last.childNodes.length) { last.remove(); }
    } else last.remove();
    last = ink.lastChild;
    word = last && last.nodeType === 1 && last.classList.contains('word') ? last : null;
  }

  // ----- the pen follows the last letter --------------------------------------
  function caretPoint() {
    const marker = document.createElement('span'); marker.className = 'caret'; marker.textContent = '​';
    (word || ink).appendChild(marker);
    const r = marker.getBoundingClientRect(), sr = sheet.getBoundingClientRect();
    marker.remove();
    return { x: r.right - sr.left + sheet.scrollLeft, y: r.bottom - sr.top + sheet.scrollTop - 6 };
  }
  function movePen(writing) {
    const p = caretPoint();
    pen.style.transform = `translate(${p.x - 19}px, ${p.y - 164}px) rotate(${writing ? 28 : 34}deg)`;
    pen.classList.toggle('lifted', !writing);
    if (writing) { pen.classList.remove('scribble'); void pen.offsetWidth; pen.classList.add('scribble'); }
    const bottom = p.y + 40 - sheet.clientHeight;
    if (bottom > sheet.scrollTop) sheet.scrollTop = bottom;
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => pen.classList.add('lifted'), 1100);
  }

  // ----- a soft nib-scratch, off by default -----------------------------------
  function scratch() {
    if (!nibSound) return;
    try {
      audio ||= new (window.AudioContext || window.webkitAudioContext)();
      const len = 0.05, buf = audio.createBuffer(1, audio.sampleRate * len, audio.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
      const s = audio.createBufferSource(); s.buffer = buf;
      const f = audio.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 3500 + Math.random() * 1500; f.Q.value = 1.2;
      const g = audio.createGain(); g.gain.value = 0.05;
      s.connect(f).connect(g).connect(audio.destination); s.start();
    } catch (e) { /* no audio */ }
  }

  // ----- typing ---------------------------------------------------------------
  input.addEventListener('input', () => {
    const v = input.value;
    if (!entry) return;
    if (v.startsWith(rendered)) {
      for (const ch of v.slice(rendered.length)) { append(ch, true); scratch(); }
    } else if (rendered.startsWith(v)) {
      for (let i = 0; i < rendered.length - v.length; i++) removeLast();
    } else renderAll(v);
    rendered = v;
    hint.classList.toggle('hidden', !!v);
    movePen(true);
    entry.text = v; entry.updated = new Date().toISOString();
    clearTimeout(saveTimer); saveTimer = setTimeout(() => { ctx.save(); listEntries(); }, 600);
  });
  // a pen only moves forward: keep the caret at the end
  const toEnd = () => { const n = input.value.length; input.setSelectionRange(n, n); };
  input.addEventListener('keydown', (e) => {
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End', 'PageUp', 'PageDown'].includes(e.key)) e.preventDefault();
    if (e.key === 'Tab') { e.preventDefault(); }
  });
  input.addEventListener('select', toEnd);
  input.addEventListener('click', toEnd);
  sheet.addEventListener('mousedown', (e) => { e.preventDefault(); input.focus(); toEnd(); });

  // ----- entries --------------------------------------------------------------
  function bookOptions() {
    const sel = $q('.jbook'); const books = ctx.state.books;
    const order = { reading: 0, read: 1, unread: 2 };
    const sorted = [...books].sort((a, b) => order[a.status] - order[b.status] || a.title.localeCompare(b.title));
    sel.innerHTML = '<option value="">nothing in particular</option>' + sorted.map((b) => `<option value="${b.id}">${esc(b.title)}</option>`).join('');
  }
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  function listEntries() {
    const ul = $q('.jentries');
    const items = [...journal()].sort((a, b) => b.created.localeCompare(a.created));
    ul.innerHTML = items.length ? '' : '<li class="empty">No pages written yet.</li>';
    for (const en of items) {
      const li = document.createElement('li'); li.className = en === entry ? 'on' : '';
      const about = en.bookId && ctx.bookById(en.bookId);
      li.innerHTML = `<span class="d">${esc(fmtDate(en.created))}</span><span class="t">${esc((en.text || '…').slice(0, 60))}</span>${about ? `<span class="b">on ${esc(about.title)}</span>` : ''}`;
      li.onclick = () => openEntry(en);
      ul.appendChild(li);
    }
  }
  function openEntry(en) {
    entry = en;
    $q('.jdate').textContent = fmtDate(en.created);
    $q('.jbook').value = en.bookId || '';
    input.value = en.text || ''; renderAll(input.value);
    hint.classList.toggle('hidden', !!input.value);
    listEntries();
    requestAnimationFrame(() => { sheet.scrollTop = sheet.scrollHeight; movePen(false); input.focus(); toEnd(); });
  }
  function newEntry() {
    const reading = ctx.state.books.find((b) => b.status === 'reading');
    const en = { id: 'j' + Date.now(), created: new Date().toISOString(), updated: new Date().toISOString(), text: '', bookId: reading ? reading.id : '' };
    journal().push(en); ctx.save(); openEntry(en);
  }
  $q('.jnew').onclick = newEntry;
  $q('.jbook').onchange = (e) => { if (entry) { entry.bookId = e.target.value; ctx.save(); listEntries(); } input.focus(); };
  $q('.jclose').onclick = () => { ctx.save(); ctx.closeOverlay(true); };
  $q('.jsound').onclick = (e) => { nibSound = !nibSound; e.target.textContent = `Nib sound: ${nibSound ? 'on' : 'off'}`; input.focus(); };
  $q('.jdel').onclick = () => {
    if (!entry || !confirm('Tear this page out of the journal? It cannot be put back.')) return;
    ctx.state.journal = journal().filter((x) => x !== entry); ctx.save(); entry = null;
    const rest = [...journal()].sort((a, b) => b.created.localeCompare(a.created));
    if (rest.length) openEntry(rest[0]); else newEntry();
  };

  return {
    open() {
      bookOptions();
      ctx.openOverlay('journalPanel');
      const today = new Date().toDateString();
      const latest = [...journal()].sort((a, b) => b.created.localeCompare(a.created))[0];
      if (latest && new Date(latest.created).toDateString() === today) openEntry(latest); else newEntry();
    },
    focus() { input.focus(); },
  };
}
