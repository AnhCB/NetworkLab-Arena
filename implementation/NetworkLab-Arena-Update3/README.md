# NetworkLab Arena — Project Update 3 implementation

This revision adds a WebSocket-based authoritative prototype, client-side snapshot interpolation, server-side historical rewind, shot/tick telemetry, a `tc/netem` helper, and empirical CDF analysis.

## Requirements
- Node.js 18+
- Python 3.9+ for analysis
- `matplotlib` for CDF plots (`python -m pip install matplotlib`)
- Linux `iproute2`/`tc` for real network impairment experiments

## Run
```bash
npm install
npm start
```
Open http://localhost:8080. Open a second browser window to observe the same server-driven target. Select the validation mode and profile, then click the target. CSV files are written to `logs/`.

## Run a 10,000-shot benchmark
Run this from a client endpoint that can reach the server. Apply the relevant `tc/netem` impairment on the client/server path first.
```bash
node experiments/benchmark.js --url=ws://SERVER_IP:8080 --mode=uncompensated --profile=B --shots=10000 --interval=20
node experiments/benchmark.js --url=ws://SERVER_IP:8080 --mode=rewind --profile=B --shots=10000 --interval=20
```
Repeat for Profile C after applying 5% loss. Profile labels are metadata; the script does not apply network impairment itself. Run each condition separately so its CSV can be identified by the profile field.

## Analyze collected data
```bash
python3 analysis/analyze.py logs/shots-<run-id>.csv --ticks logs/ticks-<run-id>.csv --out cdf.png
```
The script groups observations by mode/profile and reports sample count, mean, p50, p90, and p99. It generates an empirical CDF from the CSV values; it does not generate or assume the Project Update 3 result values.

## Network impairment
Example for a Linux test interface:
```bash
sudo IFACE=eth0 RTT_MS=75 JITTER_MS=15 LOSS=5% ./experiments/netem.sh apply
sudo IFACE=eth0 ./experiments/netem.sh clear
```
**Important:** this helper applies one egress qdisc. It is not a complete two-way network emulator. For the report's RTT conditions, configure and record the reverse direction too, preferably using two isolated Linux endpoints or network namespaces. Do not apply qdisc changes to a production interface.

## Measurement notes
- Server tick intervals are recorded independently in `ticks-*.csv`.
- Shot spatial error is the distance between the client-rendered target centre at the shot's render timestamp and the target position used by server validation.
- Rewind uses the server's one-second history and linear interpolation between adjacent samples.
- Client/server clock offset is estimated by ping/pong; path asymmetry can bias the estimate.
- The browser's profile selector labels the intended test condition; it does not itself apply network impairment. Use `tc/netem` for actual impairment.
- **Transport limitation:** this implementation currently carries snapshots and shot events over WebSocket/TCP. IP packet loss on TCP normally triggers retransmission and head-of-line delay rather than exposing missing application snapshots to the interpolation code. Therefore this revision can instrument delay/jitter and rewind behavior, but it does not yet faithfully demonstrate 5% *unreliable snapshot loss*. To validate interpolation across genuinely missing snapshots, move state snapshots to an unreliable transport (for example, WebRTC DataChannel with `maxRetransmits: 0`) while keeping reliable control/signaling separate, or use a UDP-based native test client.
- Results in Project Update 3 remain reported values until raw observations are collected and analyzed with this implementation.

See `logbook.md` for milestone history and limitations.
