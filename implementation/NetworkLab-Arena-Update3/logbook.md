# NetworkLab Arena — Project Logbook

**Student:** Anh Thu Bui (V00998044)  
**Course:** CSC 466: Overlay and Peer-to-Peer Networking, Fall 2026  
**Institution:** University of Victoria

> Evidence note: numerical values in Project Updates 2 and 3 are recorded here as results reported in those documents. The code package provides instrumentation and analysis tools; its output must be generated from actual test runs before it can independently reproduce those reported values.

## Entry 1 — Project Proposal and Initial Scope
**Date:** October 2026 · **Status:** Completed as documented in the proposal
- Defined a 2D aim-trainer testbed to study hit-registration differences under network delay.
- Selected uncompensated validation and lag-compensated rewind as comparison modes.
- Planned an HTML5 Canvas client, Node.js authoritative server, 60 Hz update loop, and one-second history buffer.
- Selected spatial pixel error and server tick timing variation as evaluation metrics.

## Entry 2 — Project Update 1: Research and Methodology
**Date:** October 24, 2026 · **Status:** Completed as documented in Project Update 1
- Reviewed research on FPS latency/player fairness, MMO state distribution, and client/server lag compensation.
- Specified baseline and impaired network profiles using Linux `tc/netem`.
- Defined spatial pixel error, \(\Delta px\), and server tick jitter, \(\sigma_{\Delta t}\).

## Entry 3 — Browser Prototype
**Date:** October 28, 2026 · **Status:** Prototype documented in the earlier repository logbook
- Created an HTML5 Canvas aim trainer with a moving target and click interaction.
- Added local demonstration controls, counters, recent-shot records, and CSV export.
- Limitation: browser-simulated delay and browser timing are not equivalent to authoritative server measurements.

## Entry 4 — Project Update 2: Latency Benchmarking
**Date:** November 10, 2026 · **Status:** Results reported in Project Update 2
- Update 2 describes a 60 Hz authoritative Node.js server integrated with an HTML5 Canvas client and Linux `tc/netem` harness.
- Compared packet-arrival validation with rewind validation using a one-second historical position ring buffer and interpolation.
- Reported uncompensated mean drift of 14.2 px at 30 ms, 36.8 px at 75 ms, and 71.5 px at 150 ms. Rewind error was reported below 3.5 px across these latency levels.
- Reported server tick jitter of 1.12 ms across 10,000 tick samples.
- Raw per-shot observations and complete experiment configuration were not included in the supplied PDF, so these are retained as reported results rather than independently reproduced measurements.

## Entry 5 — Project Update 3: High Packet Loss and Jitter Benchmarking
**Date:** November 16, 2026 · **Status:** Results reported in Project Update 3; code instrumentation provided in this revision

### Objective
Evaluate client-side linear position interpolation and server-side lag compensation under high packet loss and synthetic Gaussian latency jitter. Update 3 specifies 10,000 test shots and three network profiles.

### Network profiles
| Profile | RTT | Jitter | Packet loss |
|---|---:|---:|---:|
| A — Ideal baseline | < 5 ms | 0 ms | 0% |
| B — Moderate latency and jitter | 75 ms | ±15 ms | 0% |
| C — Severe stress test | 75 ms | ±15 ms | 5% |

### Reported spatial error results
| Mode and profile | Mean error | 50th percentile | 90th percentile | 99th percentile |
|---|---:|---:|---:|---:|
| Uncompensated — B | 36.8 px | 34.2 px | 52.1 px | 68.4 px |
| Uncompensated — C | 41.2 px | 38.5 px | 58.6 px | 89.3 px |
| Rewind — B | 3.1 px | 2.8 px | 4.9 px | 8.2 px |
| Rewind — C | 4.1 px | 3.6 px | 6.2 px | 11.8 px |

### Additional reported measurements
- Server execution jitter: 1.18 ms across 10,000 ticks at 60 Hz.
- Historical ring-buffer rewind query overhead: below 0.4 ms per hit validation.

### Implementation work in this code revision
- Added WebSocket-based server-authoritative target snapshots at a nominal 60 Hz.
- Added a one-second server-side position history with timestamp interpolation for rewind lookups.
- Added client-side interpolation between received snapshots and clock-offset estimation using ping/pong exchanges.
- Added shot telemetry CSV fields for mode, profile, rendered target position, validation position, spatial error, hit result, rewind availability, and query duration.
- Added separate server tick interval CSV logging.
- Added a Node.js benchmark client that can submit 10,000 timestamped shot events from a separate client endpoint under an externally configured network profile.
- Added Python analysis to calculate mean, 50th, 90th, and 99th percentile spatial error and generate empirical CDF plots from recorded CSV data.
- Added a Linux `tc/netem` helper for egress delay, jitter, and loss configuration.

### Limitations and validation notes
- The included `netem.sh` configures one interface's egress direction. A symmetric RTT experiment requires a separately configured reverse path; the script does not automatically configure both endpoints.
- The browser's interpolation delay is a presentation buffer and is not itself proof that packets were lost or recovered. Real loss behavior must be measured from the impaired network path.
- **Important transport limitation:** this code revision uses WebSocket over TCP. TCP retransmits lost IP packets, so application-level snapshots generally arrive late rather than being silently dropped. This is not sufficient to claim that the client interpolation algorithm has been validated against 5% missing snapshots. A follow-up implementation should carry state snapshots over an unreliable transport (such as WebRTC DataChannel configured with `maxRetransmits: 0`) or a UDP test client before making that claim.
- Clock offset estimation from ping/pong assumes sufficiently symmetric path delay; asymmetric routing can bias the estimate.
- A rewind query outside the one-second history window is marked unavailable in telemetry.
- The reported Update 3 statistics are not preloaded into the CSV or analysis script. Only actual collected observations should be used to reproduce them.

## Entry 6 — Final Deliverables Roadmap
**Dates from Project Update 3**
- **December 4:** 15-minute final presentation video, including side-by-side hit-registration comparison under 5% packet loss.
- **December 14:** 15-page final report with empirical CDF charts, network trace analyses, and an Appendix Statement of Contributions.
- **December 21:** Finalize the public GitHub Pages website and commit the completed logbook.

## Running the revised implementation
1. Install Node.js 18 or newer.
2. Run `npm install` and `npm start` from the project root.
3. Open `http://localhost:8080` in one or more browser windows.
4. Select a validation mode and profile, then click the target.
5. For real network tests, run the `tc/netem` helper on an isolated Linux test interface and document both traffic directions.
6. Run `node experiments/benchmark.js --url=ws://SERVER_IP:8080 --mode=rewind --profile=C --shots=10000` from the client endpoint; repeat for each mode/profile combination.
7. Analyze actual logs with `python3 analysis/analyze.py logs/shots-<run-id>.csv --ticks logs/ticks-<run-id>.csv`.

*Status: Updated to reflect Project Update 3, November 16, 2026.*
