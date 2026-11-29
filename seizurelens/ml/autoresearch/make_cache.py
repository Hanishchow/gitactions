"""Build the autoresearch data caches from the prepared CHB-MIT files (run on the celure server).

    python make_cache.py <eeg4_dir> <out_dir>

Writes <out_dir>/autoresearch_dev.npz (given to the agent) and <out_dir>/heldout.npz (NEVER given to the agent;
used once by final_eval.py). Held-out patients: chb03 and chb10.
"""
import sys
from pathlib import Path

import numpy as np

HELD_OUT = {"chb03", "chb10", "chb14", "chb23"}  # kept by the owner; patients missing from the data are skipped
# ml/train.py must be importable by name (Python 3.14 worker processes re-import it), and it must win over
# this folder's own train.py (the agent's file), so put the ml folder first on the path.
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import train as mltrain  # noqa: E402

if __name__ == "__main__":
    eeg4, out = Path(sys.argv[1]), Path(sys.argv[2])
    out.mkdir(parents=True, exist_ok=True)
    (X, lab, seg, pat, ctr, clean, fid), files = mltrain.build_dataset(eeg4, 6)
    pat = pat.astype(str)
    base = mltrain.baseline_mask(pat, ctr, clean, fid, 5.0, lab)
    bad = mltrain.patients_without_baseline(pat, base)
    if bad:
        print(f"WARNING: dropping patients with no baseline at all: {bad}")
        ok = ~np.isin(pat, bad)
        X, lab, seg, pat, ctr, clean, fid, base = (a[ok] for a in (X, lab, seg, pat, ctr, clean, fid, base))
    arrays = {"X": X.astype(np.float32), "lab": lab.astype(np.int8), "seg": seg.astype(np.int32),
              "ctr": ctr.astype(np.float32), "fid": fid.astype(np.int32), "base": base, "pat": pat}
    held = np.isin(pat, sorted(HELD_OUT))
    np.savez_compressed(out / "autoresearch_dev.npz", **{k: v[~held] for k, v in arrays.items()})
    np.savez_compressed(out / "heldout.npz", **{k: v[held] for k, v in arrays.items()})
    print(f"dev rows {int((~held).sum())} patients {sorted(set(pat[~held]))}; held-out rows {int(held.sum())} "
          f"patients {sorted(set(pat[held]))}")
