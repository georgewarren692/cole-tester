#!/bin/bash
# COLE Tester for Mac, version @VER@: what this Mac is made of and how worn it is.
# COLE Tester runs it with "lines" and shows the answers itself. On a Mac too old for COLE Tester it is run by
# itself, and makes a page of its own. It only reads. Nothing is installed.
# NOTE: bash comes from the Mac itself and is version 3.2, so nothing newer can be used here.
export LC_ALL=en_GB.UTF-8
[ "$1" = lines ] || echo "COLE Tester is reading this Mac. This takes about 20 seconds."

HW=$(system_profiler SPHardwareDataType 2>/dev/null)
PW=$(system_profiler SPPowerDataType 2>/dev/null)
DISK=$(diskutil list internal physical 2>/dev/null | awk '/^\/dev\// {print $1; exit}')
[ -z "$DISK" ] && DISK=/dev/disk0
DK=$(diskutil info "$DISK" 2>/dev/null)

# The value after "Label: " on the first line that has it.
field() { printf '%s\n' "$1" | sed -n "s/^[[:space:]]*$2:[[:space:]]*//p" | head -1; }
clean() { printf '%s' "$1" | sed 's/&/\&amp;/g; s/</\&lt;/g; s/>/\&gt;/g; s/"/\&quot;/g'; }

MODEL=$(field "$HW" "Model Name")
MODEL_ID=$(field "$HW" "Model Identifier")
CHIP=$(field "$HW" "Chip")
if [ -z "$CHIP" ]; then
  CHIP=$(sysctl -n machdep.cpu.brand_string 2>/dev/null | sed -E 's/\((R|TM)\)//g; s/ CPU//; s/ @.*//; s/  */ /g')
  SPEED=$(field "$HW" "Processor Speed")
  [ -n "$SPEED" ] && CHIP="$CHIP, $SPEED"
fi
CORES=$(field "$HW" "Total Number of Cores" | sed 's/ (.*//')
RAM=$(field "$HW" "Memory")
SERIAL=$(field "$HW" "Serial Number (system)")
LOCK=$(field "$HW" "Activation Lock Status")

# The name with its year, such as "MacBook Air (13-inch, M1, 2020)". macOS keeps it in one of two places.
YEAR=$(ioreg -arc IOPlatformDevice -k product-name 2>/dev/null | plutil -extract 0.product-name raw -o - - 2>/dev/null | base64 -D 2>/dev/null | tr -d '\0')
case "$YEAR" in *Mac*) ;; *) YEAR=$(defaults read ~/Library/Preferences/com.apple.SystemProfiler.plist "CPU Names" 2>/dev/null | sed -n 's/.*= "\(.*\)";/\1/p' | tail -1) ;; esac
NAME=${YEAR:-$MODEL}
[ -z "$NAME" ] && NAME="This Mac"

BYTES=$(field "$DK" "Disk Size" | sed -n 's/.*(\([0-9]*\) Bytes).*/\1/p')
[ -z "$BYTES" ] && BYTES=$(field "$DK" "Total Size" | sed -n 's/.*(\([0-9]*\) Bytes).*/\1/p')
STORAGE=$(awk -v b="${BYTES:-0}" 'BEGIN { g = b / 1e9; if (g <= 0) exit
  if (g >= 950) { t = sprintf("%.1f", g / 1000); sub(/\.0$/, "", t); print t " TB"; exit }
  # Real size, then the size it was sold as.
  n = split("120.0 120 121.3 128 128.0 128 250.1 250 251.0 256 256.1 256 500.1 500 500.3 512 512.1 512", s, " ")
  for (i = 1; i < n; i += 2) if (g > s[i] - .09 && g < s[i] + .09) { print s[i + 1] " GB"; exit }
  printf "%.0f GB\n", g }')
[ "$(field "$DK" "Solid State")" = "Yes" ] && STORAGE="$STORAGE SSD"
[ "$(field "$DK" "Solid State")" = "No" ] && STORAGE="$STORAGE hard drive"
SMART=$(field "$DK" "SMART Status")

OSV=$(sw_vers -productVersion)
case "$OSV" in
  26*) OSN=" Tahoe" ;; 15*) OSN=" Sequoia" ;; 14*) OSN=" Sonoma" ;; 13*) OSN=" Ventura" ;; 12*) OSN=" Monterey" ;; 11*) OSN=" Big Sur" ;;
  10.15*) OSN=" Catalina" ;; 10.14*) OSN=" Mojave" ;; 10.13*) OSN=" High Sierra" ;; 10.12*) OSN=" Sierra" ;; 10.11*) OSN=" El Capitan" ;; *) OSN="" ;;
esac
SYSTEM="macOS$OSN $OSV"

CYCLES=$(field "$PW" "Cycle Count")
CONDITION=$(field "$PW" "Condition")
HEALTH=$(field "$PW" "Maximum Capacity")
CRASHES=$(find /Library/Logs/DiagnosticReports -maxdepth 2 \( -name '*.panic' -o -name 'panic-full-*' \) -mtime -30 2>/dev/null | wc -l | tr -d ' ')

ROWS=""; LINES_OUT=""; TEXT="$NAME"
row() { # label, value, mark
  [ -z "$2" ] && return
  LINES_OUT="$LINES_OUT$1	$2	$3
"
  local tag=""
  case "$3" in pass) tag="<span class='tag pass'>Fine</span>" ;; check) tag="<span class='tag check'>Check</span>" ;; fail) tag="<span class='tag fail'>Problem</span>" ;; esac
  ROWS="$ROWS<dt>$(clean "$1")</dt><dd>$tag$(clean "$2")</dd>"
  TEXT="$TEXT
$1: $2"
}
row "Model" "$NAME"
row "Model number" "$MODEL_ID"
row "Processor" "$CHIP${CORES:+, $CORES cores}"
row "RAM" "$RAM"
row "Storage" "$STORAGE"
case "$SMART" in
  Verified) row "Drive health" "Healthy" pass ;;
  *Fail*) row "Drive health" "The drive says it is failing" fail ;;
  *) row "Drive health" "This drive doesn't say" check ;;
esac
# The built-in screen: its size is in the Mac's name, its resolution in the display report.
row "Screen size" "$(printf '%s' "$NAME" | sed -n 's/.*[(, ]\([0-9][0-9.]*\)-inch.*/\1 inches/p')"
row "Resolution" "$(system_profiler SPDisplaysDataType 2>/dev/null | awk '/Resolution:/ {r = $2 " x " $4} /Built-[Ii]n|Connection Type: Internal/ {if (r) {print r; exit} b = 1} b && r {print r; exit}')"
row "Software" "$SYSTEM"
if [ -n "$CONDITION$CYCLES" ]; then
  MARK=check; case "$CONDITION" in Normal|Good) MARK=pass ;; esac
  PERCENT=${HEALTH%\%}
  case "$PERCENT" in ''|*[!0-9]*) ;; *) [ "$PERCENT" -lt 80 ] && MARK=check ;; esac
  row "Battery" "${CONDITION:-Not given}${HEALTH:+, holds $HEALTH of what it did when new}" "$MARK"
  row "Charge cycles" "$CYCLES"
elif case "$MODEL" in *MacBook*) true ;; *) false ;; esac; then
  row "Battery" "None found" check
fi
case "$LOCK" in
  Enabled) row "Activation Lock" "ON. It's locked to someone's Apple account. Don't buy or sell it until it's off" fail ;;
  Disabled) row "Activation Lock" "Off" pass ;;
  *) row "Activation Lock" "This Mac doesn't say. Look in System Settings, under the name at the top" check ;;
esac
if profiles status -type enrollment 2>/dev/null | grep -q "MDM enrollment: Yes"; then row "Managed" "Controlled by a company or school" fail; fi
if [ "$CRASHES" -gt 0 ] 2>/dev/null; then row "Crashes, last 30 days" "$CRASHES" check; else row "Crashes, last 30 days" "0" pass; fi
row "Serial number" "$SERIAL"

SPECS=$(printf '%s, %s, %s RAM, %s, %s' "$NAME" "$CHIP" "$RAM" "$STORAGE" "$SYSTEM")
if [ "$1" = lines ]; then printf 'NAME\t%s\nSPECS\t%s\n%s' "$NAME" "$SPECS" "$LINES_OUT"; exit 0; fi
DIR=$(mktemp -d /tmp/cole-tester.XXXXXX)
cat > "$DIR/result.html" <<PAGE
<!DOCTYPE html><html lang="en-GB"><head><meta charset="utf-8"><title>COLE Tester</title><style>
*{box-sizing:border-box}body{margin:0;background:#E8E4DE;color:#1C1A16;font:15px/1.5 -apple-system,system-ui,sans-serif}
main{max-width:800px;margin:28px auto;background:#F6F3EE;border:1px solid rgba(40,30,10,.14);border-radius:16px;padding:24px}
h1{font-size:22px;margin:0 0 4px}dl{display:grid;grid-template-columns:190px 1fr;margin:12px 0}dt,dd{margin:0;padding:9px 0;border-bottom:1px solid rgba(40,30,10,.14)}dt{color:#555350}dd{font-weight:600}
.tag{font-size:13px;padding:1px 8px;border-radius:6px;margin-right:8px}.pass{background:#DDEBDC;color:#1A7A35}.check{background:#F3E2CC;color:#8F4700}.fail{background:#F2DAD5;color:#A02820}
button{font:inherit;font-weight:600;padding:9px 16px;border-radius:10px;border:1px solid rgba(40,30,10,.38);background:#fff;cursor:pointer;margin-right:8px}button.main{background:#F5C518;border-color:#F5C518}
textarea{position:absolute;left:-9999px}</style></head><body><main><h1>$(clean "$NAME")</h1><p>COLE Tester for Mac, version @VER@</p><dl>$ROWS</dl>
<button class="main" onclick="go('specs',this)">Copy specs for a listing</button><button onclick="go('all',this)">Copy everything</button>
<textarea id="specs">$(clean "$SPECS")</textarea><textarea id="all">$(clean "$TEXT")</textarea></main>
<script>function go(id,b){var t=document.getElementById(id);t.select();document.execCommand("copy");b.textContent="Copied"}</script></body></html>
PAGE
open "$DIR/result.html"
echo "Done. The result is in your browser. You can close this window and take the USB stick out."
( sleep 60; rm -r "$DIR" ) >/dev/null 2>&1 &
disown
