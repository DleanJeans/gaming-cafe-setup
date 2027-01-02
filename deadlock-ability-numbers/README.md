# Deadlock Ability Numbers

HUD mod that shows each ability's live numbers above its icon, copied from the game's own ability tooltip, as
white text in small boxes: purple for spirit damage and what grows with spirit, orange for melee and weapon damage, green for what
grows with boons, gray for the rest, each with the game's own icon (`SHOW_ICONS`). Alt and the
scoreboard move them above the ability bar; the shop hides them.

An upgrade, level or item change is re-read at once; otherwise each ability is re-read about every 7 seconds.

Numbers that no item, stat or upgrade can change are left out (`HIDE_CONSTANT` in `src/ability_numbers.js`).

Confirmed showing numbers in the real game. The tests use a stand-in HUD.

## Install

Restart Deadlock after either command.

```bash
./install.sh
```

```bash
./install.sh --uninstall
```

Or copy `dist/ability_numbers_dir.vpk` into `game/citadel/addons` as an unused `pakNN_dir.vpk`.

The mod replaces one layout, `hud_ability_interrupt`, which QOLLOCK does not. It conflicts only with mods that
replace the same file.

## If nothing shows

Launch with `-condebug` and search `game/citadel/console.log` for `[AbilityNumbers]`.

## Change and build

Settings are at the top of `src/ability_numbers.js`. Building needs only Python 3.9+; the tests need Node.

```bash
python3 tools/build.py
```

```bash
node test/test.js
```

After a game update that adds a hero or changes a hero's abilities, run `tools/gen_heroes.py` on the new
`scripts/heroes.vdata`, then `tools/gen_constants.py` on `scripts/abilities.vdata`. Run the second one after balance
changes too. If the update changes `hud_ability_interrupt.xml`, replace the copy in `vanilla/`.

### Hot reload

With the mod installed and the game running, this rebuilds `src/` and swaps it in within a few seconds:

```bash
./install.sh --live
```

Run `./install.sh` again at the end: it installs `dist/` and clears the hot-reload copies.

## Credits

`vanilla/` holds Valve's layout, from SteamDatabase's GameTracking-Deadlock. Techniques learned from
hello-world-action/deadlock-damage-report-tooltips (tooltip events), luxus/improved-quickbuy (layout format)
and civo7/QOLLOCK (finding the local hero).
