"""Turn a two-hemisphere cortex OBJ into web-ready GLB files (decimated, centred, oriented, glassy material).

Usage:
    python make_brain_glb.py <cortex.obj> <out_dir> [--preview preview.png]

Writes <out_dir>/brain.glb (about 48k triangles) and <out_dir>/brain_light.glb (about 20k, for phones).
Result: Y up, front = +Z, centred at the origin, length (front to back) = 2 units. Two objects,
"cortex_left" and "cortex_right", each with a semi-transparent PBR material called "brain_glass".
The source mesh is treated as untrusted data: it is only parsed, never executed.
"""
import argparse
from pathlib import Path

import numpy as np
import trimesh
from trimesh.visual.material import PBRMaterial

LODS = {"brain.glb": 24000, "brain_light.glb": 10000}  # faces per hemisphere
LENGTH = 2.0


def load_hemispheres(path):
    scene = trimesh.load(path, force="scene", skip_materials=True, process=True)
    meshes = [g for g in scene.geometry.values() if isinstance(g, trimesh.Trimesh)]
    if len(meshes) != 2:
        raise SystemExit(f"expected 2 hemispheres, found {len(meshes)}")
    return meshes


def orient(meshes):
    """Centre, make Y up / Z front-back, and put the front at +Z (front = the lower, blunter end)."""
    allv = np.vstack([m.vertices for m in meshes])
    lo, hi = allv.min(0), allv.max(0)
    size = hi - lo
    print("bbox size (x, y, z):", size.round(2))
    centre = (lo + hi) / 2
    # the two hemispheres sit either side of x = 0, so x is left-right; the longest axis is front-back
    assert size[2] >= size[0] and size[2] >= size[1], "expected z to be the long (front-back) axis"
    span = size[2]
    # Heuristic, confirmed by eye on the preview: the lowest 5% of the cortex (temporal and orbital
    # undersides) lies in the front half, because the occipital end sits above the cerebellum.
    low = allv[:, 1] < np.quantile(allv[:, 1], 0.05)
    low_z = (allv[low, 2].mean() - centre[2]) / span
    front_is_plus_z = low_z > 0
    print(f"lowest 5% of the cortex sits at z = {low_z:+.2f} of the length from the centre -> front at "
          f"{'+z' if front_is_plus_z else '-z'} in the source file")
    scale = LENGTH / span
    for m in meshes:
        m.apply_translation(-centre)
        if not front_is_plus_z:
            m.apply_transform(trimesh.transformations.rotation_matrix(np.pi, [0, 1, 0]))
        m.apply_scale(scale)
    return meshes


def decimate(m, faces):
    out = m.simplify_quadric_decimation(face_count=faces)
    out.merge_vertices()
    out.remove_unreferenced_vertices()
    _ = out.vertex_normals  # smooth normals, exported with the file
    return out


def build(meshes, faces, path):
    mat = PBRMaterial(name="brain_glass", baseColorFactor=[0.82, 0.88, 1.0, 0.35], metallicFactor=0.0,
                      roughnessFactor=0.35, alphaMode="BLEND", doubleSided=True)
    scene = trimesh.Scene()
    for m in sorted(meshes, key=lambda m: -m.vertices[:, 0].mean()):  # +x first: left hemisphere when facing +z
        side = "cortex_left" if m.vertices[:, 0].mean() > 0 else "cortex_right"
        d = decimate(m, faces)
        d.visual = trimesh.visual.TextureVisuals(material=mat)
        scene.add_geometry(d, node_name=side, geom_name=side)
    data = trimesh.exchange.gltf.export_glb(scene, include_normals=True)
    Path(path).write_bytes(data)
    back = trimesh.load(path, force="scene")
    tris = sum(len(g.faces) for g in back.geometry.values())
    print(f"{Path(path).name}: {len(data) / 1e6:.2f} MB, {tris} triangles, objects {list(back.geometry)}")
    return scene


def preview(scene, path):
    import matplotlib

    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    from matplotlib.collections import PolyCollection

    tris = np.vstack([g.vertices[g.faces] for g in scene.geometry.values()])  # (n, 3 corners, xyz)
    normals = np.vstack([g.face_normals for g in scene.geometry.values()])
    # (screen x, screen y, depth axis with +depth nearer the camera): file axes are x = left, y = up, z = front
    views = [("from the subject's left (front = left)", (2, 1, 0), (-1, 1, 1)),
             ("from above (front = up)", (0, 2, 1), (-1, 1, 1)),
             ("from the front", (0, 1, 2), (1, 1, 1))]
    fig, axes = plt.subplots(1, 3, figsize=(15, 5), facecolor="black")
    for ax, (title, (ix, iy, idepth), sg) in zip(axes, views):
        xy = np.stack([tris[:, :, ix] * sg[0], tris[:, :, iy] * sg[1]], axis=-1)
        depth = tris[:, :, idepth].mean(1) * sg[2]
        order = np.argsort(depth)  # painter's algorithm: far first
        light = np.zeros(3)
        light[idepth], light[ix], light[iy] = sg[2], -0.4 * sg[0], 0.5 * sg[1]
        shade = np.clip(normals @ (light / np.linalg.norm(light)), 0, 1) * 0.8 + 0.15
        ax.add_collection(PolyCollection(xy[order], facecolors=np.c_[shade, shade, shade * 1.05][order], linewidths=0))
        ax.set_xlim(-1.1, 1.1); ax.set_ylim(-1.1, 1.1); ax.set_aspect("equal"); ax.axis("off")
        ax.set_title(title, color="white")
    fig.savefig(path, dpi=70, facecolor="black")
    print("preview ->", path)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("obj")
    ap.add_argument("out_dir")
    ap.add_argument("--preview")
    args = ap.parse_args()
    out = Path(args.out_dir)
    out.mkdir(parents=True, exist_ok=True)
    meshes = orient(load_hemispheres(args.obj))
    scenes = {name: build([m.copy() for m in meshes], faces, out / name) for name, faces in LODS.items()}
    if args.preview:
        preview(scenes["brain_light.glb"], args.preview)


if __name__ == "__main__":
    main()
