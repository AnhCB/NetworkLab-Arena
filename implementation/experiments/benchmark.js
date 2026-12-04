'use strict';

const fs = require('fs');
const path = require('path');
const { performance } = require('perf_hooks');
const { WebSocket } = require('ws');

const args = Object.fromEntries(
    process.argv.slice(2).map((arg) => {
        const i = arg.indexOf('=');
        return i > 0
            ? [arg.slice(0, i).replace(/^--/, ''), arg.slice(i + 1)]
            : [arg.replace(/^--/, ''), 'true'];
    })
);

const url = args.url || 'ws://127.0.0.1:8080';
const mode = args.mode || 'uncompensated';
const profile = args.profile || 'B';
const total = Math.max(1, Number(args.shots || 100));
const interval = Math.max(1, Number(args.interval || 20));
const bufferMs = args.buffer !== undefined
    ? Math.max(0, Number(args.buffer))
    : (profile === 'A' ? 0 : 100);

const runId = new Date().toISOString().replace(/[:.]/g, '-');
const snapshots = [];
const pendingShots = new Map();
const results = [];

let offset = 0;
let synced = false;
let sent = 0;
let acknowledged = 0;
let started = false;
let finished = false;
let schedulerTimer = null;
let acknowledgementTimer = null;

const ws = new WebSocket(url);

function csvEscape(value) {
    const s = String(value ?? '');
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function sendPing() {
    if (ws.readyState !== WebSocket.OPEN) return;

    const clientSend = performance.now();
    ws.send(JSON.stringify({ type: 'ping', clientSend }));
}

function interpolate(timestamp) {
    if (snapshots.length < 2) return null;

    if (
        timestamp < snapshots[0].t ||
        timestamp > snapshots[snapshots.length - 1].t
    ) {
        return null;
    }

    for (let i = 1; i < snapshots.length; i++) {
        const a = snapshots[i - 1];
        const b = snapshots[i];

        if (a.t <= timestamp && timestamp <= b.t) {
            const fraction =
                (timestamp - a.t) / Math.max(0.001, b.t - a.t);

            return {
                x: a.x + (b.x - a.x) * fraction,
                y: a.y + (b.y - a.y) * fraction
            };
        }
    }

    return null;
}

function saveResults() {
    const outputDir = path.join(__dirname, '..', 'logs');
    fs.mkdirSync(outputDir, { recursive: true });

    const filename =
        `benchmark-${runId}-${mode}-${profile}.csv`;

    const header = [
        'shot_id',
        'mode',
        'profile',
        'acknowledged',
        'hit',
        'spatial_error_px',
        'rewind_available',
        'rewind_query_ms'
    ];

    const lines = results.map((r) => [
        r.shotId,
        r.mode,
        r.profile,
        true,
        r.hit,
        r.spatialErrorPx,
        r.rewindAvailable,
        r.rewindQueryMs
    ].map(csvEscape).join(','));

    fs.writeFileSync(
        path.join(outputDir, filename),
        [header.join(','), ...lines].join('\n') + '\n'
    );

    console.log(`Results saved to logs/${filename}`);
}

function finish() {
    if (finished) return;
    finished = true;

    clearTimeout(schedulerTimer);
    clearTimeout(acknowledgementTimer);
    clearInterval(syncTimer);

    console.log(`Submitted: ${sent}/${total}`);
    console.log(`Acknowledged: ${acknowledged}/${sent}`);

    if (acknowledged < sent) {
        console.log(`WARNING: ${sent - acknowledged} shot results were not received.`);
        process.exitCode = 1;
    }

    saveResults();

    if (ws.readyState === WebSocket.OPEN) {
        ws.close();
    }
}

function checkCompletion() {
    if (sent === total && acknowledged === sent) {
        // Give any immediately following messages a brief chance to arrive.
        acknowledgementTimer = setTimeout(finish, 500);
    }
}

function scheduleShot() {
    if (finished || ws.readyState !== WebSocket.OPEN) return;

    if (sent >= total) {
        checkCompletion();
        return;
    }

    const renderTime = performance.now() + offset - bufferMs;
    const target = interpolate(renderTime);

    // Keep one scheduler alive while waiting for a usable snapshot.
    if (!target) {
        schedulerTimer = setTimeout(scheduleShot, interval);
        return;
    }

    sent++;

    const shotId = `${runId}-${sent}`;

    pendingShots.set(shotId, true);

    ws.send(JSON.stringify({
        type: 'shot',
        shotId,
        mode,
        profile,
        renderServerMs: renderTime,
        renderTargetX: target.x,
        renderTargetY: target.y,
        clickX: target.x,
        clickY: target.y
    }));

    if (sent % 100 === 0) {
        console.log(`Submitted ${sent}/${total} shots`);
    }

    if (sent < total) {
        schedulerTimer = setTimeout(scheduleShot, interval);
    } else {
        // Allow time for the server to acknowledge the final shots.
        acknowledgementTimer = setTimeout(finish, 10000);
        checkCompletion();
    }
}

ws.on('open', () => {
    console.log(`Connected to ${url}`);
    console.log(`Mode: ${mode}; Profile: ${profile}; Shots: ${total}`);
    console.log(`Shot interval: ${interval} ms; render buffer: ${bufferMs} ms`);

    sendPing();
});

ws.on('message', (buffer) => {
    let message;

    try {
        message = JSON.parse(buffer.toString());
    } catch {
        return;
    }

    if (message.type === 'pong') {
        const receiveTime = performance.now();

        const estimate =
            message.serverReceive -
            (message.clientSend + receiveTime) / 2;

        offset = synced
            ? offset * 0.8 + estimate * 0.2
            : estimate;

        synced = true;
        return;
    }

    if (message.type === 'snapshot') {
        snapshots.push(message);

        if (snapshots.length > 240) {
            snapshots.shift();
        }

        if (!started && synced && snapshots.length >= 3) {
            started = true;
            scheduleShot();
        }

        return;
    }

    if (message.type === 'shotResult') {
        if (!pendingShots.has(message.shotId)) return;

        pendingShots.delete(message.shotId);
        acknowledged++;

        results.push({
            shotId: message.shotId,
            mode: message.mode,
            profile,
            hit: message.hit,
            spatialErrorPx: message.spatialErrorPx,
            rewindAvailable: message.rewindAvailable,
            rewindQueryMs: message.rewindQueryMs
        });

        checkCompletion();
    }
});

const syncTimer = setInterval(sendPing, 500);

ws.on('error', (error) => {
    console.error('WebSocket error:', error.message);
    process.exitCode = 1;
});

ws.on('close', () => {
    clearInterval(syncTimer);
    clearTimeout(schedulerTimer);
    clearTimeout(acknowledgementTimer);

    if (!finished) {
        console.log(`Connection closed. Submitted ${sent}/${total}; acknowledged ${acknowledged}.`);
        if (sent !== acknowledged) process.exitCode = 1;
    }
});
