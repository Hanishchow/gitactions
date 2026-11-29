# assets: brain model

The `.glb` and `.png` files here are generated and **git-ignored** (see `.gitignore`). Rebuild them with:

```
python tools/make_brain_glb.py <cortex.obj> assets --preview assets/brain_preview.png
```

## Files
| File | What | Size |
|---|---|---|
| `brain.glb` | main model, 48,000 triangles | 1.15 MB |
| `brain_light.glb` | phone version, 20,000 triangles | 0.48 MB |
| `brain_preview.png` | three views to check orientation | - |

## Contents and conventions
- Two objects, `cortex_left` and `cortex_right`: the outer cortex only. No cerebellum, no brainstem.
- Y up, **front = +Z**, centred at the origin, 2 units long front to back (about 1.6 wide, 1.5 tall).
- One semi-transparent PBR material, `brain_glass` (alpha 0.35, blend, double-sided). Replace it with a glass or fresnel material in Spline or Three.js.
- Smooth vertex normals are included. There are no textures and no UVs.
- Left versus right assumes the front is +Z; the front was found by a heuristic and confirmed by eye on the preview.

## Source and licence: read before publishing
- Source: `github.com/alperbayram/3DBrainmodel`, file `obj/freesurff.Obj`, which its header says was made by Josh Moller-Mara from the Colin 27 average brain provided with AFNI. 98,312 vertices before decimation.
- **That repository has no licence.** Treat the mesh as all rights reserved: fine for a private prototype, not cleared for a public site. Before publishing, ask the author for permission or rebuild the mesh from a source with a clear licence and re-run the script above.
- This is why the `.glb` files are not committed to the public repo.
