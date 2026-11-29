"""Minimal EDF reader (numpy only): read chosen channels in physical units.

EDF layout: 256-byte header, then ns*256 bytes of per-signal header stored field by field
(all labels, then all transducers, ...), then int16 data records.
"""
import numpy as np


def read_edf_channels(path, wanted):
    """Return (x, fs): x float32 array (len(wanted), n_samples) in the file's physical unit
    (microvolts for CHB-MIT) and the sampling rate. Raises KeyError if a channel is missing."""
    with open(path, "rb") as f:
        head = f.read(256)
        header_bytes = int(head[184:192])
        n_rec = int(head[236:244])
        rec_dur = float(head[244:252])
        ns = int(head[252:256])
        sig = f.read(ns * 256)

        def field(offset, width, conv=str):
            return [conv(sig[offset + i * width: offset + (i + 1) * width].decode("ascii", "replace").strip())
                    for i in range(ns)]

        labels = field(0, 16)
        pmin = field(ns * 104, 8, float)
        pmax = field(ns * 112, 8, float)
        dmin = field(ns * 120, 8, float)
        dmax = field(ns * 128, 8, float)
        nsamp = field(ns * 216, 8, int)

        f.seek(header_bytes)
        data = np.fromfile(f, dtype="<i2")

    per_rec = sum(nsamp)
    if n_rec <= 0:  # unknown record count: infer from the file size
        n_rec = len(data) // per_rec
    data = data[: n_rec * per_rec].reshape(n_rec, per_rec)
    starts = np.concatenate([[0], np.cumsum(nsamp)])

    rows, fs_set = [], set()
    for name in wanted:
        if name not in labels:
            raise KeyError(f"channel {name} not in {path}")
        i = labels.index(name)  # first match if a label is duplicated
        raw = data[:, starts[i]: starts[i] + nsamp[i]].reshape(-1).astype(np.float32)
        gain = (pmax[i] - pmin[i]) / (dmax[i] - dmin[i])
        rows.append((raw - dmin[i]) * gain + pmin[i])
        fs_set.add(nsamp[i] / rec_dur)
    if len(fs_set) != 1:
        raise ValueError(f"channels have different sampling rates: {fs_set}")
    return np.stack(rows).astype(np.float32), fs_set.pop()
