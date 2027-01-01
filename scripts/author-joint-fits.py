"""Make new portable joint-fit editions from the installed, neutral shelf files."""

import argparse
import hashlib
import json
from pathlib import Path

from joint_fit.asset import Asset
from joint_fit.body import fit, support_ankles
from joint_fit.chibi import curve_lids, headphones
from joint_fit.hands import fingers

LOCAL = Path(__file__).resolve().parents[1] / ".local"
INK = "Zanark-Ink-Cuffs"
MODELS = [
    ("urban-avatar", "Urban-Beat-Avatar-rigged", "original", "Urban-Beat"),
    ("urban-avatar", "Urban-Beat-Studio", "original", None),
    ("urban-assembly", "Urban-Beat-Assembled", "detailed", None),
    ("urban-assembly-updated-hoodie", "Urban-Beat-Updated-Hoodie", "detailed", None),
    ("urban-supplied-headphones", "Urban-Beat-Supplied-Headphones", "detailed", None),
    ("urban-neck-clearance", "Urban-Beat-Neck-Clearance", "detailed", None),
    ("urban-ps1", "Urban-Beat-PS1", "detailed", None),
    ("urban-neck-trickroom", "Urban-Beat-Neck-Clearance", "detailed", "TrickRoom-DemoModelRoom"),
    ("urban-neck-expressions", "Urban-Beat-Expressions", "detailed", None),
    ("trickroom-zanark", "TrickRoomModelZanark", "detailed", None),
    ("trickroom-zanark", "TrickRoomModelZanark-Mouth", "detailed", None),
    ("trickroom-zanark-retro", "TrickRoomModelZanark-Retro", "retro", None),
    ("trickroom-zanark-retro", "TrickRoomModelZanark-Retro-Mouth", "retro", None),
    ("chibi-cat", "Chibi-Cat", "cat", None),
    ("trickroom-zanark-chibi", "TrickRoomModelZanark-Chibi", "chibi", None),
    ("zanark-signature", "Zanark-Signature", "signature", None),
    ("ink-cuff-review/final", INK, "chibi", None),
]


def digest(path):
    with path.open("rb") as f:
        return hashlib.file_digest(f, "sha256").hexdigest()


def build(output, cuffs, only):
    output = output.resolve()
    if not output.is_relative_to(LOCAL.resolve()) or output.exists():
        raise ValueError("Choose a new directory under .local. Never overwrite a model.")
    requests = []
    for folder, stem, style, alias in MODELS:
        name = INK if stem == INK else (alias or stem) + "-Fit"
        if only and name not in only:
            continue
        source = (cuffs if stem == INK else LOCAL / folder) / (stem + ".glb")
        if not source.resolve(strict=True).is_relative_to(LOCAL.resolve()):
            raise ValueError("Only local masters are supported.")
        original = digest(source)
        if stem == INK:
            receipt = json.loads(source.with_name("authoring.json").read_text())
            if receipt["editions"][0]["sha256"] != original or receipt["originalGLB"] != digest(
                LOCAL / "trickroom-zanark-chibi-ink" / "TrickRoomModelZanark-Chibi-Ink.glb"
            ):
                raise ValueError("Expected the opened-cuff derivative of the installed Ink master.")
        requests.append((source, original, style, name))
    if not requests or only and len(requests) != len(set(only)):
        raise ValueError("Unknown joint-fit edition.")
    output.mkdir(parents=True)
    editions = []
    for source, original, style, name in requests:
        asset = Asset(source)
        fitting = fit(asset, style, asymmetric=name == "Urban-Beat-Assembled-Fit")
        image = None
        if style in ("cat", "chibi"):
            fitting["closedArchM"] = curve_lids(asset, style == "cat")
            if name == INK:
                image = headphones(asset)
        elif style != "signature":
            fitting["digitTriangles"] = fingers(asset, style)
            if name == "Urban-Beat-PS1-Fit":
                fitting["ankleTriangles"] = support_ankles(asset)
        doc = asset.doc
        count = sum(a["count"] for a in doc["accessors"])
        if count > 6_000_000 or doc.get("cameras"):
            raise ValueError("Unsupported stage payload.")
        parent = next(n for n in doc["nodes"] if asset.ids[0] in n.get("children", []))
        parent.setdefault("extras", {}).update(edition=name, source=source.stem)
        target = output / (name + ".glb")
        asset.save(target, image)
        assert digest(source) == original
        controls = [
            key for m in doc["meshes"] for key in m.get("extras", {}).get("targetNames", [])
        ]
        item = {
            "name": name,
            "source": str(source.relative_to(LOCAL)),
            "input": original,
            "sha256": digest(target),
            "bytes": target.stat().st_size,
            "style": style,
            "fit": fitting,
            "accessorElements": count,
            "controls": len(set(controls)),
            "bindings": len(controls),
            "meshes": len(doc["meshes"]),
            "triangles": sum(
                doc["accessors"][p["indices"]]["count"] // 3
                for m in doc["meshes"]
                for p in m["primitives"]
            ),
        }
        editions.append(item)
        print(name, item["triangles"], item["sha256"][:12])
    scripts = Path(__file__).resolve().parent
    sources = [Path(__file__).resolve(), *sorted((scripts / "joint_fit").glob("*.py"))]
    report = {
        "scripts": {str(p.relative_to(scripts)): digest(p) for p in sources},
        "editions": editions,
    }
    (output / "authoring.json").write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--cuffs", type=Path, default=LOCAL / "ink-cuff-review" / "final")
    parser.add_argument("--only", action="append", help="Exact output stem, repeatable.")
    args = parser.parse_args()
    build(args.output, args.cuffs, args.only)
