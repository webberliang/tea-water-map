#!/usr/bin/env node
// 在本機開茶水表、像使用者一樣操作、留下截圖和報告。只用 Node 22+ 內建功能和電腦上的 Chrome／Edge，不用安裝套件。
// 用法見同一個技能資料夾的 SKILL.md，或執行：node verify.mjs help
import { spawn, execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SKILL = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ROOT = path.resolve(SKILL, '../../..'), DOCS = path.join(ROOT, 'docs');
const COUNTIES = '基隆市 臺北市 新北市 桃園市 新竹市 新竹縣 苗栗縣 臺中市 彰化縣 南投縣 雲林縣 嘉義市 嘉義縣 臺南市 高雄市 屏東縣 宜蘭縣 花蓮縣 臺東縣 澎湖縣 金門縣 連江縣'.split(' ');
const TOWNS = [['新竹市', '東區'], ['新竹市', '北區'], ['新竹市', '香山區'], ['連江縣', '南竿鄉'], ['臺中市', '西屯區']];   // 最後一個拿來做分層 3D 和等待卡
const VIEWS = {
  desktop: { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false },
  mobile: { width: 390, height: 844, deviceScaleFactor: 2, mobile: true }
};
const FEATURES = ['menu', 'route', 'l3', 'wait'];
const PAGES = 2;   // 同時開幾頁。內建顯示晶片上，三頁沒有比較快還會漏按，四頁只剩 0–2 格／秒
const sleep = ms => new Promise(r => setTimeout(r, ms));
const sha = b => createHash('sha256').update(b).digest('hex').slice(0, 12);

/* ---------- 參數 ---------- */
const [cmd = 'help', ...rest] = process.argv.slice(2), opt = {};
for (let i = 0; i < rest.length; i++) {
  const k = rest[i].replace(/^--/, '');
  if (!['only', 'view', 'url', 'out', 'town'].includes(k) || rest[i + 1] === undefined) { console.error(`看不懂的參數：${rest[i]}`); process.exit(2); }
  opt[k] = rest[++i];
}
const REMOTE = !!opt.url && !/^(localhost|127\.0\.0\.1|\[::1\]|.+\.localhost)$/.test(new URL(opt.url).hostname);
const net = ms => ms * (REMOTE ? 3 : 1);   // 要等檔案下載的地方用這個：線上每頁約 20 MB，比本機慢很多。只等畫面反應的地方不放寬
const LIMIT = REMOTE ? 300e3 : 150e3;   // 整趟最久多久，超過就收掉並算失敗
const pick = (v, all, what) => { const L = v ? v.split(',') : all, x = L.find(k => !all.includes(k)); if (x) { console.error(`沒有這個${what}：${x}（可以用 ${all.join('、')}）`); process.exit(2); } return L; };

/* ---------- 找程式 ---------- */
function findChrome() {
  const P = process.env, L = process.platform === 'win32'
    ? [P.ProgramFiles, P['ProgramFiles(x86)'], P.LOCALAPPDATA].filter(Boolean).flatMap(d => [path.join(d, 'Google/Chrome/Application/chrome.exe'), path.join(d, 'Microsoft/Edge/Application/msedge.exe')])
    : ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'];
  return [P.CHROME_PATH, ...L].find(f => f && fs.existsSync(f));
}
async function sameBuild(url) {   // 那個網址送出來的，是不是這個資料夾現在的檔案
  for (const f of ['index.html', 'app.js', 'layers3d.js', 'app.css']) {
    const r = await fetch(new URL(f, url), { cache: 'no-store' });
    if (!r.ok) return `${f} 回 ${r.status}`;
    if (sha(Buffer.from(await r.arrayBuffer())) !== sha(fs.readFileSync(path.join(DOCS, f)))) return `${f} 和 docs/${f} 不一樣`;
  }
  return '';
}

/* ---------- doctor：只讀，回答「值不值得跑」 ---------- */
async function doctor(url) {
  const L = [], add = (ok, t) => { L.push(ok); console.log(`${ok ? '✓' : '✗'} ${t}`); };
  add(+process.versions.node.split('.')[0] >= 22, `Node ${process.versions.node}（需要 22 以上）`);
  const c = findChrome(); add(!!c, c ? `瀏覽器 ${c}` : '找不到 Chrome 或 Edge，請設 CHROME_PATH');
  add(fs.existsSync(path.join(DOCS, 'index.html')), `網站資料夾 ${DOCS}`);
  const cdn = await fetch('https://cdnjs.cloudflare.com/ajax/libs/maplibre-gl/4.7.1/maplibre-gl.js', { method: 'HEAD' }).then(r => r.status, e => e.message);
  add(cdn === 200, `cdnjs 的 MapLibre：${cdn}`);
  if (url) { const e = await sameBuild(url).catch(e => `連不上（${e.cause?.code || e.message}）`); add(!e, `${url}：${e || '就是這個資料夾的檔案'}`); }
  return L.every(Boolean);
}

/* ---------- 啟動與收掉：只收自己開的 ---------- */
const own = { server: null, log: null, chrome: null, cdp: null, profile: null };
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.geojson': 'application/geo+json; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.mp3': 'audio/mpeg' };
function startServer(log) {   // 只送 docs/ 裡的檔。python -m http.server 同時接太多連線會拒絕（Windows 上實測），四頁一起開不夠用
  const out = fs.createWriteStream(log);
  own.server = http.createServer((q, a) => {
    const done = (code, body = '', head = {}) => { out.write(`${code} ${q.method} ${q.url}\n`); a.writeHead(code, { 'Cache-Control': 'no-store', ...head }); a.end(q.method === 'HEAD' ? '' : body); };
    let f; try { f = path.join(DOCS, decodeURIComponent(new URL(q.url, 'http://x').pathname)); } catch { return done(400); }
    if (f !== DOCS && !f.startsWith(DOCS + path.sep)) return done(403);
    if (f.endsWith(path.sep) || f === DOCS) f = path.join(f, 'index.html');
    fs.readFile(f, (e, body) => (e ? done(404) : done(200, body, { 'Content-Type': MIME[path.extname(f).toLowerCase()] || 'application/octet-stream' })));
  });
  own.log = out;
  return new Promise((ok, no) => own.server.once('error', no).listen(0, '127.0.0.1', () => ok(`http://127.0.0.1:${own.server.address().port}/`)));
}
async function startChrome() {
  own.profile = fs.mkdtempSync(path.join(os.tmpdir(), 'verify-tea-'));
  own.chrome = spawn(findChrome(), ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${own.profile}`, '--no-first-run', '--no-default-browser-check', '--mute-audio', '--disable-extensions',
    '--disable-background-networking', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', '--enable-unsafe-swiftshader', 'about:blank'], { stdio: 'ignore', windowsHide: true });
  const f = path.join(own.profile, 'DevToolsActivePort');
  for (let i = 0; i < 150; i++) {
    if (fs.existsSync(f)) { const [port, p] = fs.readFileSync(f, 'utf8').split('\n'); if (p) return (own.cdp = await connect(`ws://127.0.0.1:${port}${p.trim()}`)); }
    await sleep(100);
  }
  throw new Error('瀏覽器 15 秒內沒有開起來');
}
async function cleanup() {
  const gone = (p, ms) => !p || p.exitCode != null || p.signalCode != null ? true : Promise.race([new Promise(r => p.once('exit', () => r(true))), sleep(ms).then(() => false)]);
  if (own.chrome) { own.cdp?.send('Browser.close').catch(() => {}); if (!await gone(own.chrome, 5000)) { own.chrome.kill(); await gone(own.chrome, 3000); } }
  if (own.server) { own.server.closeAllConnections(); await new Promise(r => own.server.close(r)); await new Promise(r => own.log.end(r)); }
  if (own.profile) { try { fs.rmSync(own.profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch (e) { console.warn(`暫存的瀏覽器資料沒刪掉：${own.profile}（${e.code}）`); } }
  const left = [own.chrome].filter(p => p && p.exitCode == null && p.signalCode == null).map(p => p.pid);
  own.chrome = own.server = own.log = own.cdp = own.profile = null;
  return left;
}

/* ---------- 和瀏覽器講話（Chrome DevTools Protocol） ---------- */
function connect(url) {
  return new Promise((ok, no) => {
    const ws = new WebSocket(url), wait = new Map(), on = new Map(); let n = 0;
    const cdp = {
      on,   // sessionId → 收事件的函式
      send: (method, params = {}, sessionId) => new Promise((ok, no) => { const id = ++n; wait.set(id, { ok, no, method }); ws.send(JSON.stringify({ id, method, params, sessionId })); })
    };
    ws.onopen = () => ok(cdp); ws.onerror = () => no(new Error('連不上瀏覽器'));
    ws.onclose = () => { for (const w of wait.values()) w.no(new Error(`瀏覽器關掉了（${w.method}）`)); wait.clear(); };
    ws.onmessage = e => {
      const m = JSON.parse(e.data);
      if (m.id) { const w = wait.get(m.id); wait.delete(m.id); if (m.error) w.no(new Error(`${w.method}：${m.error.message}`)); else w.ok(m.result); }
      else on.get(m.sessionId)?.(m.method, m.params, m.sessionId);
    };
  });
}

// 頁面開始前先裝好：地圖上的字是用 canvas 畫的，innerText 讀不到，所以在畫字時順便看一眼
const WATCH_CANVAS = `(() => { window.__badInk = []; for (const C of [window.CanvasRenderingContext2D, window.OffscreenCanvasRenderingContext2D]) { if (!C) continue; const f = C.prototype.fillText; C.prototype.fillText = function (t, ...a) { if (/undefined|NaN/.test(t)) window.__badInk.push(String(t)); return f.call(this, t, ...a); }; } })()`;

class Page {
  constructor(view, name, out) { Object.assign(this, { view, name, out, errors: [], warnings: [], net: [], reqs: new Map(), busy: new Map(), hold: null, held: [], shots: 0 }); }
  async open(url, hold) {
    const c = own.cdp;
    this.ctx = (await c.send('Target.createBrowserContext')).browserContextId;
    this.target = (await c.send('Target.createTarget', { url: 'about:blank', browserContextId: this.ctx, newWindow: true })).targetId;
    this.sid = (await c.send('Target.attachToTarget', { targetId: this.target, flatten: true })).sessionId;
    c.on.set(this.sid, (...a) => this.event(...a));
    const v = VIEWS[this.view];
    await Promise.all([
      ...['Page', 'Runtime', 'Log', 'Network'].map(d => this.send(`${d}.enable`)),
      this.send('Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: true, flatten: true }),   // 地圖的 worker 也會讀檔，一起看
      this.send('Emulation.setDeviceMetricsOverride', v), this.send('Emulation.setFocusEmulationEnabled', { enabled: true }),
      v.mobile && this.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 }),
      this.send('Page.addScriptToEvaluateOnNewDocument', { source: WATCH_CANVAS })
    ]);
    if (hold) { this.hold = hold; await this.send('Fetch.enable', { patterns: hold.map(urlPattern => ({ urlPattern })) }); }
    await this.send('Page.navigate', { url });
  }
  send(m, p) { return own.cdp.send(m, p, this.sid); }
  event(m, p, sid) {
    if (m === 'Target.attachedToTarget') {
      own.cdp.on.set(p.sessionId, (...a) => this.event(...a));
      for (const d of ['Runtime.enable', 'Network.enable', 'Runtime.runIfWaitingForDebugger']) own.cdp.send(d, {}, p.sessionId).catch(() => {});
    } else if (m === 'Runtime.consoleAPICalled' && (p.type === 'error' || p.type === 'warning' || p.type === 'assert')) {
      (p.type === 'warning' ? this.warnings : this.errors).push(p.args.map(a => a.value ?? a.description ?? '').join(' ').slice(0, 400));
    } else if (m === 'Runtime.exceptionThrown') this.errors.push((p.exceptionDetails.exception?.description || p.exceptionDetails.text).slice(0, 400));
    else if (m === 'Log.entryAdded' && p.entry.level === 'error') this.errors.push(`${p.entry.text} ${p.entry.url || ''}`.slice(0, 400));
    else if (m === 'Network.requestWillBeSent') { this.reqs.set(sid + p.requestId, p.request.url); if (/^http/.test(p.request.url)) this.busy.set(sid + p.requestId, Date.now()); }
    else if (m === 'Network.loadingFinished') this.busy.delete(sid + p.requestId);
    else if (m === 'Network.responseReceived' && p.response.status >= 400) this.net.push(`${p.response.status} ${p.response.url}`);
    else if (m === 'Network.loadingFailed') { this.busy.delete(sid + p.requestId); if (!p.canceled && p.errorText !== 'net::ERR_ABORTED') this.net.push(`${p.errorText} ${this.reqs.get(sid + p.requestId) || ''}`); }
    else if (m === 'Fetch.requestPaused') { if (this.hold) this.held.push(p.requestId); else this.send('Fetch.continueRequest', { requestId: p.requestId }).catch(() => {}); }
  }
  stuck() {   // 超過 3 秒還沒下載完的檔，等最久的排前面
    const L = [...this.busy].map(([k, t]) => [Math.round((Date.now() - t) / 1000), this.reqs.get(k)]).filter(([n]) => n >= 3).sort((a, b) => b[0] - a[0]);
    return L.length ? `；還有 ${L.length} 個檔沒下載完：${L.slice(0, 3).map(([n, u]) => `${u.split('?')[0].split('/').slice(-3).join('/')}（${n} 秒）`).join('、')}` : '';
  }
  async release() { this.hold = null; await Promise.all(this.held.splice(0).map(requestId => this.send('Fetch.continueRequest', { requestId }))); }
  async run(f, ...a) {
    const r = await this.send('Runtime.evaluate', { expression: `(${f})(...${JSON.stringify(a)})`, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result.value;
  }
  async until(what, ms, f, ...a) {
    const t = Date.now(); let v;
    do { v = await this.run(f, ...a); if (v) return v; await sleep(100); } while (Date.now() - t < ms);
    throw new Error(`等了 ${ms / 1000} 秒還沒有：${what}`);
  }
  async tap(sel) {   // 真的按在畫面上那一點；被別的東西蓋住就算失敗
    const at = () => this.run(s => {
      const e = document.querySelector(s); if (!e || !e.getClientRects().length) return null;
      e.scrollIntoView({ block: 'center', behavior: 'instant' });
      const b = e.getBoundingClientRect(), x = b.x + b.width / 2, y = b.y + b.height / 2, h = document.elementFromPoint(x, y);
      return { x, y, hit: !!h && (e === h || e.contains(h)), over: h ? h.tagName + (h.id ? '#' + h.id : '') : '畫面外' };
    }, sel);
    let p, last; const t = Date.now();
    do { last = p; p = await at(); if (p?.hit && last && Math.abs(last.x - p.x) + Math.abs(last.y - p.y) < 1) break; await sleep(80); } while (Date.now() - t < 5000);
    if (!p) throw new Error(`畫面上沒有 ${sel}`); if (!p.hit) throw new Error(`${sel} 被 ${p.over} 蓋住，按不到`);
    if (VIEWS[this.view].mobile) {
      await this.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: p.x, y: p.y }] });
      await this.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    } else for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await this.send('Input.dispatchMouseEvent', { type, x: p.x, y: p.y, button: type === 'mouseMoved' ? 'none' : 'left', clickCount: type === 'mouseMoved' ? 0 : 1 });
  }
  async choose(sel, label) {   // 原生下拉選單的清單不在網頁裡，無頭模式按不到：選好後送出和使用者一樣的 input、change
    await this.until(`${sel} 裡有「${label}」`, net(10000), (s, t) => [...document.querySelector(s).options].some(o => o.textContent === t), sel, label);   // 選項要等地名表下載完才有
    return this.run((s, t) => {
      const e = document.querySelector(s), o = [...e.options].find(o => o.textContent === t);
      if (!e.getClientRects().length || e.disabled) throw new Error(`${s} 看不到或不能選`);
      e.focus(); e.value = o.value; for (const k of ['input', 'change']) e.dispatchEvent(new Event(k, { bubbles: true }));
    }, sel, label);
  }
  async calm(ms = net(20000)) {   // 只看底圖和地形：水路上的光點每 30 毫秒更新一次，areTilesLoaded() 幾乎永遠是 false
    const f = () => { const m = window.__tea?.map; if (!m) return '地圖還沒開'; const L = Object.entries(m.getStyle().sources).filter(([id, s]) => s.type.startsWith('raster') && !m.isSourceLoaded(id)).map(([id]) => id); return m.isMoving() ? '鏡頭還在動' : L.length ? `${L.join('、')} 還在載` : ''; };
    const t = Date.now(); let why; while ((why = await this.run(f))) { if (Date.now() - t > ms) throw new Error(`等了 ${ms / 1000} 秒地圖還沒停好：${why}`); await sleep(100); }
  }
  async shot(name) {
    const f = `${this.view}-${this.name}-${String(++this.shots).padStart(2, '0')}-${name}.png`, r = await this.send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(this.out, f), Buffer.from(r.data, 'base64')); return f;
  }
  bad() {   // 畫面、收合的細節、給螢幕報讀的字、選單、地圖上的字
    return this.run(() => {
      const T = [document.body.innerText, document.getElementById('journeyCard').textContent, ...[...document.querySelectorAll('[aria-label],[title],[placeholder],option')].flatMap(e => [e.getAttribute('aria-label'), e.title, e.placeholder, e.tagName === 'OPTION' ? e.textContent : ''])];
      return [...T.filter(Boolean).flatMap(t => t.match(/.{0,24}(?:undefined|NaN).{0,24}/g) || []), ...window.__badInk.map(t => '地圖上的字：' + t)].slice(0, 10);
    });
  }
  close() { return own.cdp.send('Target.disposeBrowserContext', { browserContextId: this.ctx }).catch(() => {}); }
}

/* ---------- 看得到什麼（只讀） ---------- */
const shown = id => !!document.getElementById(id)?.getClientRects().length;
const routeState = () => {
  const $ = id => document.getElementById(id), vis = id => !!$(id)?.getClientRects().length, m = window.__tea.map;
  const S = [...document.querySelectorAll('#jSteps > li')].map(li => ({ name: li.querySelector('.st-h b')?.textContent.trim() || '', why: li.querySelector('.st-w')?.textContent.trim() || '' }));
  return { card: vis('journeyCard'), title: $('jTitle').textContent, head: $('sumH').textContent, count: $('jEye').textContent, stops: S, lines: m.queryRenderedFeatures({ layers: ['hl-line', 'hl-pipe'] }).length, points: m.queryRenderedFeatures({ layers: ['pulse'] }).length };
};
const mapState = () => {   // 收回 3D 之後要和之前一樣的東西
  const m = window.__tea.map;
  const MOVING = ['pulse', 'supply-fill', 'supply-multi'], FOOT = ['l3-foot-fill', 'l3-foot-line'];   // 前三層一直在呼吸，不比透明度；後兩層收回後留著空殼，看有沒有東西就好
  const foot = FOOT.filter(id => m.getLayer(id));
  return {
    terrain: JSON.stringify(m.getTerrain() || null), foot: foot.length ? m.queryRenderedFeatures({ layers: foot }).length : 0, lines: m.queryRenderedFeatures({ layers: ['hl-line', 'hl-pipe'] }).length,
    layers: Object.fromEntries(m.getStyle().layers.filter(l => !FOOT.includes(l.id)).map(l => [l.id, JSON.stringify([m.getLayoutProperty(l.id, 'visibility') || 'visible', MOVING.includes(l.id) ? null : l.paint || null, l.filter || null])]))
  };
};
const l3State = () => {
  const b = document.getElementById('l3Toggle');
  return { on: document.body.classList.contains('l3-on'), busy: b.getAttribute('aria-busy') === 'true', pressed: b.getAttribute('aria-pressed') === 'true', text: b.textContent, labels: [...document.querySelectorAll('#l3Labels > *')].filter(e => !e.hidden && e.getClientRects().length).map(e => e.textContent), say: document.getElementById('l3Say').textContent };
};

const l3Size = async () => {   // 模型底面在畫面上多大，有沒有被手機的面板蓋住
  const m = window.__tea.map, [w, s, e, n] = (await (await fetch(`tw/l/${document.getElementById('l3Rg').value}.json`)).json()).box, P = [[w, s], [e, s], [e, n], [w, n]].map(c => m.project(c));
  const X = P.map(p => p.x), Y = P.map(p => p.y), d = document.getElementById('dock').getBoundingClientRect(), phone = innerWidth <= 860, W = innerWidth - (phone ? 0 : d.right), H = phone ? d.top : innerHeight;
  const bw = Math.max(...X) - Math.min(...X), bh = Math.max(...Y) - Math.min(...Y), low = Math.max(...Y);
  return { w: Math.round(bw), h: Math.round(bh), ok: Math.max(bw / W, bh / H) >= .35 && low <= H, covered: low > H };
};

/* ---------- 檢查項目。每一件工作自己開一頁，彼此不相干，所以可以同時跑 ---------- */
function makeJob(view, name, out, R, url) {
  const p = new Page(view, name, out), t0 = Date.now();
  const check = (feature, title, ok, detail, shot) => { R.push({ view, feature, name: title, ok: !!ok, detail, shot, at: +((Date.now() - t0) / 1000).toFixed(1) }); console.log(`${ok ? '✓' : '✗'} [${view}] ${title}${detail ? `：${detail}` : ''}`); };
  const attempt = async (feature, title, f) => { try { await f(); return true; } catch (e) { check(feature, title, false, e.message.split('\n')[0] + p.stuck(), await p.shot('failed').catch(() => undefined)); return false; } };
  const clean = async (feature, title) => { const b = await p.bad(); check(feature, `${title}：沒有 undefined、NaN`, !b.length, b.join('｜')); };
  const openHome = async () => { await p.until('首頁', net(20000), shown, 'startBox'); await p.tap('[data-go="home"]'); await p.until('選地方的畫面', 5000, shown, 'entryHome'); };
  const ready = async () => { await p.until('地圖', net(30000), () => window.__tea?.ready); await p.calm(); };
  const finish = async () => {
    check('page', `Console 沒有錯誤（${name}）`, !p.errors.length, [...new Set(p.errors)].slice(0, 5).join('｜'));
    check('page', `沒有 404 或讀取失敗（${name}）`, !p.net.length, [...new Set(p.net)].slice(0, 5).join('｜') || `看了 ${p.reqs.size} 個要求`);
    R.warnings.push(...[...new Set(p.warnings)].map(w => `[${view}] ${w}`)); await p.close();
  };
  const choose = async (c, t) => { await p.choose('#selCounty', c); await p.choose('#selTown', t); };
  const result = t => p.until(`${t}的結果`, net(20000), t => document.getElementById('journeyCard').getClientRects().length && document.getElementById('jTitle').textContent.includes(t) && document.querySelectorAll('#jSteps > li').length, t);
  const route = async (c, t, follow) => {   // 已經在結果頁：按最後一站 → 看全程 → 數站和線
    await clean('route', `${c}${t}`);
    const center = () => p.run(() => window.__tea.map.getCenter().toArray()); await p.calm(); const from = await center();   // 人也是看到畫面停好才按
    await p.tap('#jSteps > li:last-child .go'); await p.until('最後一站亮起來', 5000, () => document.querySelector('#jSteps > li:last-child').classList.contains('sel'));
    if (follow) { await p.calm(); const to = await center(); check('route', `${c}${t}：按最後一站，地圖跟過去`, Math.hypot(to[0] - from[0], to[1] - from[1]) > .001, '', await p.shot(`stop-${c}${t}`)); }
    const single = () => !!document.querySelector('#jSteps > li.sel');
    try { await p.tap('#stAll'); } catch (e) { if (await p.run(single)) throw e; p.warnings.push(`${c}${t}：按了最後一站，還沒按「看全程」就自己跳回全程（電腦忙不過來時會發生，見 features/town-route.md）`); }
    await p.until('回到整條水路', 5000, () => !document.querySelector('#jSteps > li.sel')); await p.calm();   // 看全程時每一段都會亮，這時才數線
    const line = await p.until('水路的線', 5000, () => window.__tea.map.queryRenderedFeatures({ layers: ['hl-line', 'hl-pipe'] }).length).catch(() => 0);
    const s = await p.run(routeState), empty = s.stops.filter(x => !x.name || !x.why).length;
    check('route', `${c}${t}有水路`, s.card && line && s.points && s.stops.length >= 2 && !empty && !s.head.includes('查不到') && s.count.includes(String(s.stops.length)),
      `${s.head}；${s.stops.length} 站（${s.stops.map(x => x.name).join(' → ')}）${empty ? `，${empty} 站沒有內容` : ''}；地圖上 ${line} 段線、${s.points} 個設施`, await p.shot(`route-${c}${t}`));
  };
  const town = (c, t) => attempt('route', `${c}${t}的水路`, async () => {
    if (!await p.run(shown, 'entryHome')) { await p.tap('#backBtn'); await p.until('選地方的畫面', 5000, shown, 'entryHome'); }
    await choose(c, t); await result(t); await route(c, t);
  });
  return { p, check, attempt, clean, openHome, ready, finish, choose, result, route, town, open: hold => p.open(url, hold) };
}
async function jobMenu(j, only, towns) {   // 首頁 → 縣市選單 → 接著換好幾個地方
  await j.open();
  const ok = await j.attempt('menu', '首頁和縣市選單', async () => {
    const { p } = j; await j.ready(); await p.until('縣市名稱', net(10000), () => [...document.querySelectorAll('.rgpill')].some(e => e.getClientRects().length));
    if (only.includes('menu')) {
      const pills = await p.run(() => [...document.querySelectorAll('.rgpill')].filter(e => e.getClientRects().length).map(e => e.innerText.split('\n')[0].trim()));
      j.check('menu', '首頁地圖上有 20 區的名稱', pills.length === 20 && pills.every(Boolean), `${pills.length} 個：${pills.join('、')}`, await p.shot('home')); await j.clean('menu', '首頁');
    }
    await j.openHome(); await p.until('全部地區的資料', net(30000), () => Promise.race([window.__tea.readyP().then(() => true), new Promise(r => setTimeout(r, 200))]));   // 等全部地區的資料到，再數選單
    if (!only.includes('menu')) return;
    const L = await p.run(() => [...document.querySelectorAll('#selCounty option')].filter(o => o.value).map(o => o.textContent)), miss = COUNTIES.filter(c => !L.includes(c)), extra = L.filter(c => !COUNTIES.includes(c));
    j.check('menu', '縣市選單有 22 個', L.length === 22 && !miss.length && !extra.length, `${L.length} 個${miss.length ? `，少了 ${miss}` : ''}${extra.length ? `，多了 ${extra}` : ''}`, await p.shot('county-menu'));
  });
  if (ok && only.includes('route')) for (const [c, t] of towns) await j.town(c, t);
}
async function jobLast(j, only, [c, t]) {   // 等待卡 → 變成水路 → 分層 3D 從兩個入口各拉開、收回一次
  const { p } = j, hold = only.includes('wait'); await j.open(hold && ['*/tw/r/*.json']);   // 把第二批資料攔在半路，才看得到等待卡
  const ok = await j.attempt(hold ? 'wait' : 'route', `${c}${t}：選地方`, async () => {
    await j.openHome(); await j.choose(c, t);
    if (hold) {
      const s = await p.until('等待卡', 5000, () => document.getElementById('pendCard').getClientRects().length && { title: document.getElementById('pdTitle').textContent, n: document.getElementById('pdN').textContent, card: !!document.getElementById('journeyCard').getClientRects().length });
      await sleep(1700);   // 鏡頭先飛過去
      j.check('wait', '資料沒到時是等待卡，不先寫水源', s.title === c + t && /已載入 \d+ 份，共 \d+ 份/.test(s.n) && !s.card, `${s.title}，${s.n}`, await p.shot('wait-card')); await j.clean('wait', '等待卡');
      await p.release();
    }
    await j.result(t);
    if (hold) j.check('wait', '資料到了，等待卡自己變成水路', !await p.run(shown, 'pendCard'), `${await p.run(() => document.getElementById('jTitle').textContent)}，${await p.run(() => document.querySelectorAll('#jSteps > li').length)} 站`, await p.shot('wait-done'));
  });
  await p.release().catch(() => {});
  if (!ok || (only.includes('route') && !await j.attempt('route', `${c}${t}的水路`, () => j.route(c, t, true))) || !only.includes('l3')) return;
  const phone = p.view === 'mobile', top = async () => { if (phone) { await p.tap('#menuBtn'); await p.tap('#l3MobBtn'); } else await p.tap('#l3TopBtn'); };
  const cycle = (name, press) => j.attempt('l3', `分層 3D（${name}）`, async () => {
    await p.calm(); const before = await p.run(mapState);
    await press();
    await p.until('五層拉開', net(30000), () => document.body.classList.contains('l3-on') && document.getElementById('l3Toggle').getAttribute('aria-busy') !== 'true' && !window.__tea.map.isMoving());
    await sleep(900);   // 展開動畫
    const s = await p.run(l3State); j.check('l3', `分層 3D 拉得開（${name}）`, s.on && s.pressed && s.labels.length >= 5, `${s.labels.length} 個標籤：${s.labels.slice(0, 6).join('、')}`, await p.shot(`l3-open-${name}`));
    const z = await p.run(l3Size); j.check('l3', `分層 3D 模型夠大、沒被面板蓋住（${name}）`, z.ok, `底面 ${z.w}×${z.h} 像素${z.covered ? '，被面板蓋住' : ''}`);
    await j.clean('l3', `分層 3D（${name}）`);
    await press(); await p.until('收回平面', 10000, () => !document.body.classList.contains('l3-on')); await p.calm();
    const a = await p.run(mapState), e = await p.run(l3State), ids = [...new Set([...Object.keys(before.layers), ...Object.keys(a.layers)])].filter(k => before.layers[k] !== a.layers[k]);
    const wrong = [(e.on || e.pressed) && '按鈕還是按下的', e.labels.length && `還有 ${e.labels.length} 個標籤`, a.foot && '外框還在', !a.lines && '水路不見了', a.terrain !== before.terrain && `地形 ${before.terrain} → ${a.terrain}`, ids.length && `圖層不一樣：${ids.slice(0, 8).join('、')}`].filter(Boolean);
    j.check('l3', `分層 3D 收得回，地圖復原（${name}）`, !wrong.length, wrong.join('；'), await p.shot(`l3-closed-${name}`));
  });
  await cycle(phone ? '手機選單' : '右上角按鈕', top);
  await cycle('圖層面板', async () => { if (!await p.run(shown, 'l3Toggle')) throw new Error('圖層面板沒有打開'); await p.tap('#l3Toggle'); });
}
function plan(views, only, towns, out, R, url) {
  const last = towns.at(-1), first = towns.slice(0, -1), L = [], [a, b] = views;
  const add = (v, name, f) => v && L.push(async () => { const j = makeJob(v, name, out, R, url); try { await f(j); } catch (e) { j.check('page', `${name} 中斷`, false, e.message); } await j.finish(); });
  const places = v => (only.includes('menu') || (only.includes('route') && first.length)) && add(v, 'places', j => jobMenu(j, only, first)), one = v => only.some(k => k !== 'menu') && add(v, 'last', j => jobLast(j, only, last));
  places(a); one(b); places(b); one(a);   // 大螢幕的頁比較吃顯示晶片，和手機的頁錯開排
  return L;
}
async function pool(L, n) { const q = [...L]; await Promise.all(Array.from({ length: Math.min(n, q.length) }, async () => { while (q.length) await q.shift()(); })); }

async function run() {
  const only = pick(opt.only, FEATURES, '項目'), views = pick(opt.view, Object.keys(VIEWS), '寬度');
  const towns = opt.town ? opt.town.split(',').map(s => { const m = /^(..[市縣])(.+)$/.exec(s); if (!m) { console.error(`--town 要寫「縣市＋鄉鎮」，例如 臺中市西屯區：${s}`); process.exit(2); } return [m[1], m[2]]; }) : TOWNS;
  if (!await doctor(opt.url)) { console.error('環境還沒準備好，先處理上面打 ✗ 的。'); return 2; }
  const d = new Date(), stamp = new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 19).replace(/[-:]/g, '').replace('T', '-') + '-' + process.pid;
  const out = path.resolve(opt.out || path.join(SKILL, 'evidence', stamp)); fs.mkdirSync(out, { recursive: true });
  const R = []; R.warnings = []; let fatal = '', url = opt.url;
  const t0 = Date.now(), late = new Promise((_, no) => setTimeout(() => no(new Error(`超過 ${LIMIT / 1000} 秒`)), LIMIT).unref());
  try {
    [url] = await Promise.all([url || startServer(path.join(out, 'server.log')), startChrome()]);
    const bad = await sameBuild(url); if (bad) throw new Error(`${url} 不是這個資料夾的網站：${bad}`);
    console.log(`\n網站 ${url}　版本 ${sha(fs.readFileSync(path.join(DOCS, 'app.js')))}\n`);
    await Promise.race([pool(plan(views, only, towns, out, R, url), PAGES), late]);
  } catch (e) { fatal = e.message; }
  const left = await cleanup();
  if (!opt.url && fs.existsSync(path.join(out, 'server.log'))) {   // 伺服器自己的紀錄：不靠瀏覽器，再數一次
    const L = fs.readFileSync(path.join(out, 'server.log'), 'utf8').split('\n'), miss = L.filter(l => /^[45]\d\d /.test(l));
    R.push({ view: 'all', feature: 'page', name: '伺服器紀錄沒有 4xx、5xx', ok: !miss.length, detail: miss.slice(0, 5).join('｜') || `${L.filter(Boolean).length} 個要求` });
    console.log(`${miss.length ? '✗' : '✓'} 伺服器紀錄沒有 4xx、5xx：${R.at(-1).detail}`);
  }
  const fails = R.filter(r => !r.ok), ok = !fails.length && !fatal && !left.length;
  const git = a => { try { return execFileSync('git', ['-C', ROOT, ...a], { encoding: 'utf8' }).trim(); } catch { return ''; } };
  fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify({ ok, when: d.toISOString(), commit: git(['rev-parse', '--short', 'HEAD']), dirty: git(['status', '--porcelain', '--', 'docs']).split('\n').filter(Boolean), url, views, only, towns: towns.map(t => t.join('')), seconds: Math.round((Date.now() - t0) / 1000), fatal, leftoverPids: left, warnings: R.warnings, checks: [...R] }, null, 1));
  if (R.warnings.length) console.log(`\n警告 ${R.warnings.length} 則（不算失敗）：\n  ${R.warnings.slice(0, 6).join('\n  ')}`);
  if (fatal) console.log(`\n中途停下來：${fatal}`);
  if (left.length) console.log(`\n沒收乾淨的程序：${left.join('、')}`);
  console.log(`\n${ok ? '全部通過' : `${fatal ? '沒有跑完，' : ''}沒過 ${fails.length} 項`}：${R.length} 項檢查，${Math.round((Date.now() - t0) / 1000)} 秒\n證據 ${out}`);
  return ok ? 0 : 1;
}

for (const s of ['SIGINT', 'SIGTERM']) process.on(s, async () => { await cleanup(); process.exit(130); });
if (cmd === 'doctor') process.exitCode = await doctor(opt.url) ? 0 : 1;
else if (cmd === 'run') process.exit(await run());
else { console.log(`node verify.mjs doctor [--url http://127.0.0.1:8000/]\nnode verify.mjs run [--only ${FEATURES.join(',')}] [--view ${Object.keys(VIEWS).join(',')}] [--town 臺中市西屯區,…] [--url …] [--out 資料夾]`); process.exitCode = cmd === 'help' ? 0 : 2; }
