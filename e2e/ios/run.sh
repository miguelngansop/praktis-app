#!/bin/bash
# Lance le parcours E2E complet sur le simulateur démarré et filme l'écran.
# Prérequis : proxy local (PORT=8788 npm run dev dans proxy/) et Metro
# (npx expo start --dev-client --port 8082) en marche.
# Usage : e2e/ios/run.sh [nom de la vidéo] [-only-testing:… supplémentaire]
set -uo pipefail
cd "$(dirname "$0")"
NAME=${1:-parcours}
UDID=$(xcrun simctl list devices booted | grep -Eo '[0-9A-F-]{36}' | head -1)
OUT=.build/out/$NAME; rm -rf "$OUT"; mkdir -p "$OUT/shots"
xcodegen generate >/dev/null
LANG=en_US.UTF-8 xcodebuild -project PraktisE2E.xcodeproj -scheme PraktisE2E \
  -destination "platform=iOS Simulator,id=$UDID" -derivedDataPath .build/dd build-for-testing \
  > "$OUT/build.log" 2>&1 || { tail -20 "$OUT/build.log"; exit 1; }
./reset.sh
xcrun simctl io booted recordVideo --codec=h264 --force "$OUT/$NAME.mp4" > /dev/null 2>&1 &
REC=$!
sleep 2
TEST_RUNNER_SHOTS="$PWD/$OUT/shots" xcodebuild test-without-building \
  -xctestrun .build/dd/Build/Products/PraktisE2E_iphonesimulator*.xctestrun \
  -destination "platform=iOS Simulator,id=$UDID" -only-testing:PraktisE2E/${SUITE:-Journey} \
  -resultBundlePath "$OUT/result.xcresult" > "$OUT/test.log" 2>&1
STATUS=$?
sleep 1; kill -INT $REC; wait $REC 2>/dev/null
grep -E "Test Case .*(passed|failed)|error: " "$OUT/test.log"
echo "vidéo : $OUT/$NAME.mp4 — captures : $OUT/shots"
exit $STATUS
