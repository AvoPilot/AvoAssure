#!/usr/bin/env bash
# Avo Assure regression gate. All five checks must pass before anything is merged or released.
set -u
ROOT="$(cd "$(dirname "$0")" && pwd)"; cd "$ROOT"
python3 b/build.py && node --check b/a.js && python3 avo/make_avo.py >/dev/null || { echo "BUILD FAILED"; exit 1; }
cp avo/avo-assure.html b/avo-test.html
(cd b && exec python3 -m http.server 8080 >/dev/null 2>&1) & P1=$!
(cd mock && exec python3 -m http.server 8765 >/dev/null 2>&1) & P2=$!
(cd avo/static && AVO_TEST=1 HEADLESS=1 AVO_BRIDGE_PORT=47199 AVO_D365_AUTHORITY=http://localhost:8799 AVO_D365_NOTES_HOSTS=localhost exec node recorder-bridge.js >"$ROOT/bridge.log" 2>&1) & P3=$!
trap 'kill $P1 $P2 $P3 2>/dev/null' EXIT
for i in $(seq 1 30); do curl -sf localhost:8080/avo-test.html >/dev/null && curl -sf localhost:8765/d365.html >/dev/null && curl -sf localhost:47199/health >/dev/null && break; sleep 1; done
fail=0; cd t
check(){ local name=$1 expect=$2; shift 2; local out; out=$(timeout 400 node "$@" 2>&1)
  if echo "$out" | grep -q "$expect" && ! echo "$out" | grep -q "PAGEERR\|TimeoutError\|Error:"; then echo "PASS  $name"; else echo "FAIL  $name"; echo "$out" | tail -8 | sed 's/^/      /'; fail=1; fi; }
check "1. Plan to Author (Infor M3 manual test conversion)" "TABLE"        ui.js
check "2. Every screen loads without errors (pAIlot build)" "ERRORS \[\]"  val.js
check "3. Every screen loads without errors (Avo Assure)"  "ERRORS \[\]"  valavo.js
check "4. Execute end to end on the D365 mock"             "LISTS"        exec2.js
check "5. Insights dashboard"                              "errors none"  dd2.js
check "RSAT migration import and pilot run"                 "RSAT IMPORT OK" rsatimport.js
check "Migrate workspace (RSAT): upload, Azure DevOps, import, pilot" "MIGRATE OK" migrate.js
check "D365 engine: knowledge, business rules, Fit Check, release impact" "D365 ENGINE OK" d365engine.js
check "D365 live Fit Check: discovery, real runs, release notes" "D365 LIVE OK" d365live.js
if [ $fail = 0 ]; then echo "ALL CHECKS PASSED"; else echo "REGRESSION FOUND: do not merge or release"; fi
exit $fail
