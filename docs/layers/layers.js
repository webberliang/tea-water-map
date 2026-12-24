/* 茶水表｜分層看新竹（12-23 重做成立體模型）
   同一塊地形疊五層：地形、河川與集水區、水庫與取水、淨水場、供水範圍。選一座淨水場，水沿著光柱一層一層往上走。
   只讀 ../geo、../data、../tiles/terrain 的檔案，不動主地圖的程式。 */
(() => {
'use strict';
const $ = id => document.getElementById(id), T3 = window.THREE;
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const still = matchMedia('(prefers-reduced-motion: reduce)').matches, narrow = () => innerWidth <= 860;
const get = u => fetch(u, { cache: 'no-cache' }).then(r => (r.ok ? r.json() : null)).catch(() => null);
const fail = t => { $('loading').textContent = t; };
const LAYERS = [
  { n: '地形', c: '#c9b98a', say: '雨下在山上，往低處流。東南邊的山有兩千多公尺，西北邊是平地，所以水往西北流。' },
  { n: '河川', c: '#4fb8e8', say: '藍線是河。淡色的一片是集水區：下在裡面的雨，會流到取水的地方。' },
  { n: '水庫取水', c: '#5fe0ef', say: '尖塔是取水的地方。藍色水塊是水庫，水塊的高度就是現在的蓄水率。虛線是送原水的管子。' },
  { n: '淨水場', c: '#ffc46b', say: '每座小房子是一座淨水場，水在這裡變乾淨。紫色弧線是從石門水庫、永和山水庫送來的水。' },
  { n: '供水範圍', c: '#8fe3a5', say: '一塊是一個村里，顏色代表喝哪座淨水場的水。灰色是官方沒有寫清楚的地方。' }];
const PC = { 'twc3-1': '#3fb3c9', 'twc3-2': '#8d92f0', 'twc3-4': '#c58df0', 'twc3-3': '#4fcf9d', 'twc3-5': '#f0a354', 'twc3-6': '#8ac65a', 'twc3-7': '#ee84a4', 'twc3-8': '#bccb58', 'twc3-9': '#6fa8dc',
  'twc3-10': '#d0a56c', 'twc3-11': '#51c3c3', 'twc3-12': '#dd8f7d', 'twc3-13': '#93b4ef', 'twc3-14': '#c79a55', 'twc3-15': '#92a4cc' };
const BOX = [120.86, 24.46, 121.41, 24.96], KX = Math.cos(24.71 * Math.PI / 180) * 111.32, KY = 110.6;
const S = 100, KM = S / ((BOX[2] - BOX[0]) * KX), SZ = (BOX[3] - BOX[1]) * KY * KM, EX = 2.2, HM = KM / 1000 * EX;   // 1 公尺高 = HM 單位（高低放大 2.2 倍）
const lim = (v, a, b) => Math.max(a, Math.min(b, v));
const X = lon => ((lim(lon, BOX[0], BOX[2]) - BOX[0]) / (BOX[2] - BOX[0]) - .5) * S, Z = lat => (.5 - (lim(lat, BOX[1], BOX[3]) - BOX[1]) / (BOX[3] - BOX[1])) * SZ;
const D = {}, NODE = new Map();
const ST = { gap: 0, want: 21, solo: -1, plant: 'twc3-4', spin: !still, th: -.62, ph: 1.16, d: 260, ty: 36, twant: 36, dwant: 260 };

/* ---------- 地形 ---------- */
const G = { n: 256, h: null };
async function loadDem() {   // z10 高程圖磚（terrarium 編碼）拼起來，再取樣成 256×256
  const z = 10, n = 2 ** z, tx = l => (l + 180) / 360 * n, ty = l => (1 - Math.asinh(Math.tan(l * Math.PI / 180)) / Math.PI) / 2 * n;
  const x0 = Math.floor(tx(BOX[0])), x1 = Math.floor(tx(BOX[2])), y0 = Math.floor(ty(BOX[3])), y1 = Math.floor(ty(BOX[1])), W = (x1 - x0 + 1) * 256, H = (y1 - y0 + 1) * 256;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d', { willReadFrequently: true }); g.fillStyle = 'rgb(128,0,0)'; g.fillRect(0, 0, W, H);
  const jobs = []; for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) jobs.push(fetch(`../tiles/terrain/${z}/${x}/${y}.png`).then(r => (r.ok ? r.blob() : null)).then(b => b && createImageBitmap(b, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' })).then(b => b && g.drawImage(b, (x - x0) * 256, (y - y0) * 256)).catch(() => {}));
  await Promise.all(jobs);
  const px = g.getImageData(0, 0, W, H).data, at = (x, y) => { x = Math.max(0, Math.min(W - 1, x)); y = Math.max(0, Math.min(H - 1, y)); const i = (y * W + x) * 4; return Math.max(0, px[i] * 256 + px[i + 1] + px[i + 2] / 256 - 32768); };
  const N = G.n, h = new Float32Array(N * N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const lon = BOX[0] + (BOX[2] - BOX[0]) * i / (N - 1), lat = BOX[3] - (BOX[3] - BOX[1]) * j / (N - 1), u = (tx(lon) - x0) * 256 - .5, v = (ty(lat) - y0) * 256 - .5, a = Math.floor(u), b = Math.floor(v), f = u - a, k = v - b;
    h[j * N + i] = (at(a, b) * (1 - f) + at(a + 1, b) * f) * (1 - k) + (at(a, b + 1) * (1 - f) + at(a + 1, b + 1) * f) * k;
  }
  G.h = h;
}
const elev = (lon, lat) => { const N = G.n, u = Math.max(0, Math.min(N - 1.001, (lon - BOX[0]) / (BOX[2] - BOX[0]) * (N - 1))), v = Math.max(0, Math.min(N - 1.001, (BOX[3] - lat) / (BOX[3] - BOX[1]) * (N - 1))), i = u | 0, j = v | 0, f = u - i, k = v - j, h = G.h; return (h[j * N + i] * (1 - f) + h[j * N + i + 1] * f) * (1 - k) + (h[(j + 1) * N + i] * (1 - f) + h[(j + 1) * N + i + 1] * f) * k; };
const Y = (lon, lat) => elev(lon, lat) * HM;
function reliefGeo(step) {
  const N = Math.floor((G.n - 1) / step) + 1, pos = new Float32Array(N * N * 3), uv = new Float32Array(N * N * 2), idx = [];
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const k = j * N + i, a = i / (N - 1), b = j / (N - 1); pos[k * 3] = (a - .5) * S; pos[k * 3 + 1] = G.h[Math.min(G.n - 1, Math.round(b * (G.n - 1))) * G.n + Math.min(G.n - 1, Math.round(a * (G.n - 1)))] * HM; pos[k * 3 + 2] = (b - .5) * SZ; uv[k * 2] = a; uv[k * 2 + 1] = 1 - b; }
  for (let j = 0; j < N - 1; j++) for (let i = 0; i < N - 1; i++) { const a = j * N + i; idx.push(a, a + N, a + 1, a + 1, a + N, a + N + 1); }
  const g = new T3.BufferGeometry(); g.setAttribute('position', new T3.BufferAttribute(pos, 3)); g.setAttribute('uv', new T3.BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
function skirt(depth) {   // 模型的四面側邊
  const N = G.n, P = [], I = [], C = [], edge = (f, n) => { const s = P.length / 3; for (let i = 0; i < n; i++) { const [x, y, z] = f(i); P.push(x, y, z, x, -depth, z); C.push(.62, .53, .42, .2, .17, .15); if (i) { const a = s + i * 2; I.push(a - 2, a - 1, a, a, a - 1, a + 1); } } };
  const p = (i, j) => [(i / (N - 1) - .5) * S, G.h[j * N + i] * HM, (j / (N - 1) - .5) * SZ];
  edge(i => p(i, N - 1), N); edge(i => p(N - 1, N - 1 - i), N); edge(i => p(N - 1 - i, 0), N); edge(i => p(0, i), N);
  const g = new T3.BufferGeometry(); g.setAttribute('position', new T3.Float32BufferAttribute(P, 3)); g.setAttribute('color', new T3.Float32BufferAttribute(C, 3)); g.setIndex(I); g.computeVertexNormals();
  return new T3.Mesh(g, new T3.MeshLambertMaterial({ vertexColors: true, side: T3.DoubleSide }));
}

/* ---------- 每一層的貼圖：同一塊地形，畫上不同的東西 ---------- */
const PX = () => (narrow() ? 1024 : 1536);
function sheet(draw, w) { const cv = document.createElement('canvas'); cv.width = w; cv.height = Math.round(w * SZ / S); const g = cv.getContext('2d'); g.lineJoin = g.lineCap = 'round'; draw(g, cv.width, cv.height); const t = new T3.CanvasTexture(cv); t.anisotropy = 4; return t; }
const rings = g => (!g ? [] : g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : []), lines = g => (!g ? [] : g.type === 'LineString' ? [g.coordinates] : g.type === 'MultiLineString' ? g.coordinates : []);
const pen = (g, w, h) => {
  const x = l => (l - BOX[0]) / (BOX[2] - BOX[0]) * w, y = l => (BOX[3] - l) / (BOX[3] - BOX[1]) * h, trace = cs => cs.forEach((c, i) => (i ? g.lineTo(x(c[0]), y(c[1])) : g.moveTo(x(c[0]), y(c[1]))));
  return { poly(f, fill, stroke, lw) { g.beginPath(); for (const p of rings(f.geometry)) for (const r of p) { trace(r); g.closePath(); } if (fill) { g.fillStyle = fill; g.fill('evenodd'); } if (stroke) { g.strokeStyle = stroke; g.lineWidth = lw; g.stroke(); } },
    line(f, stroke, lw, dash) { g.beginPath(); for (const l of lines(f.geometry)) trace(l); g.strokeStyle = stroke; g.lineWidth = lw; g.setLineDash(dash || []); g.stroke(); g.setLineDash([]); } };
};
const HYP = [[0, 196, 207, 168], [80, 176, 196, 146], [300, 140, 168, 116], [800, 112, 138, 98], [1500, 122, 124, 100], [2200, 160, 150, 132], [3200, 232, 228, 220]];
const hyp = m => { let i = 1; while (i < HYP.length - 1 && m > HYP[i][0]) i++; const a = HYP[i - 1], b = HYP[i], t = Math.max(0, Math.min(1, (m - a[0]) / (b[0] - a[0]))); return [1, 2, 3].map(k => a[k] + (b[k] - a[k]) * t); };
function groundTex() {
  const w = PX();
  return sheet((g, W, H) => {
    const N = 512, c = document.createElement('canvas'), m = document.createElement('canvas'); c.width = c.height = m.width = m.height = N;
    const mg = m.getContext('2d'), mp = pen(mg, N, N); mg.fillStyle = '#000'; mg.fillRect(0, 0, N, N); for (const f of D.counties.features) mp.poly(f, 'rgb(90,0,0)', 'rgb(90,0,0)', 1); for (const f of D.towns.features) mp.poly(f, 'rgb(255,0,0)', 'rgb(255,0,0)', 1);
    const M = mg.getImageData(0, 0, N, N).data, cg = c.getContext('2d'), im = cg.createImageData(N, N);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const lon = BOX[0] + (BOX[2] - BOX[0]) * i / N, lat = BOX[3] - (BOX[3] - BOX[1]) * j / N, k = (j * N + i) * 4, e = elev(lon, lat), land = M[k], q = .0022;
      let col = land < 40 ? [38, 82, 104] : hyp(e);
      if (land >= 40) { const s = Math.max(.62, Math.min(1.25, 1 + (elev(lon + q, lat - q) - elev(lon - q, lat + q)) * .0011)); col = col.map(v => v * s); if (land < 180) { const y = (col[0] + col[1] + col[2]) / 3; col = col.map(v => (v * .25 + y * .75) * .5 + 14); } }
      im.data[k] = col[0]; im.data[k + 1] = col[1]; im.data[k + 2] = col[2]; im.data[k + 3] = 255;
    }
    cg.putImageData(im, 0, 0); g.imageSmoothingQuality = 'high'; g.drawImage(c, 0, 0, W, H);
    const p = pen(g, W, H), u = W / 1536;
    for (const f of D.roads.features) if (+f.properties.r <= 1) p.line(f, 'rgba(255,250,235,.55)', 1.6 * u);
    for (const f of D.towns.features) p.poly(f, null, 'rgba(30,48,40,.5)', 1.8 * u);
    for (const f of D.rivers.features) if (+f.properties.rank === 1) p.line(f, 'rgba(70,150,190,.75)', 3 * u);
  }, w);
}
function holo(g, W, H, c) {   // 每一層淡淡的底：鄉鎮界和外框，看得出是同一塊地
  const p = pen(g, W, H), u = W / 1536; for (const f of D.towns.features) p.poly(f, c + '17', c + '66', 1.8 * u); return [p, u];
}
/* ---------- 立體物件 ---------- */
const mat = (c, o = 1, e = 0) => new T3.MeshLambertMaterial({ color: c, transparent: o < 1, opacity: o, emissive: c, emissiveIntensity: e });
function tube(pts, r, m, seg) { const c = new T3.CatmullRomCurve3(pts, false, 'centripetal'); return new T3.Mesh(new T3.TubeGeometry(c, seg || Math.min(400, Math.max(8, pts.length * 3)), r, 6), m); }
const thin = (cs, km) => { const o = []; let l = null; for (const c of cs) { if (l && Math.hypot((c[0] - l[0]) * KX, (c[1] - l[1]) * KY) < km) continue; o.push(c); l = c; } if (cs.length && o[o.length - 1] !== cs[cs.length - 1]) o.push(cs[cs.length - 1]); return o; };
const drape = (cs, up) => thin(cs, .35).map(([x, y]) => new T3.Vector3(X(x), Y(x, y) + up, Z(y)));
function dashes(pts, r, m) {   // 示意管線：一段一段的管子
  const g = new T3.Group(); if (pts.length < 2) return g; const c = new T3.CatmullRomCurve3(pts, false, 'centripetal'), L = c.getLength(), n = Math.max(1, Math.round(L / 1.5));
  for (let i = 0; i < n; i++) { const a = c.getPointAt(i / n), b = c.getPointAt((i + .6) / n), d = b.clone().sub(a), k = new T3.Mesh(CYL, m); k.position.copy(a).addScaledVector(d, .5); k.scale.set(r, d.length(), r); k.quaternion.setFromUnitVectors(UP, d.normalize()); g.add(k); }
  return g;
}
let CYL, UP, GROUPS = [], SEL3 = null, FLOW = null, LB = [];
const shapes = geom => rings(geom).map(p => { const s = new T3.Shape(thin(p[0], .06).map(c => new T3.Vector2(X(c[0]), -Z(c[1])))); return s; });
const cen = f => { let a = 0, b = 0, n = 0; for (const p of rings(f.geometry)) for (const c of p[0]) { a += c[0]; b += c[1]; n++; } return [a / n, b / n]; };
const RP = id => { const r = D.res?.reservoirs?.find?.(x => 'r-' + x.id === id) || D.res?.[id.slice(2)]; return r?.pct ?? RPCT[id] ?? null; };
const RPCT = {};
function plantHouse(c, big) {   // 淨水場：廠房加兩個沉澱池
  const g = new T3.Group(), s = big ? 2 : 1.3, w = mat('#f4efe2', 1, .25), r = mat(c, 1, big ? .55 : .2), wtr = mat('#58cfe6', 1, .5);
  const b = new T3.Mesh(new T3.BoxGeometry(1.5, .8, 1), w); b.position.set(-.55, .4, 0); const t = new T3.Mesh(new T3.CylinderGeometry(.01, .98, .55, 4), r); t.rotation.y = Math.PI / 4; t.scale.set(1.12, 1, .78); t.position.set(-.55, 1.07, 0); g.add(b, t);
  for (const z of [-.55, .55]) { const k = new T3.Mesh(new T3.CylinderGeometry(.46, .46, .34, 20), w), q = new T3.Mesh(new T3.CylinderGeometry(.38, .38, .36, 20), wtr); k.position.set(.85, .17, z); q.position.set(.85, .19, z); g.add(k, q); }
  g.scale.setScalar(s); return g;
}
const LY = [0, 0, 0, 0, 0], layerY = i => LY[i] + (i ? .25 : 0);
function label(layer, lon, lat, up, html, cls, c, when) { const el = document.createElement('span'); el.className = cls; if (c) el.style.setProperty('--c', c); el.innerHTML = html; $('labels').append(el); const o = { el, layer, x: X(lon), y: (layer === 4 ? 0 : Y(lon, lat)) + up, z: Z(lat), when }; LB.push(o); return o; }

function build(scene) {
  CYL = new T3.CylinderGeometry(1, 1, 1, 7); UP = new T3.Vector3(0, 1, 0);
  const fine = reliefGeo(1), rough = reliefGeo(2), w = PX();
  GROUPS = LAYERS.map(() => { const g = new T3.Group(); scene.add(g); return g; });
  const put = (i, tex) => { const m = new T3.Mesh(rough, new T3.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, side: T3.DoubleSide })); m.renderOrder = i * 2; GROUPS[i].add(m); return m; };
  // 1 地形
  const ground = new T3.Mesh(fine, new T3.MeshLambertMaterial({ map: groundTex() })); GROUPS[0].add(ground, skirt(5));
  // 2 河川與集水區
  put(1, sheet((g, W, H) => { const [p, u] = holo(g, W, H, '#4fb8e8'); for (const f of D.icatch.features) p.poly(f, 'rgba(79,184,232,.13)', 'rgba(130,215,250,.45)', 2 * u); for (const f of D.catch.features) p.poly(f, 'rgba(95,224,190,.2)', 'rgba(130,240,215,.6)', 2 * u);
    for (const f of D.rivers.features) p.line(f, +f.properties.rank === 1 ? 'rgba(80,190,245,.95)' : 'rgba(80,190,245,.5)', (+f.properties.rank === 1 ? 5 : 1.8) * u); }, w));
  for (const f of D.rivers.features) if (+f.properties.rank === 1) for (const l of lines(f.geometry)) if (l.length > 3) GROUPS[1].add(tube(drape(l, .12), .2, mat('#4fb8e8', 1, .45)));
  // 3 水庫與取水
  put(2, sheet((g, W, H) => holo(g, W, H, '#5fe0ef'), w));
  const wm = new T3.MeshPhongMaterial({ color: '#2fa4d8', emissive: '#1673a8', emissiveIntensity: .5, transparent: true, opacity: .92, shininess: 90 }), seen = new Set();
  for (const f of D.resw.features) {
    const id = f.properties.id, c = cen(f), y = Y(c[0], c[1]), pct = RPCT[id] ?? 100, full = 3.4;
    for (const s of shapes(f.geometry)) {
      const e = new T3.ExtrudeGeometry(s, { depth: full, bevelEnabled: false }); e.rotateX(-Math.PI / 2);
      const m = new T3.Mesh(e, wm); m.position.y = y; m.scale.y = Math.max(.05, pct / 100); GROUPS[2].add(m);
      const b = new T3.LineSegments(new T3.EdgesGeometry(e, 88), new T3.LineBasicMaterial({ color: '#b9f2fb', transparent: true, opacity: .4 })); b.position.y = y; GROUPS[2].add(b);
    }
    const n = NODE.get(id); if (n && !seen.has(id)) { seen.add(id); label(2, n.lon, n.lat, full + 1.4, `${esc(n.name)}<small>${RPCT[id] != null ? Math.round(RPCT[id]) + '%' : ''}</small>`, 'lb-pt', '#5fe0ef', () => ST.solo === 2 || (ST.solo < 0 && INVOLVED.has(id))); }
  }
  for (const n of NODE.values()) if (n.kind === 'intake' || n.kind === 'weir') { const m = new T3.Mesh(new T3.ConeGeometry(.55, 1.9, 5), mat('#d8fbff', 1, .5)); m.position.set(X(n.lon), Y(n.lon, n.lat) + .95, Z(n.lat)); m.userData.id = n.id; GROUPS[2].add(m); label(2, n.lon, n.lat, 2.7, esc(n.name), 'lb-sm', '', () => ST.solo === 2 && !INVOLVED.has(n.id)); }
  const pm = mat('#9fd9e6', 1, .35); for (const f of D.paths.features) if (f.properties.kind !== 'river') for (const l of lines(f.geometry)) GROUPS[2].add(dashes(drape(l, .35), .1, pm));
  // 4 淨水場與跨區送水
  put(3, sheet((g, W, H) => holo(g, W, H, '#ffc46b'), w));
  for (const n of NODE.values()) if (n.kind === 'plant') { const h = plantHouse(PC[n.id] || '#ffc46b', false); h.position.set(X(n.lon), Y(n.lon, n.lat) + .05, Z(n.lat)); h.userData.id = n.id; GROUPS[3].add(h); label(3, n.lon, n.lat, 3.2, esc(n.name.replace('淨水場', '')), 'lb-sm', '', () => ST.solo === 3 && n.id !== ST.plant); }
  const vm = mat('#a99cff', 1, .5);
  for (const f of D.support.features) if (f.properties.status === 'support') { const l = lines(f.geometry).flat(), a = l[0], b = l[l.length - 1]; if (!a) continue; const p = new T3.Vector3(X(a[0]), Y(a[0], a[1]) + .4, Z(a[1])), q = new T3.Vector3(X(b[0]), Y(b[0], b[1]) + .4, Z(b[1])), m = p.clone().add(q).multiplyScalar(.5); m.y += p.distanceTo(q) * .32; GROUPS[3].add(tube([p, m, q], .16, vm, 60)); }
  // 5 供水範圍：每個村里一塊
  const flat = new T3.Mesh(new T3.PlaneGeometry(S, SZ), new T3.MeshBasicMaterial({ map: sheet((g, W, H) => holo(g, W, H, '#8fe3a5'), narrow() ? 512 : 1024), transparent: true, depthWrite: false, side: T3.DoubleSide })); flat.rotation.x = -Math.PI / 2; flat.renderOrder = 8; GROUPS[4].add(flat);
  for (const f of D.vill.features) { const ps = Array.isArray(f.properties.plants) ? f.properties.plants : [], c = f.properties.conf === '待確認' && !ps.length ? '#6d7f83' : PC[ps[0]] || '#6d7f83', m = new T3.Mesh(new T3.ExtrudeGeometry(shapes(f.geometry), { depth: 1, bevelEnabled: false }), mat(c, .9, .2)); m.rotation.x = -Math.PI / 2; m.scale.z = .35; m.userData.ps = ps; GROUPS[4].add(m); }
  // 四角的立柱：看得出上下是對齊的
  for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const m = new T3.Mesh(CYL, new T3.MeshBasicMaterial({ color: '#bfeaf2', transparent: true, opacity: .28 })); m.position.set(a * S / 2, 0, b * SZ / 2); m.userData.post = 1; scene.add(m); POSTS.push(m); }
  LAYERS.forEach((L, i) => { const o = label(i, BOX[0], BOX[1], 0, `<i>${i + 1}</i>${esc(L.n)}`, 'lb-layer', L.c, () => ST.solo < 0 || ST.solo === i); o.corner = 1; o.y = 1.2; });
}
const POSTS = []; let INVOLVED = new Set();

/* ---------- 選淨水場：畫出這條水路 ---------- */
function setPlant(pid, scene) {
  ST.plant = pid; if (SEL3) { SEL3.forEach(o => o.g.remove(o.m)); } SEL3 = []; LB.filter(l => l.sel).forEach(l => l.el.remove()); LB = LB.filter(l => !l.sel); FLOW = null; INVOLVED = new Set();
  const n = NODE.get(pid), J = D.J.journeys[pid] || [], c = PC[pid] || '#5fe0ef', add = (i, m) => { GROUPS[i].add(m); SEL3.push({ g: GROUPS[i], m }); return m; };
  const refs = k => J.filter(s => s.k === k).flatMap(s => [s.ref, ...(s.refs || [])]).filter(Boolean), ink = [...new Set(refs('intake'))].map(i => NODE.get(i)).filter(Boolean), rsv = [...new Set(refs('reservoir'))].map(i => NODE.get(i)).filter(Boolean);
  [...ink, ...rsv].forEach(x => INVOLVED.add(x.id));
  // 集水區亮起來
  const cs = new Set(refs('catchment')); for (const f of [...D.icatch.features, ...D.catch.features]) if (cs.has(f.properties.id)) for (const p of rings(f.geometry)) { const l = drape(p[0], .3); if (l.length > 3) add(1, tube([...l, l[0]], .16, mat('#a8f0ff', 1, .8))); }
  const riv = D.paths.features.filter(f => f.properties.plant === pid && f.properties.kind === 'river'); for (const f of riv) for (const l of lines(f.geometry)) if (l.length > 2) add(1, tube(drape(l, .3), .42, mat('#7fe0ff', 1, .9)));
  const pipes = D.paths.features.filter(f => f.properties.plant === pid && f.properties.kind !== 'river'), hot = mat('#e6fdff', 1, .9); for (const f of pipes) for (const l of lines(f.geometry)) add(2, dashes(drape(l, .55), .24, hot));
  for (const i of ink) { const m = add(2, new T3.Mesh(new T3.ConeGeometry(.95, 3.1, 6), mat('#ffffff', 1, .8))); m.position.set(X(i.lon), Y(i.lon, i.lat) + 1.55, Z(i.lat)); }
  const h = add(3, plantHouse(c, true)); h.position.set(X(n.lon), Y(n.lon, n.lat) + .05, Z(n.lat)); GROUPS[3].children.forEach(k => { if (k.userData.id) k.visible = k.userData.id !== pid; });
  const mine = GROUPS[4].children.filter(k => k.userData.ps); let sx = 0, sz = 0, cnt = 0; for (const k of mine) { const on = k.userData.ps.includes(pid); k.scale.z = on ? 1.9 : .3; k.material.opacity = on ? .97 : .4; if (on) { const b = new T3.Box3().setFromObject(k), q = b.getCenter(new T3.Vector3()); sx += q.x; sz += q.z; cnt++; } }
  const tags = [...ink.map(i => [2, i, 3.9, i.name]), [3, n, 4.2, n.name]]; for (const [i, q, up, t] of tags) label(i, q.lon, q.lat, up, esc(t), 'lb-pt', LAYERS[i].c, () => ST.solo < 0 || ST.solo === i).sel = 1;
  // 光柱：同一個地點，往上一層投影
  const beams = [], beam = (lon, lat, a, b, col, y0, y1) => beams.push({ x: X(lon), z: Z(lat), a, b, y0: y0 ?? Y(lon, lat), y1: y1 ?? (b === 4 ? 0 : Y(lon, lat)), col });
  for (const i of ink) { beam(i.lon, i.lat, 0, 1, '#5fbfe8'); beam(i.lon, i.lat, 1, 2, '#5fe0ef'); } for (const r of rsv) { beam(r.lon, r.lat, 0, 1, '#5fbfe8'); beam(r.lon, r.lat, 1, 2, '#5fe0ef'); } beam(n.lon, n.lat, 2, 3, '#ffd48a'); beam(n.lon, n.lat, 3, 4, '#a5f0b7');
  BEAMS.forEach(b => scene.remove(b.m)); BEAMS = beams.map(b => { const m = new T3.Mesh(CYL, new T3.MeshBasicMaterial({ color: b.col, transparent: true, opacity: .42, blending: T3.AdditiveBlending, depthWrite: false })); m.renderOrder = 20; scene.add(m); return { ...b, m }; });
  // 水珠走的路：河 → 取水口 → 上一層 → 水庫或管線 → 淨水場 → 村里
  const path = [], P = (lon, lat, i, up = .6) => path.push({ x: X(lon), z: Z(lat), h: (i === 4 ? 2 : Y(lon, lat)) + up, i });
  const last = riv.length ? riv.reduce((a, f) => { const l = lines(f.geometry).flat(); return l.length > a.length ? l : a; }, []) : [], t0 = ink[0] || rsv[0];
  if (last.length && t0) { const dd = q => Math.hypot((q[0] - t0.lon) * KX, (q[1] - t0.lat) * KY); const l = dd(last[0]) < dd(last[last.length - 1]) ? [...last].reverse() : last; thin(l, 1).forEach(q => P(q[0], q[1], 1)); }
  for (const i of ink) { P(i.lon, i.lat, 1); P(i.lon, i.lat, 2, 1.4); } if (!ink.length && rsv[0]) P(rsv[0].lon, rsv[0].lat, 1); for (const r of rsv.slice(-1)) P(r.lon, r.lat, 2, 3.4);
  P(n.lon, n.lat, 2); P(n.lon, n.lat, 3, 1.6); P(n.lon, n.lat, 4, .4); if (cnt) path.push({ x: sx / cnt, z: sz / cnt, h: 2.6, i: 4 });
  FLOW = path.length > 2 ? path : null;
  const names = [...ink.map(i => i.name), ...(rsv.length ? [rsv.map(r => r.name).join('、')] : []), n.name];
  WHOLE = `${names.length > 1 ? `水從${names.map(x => `<b>${esc(x)}</b>`).join(' → ')}` : `水在<b>${esc(n.name)}</b>變乾淨`}，${cnt ? `供水範圍有 <b>${cnt} 個村里</b>` : '主要供應苗栗，也支援新竹'}。亮的直線是同一個地點，往上一層投影。`;
  $('plantSel').value = pid; say();
}
let BEAMS = [], WHOLE = '';
const say = () => { $('say').innerHTML = ST.solo < 0 ? WHOLE : esc(LAYERS[ST.solo].say); };
function sync() {
  document.querySelectorAll('#tabs button').forEach((b, i) => b.setAttribute('aria-pressed', String(ST.solo === i)));
  $('foldBtn').setAttribute('aria-pressed', String(ST.want < 2)); $('foldBtn').textContent = ST.want < 2 ? '分開五層' : '疊回一張'; $('spinBtn').setAttribute('aria-pressed', String(ST.spin)); $('spinBtn').textContent = ST.spin ? '停止旋轉' : '自動旋轉';
  GROUPS.forEach((g, i) => { g.visible = ST.solo < 0 || ST.solo === i || i === 0; }); say(); frame();
}
function frame() {   // 依畫面形狀決定鏡頭距離，整疊放得下
  const open = ST.want > 2, one = ST.solo >= 0, a = innerWidth / innerHeight, m = narrow();
  ST.twant = one ? 8 : open ? ST.want * 4 * .46 : 2; ST.dwant = Math.max(one ? 205 : open ? 276 : 205, (one ? 178 : 196) / Math.min(a, 1.1)) * (m ? 1.02 : 1);
}

async function boot() {
  if (!T3) return fail('立體模型的程式沒有載入，請重新整理。');
  let R; try { R = new T3.WebGLRenderer({ canvas: $('gl'), antialias: true, alpha: true, powerPreference: 'high-performance' }); } catch (e) { return fail('這個瀏覽器開不了 3D 畫面，請換一個瀏覽器，或回地圖看水路。'); }
  const F = { counties: 'geo/tw_counties.geojson', towns: 'geo/hc_towns.geojson', vill: 'geo/hc_villages.geojson', roads: 'geo/roads.geojson', rivers: 'geo/rivers.geojson', icatch: 'geo/intake_catchments.geojson', catch: 'geo/catchments.geojson', resw: 'geo/reservoirs_water.geojson', paths: 'geo/paths.geojson', nodes: 'geo/nodes.geojson', support: 'geo/support.geojson', J: 'data/journeys.json', res: 'data/reservoirs.json' };
  const K = Object.keys(F), vals = await Promise.all([...K.map(k => get('../' + F[k])), loadDem()]); K.forEach((k, i) => { D[k] = vals[i] || (k === 'J' ? { journeys: {} } : { features: [] }); });
  if (!D.nodes.features.length) return fail('資料讀不到，請重新整理。');
  for (const f of D.nodes.features) NODE.set(f.properties.id, { ...f.properties, lon: f.geometry.coordinates[0], lat: f.geometry.coordinates[1] });
  const walk = o => { if (Array.isArray(o)) return o.forEach(walk); if (o && typeof o === 'object') { if (o.id != null && o.pct != null) RPCT['r-' + o.id] = +o.pct; Object.values(o).forEach(v => typeof v === 'object' && walk(v)); } }; walk(D.res);
  const scene = new T3.Scene(), cam = new T3.PerspectiveCamera(32, 1, 1, 1500);
  scene.add(new T3.HemisphereLight('#dcecf2', '#4a443c', .62)); const sun = new T3.DirectionalLight('#fff0d6', .5); sun.position.set(-60, 120, -50); scene.add(sun);
  build(scene);
  const sel = $('plantSel'); for (const n of NODE.values()) if (n.kind === 'plant' && D.J.journeys[n.id]) { const o = document.createElement('option'); o.value = n.id; o.textContent = n.name; sel.append(o); }
  $('tabs').innerHTML = LAYERS.map((L, i) => `<button type="button" style="--c:${L.c}" aria-pressed="false"><i>${i + 1}</i>${esc(L.n)}</button>`).join('');
  document.querySelectorAll('#tabs button').forEach((b, i) => b.onclick = () => { ST.solo = ST.solo === i ? -1 : i; if (ST.want < 2) ST.want = 21; sync(); });
  $('foldBtn').onclick = () => { ST.want = ST.want < 2 ? 21 : .45; ST.solo = -1; sync(); }; $('spinBtn').onclick = () => { ST.spin = !ST.spin; sync(); };
  sel.onchange = () => { ST.solo = -1; setPlant(sel.value, scene); sync(); };
  const q = new URLSearchParams(location.search).get('plant'); setPlant(NODE.has(q) && D.J.journeys[q] ? q : ST.plant, scene);
  // 水珠
  const NP = still ? 26 : 70, pg = new T3.BufferGeometry(), pp = new Float32Array(NP * 3); pg.setAttribute('position', new T3.BufferAttribute(pp, 3));
  const dc = document.createElement('canvas'); dc.width = dc.height = 64; const dg = dc.getContext('2d'), gr = dg.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, '#fff'); gr.addColorStop(.35, 'rgba(150,240,255,.95)'); gr.addColorStop(1, 'rgba(80,200,255,0)'); dg.fillStyle = gr; dg.fillRect(0, 0, 64, 64);
  const pts = new T3.Points(pg, new T3.PointsMaterial({ size: 2.7, map: new T3.CanvasTexture(dc), transparent: true, depthWrite: false, depthTest: false, blending: T3.AdditiveBlending })); pts.frustumCulled = false; pts.renderOrder = 30; scene.add(pts);
  // 操作
  const el = $('stage'), P = new Map(); let pin = 0;
  el.addEventListener('pointerdown', e => { P.set(e.pointerId, [e.clientX, e.clientY]); el.setPointerCapture(e.pointerId); el.classList.add('drag'); if (ST.spin) { ST.spin = false; sync(); } if (P.size === 2) { const [a, b] = [...P.values()]; pin = Math.hypot(a[0] - b[0], a[1] - b[1]); } });
  el.addEventListener('pointermove', e => { const o = P.get(e.pointerId); if (!o) return; if (P.size === 1) { ST.th -= (e.clientX - o[0]) * .006; ST.ph = Math.max(.12, Math.min(1.5, ST.ph - (e.clientY - o[1]) * .005)); } P.set(e.pointerId, [e.clientX, e.clientY]); if (P.size === 2) { const [a, b] = [...P.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pin) ST.dwant = ST.d = Math.max(60, Math.min(520, ST.d * pin / d)); pin = d; } });
  const up = e => { P.delete(e.pointerId); pin = 0; if (!P.size) el.classList.remove('drag'); }; el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
  el.addEventListener('wheel', e => { e.preventDefault(); ST.dwant = Math.max(60, Math.min(520, ST.dwant * Math.exp(e.deltaY * .0012))); }, { passive: false });
  const size = () => { const w = el.clientWidth, h = el.clientHeight; R.setPixelRatio(Math.min(devicePixelRatio || 1, narrow() ? 2 : 1.75)); R.setSize(w, h, false); cam.aspect = w / h; const pb = narrow() ? document.querySelector('.panel').offsetHeight : 0; cam.setViewOffset(w, h, narrow() ? 0 : -w * .085, narrow() ? pb * .46 : h * .035, w, h); cam.updateProjectionMatrix(); frame(); };
  addEventListener('resize', size); size(); sync(); ST.d = ST.dwant; ST.ty = ST.twant; if (still) { ST.gap = ST.want; LY.forEach((_, i) => { LY[i] = i * ST.want; }); }
  $('loading').remove();
  const v = new T3.Vector3(); let t0 = performance.now(), run = 0;
  const tick = t => {
    requestAnimationFrame(tick); if (document.hidden) { t0 = t; return; } const dt = Math.min(60, t - t0); t0 = t;
    const k = still ? 1 : 1 - Math.exp(-dt * .0042); ST.gap += (ST.want - ST.gap) * k; for (let i = 1; i < 5; i++) LY[i] += ((ST.solo === i ? 17 : i * ST.want) - LY[i]) * k; ST.d += (ST.dwant - ST.d) * k; ST.ty += (ST.twant - ST.ty) * k; if (ST.spin) ST.th += dt * .00009;
    GROUPS.forEach((g, i) => { g.position.y = layerY(i); }); const H = layerY(4); POSTS.forEach(m => { m.position.y = H / 2; m.scale.set(.09, Math.max(.01, H), .09); m.visible = ST.solo < 0 && H > 4; });
    const all = ST.solo < 0 && ST.gap > 3; BEAMS.forEach(b => { const a = layerY(b.a) + b.y0, c = layerY(b.b) + b.y1; b.m.position.set(b.x, (a + c) / 2, b.z); b.m.scale.set(.3, Math.max(.01, c - a), .3); b.m.visible = all; });
    if (FLOW) { const q = FLOW.map(p => [p.x, layerY(p.i) + p.h, p.z]), L = [0]; for (let i = 1; i < q.length; i++) L.push(L[i - 1] + Math.hypot(q[i][0] - q[i - 1][0], q[i][1] - q[i - 1][1], q[i][2] - q[i - 1][2])); if (!still) run += dt * .013; const T = L[L.length - 1];
      for (let i = 0; i < NP; i++) { const s = (run + T * i / NP) % T; let j = 1; while (j < L.length - 1 && L[j] < s) j++; const f = (s - L[j - 1]) / Math.max(1e-6, L[j] - L[j - 1]); for (let a = 0; a < 3; a++) pp[i * 3 + a] = q[j - 1][a] + (q[j][a] - q[j - 1][a]) * f; } pg.attributes.position.needsUpdate = true; }
    pts.visible = !!FLOW && ST.solo < 0;
    cam.position.set(Math.sin(ST.th) * Math.sin(ST.ph) * ST.d, ST.ty + Math.cos(ST.ph) * ST.d, Math.cos(ST.th) * Math.sin(ST.ph) * ST.d); cam.lookAt(0, ST.ty, 0); R.render(scene, cam);
    const w = el.clientWidth, h = el.clientHeight;
    let cx = S / 2, cz = SZ / 2, best = -1e9; for (const [a, b] of [[-1, 1], [1, 1], [1, -1], [-1, -1]]) { v.set(a * S / 2, ST.ty, b * SZ / 2).project(cam); if (v.x > best) { best = v.x; cx = a * S / 2; cz = b * SZ / 2; } }
    const used = [];
    for (const o of LB) { const on = o.when() && (o.corner || ST.gap > 3 || o.layer >= 2); if (!on) { o.el.hidden = true; continue; } v.set(o.corner ? cx : o.x, layerY(o.layer) + o.y, o.corner ? cz : o.z).project(cam); let x = (v.x * .5 + .5) * w, y = (-v.y * .5 + .5) * h; o.el.hidden = v.z > 1 || (o.corner && ST.gap < 3 && o.layer > 0);
      if (o.el.hidden) continue; const ew = o.el.offsetWidth, eh = o.el.offsetHeight; if (o.corner) { x = Math.min(w - ew - 8, x + 12); y -= eh / 2; } else { x = Math.max(6, Math.min(w - ew - 6, x - ew / 2)); y -= eh; for (let q = 0; q < 2; q++) for (const u of used) if (Math.abs(u[1] - y) < (u[3] + eh) / 2 + 2 && x < u[0] + u[2] && x + ew > u[0]) y = u[1] - eh - 3; } used.push([x, y, ew, eh]); o.el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`; }
  };
  requestAnimationFrame(tick); window.__l3 = { ST, sync };
}
boot();
})();
