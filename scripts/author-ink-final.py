"""Make a black-haired copy of the corrected Ink Cuffs model, not of the old Ink rig."""

import argparse
import hashlib
import json
from io import BytesIO
from pathlib import Path

import numpy as np
from joint_fit.asset import Asset
from joint_fit.body import landmarks
from PIL import Image

LOCAL = Path(__file__).resolve().parents[1] / ".local"
SOURCE = LOCAL / "joint-fit" / "Zanark-Ink-Cuffs.glb"
EXPECTED = "3b0c70ee894d2380f07c8687d2d0321ca3bbce33aa8823992708460ceae73702"
STEM = "Zanark-Ink-Final"


def digest(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def black_hair(asset):
    pixels = np.array(Image.open(BytesIO(asset.image())))
    assert pixels.shape == (2048, 2048, 3)
    (hair,) = [(mesh, p) for label, mesh, p in asset.surface if label.startswith("Hair -")]
    mesh, primitive = hair
    uv = asset.attribute(primitive["attributes"]["TEXCOORD_0"])
    x, y = (2048 * uv).T
    fringe = (x >= 1024) & (y >= 1216)
    back = (x == 1696) & (y == 480)
    hull = (x < 1024) & (y < 1024)
    triangles = asset.attribute(primitive["indices"]).ravel().reshape(-1, 3)
    assert np.all(fringe | back | hull)
    for mask in (fringe, back, hull):
        assert mask.any() and not np.any(np.ptp(mask[triangles].astype(int), axis=1))

    # The front projection and rear swatch are exclusive to the hair.
    for _, _, p in asset.surface:
        if p is primitive:
            continue
        u, v = (asset.attribute(p["attributes"]["TEXCOORD_0"]) * 2048).T
        assert not np.any((u >= 1024) & (v >= 1024))
        assert not np.any((np.abs(u - 1696) < 32) & (np.abs(v - 480) < 32))
    panel = pixels[1200:, 1024:]
    strokes = np.any(panel != (89, 52, 59), axis=2)
    grain = panel[strokes, 0].astype(float)
    panel[:] = 0
    panel[strokes] = np.clip(56 + (grain[:, None] - 44) * 0.8, 23, 91)
    pixels[448:512, 1664:1728] = 0

    # The old plum outline also belongs to the cargos. Move only the hair
    # shell to a clear strip above the fringe and retain its wax variation.
    pigment = pixels[128:560:3, 232:784, 0].astype(float)
    pixels[1040:1184, 1040:1592] = np.clip(37 + (pigment[..., None] - 44) * 0.8, 12, 76)
    uv[hull, 0] = (1040 + x[hull] - 232) / 2048
    uv[hull, 1] = (1040 + (y[hull] - 128) / 3) / 2048
    assert np.all((uv[hull] * 2048 > [1040, 1040]) & (uv[hull] * 2048 < [1592, 1184]))
    role = "Hair - ink black facets"
    asset.doc["materials"][primitive["material"]]["name"] = role + " / illustration"
    mesh["name"] = role
    for node in asset.doc["nodes"]:
        if node.get("mesh") is not None and asset.doc["meshes"][node["mesh"]] is mesh:
            node["name"] = role
    image = BytesIO()
    Image.fromarray(pixels).save(image, format="PNG")
    return image.getvalue()


def build(folder):
    folder = folder.resolve()
    if folder.exists() or not folder.is_relative_to(LOCAL.resolve()) or digest(SOURCE) != EXPECTED:
        raise ValueError("Use the installed Ink Cuffs and a fresh output directory under .local.")
    asset = Asset(SOURCE)
    doc = asset.doc
    image = black_hair(asset)
    owner = next(n for n in doc["nodes"] if asset.ids[0] in n.get("children", []))
    owner["name"] = STEM + " - humanoid"
    owner["extras"].update(edition=STEM, source=SOURCE.stem)
    folder.mkdir(parents=True)
    model = folder / (STEM + ".glb")
    asset.save(model, image)
    shapes = [k for m in doc["meshes"] for k in m.get("extras", {}).get("targetNames", [])]
    assert len(shapes) == 18 and len(set(shapes)) == 12 and digest(SOURCE) == EXPECTED
    edition = {
        "name": STEM,
        "input": EXPECTED,
        "sha256": digest(model),
        "bytes": model.stat().st_size,
        "meshes": len(doc["meshes"]),
        "triangles": sum(doc["accessors"][p["indices"]]["count"] // 3 for _, _, p in asset.surface),
        "fit": {"pivotsMm": landmarks("chibi")},
        "bindings": len(shapes),
        "controls": len(set(shapes)),
    }
    report = {"source": SOURCE.name, "script": digest(Path(__file__)), "editions": [edition]}
    (folder / "authoring.json").write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    print(STEM, edition["triangles"], edition["sha256"])


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, required=True)
    build(parser.parse_args().output)
