'use strict';
const canvas = document.getElementById('arena'), ctx = canvas.getContext('2d');
const modeEl = document.getElementById('mode'), profileEl = document.getElementById('profile');
const snapshots = []; let ws, clockOffset = 0, clockReady = false, latest = null;
let shots = 0, hits = 0, errors = [], latestQuery = null;
const $ = id => document.getElementById(id);
function connect() {
  const scheme = location.protocol === 'https:' ? 'wss' : 'ws'; ws = new WebSocket(`${scheme}://${location.host}`);
  ws.onopen = () => { $('connection').textContent = 'Connected'; syncClock(); };
  ws.onclose = () => { $('connection').textContent = 'Disconnected · reconnecting'; setTimeout(connect, 1500); };
  ws.onmessage = e => { const m = JSON.parse(e.data);
    if (m.type === 'welcome') { canvas.width = m.width; canvas.height = m.height; }
    if (m.type === 'pong') { const clientReceive = performance.now(); const estimate = m.serverReceive - (m.clientSend + clientReceive) / 2; clockOffset = clockReady ? clockOffset * .8 + estimate * .2 : estimate; clockReady = true; $('clock').textContent = `Clock offset estimate ${clockOffset.toFixed(2)} ms`; }
    if (m.type === 'snapshot') { snapshots.push(m); while (snapshots.length > 180) snapshots.shift(); latest = m; }
    if (m.type === 'shotResult') { if (m.hit) hits++; if (Number.isFinite(m.spatialErrorPx)) errors.push(m.spatialErrorPx); if (errors.length > 1000) errors.shift(); latestQuery = m.rewindQueryMs; updateStats(); }
  };
}
function syncClock() { if (!ws || ws.readyState !== 1) return; const sent = performance.now(); ws.send(JSON.stringify({type:'ping', clientSend:sent})); setTimeout(syncClock, 1000); }
function interpolatedSnapshot(renderTime) {
  if (!snapshots.length) return null;
  let a = null, b = null;
  for (let i=1;i<snapshots.length;i++) if (snapshots[i-1].t <= renderTime && snapshots[i].t >= renderTime) { a=snapshots[i-1]; b=snapshots[i]; break; }
  if (!a || !b) return snapshots[snapshots.length-1];
  const f=(renderTime-a.t)/Math.max(0.001,b.t-a.t); return {...a,t:renderTime,x:a.x+(b.x-a.x)*f,y:a.y+(b.y-a.y)*f};
}
function render() {
  ctx.clearRect(0,0,canvas.width,canvas.height);
  ctx.strokeStyle='rgba(130,160,220,.08)'; for(let x=0;x<canvas.width;x+=40){ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,canvas.height);ctx.stroke();} for(let y=0;y<canvas.height;y+=40){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(canvas.width,y);ctx.stroke();}
  const delay = profileEl.value === 'A' ? 0 : 100;
  const s = clockReady ? interpolatedSnapshot(performance.now()+clockOffset-delay) : latest;
  if(s){ctx.beginPath();ctx.arc(s.x,s.y,s.r+7,0,Math.PI*2);ctx.fillStyle='rgba(98,150,255,.13)';ctx.fill();ctx.beginPath();ctx.arc(s.x,s.y,s.r,0,Math.PI*2);ctx.fillStyle='#79a7ff';ctx.fill();ctx.lineWidth=3;ctx.strokeStyle='#d8e5ff';ctx.stroke();ctx.beginPath();ctx.moveTo(s.x-9,s.y);ctx.lineTo(s.x+9,s.y);ctx.moveTo(s.x,s.y-9);ctx.lineTo(s.x,s.y+9);ctx.stroke();}
  ctx.fillStyle='#9ca9c5';ctx.font='12px system-ui';ctx.fillText(`Profile ${profileEl.value} · ${modeEl.value} · render interpolation`,16,24);
  requestAnimationFrame(render);
}
canvas.addEventListener('click', e => {
  if (!ws || ws.readyState !== 1 || !clockReady) return;
  const rect=canvas.getBoundingClientRect(), x=(e.clientX-rect.left)*canvas.width/rect.width, y=(e.clientY-rect.top)*canvas.height/rect.height;
  const delay = profileEl.value === 'A' ? 0 : 100;
  const renderServerMs=performance.now()+clockOffset-delay, rendered=interpolatedSnapshot(renderServerMs);
  if(!rendered) return;
  shots++; updateStats();
  ws.send(JSON.stringify({type:'shot',shotId:`${Date.now()}-${shots}`,mode:modeEl.value,profile:profileEl.value,renderServerMs,renderTargetX:rendered.x,renderTargetY:rendered.y,clickX:x,clickY:y}));
});
function updateStats(){ $('shots').textContent=shots; $('hits').textContent=hits; $('mean').textContent=errors.length?(errors.reduce((a,b)=>a+b,0)/errors.length).toFixed(2)+' px':'—'; $('query').textContent=latestQuery===null?'—':latestQuery.toFixed(3)+' ms'; }
$('reset').onclick=()=>{shots=0;hits=0;errors=[];latestQuery=null;updateStats();};
connect(); requestAnimationFrame(render);
