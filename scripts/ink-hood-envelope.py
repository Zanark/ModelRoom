"""Rebuild only the silhouette carrier, not the detailed visible sweatshirt."""

import argparse
from pathlib import Path

import bpy
import numpy as np


def build(source, target):
    if not bpy.app.module or not bpy.app.background or bpy.data.filepath or target.exists():
        raise ValueError("Use standalone bpy and a fresh output file.")
    with np.load(source, allow_pickle=False) as data:
        points, faces = data["points"], data["faces"]
    bpy.ops.wm.read_factory_settings(use_empty=True)
    mesh = bpy.data.meshes.new("Cotton silhouette donor")
    mesh.from_pydata(points.tolist(), [], faces.tolist())
    mesh.update()
    obj = bpy.data.objects.new(mesh.name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    mesh.remesh_voxel_size = .0055
    bpy.ops.object.voxel_remesh()
    soften = obj.modifiers.new("Follow the broad folds", "SMOOTH")
    soften.factor = .9
    soften.iterations = 5
    bpy.ops.object.modifier_apply(modifier=soften.name)
    simplify = obj.modifiers.new("Portable outline budget", "DECIMATE")
    simplify.ratio = .105
    simplify.use_collapse_triangulate = True
    bpy.ops.object.modifier_apply(modifier=simplify.name)
    mesh = obj.data
    mesh.calc_loop_triangles()
    count = len(mesh.vertices)
    if not 2000 < count < 65000:
        raise ValueError(f"Unexpected remeshed hoodie count: {count}")
    vertices = np.empty((count, 3), dtype=np.float32)
    normals = np.empty_like(vertices)
    triangles = np.empty((len(mesh.loop_triangles), 3), dtype=np.int32)
    mesh.vertices.foreach_get("co", vertices.ravel())
    mesh.vertex_normals.foreach_get("vector", normals.ravel())
    mesh.loop_triangles.foreach_get("vertices", triangles.ravel())
    np.savez(target, points=vertices, normals=normals, faces=triangles)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("target", type=Path)
    args = parser.parse_args()
    build(args.source, args.target)
