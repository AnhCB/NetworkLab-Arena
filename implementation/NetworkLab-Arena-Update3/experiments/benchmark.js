#!/usr/bin/env node
'use strict';
// Run from the client endpoint. Apply tc/netem on the network interface used to reach the server.
const { WebSocket } = require('ws');
const args = Object.fromEntries(process.argv.slice(2).map(x => { const i=x.indexOf('='); return i>0 ? [x.slice(0,i).replace(/^--/,''),x.slice(i+1)] : [x.replace(/^--/,''),'true']; }));
const url=args.url || 'ws://127.0.0.1:8080';
const mode=args.mode || 'uncompensated';
const profile=args.profile || 'B';
const total=Math.max(1,Number(args.shots || 10000));
const interval=Math.max(1,Number(args.interval || 20));
const ws=new WebSocket(url); const snapshots=[]; let offset=0, synced=false, sent=0, finished=false;
function sendPing(){ if(ws.readyState!==WebSocket.OPEN)return; const t=performance.now(); ws.send(JSON.stringify({type:'ping',clientSend:t})); }
function interp(t){ if(!snapshots.length)return null; for(let i=1;i<snapshots.length;i++){const a=snapshots[i-1],b=snapshots[i];if(a.t<=t&&b.t>=t){const f=(t-a.t)/Math.max(.001,b.t-a.t);return{x:a.x+(b.x-a.x)*f,y:a.y+(b.y-a.y)*f};}} return null; }
function scheduleShot(){ if(finished||sent>=total)return; const renderTime=performance.now()+offset-(profile==='A'?0:100); const p=interp(renderTime); if(p){sent++;ws.send(JSON.stringify({type:'shot',shotId:`bench-${Date.now()}-${sent}`,mode,profile,renderServerMs:renderTime,renderTargetX:p.x,renderTargetY:p.y,clickX:p.x,clickY:p.y})); if(sent%500===0)process.stdout.write(`Sent ${sent}/${total} shots\n`);} if(sent<total)setTimeout(scheduleShot,interval); else {finished=true;setTimeout(()=>{console.log(`Finished: ${sent} shots submitted (${mode}, Profile ${profile}).`);ws.close();},2000);} }
ws.on('open',()=>{console.log(`Connected to ${url}; mode=${mode}; profile=${profile}; shots=${total}`);sendPing();});
ws.on('message',buf=>{const m=JSON.parse(buf.toString());if(m.type==='pong'){const receive=performance.now();const estimate=m.serverReceive-(m.clientSend+receive)/2;offset=synced?offset*.8+estimate*.2:estimate;synced=true;}else if(m.type==='snapshot'){snapshots.push(m);if(snapshots.length>240)snapshots.shift();if(sent===0&&synced&&snapshots.length>=3)scheduleShot();}});
ws.on('close',()=>{if(sent<total)console.log(`Connection closed after ${sent}/${total} shots.`);});
ws.on('error',e=>{console.error(e.message);process.exitCode=1;});
const syncTimer=setInterval(sendPing,500);ws.on('close',()=>clearInterval(syncTimer));
