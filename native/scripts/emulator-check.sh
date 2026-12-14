#!/usr/bin/env bash
# Installs the app on the running emulator, opens each tab and saves a screenshot of each.
set -u
APK="$1"; mkdir -p screens
adb wait-for-device
adb install -r "$APK"
adb shell pm grant org.omag.roadahead android.permission.CAMERA || true
adb logcat -c
adb shell am start -n org.omag.roadahead/.MainActivity
sleep 25
shot() { adb exec-out screencap -p > "screens/$1.png"; echo "SHOT $1 $(base64 -w0 "screens/$1.png" | wc -c)"; }
dump() { adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1; adb shell cat /sdcard/ui.xml; }
# Close any emulator "isn't responding" box (it belongs to the emulator's launcher, not the app).
unstick() {
  local b; b=$(dump | grep -o 'text="Wait"[^>]*bounds="\[[0-9]*,[0-9]*\]\[[0-9]*,[0-9]*\]"' | head -1 | grep -o '\[[0-9]*,[0-9]*\]\[[0-9]*,[0-9]*\]')
  [ -z "$b" ] && return
  local x1 y1 x2 y2; read x1 y1 x2 y2 <<< "$(echo "$b" | sed 's/\]\[/ /; s/[][]//g; s/,/ /g')"
  echo "UNSTICK"; adb shell input tap $(( (x1 + x2) / 2 )) $(( (y1 + y2) / 2 )); sleep 2
}
# Tap the bottom tab whose accessibility text matches $1 (WebView content is in the tree).
tap() {
  unstick
  local b; b=$(dump | grep -o "text=\"$1\"[^>]*bounds=\"\[[0-9]*,[0-9]*\]\[[0-9]*,[0-9]*\]\"" | tail -1 | grep -o '\[[0-9]*,[0-9]*\]\[[0-9]*,[0-9]*\]')
  if [ -z "$b" ]; then b=$(dump | grep -o "content-desc=\"$1\"[^>]*bounds=\"\[[0-9]*,[0-9]*\]\[[0-9]*,[0-9]*\]\"" | tail -1 | grep -o '\[[0-9]*,[0-9]*\]\[[0-9]*,[0-9]*\]'); fi
  if [ -z "$b" ]; then echo "TAB $1 not found"; return; fi
  local n; n=$(echo "$b" | tr -d '[]' | tr ',' ' '); set -- $n
  # bounds come out as "x1 y1x2 y2"; recompute
  local x1 y1 x2 y2; read x1 y1 x2 y2 <<< "$(echo "$b" | sed 's/\]\[/ /; s/[][]//g; s/,/ /g')"
  adb shell input tap $(( (x1 + x2) / 2 )) $(( (y1 + y2) / 2 )); sleep 6
}
unstick; sleep 3; unstick
shot 1-schedule
echo "UI-TEXT-SCHEDULE"; dump | grep -o 'text="[^"]\+"' | head -40
tap Map; shot 2-map
tap Exhibitors; shot 3-exhibitors
tap Passport; shot 4-passport
echo "UI-TEXT-PASSPORT"; dump | grep -o 'text="[^"]\+"' | head -40
# The native QR scanner must still open after R8 shrinking.
tap "Scan my badge"; sleep 4; shot 5-scanner
echo "SCANNER-ACTIVITY $(adb shell dumpsys activity activities | grep -m1 -E 'topResumedActivity|mResumedActivity')"
adb shell input keyevent KEYCODE_BACK; sleep 3; shot 6-after-scan
echo "APP-ALIVE $(adb shell pidof org.omag.roadahead)"
echo "LOGCAT-ERRORS"; adb logcat -d | grep -iE "Capacitor/Console|chromium.*(error|Uncaught)|AndroidRuntime|FATAL" | grep -viE "verbose|DevTools" | tail -40
for f in screens/*.png; do echo "B64 $(basename "$f") $(base64 -w0 "$f")"; done
