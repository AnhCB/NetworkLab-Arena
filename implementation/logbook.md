# NetworkLab Arena — Project Logbook

**Student:** Anh Thu Bui (V00998044)  
**Course:** CSC 466: Overlay and Peer-to-Peer Networking, Fall 2026  
**Institution:** University of Victoria

> Evidence note: numerical values in Project Updates 2 and 3 are recorded as results reported in those documents. Later December CSV results and tick logs are recorded separately below. Do not combine datasets or imply that earlier reported results were independently reproduced by later small verification runs.

## Entry 1 — Project Proposal and Initial Scope
**Date:** October 2026
- Defined a 2D aim-trainer testbed to study hit-registration differences under network delay.
- Selected uncompensated validation and lag-compensated rewind as comparison modes.
- Planned an HTML5 Canvas client, Node.js authoritative server, 60 Hz update loop, and one-second history buffer.
- Selected spatial pixel error and server tick timing variation as evaluation metrics.

## Entry 2 — Project Update 1: Research and Methodology
**Date:** October 24, 2026
- Reviewed research on FPS latency/player fairness, MMO state distribution, and client/server lag compensation.
- Specified baseline and impaired network profiles using Linux `tc/netem`.
- Defined spatial pixel error, \(\Delta px\), and server tick jitter, \(\sigma_{\Delta t}\).

## Entry 3 — Browser Prototype
**Date:** October 28, 2026
- Created an HTML5 Canvas aim trainer with a moving target and click interaction.
- Added local demonstration controls, counters, recent-shot records, and CSV export.
- Limitation: browser-simulated delay and browser timing are not equivalent to authoritative server measurements.

## Entry 4 — Project Update 2: Latency Benchmarking
**Date:** November 10, 2026
- Update 2 describes a 60 Hz authoritative Node.js server integrated with an HTML5 Canvas client and Linux `tc/netem` harness.
- Compared packet-arrival validation with rewind validation using a one-second historical position ring buffer and interpolation.
- Reported uncompensated mean drift of 14.2 px at 30 ms, 36.8 px at 75 ms, and 71.5 px at 150 ms. Rewind error was reported below 3.5 px across these latency levels.
- Reported server tick jitter of 1.12 ms across 10,000 tick samples.
- Raw per-shot observations and complete experiment configuration were not included in the supplied PDF, so these are retained as reported results rather than independently reproduced measurements.

## Entry 5 — Project Update 3: High Packet Loss and Jitter Benchmarking
**Date:** November 16, 2026
- Project Update 3 reported 10,000 test shots across three profiles.
- Reported Profile B (75 ms, ±15 ms jitter, 0% loss): uncompensated mean 36.8 px and rewind mean 3.1 px.
- Reported Profile C (75 ms, ±15 ms jitter, 5% loss): uncompensated mean 41.2 px and rewind mean 4.1 px.
- Reported server execution jitter of 1.18 ms across 10,000 ticks and historical rewind query overhead below 0.4 ms per validation.
- These figures remain attributed to Project Update 3 and are kept separate from the December verification runs.

## Entry 6 — Dashboard UI Integration and Tick-Log Review
**Date:** November 28, 2026
- Reworked the Node.js client's dashboard UI with a dark navy theme, Canvas aim trainer, experiment controls, metric cards, shot-event history, and connection diagnostics.
- Retained the WebSocket client/server architecture and client-side snapshot interpolation.
- Clarified that the profile selector labels an experiment; Linux `tc/netem` must separately apply actual network impairment.
- The browser CSV export contains only the latest eight displayed events; full records are written by the server to `logs/shots-*.csv`.
- An earlier uploaded tick log contained 35,687 intervals: mean 27.05 ms, median 30.89 ms, and standard deviation 6.50 ms (about 37 Hz average). This diagnostic showed that the earlier scheduler was not maintaining the intended average 60 Hz rate.

## Entry 7 — Absolute-Deadline Scheduler and New Tick Measurements
**Date:** December 3, 2026
- Refactored the server scheduler from relative timeout scheduling to absolute-deadline scheduling to reduce accumulated scheduling drift.
- A later tick log contained 30,828 intervals with a mean of 16.666666 ms (approximately 60 Hz), population standard deviation 0.684118 ms, median 16.704786 ms, P95 17.799979 ms, P99 18.233759 ms, and maximum 28.848056 ms.
- This is a separate diagnostic dataset from the earlier 35,687-sample log and the 1.18 ms value reported in Project Update 3. The mean interval matches the 60 Hz target, but occasional delayed ticks remain; Node.js does not provide hard real-time guarantees.

## Entry 8 — December Profile C Verification Benchmarks
**Dates:** December 3–4, 2026
- Conducted three matched Profile C comparisons with 20 submitted shots per mode in each run.
- Dec 3 matched run: uncompensated mean spatial drift 17.80 px; rewind 0.00 px.
- Dec 4 01:07 matched run: uncompensated mean spatial drift 17.52 px; rewind 0.00 px.
- Dec 4 01:14 matched run: uncompensated mean spatial drift 33.55 px; rewind 0.00 px.
- All six matched CSVs recorded 20/20 acknowledged shots.
- An additional Dec 4 01:15 uncompensated repeat recorded mean drift 24.78 px; it has no matching rewind run and is not included as a paired comparison.
- The Dec 4 01:14 rewind run recorded mean rewind query time of approximately 0.01444 ms. This is a 20-shot implementation check, not a comprehensive performance characterization.
- Important interpretation: benchmark clicks are synthetic and generated at the client-rendered target position. The zero-pixel rewind result demonstrates historical-position matching under this test setup; it does not demonstrate perfect human aiming or prove human hit-rate improvement.
- The December tests applied `tc/netem` to Ubuntu `eth0` egress with `delay 75ms 15ms loss 5%`. This shapes server-to-client egress traffic only, not a symmetric 75 ms RTT. The benchmark's `--profile=C` flag labels the run and does not itself configure netem.

## Entry 9 — Input Event Timing Review
**Date:** December 4, 2026
- Reviewed the browser input handler after a question about whether shots are triggered on mouse press or release.
- The repository version of `implementation/public/client.js` attaches the shot handler to the browser `click` event. The timestamp is therefore captured when the click event fires, normally after mouse release.
- This was not an intentional networking design choice. A future improvement would capture the shot on `pointerdown`, using the initial press timestamp.
- Existing automated benchmark results use synthetic shot events and do not depend on the browser's physical mouse click/release interaction. This input timing observation does not by itself invalidate those CSV measurements.
- The code was not changed as part of this logbook update.

## Experimental Limitations and Validation Notes
- The included `netem.sh` configures one interface's egress direction. A symmetric RTT experiment requires a separately configured reverse path.
- The current implementation carries snapshots and shot events over WebSocket/TCP. TCP retransmits lost IP packets, so packet loss can appear as retransmission delay and head-of-line blocking rather than application-level snapshot loss.
- Clock offset estimation from ping/pong assumes sufficiently symmetric path delay; asymmetric routing can bias the rewind timestamp estimate.
- A rewind query outside the one-second history window is marked unavailable in telemetry.
- The 10,000-shot Project Update 3 reported results, December 20-shot paired CSVs, additional uncompensated repeat, and tick timing logs are separate datasets and must not be merged.

## Running the Implementation
1. Install Node.js 18 or newer.
2. Run `npm install` and `npm start` from the implementation folder.
3. Open `http://localhost:8080`.
4. Select a validation mode and profile, then click the target.
5. For real network tests, apply `tc/netem` on an isolated Linux test interface and document which direction is shaped.
6. Run the Node.js benchmark from a client endpoint that can reach the server, specifying the URL, mode, profile, shots, and interval.
7. Analyze actual logs with `python3 analysis/analyze.py logs/shots-<run-id>.csv --ticks logs/ticks-<run-id>.csv`.

*Status: Updated December 4, 2026.*
