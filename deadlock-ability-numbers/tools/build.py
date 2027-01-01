#!/usr/bin/env python3
"""Build dist/ability_numbers_dir.vpk. Needs only Python 3.9+."""
import pathlib

import panorama

root = pathlib.Path(__file__).resolve().parent.parent
layout = (root / "vanilla/hud_ability_interrupt.xml").read_text(encoding="utf-8")
assert layout.count("</styles>\n") == 1
layout = layout.replace("</styles>\n", '</styles>\n\t<scripts>\n\t\t<include src="s2r://panorama/scripts/ability_numbers.vjs_c" />\n\t</scripts>\n')
heroes = " ".join((root / "src/heroes.json").read_text(encoding="utf-8").split())
script = f"var AN_HEROES = {heroes};\n" + (root / "src/ability_numbers.js").read_text(encoding="utf-8")
files = {
    "panorama/layout/hud_ability_interrupt.vxml_c": panorama.compile_layout("panorama/layout/hud_ability_interrupt.xml", layout.encode()),
    "panorama/scripts/ability_numbers.vjs_c": panorama.compile_script("panorama/scripts/ability_numbers.js", script.encode()),
}
out = root / "dist/ability_numbers_dir.vpk"
out.parent.mkdir(exist_ok=True)
out.write_bytes(panorama.write_vpk(files))
print(f"{out} ({out.stat().st_size} bytes)")
