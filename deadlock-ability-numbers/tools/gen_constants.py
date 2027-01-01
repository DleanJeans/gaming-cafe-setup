#!/usr/bin/env python3
"""Regenerate src/constants.json: tooltip numbers that never change during a match, from scripts/abilities.vdata.

A number is constant when no stat scales it and none of the ability's upgrades touches it.
Output: ability -> tooltip class -> [property, value, Street Brawl value if different]. A class is left out when a
number that can change shares it, because the mod tells tooltip boxes apart by class and value only.

Usage: tools/gen_constants.py path/to/abilities.vdata   (after gen_heroes.py)"""
import json
import pathlib
import re
import sys

src = pathlib.Path(__file__).resolve().parent.parent / "src"
text = pathlib.Path(sys.argv[1]).read_text(encoding="utf-8")
parts = re.split(r"^\t(\w+) = *$", text, flags=re.M)
bodies = dict(zip(parts[1::2], parts[2::2]))


def block(body, key, tabs):
    """The lines of `key = { ... }` or `key = [ ... ]` that sits at this indentation."""
    t = "\t" * tabs
    found = re.search(rf"^{t}{key} = *(?:subclass:)?\s*\n{t}[\[{{]\n(.*?)^{t}[\]}}]", body, re.M | re.S)
    return found[1] if found else ""


def number(value):
    found = re.fullmatch(r"\s*[-+]?(\d*\.?\d+)\s*[a-z%]*\s*", value)
    return float(found[1]) if found else None


out, kept = {}, []
for name, (_, *abilities) in json.loads((src / "heroes.json").read_text()).items():
    for ability in abilities:
        body = bodies.get(ability, "")
        props = {}
        parts = re.split(r"^\t\t\t(\w+) = *$", block(body, "m_mapAbilityProperties", 2), flags=re.M)
        props.update(zip(parts[1::2], parts[2::2]))
        upgraded = set(re.findall(r'm_strPropertyName = "(\w+)"', block(body, "m_vecAbilityUpgrades", 2)))
        tooltip = block(body, "m_AbilityTooltipDetails", 2)
        status = set(re.findall(r'm_strImportantProperty = "(\w+)"\s+m_strStatusEffectValue', tooltip))
        shown = re.findall(r'm_strImportantProperty = "(\w+)"', tooltip)
        for basic in re.findall(r"m_vecBasicProperties = *\n\s*\[(.*?)\]", tooltip, re.S):
            shown += re.findall(r'"(\w+)"', basic)
        constant, changing = {}, set()
        for prop in dict.fromkeys(shown):
            info = props.get(prop, "")
            css = re.search(r'm_strCSSClass = "(\w+)"', info)
            css = css[1] if css else ""
            scale = "m_subclassScaleFunction" in info and "m_bFunctionDisabled = true" not in info
            values = [number(v) for v in re.findall(r'm_str(?:StreetBrawl)?Value = "?([^"\n]*)', info)]
            if scale or prop in upgraded or prop in status or not values or None in values:
                changing.add(css)
            elif values[0] and css:
                constant.setdefault(css, []).append([prop, *dict.fromkeys(values)])
        kept += [(ability, css, v) for css, v in constant.items() if css in changing]
        constant = {css: v for css, v in constant.items() if css not in changing}
        if constant:
            out[ability] = constant
assert len(out) > 20, "abilities.vdata has changed shape"
(src / "constants.json").write_text("{\n" + ",\n".join(f"{json.dumps(k)}: {json.dumps(v)}" for k, v in out.items()) + "\n}\n")
print(f"{len(out)} abilities with constant numbers; {len(kept)} ambiguous classes left visible")
