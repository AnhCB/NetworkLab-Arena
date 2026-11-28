'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const { performance } = require('perf_hooks');
const { WebSocketServer } = require('ws');
const { PositionHistory } = require('./history');

const ROOT = path.join(__dirname, '..');
const PUBLIC = path.join(ROOT, 'public');
const LOGS = path.join(ROOT, 'logs');
fs.mkdirSync(LOGS, { recursive: true });
const PORT = Number(process.env.PORT || 8080);
const TICK_MS = 1000 / 60;
const WIDTH = 900, HEIGHT = 560, TARGET_R = 22;
const history = new PositionHistory(1000);
let state = { x: WIDTH / 2, y: HEIGHT / 2, vx: 155, vy: 113, r: TARGET_R, t: performance.now() };
let tickLast = performance.now();
const tickIntervals = [];
let shotStream = null, tickStream = null;
let runId = '';
function csvEscape(v) { const s = String(v ?? ''); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; }
function openRun() {
  runId = new Date().toISOString().replace(/[:.]/g, '-');
  shotStream = fs.createWriteStream(path.join(LOGS, `shots-${runId}.csv`));
  tickStream = fs.createWriteStream(path.join(LOGS, `ticks-${runId}.csv`));
  shotStream.write('server_receive_ms,mode,profile,client_shot_id,render_server_ms,click_x,click_y,render_target_x,render_target_y,validation_target_x,validation_target_y,spatial_error_px,hit,rewind_query_ms,rewind_available\n');
  tickStream.write('tick,server_time_ms,interval_ms\n');
}
openRun();
function broadcast(obj) {
  const msg = JSON.stringify(obj);
  for (const ws of wss.clients) if (ws.readyState === 1) ws.send(msg);
}
function moveTarget(dt) {
  state.x += state.vx * dt; state.y += state.vy * dt;
  if (state.x < TARGET_R || state.x > WIDTH - TARGET_R) state.vx *= -1;
  if (state.y < TARGET_R || state.y > HEIGHT - TARGET_R) state.vy *= -1;
  state.x = Math.max(TARGET_R, Math.min(WIDTH - TARGET_R, state.x));
  state.y = Math.max(TARGET_R, Math.min(HEIGHT - TARGET_R, state.y));
}
const server = http.createServer((req, res) => {
  const pathname = new URL(req.url, `http://${req.headers.host}`).pathname;
  const file = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
  const full = path.resolve(PUBLIC, file);
  if (!full.startsWith(PUBLIC + path.sep) && full !== path.join(PUBLIC, 'index.html')) { res.writeHead(403); return res.end('Forbidden'); }
  fs.readFile(full, (err, data) => {
    if (err) { res.writeHead(404); return res.end('Not found'); }
    const ext = path.extname(full);
    res.writeHead(200, { 'Content-Type': ext === '.js' ? 'text/javascript' : ext === '.css' ? 'text/css' : 'text/html; charset=utf-8' });
    res.end(data);
  });
});
const wss = new WebSocketServer({ server });
wss.on('connection', ws => {
  ws.send(JSON.stringify({ type: 'welcome', serverNow: performance.now(), width: WIDTH, height: HEIGHT, tickMs: TICK_MS }));
  ws.on('message', raw => {
    let m; try { m = JSON.parse(raw); } catch { return; }
    if (m.type === 'ping') { ws.send(JSON.stringify({ type: 'pong', clientSend: m.clientSend, serverReceive: performance.now() })); return; }
    if (m.type !== 'shot') return;
    const received = performance.now();
    const mode = m.mode === 'rewind' ? 'rewind' : 'uncompensated';
    const start = performance.now();
    const validation = mode === 'rewind' ? history.at(Number(m.renderServerMs)) : { ...state };
    const queryMs = performance.now() - start;
    const available = Boolean(validation);
    const v = validation || { x: state.x, y: state.y };
    const renderX = Number(m.renderTargetX), renderY = Number(m.renderTargetY);
    const error = Number.isFinite(renderX) && Number.isFinite(renderY) ? Math.hypot(renderX - v.x, renderY - v.y) : null;
    const hit = Number.isFinite(m.clickX) && Number.isFinite(m.clickY) && Math.hypot(m.clickX - v.x, m.clickY - v.y) <= TARGET_R;
    const row = [received, mode, m.profile || 'manual', m.shotId || '', m.renderServerMs, m.clickX, m.clickY, renderX, renderY, v.x, v.y, error, hit, queryMs, available].map(csvEscape).join(',');
    shotStream.write(row + '\n');
    ws.send(JSON.stringify({ type: 'shotResult', shotId: m.shotId, mode, hit, spatialErrorPx: error, validationX: v.x, validationY: v.y, rewindAvailable: available, rewindQueryMs: queryMs }));
  });
});
let tick = 0;
function loop() {
  const now = performance.now();
  const interval = now - tickLast; tickLast = now;
  const dt = Math.min(0.1, interval / 1000);
  moveTarget(dt); state.t = now;
  history.push({ t: now, x: state.x, y: state.y, r: TARGET_R });
  tick++; tickIntervals.push(interval);
  tickStream.write(`${tick},${now},${interval}\n`);
  broadcast({ type: 'snapshot', t: now, x: state.x, y: state.y, r: TARGET_R, tick, intervalMs: interval });
  setTimeout(loop, Math.max(0, TICK_MS - (performance.now() - now)));
}
server.listen(PORT, () => console.log(`NetworkLab Arena running at http://localhost:${PORT}`));
loop();
process.on('SIGINT', () => { shotStream.end(); tickStream.end(); server.close(() => process.exit(0)); });
