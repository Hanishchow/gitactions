"""Cut a small replay recording out of two prepared CHB-MIT files for the app demo.

Usage (on the server, after fetch_data.py):
    python make_demo_eeg.py <eeg4_dir> <out.json>

Output JSON: a 300 s calm baseline (patient chb01, seizure-free file chb01_01) and a 400 s event recording
(chb01_03: 96 s before the seizure, the 40 s seizure, then 264 s after). 4 channels (FP1-F7, F7-T7, FP2-F8, F8-T8),
256 Hz, raw microvolts stored as int16 x 10 (0.1 uV steps), little-endian, base64, one string per channel.
Data: CHB-MIT Scalp EEG Database, PhysioNet, ODC-By 1.0 (cite Shoeb 2009; Goldberger 2000).
"""
import base64
import json
import sys
from pathlib import Path

import numpy as np

CHANNELS = ["FP1-F7", "F7-T7", "FP2-F8", "F8-T8"]


def cut(path, start_s, seconds):
    d = np.load(path)
    fs = int(d["fs"])
    x = d["x"][:, start_s * fs:(start_s + seconds) * fs].astype(np.float64)
    q = np.clip(np.round(x * 10), -32768, 32767).astype("<i2")
    return fs, [base64.b64encode(row.tobytes()).decode("ascii") for row in q], int(np.abs(x).max())


def main():
    root, out = Path(sys.argv[1]), Path(sys.argv[2])
    fs, base, m1 = cut(root / "chb01" / "chb01_01.npz", 0, 300)
    fs2, event, m2 = cut(root / "chb01" / "chb01_03.npz", 2900, 400)
    assert fs == fs2 == 256
    doc = {
        "about": "Replayed example recording, not live data. CHB-MIT, PhysioNet, ODC-By 1.0.",
        "fs": fs, "channels": CHANNELS, "encoding": "int16 little-endian, base64, one string per channel",
        "scale_uv_per_unit": 0.1,
        "baseline": {"source": "chb01_01 (seizure-free)", "start_s": 0, "seconds": 300, "data": base},
        "event": {"source": "chb01_03", "start_s": 2900, "seconds": 400, "seizure_start_s": 96, "seizure_end_s": 136,
                  "data": event},
    }
    out.write_text(json.dumps(doc, separators=(",", ":")))
    print(f"wrote {out} ({out.stat().st_size / 1e6:.2f} MB), max |uV| baseline {m1}, event {m2}")


if __name__ == "__main__":
    main()
