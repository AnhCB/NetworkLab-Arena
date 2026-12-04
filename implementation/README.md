# NetworkLab Arena — CSC 466 Implementation

This folder contains the Node.js/WebSocket authoritative aim-trainer prototype, HTML5 Canvas client, historical server rewind, benchmark client, CSV telemetry, Linux `tc/netem` helper, and Python analysis scripts.

## Requirements
- Node.js 18+
- Python 3.9+ for analysis
- `matplotlib` for CDF plots (`python -m pip install matplotlib`)
- Linux `iproute2` / `tc` for network impairment experiments

## Run
From this directory:
```bash
npm install
npm start
```
Open `http://localhost:8080`. Open a second browser window to observe the same server-driven target. Select the validation mode and profile, then click the target. CSV files are written to `logs/`.

## Run a benchmark
Run from a client endpoint that can reach the server:
```bash
node experiments/benchmark.js --url=ws://SERVER_IP:8080 --mode=uncompensated --profile=C --shots=20 --interval=20
node experiments/benchmark.js --url=ws://SERVER_IP:8080 --mode=rewind --profile=C --shots=20 --interval=20
``
Apply the relevant `tc/netem` impairment before running. The `--profile` option is metadata only; it does not configure network impairment. Keep the raw CSV files and run identifiers for reproducibility.

## Analyze collected data
```bash
python3 analysis/analyze.py logs/shots-<run-id>.csv --ticks logs/ticks-<run-id>.csv --out cdf.png
```
The script summarizes actual CSV observations; it does not preload or recreate reported figures from Project Updates 2 or 3.

## Network impairment
Example server egress configuration on a Linux test interface:
```bash
sudo tc qdisc replace dev eth0 root netem delay 75ms 15ms loss 5%
sudo tc -s qdisc show dev eth0
sudo tc qdisc del dev eth0 root
```
This applies impairment to packets leaving that interface only. It is not a symmetric RTT emulator. Configure and document the reverse direction separately if a two-way test is required. Do not apply qdisc changes to a production interface.

## Measurement and interpretation notes
- Server tick intervals are recorded independently in `logs/ticks-*.csv`.
- Spatial error compares the client-rendered target centre at the shot's render timestamp with the target position used by server validation.
- Rewind uses the server's one-second history and interpolation between adjacent samples.
- Client/server clock offset is estimated by ping/pong; path asymmetry can bias the estimate.
- This implementation uses WebSocket over TCP. IP packet loss normally triggers TCP retransmission and head-of-line delay; it is not equivalent to application-level missing snapshots.
- The current browser client uses the browser `click` event for manual shots, which normally fires after mouse release. Automated benchmark shots are synthetic and do not depend on this physical mouse interaction. Capturing manual fire on `pointerdown` is a possible future improvement.

## Recent measured results
See `logbook.md` for full provenance and dataset separation. The December Profile C tests comprise three matched 20-shot comparisons and one additional uncompensated repeat without a paired rewind run. Keep these separate from the 10,000-shot figures reported in Project Update 3.
