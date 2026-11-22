// The Knowledge Globe: ideas (gold stars) and books (leather beads) spread over a celestial
// sphere, with arcs wherever a book carries an idea. Following the arcs book → idea → book
// is how the dots get connected.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

export function graphOf(state) {
  const ideas = state.knowledge.ideas;
  const nodes = [], edges = [], byId = new Map();
  for (const i of ideas) { const n = { id: 'i:' + i.id, type: 'idea', idea: i }; nodes.push(n); byId.set(n.id, n); }
  for (const b of state.books) { const n = { id: 'b:' + b.id, type: 'book', book: b }; nodes.push(n); byId.set(n.id, n); }
  for (const i of ideas) for (const [bid, note] of Object.entries(i.books || {})) {
    if (byId.has('b:' + bid)) edges.push({ a: 'i:' + i.id, b: 'b:' + bid, note, idea: i });
  }
  const adj = new Map(nodes.map((n) => [n.id, []]));
  edges.forEach((e, k) => { adj.get(e.a).push(k); adj.get(e.b).push(k); });
  return { nodes, edges, byId, adj };
}

// Deterministic force layout on the unit sphere.
export function layoutOf(graph) {
  const { nodes, edges } = graph, n = nodes.length;
  const ideas = nodes.filter((x) => x.type === 'idea');
  const P = new Map();
  const fib = (i, N) => { const y = 1 - (2 * (i + 0.5)) / N, r = Math.sqrt(1 - y * y), a = i * 2.39996; return new THREE.Vector3(Math.cos(a) * r, y * 0.9, Math.sin(a) * r).normalize(); };
  ideas.forEach((x, i) => P.set(x.id, fib(i, ideas.length)));
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5;
  for (const x of nodes) if (x.type === 'book') {
    const ns = graph.adj.get(x.id).map((k) => P.get(edges[k].a));
    const v = ns.length ? ns.reduce((s, p) => s.add(p), new THREE.Vector3()) : new THREE.Vector3(rnd(), rnd(), rnd());
    v.add(new THREE.Vector3(rnd(), rnd(), rnd()).multiplyScalar(0.4)); P.set(x.id, v.normalize());
  }
  const pts = nodes.map((x) => P.get(x.id)), idx = new Map(nodes.map((x, i) => [x.id, i]));
  const F = pts.map(() => new THREE.Vector3()), d = new THREE.Vector3();
  for (let it = 0; it < 260; it++) {
    F.forEach((f) => f.set(0, 0, 0));
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      d.subVectors(pts[i], pts[j]); const l2 = Math.max(d.lengthSq(), 0.002);
      const k = (nodes[i].type === 'idea' && nodes[j].type === 'idea' ? 0.012 : 0.004) / l2;
      d.normalize().multiplyScalar(k); F[i].add(d); F[j].sub(d);
    }
    for (const e of edges) { const i = idx.get(e.a), j = idx.get(e.b); d.subVectors(pts[j], pts[i]).multiplyScalar(0.06); F[i].add(d.clone().multiplyScalar(0.3)); F[j].sub(d); }
    const step = 0.6 * (1 - it / 300);
    for (let i = 0; i < n; i++) pts[i].addScaledVector(F[i], step).normalize();
  }
  return P;
}

// Equirectangular map of the graph, used as the glowing skin of the globe in the room.
export function globeCanvas(graph, P, colorOf) {
  const W = 1024, H = 512, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#0b1424'); bg.addColorStop(0.5, '#13223a'); bg.addColorStop(1, '#0b1424');
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  g.strokeStyle = 'rgba(200,160,80,.18)'; g.lineWidth = 1;
  for (let x = 0; x <= W; x += W / 24) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); }
  for (let y = 0; y <= H; y += H / 12) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
  for (let i = 0; i < 400; i++) { g.fillStyle = `rgba(255,240,200,${Math.random() * 0.35})`; g.fillRect(Math.random() * W, Math.random() * H, 1.5, 1.5); }
  const uv = (p) => { const th = Math.acos(Math.max(-1, Math.min(1, p.y))); let ph = Math.atan2(p.z, -p.x); if (ph < 0) ph += Math.PI * 2; return [ph / (Math.PI * 2) * W, th / Math.PI * H]; };
  g.strokeStyle = 'rgba(232,190,100,.55)'; g.lineWidth = 1.6;
  const q = new THREE.Vector3();
  for (const e of graph.edges) {
    const a = P.get(e.a), b = P.get(e.b); let prev = null;
    for (let s = 0; s <= 24; s++) {
      q.copy(a).lerp(b, s / 24).normalize(); const cur = uv(q);
      if (prev && Math.abs(cur[0] - prev[0]) < W / 2) { g.beginPath(); g.moveTo(prev[0], prev[1]); g.lineTo(cur[0], cur[1]); g.stroke(); }
      prev = cur;
    }
  }
  for (const nd of graph.nodes) {
    const [x, y] = uv(P.get(nd.id));
    if (nd.type === 'idea') {
      const gr = g.createRadialGradient(x, y, 0, x, y, 16); gr.addColorStop(0, 'rgba(255,240,190,1)'); gr.addColorStop(0.3, 'rgba(240,190,90,.8)'); gr.addColorStop(1, 'rgba(240,190,90,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(x, y, 16, 0, Math.PI * 2); g.fill();
    } else { g.fillStyle = colorOf(nd.book); g.beginPath(); g.arc(x, y, 4.5, 0, Math.PI * 2); g.fill(); g.strokeStyle = 'rgba(240,210,150,.8)'; g.lineWidth = 1; g.stroke(); }
  }
  return c;
}

const STAR = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,248,220,1)'); gr.addColorStop(0.18, 'rgba(255,215,120,.95)'); gr.addColorStop(0.45, 'rgba(230,170,70,.35)'); gr.addColorStop(1, 'rgba(200,140,50,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  g.strokeStyle = 'rgba(255,240,200,.8)'; g.lineWidth = 2; g.beginPath(); g.moveTo(64, 14); g.lineTo(64, 114); g.moveTo(14, 64); g.lineTo(114, 64); g.stroke();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
})();

export function initGlobe(ctx) {
  const el = document.createElement('div');
  el.id = 'globePanel'; el.className = 'overlay feature hidden';
  el.innerHTML = `
    <div class="globe-wrap">
      <canvas class="globe-canvas"></canvas>
      <div class="globe-labels"></div>
      <div class="globe-title"><h2>The Knowledge Globe</h2><p>Gold stars are ideas, beads are your books. Hover to trace a thread; click to read it.</p></div>
      <aside class="globe-side parchment hidden"></aside>
      <div class="globe-foot">
        <button class="btn ghost gconnect">Connect a book to an idea</button>
        <button class="btn primary gclose">Step back</button>
      </div>
    </div>`;
  document.body.appendChild(el);
  const canvas = el.querySelector('.globe-canvas'), labels = el.querySelector('.globe-labels'), side = el.querySelector('.globe-side');

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 50); camera.position.set(0, 0.4, 3.4);
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true; controls.enablePan = false; controls.minDistance = 1.7; controls.maxDistance = 5.5; controls.autoRotate = true; controls.autoRotateSpeed = 0.35; controls.rotateSpeed = 0.6;
  scene.add(new THREE.AmbientLight(0xffe8c0, 1.4)); const dl = new THREE.DirectionalLight(0xffd8a0, 2.2); dl.position.set(3, 4, 5); scene.add(dl);
  // the celestial sphere and its brass armillary rings
  scene.add(new THREE.Mesh(new THREE.SphereGeometry(0.985, 64, 48), new THREE.MeshBasicMaterial({ color: 0x0c1628, transparent: true, opacity: 0.72, depthWrite: false })));
  const grid = new THREE.Group(); scene.add(grid);
  const lineMat = new THREE.LineBasicMaterial({ color: 0xc8a050, transparent: true, opacity: 0.13 });
  for (let i = 0; i < 12; i++) { const c = new THREE.EllipseCurve(0, 0, 0.99, 0.99).getPoints(96); const l = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(c), lineMat); l.rotation.y = (i / 12) * Math.PI; grid.add(l); }
  for (let k = -4; k <= 4; k++) { const y = k / 5, r = Math.sqrt(1 - y * y) * 0.99; const c = new THREE.EllipseCurve(0, 0, r, r).getPoints(96); const l = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(c), lineMat); l.rotation.x = Math.PI / 2; l.position.y = y * 0.99; grid.add(l); }
  const brass = new THREE.MeshStandardMaterial({ color: 0xc89b45, metalness: 0.9, roughness: 0.3 });
  const m1 = new THREE.Mesh(new THREE.TorusGeometry(1.22, 0.012, 10, 160), brass); scene.add(m1);
  const m2 = new THREE.Mesh(new THREE.TorusGeometry(1.26, 0.016, 10, 160), brass); m2.rotation.x = Math.PI / 2; m2.rotation.y = 0.41; scene.add(m2);
  const haloTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); const gr = g.createRadialGradient(64, 64, 20, 64, 64, 64); gr.addColorStop(0, 'rgba(255,255,255,.6)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c); })();
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex, color: 0x6688cc, transparent: true, opacity: 0.18, depthWrite: false, blending: THREE.AdditiveBlending })); halo.scale.setScalar(3.6); scene.add(halo);
  // backdrop of faint stars
  const sp = new Float32Array(1500 * 3); for (let i = 0; i < sp.length; i++) sp[i] = (Math.random() - 0.5) * 30;
  const starGeo = new THREE.BufferGeometry(); starGeo.setAttribute('position', new THREE.BufferAttribute(sp, 3));
  scene.add(new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xffeacc, size: 0.03, transparent: true, opacity: 0.5 })));

  const graphLayer = new THREE.Group(); scene.add(graphLayer);
  let G = null, P = null, nodeObjs = new Map(), edgeObjs = [], labelEls = new Map(), hover = null, selected = null, path = null, open = false;

  function build() {
    graphLayer.clear(); labels.innerHTML = ''; nodeObjs = new Map(); edgeObjs = []; labelEls = new Map();
    G = graphOf(ctx.state); P = layoutOf(G);
    for (const nd of G.nodes) {
      const p = P.get(nd.id);
      let obj;
      if (nd.type === 'idea') {
        obj = new THREE.Sprite(new THREE.SpriteMaterial({ map: STAR, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
        obj.scale.setScalar(0.17); obj.position.copy(p).multiplyScalar(1.02);
      } else {
        const lonely = !G.adj.get(nd.id).length;
        obj = new THREE.Mesh(new THREE.SphereGeometry(lonely ? 0.018 : 0.026, 16, 12), new THREE.MeshStandardMaterial({ color: ctx.leatherColor(nd.book), roughness: 0.4, metalness: 0.2, emissive: 0x332210, transparent: true, opacity: nd.book.status === 'unread' ? 0.55 : 1 }));
        obj.position.copy(p).multiplyScalar(1.0);
      }
      obj.userData.node = nd; graphLayer.add(obj); nodeObjs.set(nd.id, obj);
      const lab = document.createElement('div'); lab.className = 'glabel ' + nd.type;
      lab.textContent = nd.type === 'idea' ? nd.idea.name : nd.book.title;
      labels.appendChild(lab); labelEls.set(nd.id, lab);
    }
    const q = new THREE.Vector3();
    G.edges.forEach((e) => {
      const a = P.get(e.a), b = P.get(e.b), pts = [];
      for (let s = 0; s <= 32; s++) { const t = s / 32; q.copy(a).lerp(b, t).normalize().multiplyScalar(1 + 0.09 * Math.sin(Math.PI * t)); pts.push(q.clone()); }
      const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0xe8be64, transparent: true, opacity: 0.32, depthWrite: false }));
      graphLayer.add(line); edgeObjs.push(line);
    });
    applyHighlight();
  }

  // ----- highlighting --------------------------------------------------------
  function related(id) {
    const ids = new Set([id]), es = new Set();
    for (const k of G.adj.get(id) || []) { es.add(k); ids.add(G.edges[k].a); ids.add(G.edges[k].b); }
    return { ids, es };
  }
  function applyHighlight() {
    const focus = path || (hover || selected ? related(hover || selected) : null);
    edgeObjs.forEach((l, k) => { const on = focus && focus.es.has(k); l.material.opacity = focus ? (on ? 0.95 : 0.05) : 0.32; l.material.color.setHex(on ? 0xffe2a0 : 0xe8be64); });
    nodeObjs.forEach((o, id) => {
      const on = !focus || focus.ids.has(id);
      if (o.isSprite) { o.material.opacity = on ? 1 : 0.2; o.scale.setScalar(id === (hover || selected) ? 0.24 : 0.17); }
      else { o.material.emissive.setHex(id === (hover || selected) ? 0xaa7722 : on && focus ? 0x553311 : 0x332210); o.scale.setScalar(id === (hover || selected) ? 1.7 : 1); }
      labelEls.get(id).classList.toggle('lit', !!focus && focus.ids.has(id));
      labelEls.get(id).classList.toggle('dim', !!focus && !focus.ids.has(id));
    });
  }

  // ----- the side panel -------------------------------------------------------
  const bookLine = (b, note, extra = '') => `<li><a data-book="${b.id}">${esc(b.title)}</a> <span class="by">${esc(b.author)}</span>${note ? `<p>${esc(note)}</p>` : ''}${extra}</li>`;
  function showSide(id) {
    const nd = G.byId.get(id); side.classList.remove('hidden');
    if (nd.type === 'idea') {
      const i = nd.idea;
      const items = Object.entries(i.books).map(([bid, note]) => { const b = ctx.bookById(bid); return b ? bookLine(b, note, `<button class="x" data-unlink="${bid}" title="Remove this link">×</button>`) : ''; }).join('');
      side.innerHTML = `<button class="gx">×</button><div class="kicker">Idea</div><h3>${esc(i.name)}</h3><p class="desc">${esc(i.desc || '')}</p><ul class="glist">${items}</ul>`;
      side.querySelectorAll('[data-unlink]').forEach((x) => x.onclick = () => { delete i.books[x.dataset.unlink]; ctx.save(); ctx.onKnowledgeChange(); build(); select(id); });
    } else {
      const b = nd.book;
      const mine = G.adj.get(id).map((k) => G.edges[k]);
      const dots = new Map();
      for (const e of mine) for (const k of G.adj.get(e.a)) { const o = G.edges[k].b; if (o !== id) { const arr = dots.get(o) || []; arr.push(e.idea.name); dots.set(o, arr); } }
      const ranked = [...dots.entries()].sort((x, y) => y[1].length - x[1].length);
      side.innerHTML = `<button class="gx">×</button><div class="kicker">${esc(ctx.genreName(b.genre))} · ${b.status === 'read' ? 'read' : b.status === 'reading' ? 'reading now' : 'not yet read'}</div>
        <h3>${esc(b.title)}</h3><p class="by">${esc(b.author)}</p>
        <h4>Ideas it carries</h4><ul class="glist">${mine.map((e) => `<li><a data-idea="${e.idea.id}">${esc(e.idea.name)}</a><p>${esc(e.note)}</p></li>`).join('') || '<li><i>No ideas linked yet. Use “Connect a book to an idea”.</i></li>'}</ul>
        <h4>Connected dots</h4><ul class="glist dots">${ranked.slice(0, 12).map(([o, via]) => { const ob = G.byId.get(o).book; return `<li><a data-book="${ob.id}">${esc(ob.title)}</a> <span class="by">via ${esc(via.join(', '))}</span></li>`; }).join('') || '<li><i>Nothing yet.</i></li>'}</ul>
        <h4>Trace a path to…</h4><select class="gpath"><option value="">another book</option>${ctx.state.books.filter((x) => x.id !== b.id).map((x) => `<option value="${x.id}">${esc(x.title)}</option>`).join('')}</select><div class="gpathout"></div>
        <button class="btn gtake">Take this book out</button>`;
      side.querySelector('.gtake').onclick = () => ctx.takeOut(b.id);
      side.querySelector('.gpath').onchange = (e) => tracePath(id, 'b:' + e.target.value);
    }
    side.querySelector('.gx').onclick = () => { selected = null; path = null; side.classList.add('hidden'); controls.autoRotate = true; applyHighlight(); };
    side.querySelectorAll('[data-book]').forEach((a) => a.onclick = () => select('b:' + a.dataset.book));
    side.querySelectorAll('[data-idea]').forEach((a) => a.onclick = () => select('i:' + a.dataset.idea));
  }
  function tracePath(from, to) {
    const out = side.querySelector('.gpathout');
    if (!G.byId.has(to)) { path = null; out.innerHTML = ''; applyHighlight(); return; }
    const prev = new Map([[from, null]]), q = [from];
    while (q.length) { const cur = q.shift(); if (cur === to) break; for (const k of G.adj.get(cur)) { const e = G.edges[k], nxt = e.a === cur ? e.b : e.a; if (!prev.has(nxt)) { prev.set(nxt, [cur, k]); q.push(nxt); } } }
    if (!prev.has(to)) { path = null; out.innerHTML = '<p><i>No thread joins these two yet.</i></p>'; applyHighlight(); return; }
    const ids = new Set([to]), es = new Set(), steps = [];
    for (let cur = to; prev.get(cur); cur = prev.get(cur)[0]) { const [p, k] = prev.get(cur); ids.add(p); es.add(k); steps.unshift(cur); }
    steps.unshift(from); path = { ids, es };
    out.innerHTML = '<ol class="steps">' + steps.map((s) => { const n = G.byId.get(s); return `<li class="${n.type}">${esc(n.type === 'idea' ? n.idea.name : n.book.title)}</li>`; }).join('') + '</ol>';
    applyHighlight();
  }
  function select(id) {
    selected = id; path = null; controls.autoRotate = false;
    const p = P.get(id), dist = camera.position.length();
    flyTo = { from: camera.position.clone(), to: p.clone().multiplyScalar(dist), t: 0 };
    showSide(id); applyHighlight();
  }
  let flyTo = null;

  // ----- connecting -----------------------------------------------------------
  el.querySelector('.gconnect').onclick = () => {
    const pre = selected && G.byId.get(selected)?.type === 'book' ? G.byId.get(selected).book.id : '';
    selected = null; path = null; controls.autoRotate = false; side.classList.remove('hidden'); applyHighlight();
    side.innerHTML = `<button class="gx">×</button><div class="kicker">Connect the dots</div><h3>Link a book to an idea</h3>
      <label>Book<select class="cb">${ctx.state.books.map((b) => `<option value="${b.id}" ${b.id === pre ? 'selected' : ''}>${esc(b.title)}</option>`).join('')}</select></label>
      <label>Idea<select class="ci">${ctx.state.knowledge.ideas.map((i) => `<option value="${i.id}">${esc(i.name)}</option>`).join('')}<option value="__new">A new idea…</option></select></label>
      <label class="cnew hidden">Name the idea<input class="cn" placeholder="e.g. Courage in small things"></label>
      <label>How does this book carry it?<textarea class="cnote" rows="3" placeholder="Your own note…"></textarea></label>
      <button class="btn primary csave">Draw the thread</button>`;
    side.querySelector('.gx').onclick = () => { side.classList.add('hidden'); controls.autoRotate = true; };
    const ci = side.querySelector('.ci');
    ci.onchange = () => side.querySelector('.cnew').classList.toggle('hidden', ci.value !== '__new');
    side.querySelector('.csave').onclick = () => {
      const bid = side.querySelector('.cb').value, note = side.querySelector('.cnote').value.trim();
      let idea;
      if (ci.value === '__new') {
        const name = side.querySelector('.cn').value.trim(); if (!name) return;
        let id = slug(name); while (ctx.state.knowledge.ideas.some((i) => i.id === id)) id += '-x';
        idea = { id, name, desc: '', books: {}, mine: true }; ctx.state.knowledge.ideas.push(idea);
      } else idea = ctx.state.knowledge.ideas.find((i) => i.id === ci.value);
      idea.books[bid] = note || 'Linked by you.';
      ctx.save(); ctx.onKnowledgeChange(); build(); select('b:' + bid);
    };
  };
  el.querySelector('.gclose').onclick = () => ctx.closeOverlay(true);

  // ----- picking & render loop ---------------------------------------------------
  const ray = new THREE.Raycaster(), mouse = new THREE.Vector2(); let down = null;
  canvas.addEventListener('pointermove', (e) => {
    const r = canvas.getBoundingClientRect(); mouse.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(mouse, camera); ray.params.Points = { threshold: 0.02 };
    const hits = ray.intersectObjects([...nodeObjs.values()], false).filter((h) => h.point.dot(camera.position) > 0);
    const id = hits[0]?.object.userData.node.id || null;
    if (id !== hover) { hover = id; canvas.style.cursor = id ? 'pointer' : 'grab'; applyHighlight(); }
  });
  canvas.addEventListener('pointerdown', (e) => { down = [e.clientX, e.clientY]; });
  canvas.addEventListener('pointerup', (e) => { if (down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 5 && hover) select(hover); down = null; });

  const v = new THREE.Vector3();
  const w0 = () => canvas.clientWidth, h0 = () => canvas.clientHeight;
  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return;
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
  }
  function frame() {
    if (!open) return;
    requestAnimationFrame(frame);
    resize();
    if (flyTo) { flyTo.t = Math.min(1, flyTo.t + 0.03); const e = 1 - (1 - flyTo.t) ** 3; camera.position.copy(flyTo.from).lerp(flyTo.to, e).setLength(flyTo.from.length()); if (flyTo.t >= 1) flyTo = null; }
    controls.update();
    // keep the globe clear of the side panel by sliding the view left while it's open
    const sideOpen = !side.classList.contains('hidden');
    if (sideOpen) camera.setViewOffset(w0(), h0(), Math.min(side.offsetWidth, w0() * 0.45) / 2, 0, w0(), h0()); else camera.clearViewOffset();
    renderer.render(scene, camera);
    const w = canvas.clientWidth, h = canvas.clientHeight, camDir = camera.position.clone().normalize();
    const focus = hover || selected || path;
    nodeObjs.forEach((o, id) => {
      const lab = labelEls.get(id), facing = o.position.clone().normalize().dot(camDir);
      const show = facing > 0.15 && (o.isSprite || facing > 0.82 || lab.classList.contains('lit'));
      if (!show || (focus && lab.classList.contains('dim') && !o.isSprite)) { lab.style.display = 'none'; return; }
      v.copy(o.position).project(camera);
      lab.style.display = 'block';
      lab.style.transform = `translate(${(v.x * 0.5 + 0.5) * w}px, ${(-v.y * 0.5 + 0.5) * h}px) translate(-50%, ${o.isSprite ? '-150%' : '60%'})`;
      lab.style.opacity = String(Math.min(1, (facing - 0.15) * 2.5));
    });
  }
  return {
    open() { ctx.openOverlay('globePanel'); build(); open = true; controls.autoRotate = true; side.classList.add('hidden'); selected = null; path = null; frame(); },
    close() { open = false; },
  };
}
