#!/usr/bin/env python3
"""Build dist/ability_numbers_dir.vpk. Needs only Python 3.9+.

With --live N DIR, write hot-reload copy N as loose files under DIR (the game's addons folder) instead."""
import pathlib
import sys

import panorama

root = pathlib.Path(__file__).resolve().parent.parent
layout = (root / "vanilla/hud_ability_interrupt.xml").read_text(encoding="utf-8")


def data(name):
    return " ".join((root / f"src/{name}.json").read_text(encoding="utf-8").split())


def script(live):
    code = (root / "src/ability_numbers.js").read_text(encoding="utf-8")
    return f"var AN_HEROES = {data('heroes')};\nvar AN_CONSTANTS = {data('constants')};\nvar AN_LIVE = {live};\n{code}".encode()


def include(name):
    return f'<scripts>\n\t\t<include src="s2r://panorama/scripts/{name}.vjs_c" />\n\t</scripts>\n'


if sys.argv[1:2] == ["--live"]:
    number, addons = int(sys.argv[2]), pathlib.Path(sys.argv[3])
    name = f"an_live_{number}"
    live = f'<root>\n\t{include(name)}\t<Panel hittest="false" />\n</root>\n'.encode()
    # The layout goes last: the running mod loads the copy as soon as it sees that file.
    for path, data in [(f"panorama/scripts/{name}.vjs_c", panorama.compile_script(f"panorama/scripts/{name}.js", script(number))),
                       (f"panorama/layout/{name}.vxml_c", panorama.compile_layout(f"panorama/layout/{name}.xml", live))]:
        target = addons / path
        target.parent.mkdir(parents=True, exist_ok=True)
        temp = target.with_suffix(".tmp")
        temp.write_bytes(data)
        temp.replace(target)
    print(f"Live copy {number} written")
    sys.exit()

assert layout.count("</styles>\n") == 1
layout = layout.replace("</styles>\n", "</styles>\n\t" + include("ability_numbers"))
files = {
    "panorama/layout/hud_ability_interrupt.vxml_c": panorama.compile_layout("panorama/layout/hud_ability_interrupt.xml", layout.encode()),
    "panorama/scripts/ability_numbers.vjs_c": panorama.compile_script("panorama/scripts/ability_numbers.js", script(0)),
}
out = root / "dist/ability_numbers_dir.vpk"
out.parent.mkdir(exist_ok=True)
out.write_bytes(panorama.write_vpk(files))
print(f"{out} ({out.stat().st_size} bytes)")
