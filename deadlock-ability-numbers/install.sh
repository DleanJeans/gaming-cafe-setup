#!/bin/bash
# Copy the mod into Deadlock's addons folder (or remove it: ./install.sh --uninstall).
# While the game runs, ./install.sh --live rebuilds and hot-reloads it (needs python3).
# Another install location: DEADLOCK="/path/to/Deadlock" ./install.sh
set -euo pipefail
cd "$(dirname "$0")"
DEADLOCK="${DEADLOCK:-$HOME/Games/Deadlock.noindex/prefix/drive_c/Program Files (x86)/Steam/steamapps/common/Deadlock}"
citadel="$DEADLOCK/game/citadel"
addons="$citadel/addons"
vpk=dist/ability_numbers_dir.vpk

[ -d "$citadel" ] || { echo "Deadlock not found at: $DEADLOCK" >&2; exit 1; }

# An earlier copy is recognised by the script name inside it, whatever its number is.
old=""
for f in "$addons"/pak[0-9][0-9]_dir.vpk; do
	if [ -f "$f" ] && [ "$(wc -c < "$f")" -lt 200000 ] && LC_ALL=C grep -aq 'AbilityNumbersLayer\|AbilityNumbersStrip' "$f"; then old="$f"; break; fi
done

if [ "${1:-}" = "--live" ]; then
	[ -n "$old" ] || { echo "Install the mod first (./install.sh) and restart Deadlock." >&2; exit 1; }
	n=1
	while [ -e "$addons/panorama/layout/an_live_$n.vxml_c" ]; do n=$((n + 1)); done
	python3 -B tools/build.py --live "$n" "$addons"
	exit 0
fi

# Hot-reload copies would replace the installed version at the next start.
rm -f "$addons"/panorama/layout/an_live_*.vxml_c "$addons"/panorama/scripts/an_live_*.vjs_c

if [ "${1:-}" = "--uninstall" ]; then
	if [ -n "$old" ]; then rm "$old"; echo "Removed $old"; else echo "Not installed."; fi
	exit 0
fi

[ -f "$vpk" ] || { echo "$vpk is missing: run python3 tools/build.py" >&2; exit 1; }
if ! grep -q 'citadel/addons' "$citadel/gameinfo.gi"; then
	echo "gameinfo.gi does not load citadel/addons, so no mod can load. Repair it with the mod manager that installed QOLLOCK, then run this again." >&2
	exit 1
fi

target="$old"
if [ -z "$target" ]; then
	for n in $(seq 50 98); do
		if [ ! -e "$addons/pak${n}_dir.vpk" ]; then target="$addons/pak${n}_dir.vpk"; break; fi
	done
fi
[ -n "$target" ] || { echo "No free pak50-pak98 slot in $addons" >&2; exit 1; }
mkdir -p "$addons"
cp "$vpk" "$target"
echo "Installed $target. Restart Deadlock."
