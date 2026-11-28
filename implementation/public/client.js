'use strict';

const canvas = document.getElementById('arena');
const ctx = canvas.getContext('2d');
const $ = id => document.getElementById(id);
const modeEl = $('mode');
const profileEl = $('profile');
const bufferEl = $('buffer');

let ws = null;
let reconnectTimer = null;
let syncTimer = null;
let clockOffset = 0;
let clockReady = false;
let snapshots = [];
let latest = null;
let shots = 0;
let hits = 0;
let errors = [];
let latestQuery = null;
let recentServerIntervals = [];
let events = [];
let pendingShots = new Map();
let lastRenderedTarget = null;
let flashes = [];

const PROFILE_INFO = {
  A: 'Ideal baseline · target RTT <5 ms · 0 ms jitter · 0% loss. Verify the actual network conditions before recording results.',
  B: 'Moderate profile · target RTT 75 ms · ±15 ms jitter · 0% loss. Apply this profile externally with Linux tc/netem.',
  C: 'Severe profile · target RTT 75 ms · ±15 ms jitter · 5% loss. Apply this profile externally with Linux tc/netem.'
};

function log(message) {
  const line = document.createElement('div');
  line.textContent = `[${new Date().toLocaleTimeString()}] ${message}`;
  $('log').prepend(line);
  while ($('log').children.length > 30) $('log').lastElementChild.remove();
}

function setConnection(connected, message) {
  const el = $('connection');
  el.classList.toggle('connected', connected);
  el.innerHTML = `<i></i> ${message}`;
  $('gameStatus').textContent = connected ? 'Live · server authoritative' : 'Waiting for server…';
  $('canvasOverlay').classList.toggle('hidden', connected && Boolean(latest));
}

function connect() {
  if (ws && (ws.readyState === WebSocket.CONNECTING || ws.readyState === WebSocket.OPEN)) return;
  const scheme = location.protocol === 'https:' ? 'wss' : 'ws';
  ws = new WebSocket(`${scheme}://${location.host}`);
  ws.onopen = () => {
    setConnection(true, 'Connected');
    log('Connected to the Node.js WebSocket server.');
    syncClock();
  };
  ws.onclose = () => {
    setConnection(false, 'Disconnected · reconnecting');
    log('Connection lost; retrying in 1.5 seconds.');
    clearTimeout(syncTimer);
    reconnectTimer = setTimeout(connect, 1500);
  };
  ws.onerror = () => log('WebSocket connection error.');
  ws.onmessage = event => {
    let message;
    try { message = JSON.parse(event.data); } catch { return; }

    if (message.type === 'welcome') {
      canvas.width = message.width;
      canvas.height = message.height;
      $('canvasOverlay').classList.toggle('hidden', Boolean(latest));
      log(`Server ready · nominal tick ${message.tickMs.toFixed(2)} ms.`);
    }
    if (message.type === 'pong') {
      const clientReceive = performance.now();
      const estimate = message.serverReceive - (message.clientSend + clientReceive) / 2;
      clockOffset = clockReady ? clockOffset * 0.8 + estimate * 0.2 : estimate;
      clockReady = true;
      $('clock').textContent = `Estimated clock offset: ${clockOffset.toFixed(2)} ms`;
    }
    if (message.type === 'snapshot') {
      snapshots.push(message);
      if (snapshots.length > 240) snapshots.shift();
      latest = message;
      if (Number.isFinite(message.intervalMs)) {
        recentServerIntervals.push(message.intervalMs);
        if (recentServerIntervals.length > 600) recentServerIntervals.shift();
        updateTickStats();
      }
      $('canvasOverlay').classList.add('hidden');
    }
    if (message.type === 'shotResult') handleShotResult(message);
  };
}

function syncClock() {
  if (!ws || ws.readyState !== WebSocket.OPEN) return;
  const sent = performance.now();
  ws.send(JSON.stringify({ type: 'ping', clientSend: sent }));
  syncTimer = setTimeout(syncClock, 1000);
}

function getRenderDelay() { return Number(bufferEl.value); }

function interpolatedSnapshot(renderTime) {
  if (!snapshots.length) return null;
  if (snapshots.length === 1) return snapshots[0];
  for (let i = 1; i < snapshots.length; i++) {
    const a = snapshots[i - 1], b = snapshots[i];
    if (a.t <= renderTime && b.t >= renderTime) {
      const fraction = (renderTime - a.t) / Math.max(0.001, b.t - a.t);
      return { ...a, t: renderTime, x: a.x + (b.x - a.x) * fraction, y: a.y + (b.y - a.y) * fraction };
    }
  }
  return renderTime < snapshots[0].t ? snapshots[0] : snapshots[snapshots.length - 1];
}

function drawGrid() {
  ctx.strokeStyle = 'rgba(130,160,220,.09)';
  ctx.lineWidth = 1;
  for (let x = 0; x < canvas.width; x += 40) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, canvas.height); ctx.stroke(); }
  for (let y = 0; y < canvas.height; y += 40) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(canvas.width, y); ctx.stroke(); }
  ctx.strokeStyle = 'rgba(89,217,255,.18)';
  ctx.setLineDash([5, 8]);
  ctx.beginPath(); ctx.moveTo(canvas.width / 2, 0); ctx.lineTo(canvas.width / 2, canvas.height); ctx.moveTo(0, canvas.height / 2); ctx.lineTo(canvas.width, canvas.height / 2); ctx.stroke();
  ctx.setLineDash([]);
}

function circle(point, radius, color, fill = true) {
  ctx.beginPath();
  ctx.arc(point.x, point.y, radius, 0, Math.PI * 2);
  if (fill) { ctx.fillStyle = color; ctx.fill(); }
  else { ctx.strokeStyle = color; ctx.lineWidth = 2; ctx.stroke(); }
}

function render() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  drawGrid();
  const renderServerMs = clockReady ? performance.now() + clockOffset - getRenderDelay() : null;
  const rendered = renderServerMs === null ? latest : interpolatedSnapshot(renderServerMs);
  lastRenderedTarget = rendered;

  if (rendered) {
    circle(rendered, rendered.r + 9, 'rgba(89,217,255,.10)');
    circle(rendered, rendered.r + 7, 'rgba(89,217,255,.75)', false);
    circle(rendered, rendered.r, '#ff6b9d', false);
    circle(rendered, 4, '#ff6b9d');
  }

  const now = performance.now();
  flashes = flashes.filter(f => now - f.time < 450);
  flashes.forEach(f => {
    ctx.globalAlpha = 1 - (now - f.time) / 450;
    circle(f.point, 32, '#8be9a8', false);
    ctx.globalAlpha = 1;
  });

  ctx.fillStyle = '#8da2c4';
  ctx.font = '13px ui-monospace,monospace';
  ctx.fillText(`PROFILE ${profileEl.value} · ${modeEl.value.toUpperCase()} · BUFFER ${getRenderDelay()} ms`, 16, 24);
  requestAnimationFrame(render);
}

function handleShotResult(message) {
  const shot = pendingShots.get(message.shotId) || {};
  pendingShots.delete(message.shotId);
  if (message.hit) {
    hits++;
    flashes.push({ point: { x: message.validationX, y: message.validationY }, time: performance.now() });
  }
  if (Number.isFinite(message.spatialErrorPx)) errors.push(message.spatialErrorPx);
  if (errors.length > 1000) errors.shift();
  latestQuery = Number.isFinite(message.rewindQueryMs) ? message.rewindQueryMs : null;

  events.unshift({ mode: message.mode, profile: shot.profile || profileEl.value, error: message.spatialErrorPx, hit: message.hit, available: message.rewindAvailable });
  events = events.slice(0, 8);
  renderEvents();
  updateStats();
  log(`${message.mode} shot ${message.hit ? 'HIT' : 'MISS'} · spatial error ${Number.isFinite(message.spatialErrorPx) ? message.spatialErrorPx.toFixed(1) + ' px' : 'unavailable'}.`);
}

canvas.addEventListener('click', event => {
  if (!ws || ws.readyState !== WebSocket.OPEN || !clockReady || !lastRenderedTarget) {
    log('Shot not sent: waiting for a synchronized server snapshot.');
    return;
  }
  const rect = canvas.getBoundingClientRect();
  const clickX = (event.clientX - rect.left) * canvas.width / rect.width;
  const clickY = (event.clientY - rect.top) * canvas.height / rect.height;
  const renderServerMs = performance.now() + clockOffset - getRenderDelay();
  const rendered = interpolatedSnapshot(renderServerMs);
  if (!rendered) return;

  shots++;
  const shotId = `${Date.now()}-${shots}`;
  pendingShots.set(shotId, { profile: profileEl.value });
  updateStats();
  ws.send(JSON.stringify({
    type: 'shot', shotId, mode: modeEl.value, profile: profileEl.value,
    renderServerMs, renderTargetX: rendered.x, renderTargetY: rendered.y, clickX, clickY
  }));
  log(`Shot ${shots} sent · profile ${profileEl.value} · ${modeEl.value}.`);
});

function updateStats() {
  $('shots').textContent = shots;
  $('hits').textContent = hits;
  $('mean').textContent = errors.length ? `${(errors.reduce((sum, value) => sum + value, 0) / errors.length).toFixed(2)} px` : '—';
  $('query').textContent = latestQuery === null ? '—' : `${latestQuery.toFixed(3)} ms`;
}

function updateTickStats() {
  const xs = recentServerIntervals;
  if (!xs.length) return;
  const mean = xs.reduce((sum, value) => sum + value, 0) / xs.length;
  const variance = xs.reduce((sum, value) => sum + (value - mean) ** 2, 0) / xs.length;
  $('tickInterval').textContent = `${mean.toFixed(2)} ms`;
  $('tickRate').textContent = `${(1000 / mean).toFixed(1)} Hz`;
}

function renderEvents() {
  const body = $('shotTable');
  if (!events.length) {
    body.innerHTML = '<tr><td colspan="3" class="empty">No shots yet</td></tr>';
    return;
  }
  body.replaceChildren();
  events.forEach(event => {
    const row = document.createElement('tr');
    const mode = document.createElement('td'); mode.textContent = event.mode === 'rewind' ? 'Rewind' : 'Plain';
    const error = document.createElement('td'); error.textContent = Number.isFinite(event.error) ? `${event.error.toFixed(1)} px` : '—';
    const result = document.createElement('td'); result.textContent = event.hit ? 'HIT' : 'MISS'; result.className = event.hit ? 'result-hit' : 'result-miss';
    row.append(mode, error, result); body.append(row);
  });
}

function resetMeasurements() {
  shots = 0; hits = 0; errors = []; latestQuery = null; events = []; pendingShots.clear();
  renderEvents(); updateStats(); log('Local measurement counters reset. Server-side CSV logs remain unchanged.');
}

function exportCsv() {
  const rows = [['mode', 'profile', 'spatial_error_px', 'hit', 'rewind_available']];
  events.slice().reverse().forEach(event => rows.push([event.mode, event.profile, event.error ?? '', event.hit, event.available]));
  const csv = rows.map(row => row.map(value => `"${String(value).replaceAll('"', '""')}"`).join(',')).join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a'); link.href = url; link.download = 'networklab-arena-client-shots.csv'; link.click();
  URL.revokeObjectURL(url);
  log('Exported the latest eight visible shot events. Full server records are saved in the logs folder.');
}

modeEl.addEventListener('change', () => {
  $('modeInfo').innerHTML = modeEl.value === 'rewind'
    ? '<strong>Lag-compensated rewind:</strong> validate the shot against the historical target position at the recorded client render timestamp.'
    : '<strong>Uncompensated:</strong> validate the shot against the server current target position when the shot arrives.';
  log(`Netcode mode changed to ${modeEl.value}.`);
});
profileEl.addEventListener('change', () => {
  $('profileInfo').textContent = PROFILE_INFO[profileEl.value];
  log(`Experiment label changed to profile ${profileEl.value}; apply impairment separately with tc/netem.`);
});
bufferEl.addEventListener('input', () => { $('bufferVal').textContent = `${bufferEl.value} ms`; });
$('reset').addEventListener('click', resetMeasurements);
$('export').addEventListener('click', exportCsv);

$('profileInfo').textContent = PROFILE_INFO[profileEl.value];
connect();
requestAnimationFrame(render);
