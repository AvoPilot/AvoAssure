#!/bin/bash
# Avo Assure regression gate: every check must pass before a new version ships.
cd /home/claude
(cd b && python3 -m http.server 8080 >/dev/null 2>&1 &) ; (cd mock && python3 -m http.server 8765 >/dev/null 2>&1 &)
(cd avo/static && AVO_TEST=1 HEADLESS=1 AVO_BRIDGE_PORT=47199 node recorder-bridge.js >/tmp/br.log 2>&1 &)
sleep 3; cp avo/avo-assure.html b/avo-test.html
fail=0; cd t
check(){ name=$1; shift; out=$(timeout 400 node "$@" 2>&1); if echo "$out" | grep -q "$EXPECT" && ! echo "$out" | grep -q "PAGEERR\|TimeoutError\|Error:"; then echo "PASS $name"; else echo "FAIL $name"; echo "$out" | tail -5; fail=1; fi; }
EXPECT="TABLE";            check "Plan → Author (Infor M3 conversion)" ui.js
EXPECT="ERRORS \[\]";      check "All screens, pAIlot build" val.js
EXPECT="ERRORS \[\]";      check "All screens, Avo Assure build" valavo.js
EXPECT="LISTS";            check "Execute end-to-end on D365 mock" exec2.js
EXPECT="errors none";      check "Insights dashboard" dd2.js
pkill -f "http.server 8080"; pkill -f "http.server 8765"; pkill -f "recorder-bridge.js"
[ $fail = 0 ] && echo "ALL CHECKS PASSED" || echo "REGRESSION FOUND"; exit $fail
