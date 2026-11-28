#!/usr/bin/env bash
# Apply impairment to one egress direction only. For symmetric RTT, configure both directions/endpoints.
set -euo pipefail
ACTION="${1:-apply}"; IFACE="${IFACE:-}"; RTT_MS="${RTT_MS:-75}"; JITTER_MS="${JITTER_MS:-15}"; LOSS="${LOSS:-0%}"
if [[ -z "$IFACE" ]]; then echo 'Set IFACE explicitly, e.g. sudo IFACE=eth0 ./experiments/netem.sh apply'; exit 2; fi
case "$ACTION" in
 apply)
   HALF_DELAY=$(awk -v x="$RTT_MS" 'BEGIN { printf "%.3f", x/2 }')
   sudo tc qdisc replace dev "$IFACE" root netem delay "${HALF_DELAY}ms" "${JITTER_MS}ms" distribution normal loss "$LOSS"
   echo "Applied egress netem on $IFACE: one-way base ${HALF_DELAY}ms, jitter ${JITTER_MS}ms, loss ${LOSS}. Configure reverse path separately for symmetric RTT."
   ;;
 clear) sudo tc qdisc del dev "$IFACE" root 2>/dev/null || true; echo "Cleared root qdisc on $IFACE" ;;
 *) echo 'Usage: netem.sh apply|clear'; exit 2;;
esac
