"""Make an offline character comparison from the same assets used by the game."""

from argparse import ArgumentParser
import json
from pathlib import Path
import os
from urllib.parse import quote

from brackenreach import character


CAST = (
    ("Human A", "crooked", "hooded", "skeptical"),
    ("Human B", "aquiline", "upturned", "arched"),
    ("Human C", "button", "round", "natural"),
    ("Human D", "broad", "almond", "straight"),
)
AGES = (17, 36, 75)


def fixtures():
    people = []
    for name, nose, eyes, brows in CAST:
        faces = []
        for age in AGES:
            hero = character.build(name, {
                "profile": {"age": age},
                "appearance": {"face": "oval", "skin": "tawny", "hair": "cropped", "eyes": "hazel",
                               "nose_shape": nose, "eye_shape": eyes, "brow_shape": brows},
            })
            faces.append({key: hero[key] for key in ("name", "visual", "profile", "equipment")})
        people.append(faces)
    equipment = character.catalog()["equipment"]
    return {"people": people, "head": equipment["head"], "armor": equipment["armor"]}


def write_study(output):
    output = output.resolve()
    output.parent.mkdir(parents=True, exist_ok=True)
    static = Path(character.__file__).resolve().parents[1] / "static"
    relative = Path(os.path.relpath(static, output.parent)).as_posix()
    records = json.dumps(fixtures(), ensure_ascii=True, separators=(",", ":")).replace("<", "\\u003c")
    template = Path(__file__).with_name("portrait-study.html").read_text(encoding="utf-8")
    output.write_text(template.replace("STUDY_ASSETS", quote(relative, safe="/."))
                      .replace("STUDY_FIXTURES", records), encoding="utf-8")
    return output


if __name__ == "__main__":
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, default=Path(".runtime/portrait-study/index.html"))
    print(write_study(parser.parse_args().output))
