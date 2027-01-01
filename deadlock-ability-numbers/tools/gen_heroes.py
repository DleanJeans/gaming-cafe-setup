#!/usr/bin/env python3
"""Regenerate src/heroes.json (hero -> [id, ability 1..4]) from the game's scripts/heroes.vdata.

Usage: tools/gen_heroes.py path/to/heroes.vdata   (needed when a hero is added or gets new abilities)"""
import json
import pathlib
import re
import sys

text = pathlib.Path(sys.argv[1]).read_text(encoding="utf-8")
parts = re.split(r"^\t(hero_\w+) = *$", text, flags=re.M)
heroes = {}
for name, body in zip(parts[1::2], parts[2::2]):
    hero_id = re.search(r"^\t\tm_HeroID = (\d+)", body, re.M)
    abilities = [re.search(rf'ESlot_Signature_{i} = "(\w+)"', body) for i in range(1, 5)]
    if hero_id and all(abilities):
        heroes[name] = [int(hero_id[1])] + [a[1] for a in abilities]
assert len(heroes) > 30, "heroes.vdata has changed shape"
out = pathlib.Path(__file__).parent.parent / "src/heroes.json"
out.write_text("{\n" + ",\n".join(f"{json.dumps(k)}: {json.dumps(v)}" for k, v in heroes.items()) + "\n}\n")
print(f"{len(heroes)} heroes -> {out}")
