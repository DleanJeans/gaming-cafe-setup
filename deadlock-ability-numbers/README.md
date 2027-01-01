# Deadlock Ability Numbers

HUD mod that shows each ability's live numbers above its icon, copied from the game's own ability tooltip:
spirit damage in purple, melee and weapon damage in orange, healing in green, and smaller lines such as
close range (`8m`) below. Hidden while Alt, the scoreboard or the shop is open.

**Not yet tested in the real game.** The logic is tested against a stand-in HUD only.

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
`scripts/heroes.vdata`. If the update changes `hud_ability_interrupt.xml`, replace the copy in `vanilla/`.

## Credits

`vanilla/` holds Valve's layout, from SteamDatabase's GameTracking-Deadlock. Techniques learned from
hello-world-action/deadlock-damage-report-tooltips (tooltip events), luxus/improved-quickbuy (layout format)
and civo7/QOLLOCK (finding the local hero).
