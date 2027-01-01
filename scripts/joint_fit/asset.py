"""Read the fixed, offline, single-skin Model Room masters, never picker uploads."""

import json
import struct
from itertools import pairwise
from pathlib import Path

import numpy as np
from scipy.spatial.transform import Rotation

TYPES = {5121: "u1", 5123: "<u2", 5125: "<u4", 5126: "<f4"}
WIDTH = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4, "MAT4": 16}
CHAINS = (("Shoulder", "UpperArm", "LowerArm", "Hand"), ("UpperLeg", "LowerLeg", "Foot", "Toes"))
PARENTS = (None, 0, 1, 2, 3, 4, 3, 6, 7, 8, 3, 10, 11, 12, 1, 14, 15, 16, 1, 18, 19, 20)
SIDES = ((1, ".L"), (-1, ".R"))


def names(suffixed):
    result = ["Root", "Hips", "Spine", "Chest", "Neck", "Head"]
    for chain in CHAINS:
        for sign, side in SIDES:
            prefix = "Left" if sign == 1 else "Right"
            result.extend((part + side if suffixed else prefix + part) for part in chain)
    return result


SLOTS = {name: i for i, name in enumerate(names(True))}


class Asset:
    def __init__(self, source: Path):
        raw = source.read_bytes()
        magic, version, size, length, kind = struct.unpack_from("<4sIIII", raw)
        if (magic, version, size, kind) != (
            b"glTF",
            2,
            len(raw),
            0x4E4F534A,
        ) or size > 64 * 1024**2:
            raise ValueError("Expected a local GLB 2.0 master.")
        self.doc = json.loads(raw[20 : 20 + length])
        self.binary = bytearray(raw[28 + length :])
        self.extra = []
        doc = self.doc
        if doc.get("animations") or any("uri" in b for b in doc["buffers"] + doc["images"]):
            raise ValueError("Use an unanimated, embedded model.")
        (skin,) = doc["skins"]
        self.ids = skin["joints"]
        self.joints = [doc["nodes"][i] for i in self.ids]
        if [n["name"] for n in self.joints] not in (names(False), names(True)):
            raise ValueError("Unexpected joint slots.")
        parents = {j: i for i, node in enumerate(self.joints) for j in node.get("children", [])}
        if tuple(parents.get(i) for i in self.ids) != PARENTS:
            raise ValueError("Unexpected joint ancestry.")
        self.inverses = (
            self.attribute(skin["inverseBindMatrices"]).reshape(-1, 4, 4).transpose(0, 2, 1)
        )
        self.bind = np.linalg.inv(self.inverses.astype(np.float64))
        self.origin = self.bind[0, :3, 3].copy()
        self.bind[:, :3, 3] -= self.origin
        self.surface = [
            (doc["materials"][p["material"]]["name"], mesh, p)
            for mesh in doc["meshes"]
            for p in mesh["primitives"]
        ]
        if len({p["attributes"]["POSITION"] for _, _, p in self.surface}) != len(self.surface):
            raise ValueError("Shared positions need a common deformation pass.")

    def array(self, part, component, count, width):
        view = self.doc["bufferViews"][part["bufferView"]]
        if view["buffer"] != 0 or "byteStride" in view:
            raise ValueError("Expected tightly packed accessors.")
        start = view.get("byteOffset", 0) + part.get("byteOffset", 0)
        dtype = np.dtype(TYPES[component])
        if count * width * dtype.itemsize + part.get("byteOffset", 0) > view["byteLength"]:
            raise ValueError("Accessor exceeds buffer view.")
        return np.frombuffer(self.binary, dtype, count * width, start).reshape(count, width)

    def attribute(self, index):
        acc = self.doc["accessors"][index]
        return self.array(acc, acc["componentType"], acc["count"], WIDTH[acc["type"]])

    def sparse(self, index):
        acc = self.doc["accessors"][index]
        sparse = acc["sparse"]
        assert "bufferView" not in acc and acc["type"] == "VEC3" and acc["componentType"] == 5126
        indices = sparse["indices"]
        ids = self.array(indices, indices["componentType"], sparse["count"], 1).ravel()
        return ids, self.array(sparse["values"], 5126, sparse["count"], 3)

    def bounds(self, index, values, sparse=False):
        if not np.isfinite(values).all():
            raise ValueError("Non-finite coordinates.")
        low, high = values.min(axis=0), values.max(axis=0)
        if sparse:
            low, high = np.minimum(low, 0), np.maximum(high, 0)
        self.doc["accessors"][index].update(min=low.tolist(), max=high.tolist())

    def set_binds(self, pivots):
        """Move a joint without moving its children or the bind-pose mesh."""
        pos = self.bind[:, :3, 3].copy()
        rotations = Rotation.from_matrix(self.bind[:, :3, :3]).as_matrix()
        for key, point in pivots.items():
            pos[SLOTS[key]] = np.array(point) * 0.001
        for chain in CHAINS:
            for _, side in SIDES:
                for parent, child in pairwise(chain):
                    i, j = SLOTS[parent + side], SLOTS[child + side]
                    a = self.bind[j, :3, 3] - self.bind[i, :3, 3]
                    b = pos[j] - pos[i]
                    if min(np.linalg.norm(a), np.linalg.norm(b)) < 0.001:
                        raise ValueError("Collapsed limb.")
                    # The shortest arc carries the original roll into the new segment.
                    q = np.r_[np.cross(a, b), np.linalg.norm(a) * np.linalg.norm(b) + a @ b]
                    rotations[i] = Rotation.from_quat(q).as_matrix() @ rotations[i]
        self.bind[:, :3, :3] = rotations
        self.bind[:, :3, 3] = pos
        self.inverses[:] = np.linalg.inv(self.bind)
        for i, (node, parent) in enumerate(zip(self.joints, PARENTS, strict=True)):
            local = (
                self.bind[i]
                if parent is None
                else self.inverses[parent].astype(float) @ self.bind[i]
            )
            node.pop("scale", None)
            node["translation"] = local[:3, 3].tolist()
            node["rotation"] = Rotation.from_matrix(local[:3, :3]).as_quat().tolist()
        assert np.allclose(self.bind @ self.inverses, np.eye(4), atol=1e-6)

    def image(self):
        (item,) = self.doc["images"]
        view = self.doc["bufferViews"][item["bufferView"]]
        start = view.get("byteOffset", 0)
        return self.binary[start : start + view["byteLength"]]

    def append(self, array, kind, component, indices=False):
        data = np.ascontiguousarray(array, dtype=TYPES[component]).reshape(-1, WIDTH[kind])
        if not np.isfinite(data).all():
            raise ValueError("Nonfinite additional surface.")
        view = {"buffer": 0, "byteLength": data.nbytes, "target": 34963 if indices else 34962}
        self.extra.append((view, data.tobytes()))
        acc = {
            "componentType": component,
            "type": kind,
            "count": len(data),
            "bufferView": len(self.doc["bufferViews"]) + len(self.extra) - 1,
        }
        self.doc["accessors"].append(acc)
        return len(self.doc["accessors"]) - 1

    def add_surface(self, name, attributes, indices, color):
        doc = self.doc
        prim = {
            "attributes": attributes,
            "indices": self.append(indices, "SCALAR", 5123, True),
            "material": len(doc["materials"]),
        }
        doc["materials"].append(
            {
                "name": name,
                "pbrMetallicRoughness": {"metallicFactor": 0, "roughnessFactor": 0.87, **color},
            }
        )
        node = {"name": name, "mesh": len(doc["meshes"]), "skin": 0}
        doc["meshes"].append({"name": name, "primitives": [prim]})
        owner = next(n for n in doc["nodes"] if self.ids[0] in n.get("children", []))
        owner["children"].append(len(doc["nodes"]))
        doc["nodes"].append(node)

    def save(self, target, image=None):
        # Repack views only for the recolored atlas. Positions, tangents and
        # morph deltas in the other views keep their existing binary layout.
        data = self.binary
        if image is not None:
            (item,) = self.doc["images"]
            data = bytearray()
            for i, view in enumerate(self.doc["bufferViews"]):
                start = view.get("byteOffset", 0)
                payload = (
                    image
                    if i == item["bufferView"]
                    else self.binary[start : start + view["byteLength"]]
                )
                data.extend(b"\0" * (-len(data) % 4))
                view.update(byteOffset=len(data), byteLength=len(payload))
                data.extend(payload)
            self.doc["buffers"][0]["byteLength"] = len(data)
            data.extend(b"\0" * (-len(data) % 4))
        if self.extra:
            data = bytearray(data)
            for view, chunk in self.extra:
                data.extend(b"\0" * (-len(data) % 4))
                view["byteOffset"] = len(data)
                self.doc["bufferViews"].append(view)
                data.extend(chunk)
            self.doc["buffers"][0]["byteLength"] = len(data)
            data.extend(b"\0" * (-len(data) % 4))
        meta = json.dumps(self.doc, separators=(",", ":"), allow_nan=False).encode()
        meta += b" " * (-len(meta) % 4)
        total = 28 + len(data) + len(meta)
        if total > 64 * 1024**2:
            raise ValueError("Fitted file exceeds the viewer limit.")
        with target.open("xb") as stream:
            stream.write(struct.pack("<4sIIII", b"glTF", 2, total, len(meta), 0x4E4F534A))
            stream.write(meta)
            stream.write(struct.pack("<I4s", len(data), b"BIN\0"))
            stream.write(data)
