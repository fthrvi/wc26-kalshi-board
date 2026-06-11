#!/bin/zsh
# Daily WC26 report generation — invoked by launchd each morning.
# Writes a data-driven baseline report for every next-day match into reports/.
# Requires the Next.js app running on :3210 (it provides the merged board API).
set -e

PROJ="/Users/MentoringInstitute/kalshi-worldcup"
WEB="$PROJ/web"
LOG="$PROJ/reports/.generation.log"
PORT=3210

export PATH="/usr/local/bin:/opt/homebrew/bin:/usr/bin:/bin:$PATH"

ts() { date "+%Y-%m-%d %H:%M:%S"; }
echo "[$(ts)] daily-reports start" >> "$LOG"

# Bring the app up if it is not already serving the board API.
if ! curl -s -o /dev/null --max-time 5 "http://localhost:$PORT/api/board"; then
  echo "[$(ts)] app not up — starting dev server" >> "$LOG"
  (cd "$WEB" && nohup npm run dev > /tmp/wc26-dev.log 2>&1 &)
  # wait up to 40s for it to answer
  for i in {1..20}; do
    sleep 2
    curl -s -o /dev/null --max-time 5 "http://localhost:$PORT/api/board" && break
  done
fi

if curl -s -o /dev/null --max-time 5 "http://localhost:$PORT/api/board"; then
  node "$PROJ/scripts/gen-daily-reports.mjs" >> "$LOG" 2>&1
  echo "[$(ts)] daily-reports done" >> "$LOG"
else
  echo "[$(ts)] ERROR: app never came up; skipped" >> "$LOG"
fi
