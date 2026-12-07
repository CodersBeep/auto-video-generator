#!/usr/bin/env bash
# Daily step for a video whose pictures are spread over several days of the free image quota.
#   tools/stickman/fill_images.sh <staged.episode.json> <output.mp4>
# Starts the app if it is not running (images come through its loopback image endpoint), makes the art-plan pictures
# still missing, and renders the video once every picture is ready. Exit 0: rendered (or already rendered);
# 1: pictures still missing, run again tomorrow; other: error.
set -euo pipefail
episode="$(cd "$(dirname "$1")" && pwd)/$(basename "$1")"
output="$(cd "$(dirname "$2")" && pwd)/$(basename "$2")"
root="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$root"
port="$(grep -E '^SERVER_PORT=' .env 2>/dev/null | cut -d= -f2)"; port="${port:-8080}"
health="http://127.0.0.1:${port}/youtube-automation/actuator/health"
log="${episode%.episode.json}.fill.log"

if [ -f "$output" ] && [ "$output" -nt "$episode" ]; then
  echo "$(date '+%F %T') already rendered: $output" | tee -a "$log"; exit 0
fi

started=""
if ! curl -fs "$health" >/dev/null 2>&1; then
  echo "$(date '+%F %T') starting the app" | tee -a "$log"
  ./mvnw -q spring-boot:run >>"$log" 2>&1 &
  started=$!
  trap '[ -n "$started" ] && pkill -P "$started" 2>/dev/null; kill "$started" 2>/dev/null || true' EXIT
  for _ in $(seq 1 90); do curl -fs "$health" >/dev/null 2>&1 && break; sleep 2; done
fi

set +e
(cd tools/stickman && python3 art_plan.py fill "$episode") 2>&1 | tee -a "$log"
status=${PIPESTATUS[0]}
set -e
if [ "$status" -ne 0 ]; then
  echo "$(date '+%F %T') pictures still missing (status $status); run again tomorrow" | tee -a "$log"; exit 1
fi
echo "$(date '+%F %T') all pictures ready; rendering" | tee -a "$log"
(cd tools/stickman && python3 preview.py --episode "$episode" "$output") 2>&1 | tee -a "$log"
echo "$(date '+%F %T') rendered $output" | tee -a "$log"
