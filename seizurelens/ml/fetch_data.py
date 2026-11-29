"""Download a CHB-MIT subset from PhysioNet and keep only the 4 headband-style channels.

Each EDF (about 42 MB) is downloaded, the 4 channels are saved as a compressed .npz, and the EDF is
deleted, so the whole subset takes well under 1 GB instead of about 3 GB.

Usage (on the celure server):
    python fetch_data.py [--out ../data/eeg4] [--patients chb01,chb02] [--clean 2] [--keep-edf]

Each <out>/<patient>/<file>.npz holds: x (4, n) float32 in microvolts, fs, seizures (k, 2) in seconds.
<out>/manifest.json lists every file with its seizure intervals.
Resume-safe: files that already have an .npz are skipped.
Dataset: https://physionet.org/content/chbmit/1.0.0/ (open data, ODC-By licence).
"""
import argparse
import json
import re
import sys
import tempfile
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np

from edf import read_edf_channels

BASE = "https://physionet.org/files/chbmit/1.0.0"
DEFAULT_PATIENTS = "chb01,chb02,chb03,chb05,chb08,chb10,chb11,chb20"
CHANNELS = ["FP1-F7", "F7-T7", "FP2-F8", "F8-T8"]


def get_text(url, timeout=60):
    with urllib.request.urlopen(url, timeout=timeout) as r:
        return r.read().decode("utf-8", "replace")


def parse_summary(text):
    """Return {filename: [(start_s, end_s), ...]} from a chbNN-summary.txt."""
    files = {}
    for block in re.split(r"(?=File Name:)", text):
        m = re.match(r"File Name:\s*(\S+\.edf)", block)
        if not m:
            continue
        starts = [int(x) for x in re.findall(r"Seizure\s*\d*\s*Start Time:\s*(\d+)\s*seconds", block)]
        ends = [int(x) for x in re.findall(r"Seizure\s*\d*\s*End Time:\s*(\d+)\s*seconds", block)]
        files[m.group(1)] = list(zip(starts, ends))
    return files


def process(job):
    url, dest, seizures, keep_edf = job
    if dest.exists():
        return dest.name, "skip"
    dest.parent.mkdir(parents=True, exist_ok=True)
    tmp = None
    try:
        with tempfile.NamedTemporaryFile(suffix=".edf", delete=False, dir=dest.parent) as tmp:
            with urllib.request.urlopen(url, timeout=120) as r:
                while chunk := r.read(1 << 20):
                    tmp.write(chunk)
        x, fs = read_edf_channels(tmp.name, CHANNELS)
        np.savez_compressed(dest, x=x, fs=np.float32(fs), seizures=np.array(seizures, dtype=np.int32).reshape(-1, 2))
        if keep_edf:
            Path(tmp.name).replace(dest.with_suffix(".edf"))
        return dest.name, f"ok {x.shape} fs={fs:g}"
    except Exception as e:  # report and carry on; rerun resumes
        return dest.name, f"FAILED: {e}"
    finally:
        if tmp is not None and Path(tmp.name).exists():
            Path(tmp.name).unlink()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default=str(Path(__file__).resolve().parent.parent / "data" / "eeg4"))
    ap.add_argument("--patients", default=DEFAULT_PATIENTS)
    ap.add_argument("--clean", type=int, default=2, help="seizure-free files per patient")
    ap.add_argument("--max-seizure-files", type=int, default=6)
    ap.add_argument("--workers", type=int, default=3)
    ap.add_argument("--keep-edf", action="store_true")
    args = ap.parse_args()

    out = Path(args.out)
    manifest, jobs = {}, []
    for p in args.patients.split(","):
        files = parse_summary(get_text(f"{BASE}/{p}/{p}-summary.txt"))
        seizure = [f for f, s in files.items() if s][: args.max_seizure_files]
        clean = [f for f, s in files.items() if not s][: args.clean]
        for f in seizure + clean:
            key = f"{p}/{f.replace('.edf', '.npz')}"
            manifest[key] = {"patient": p, "seizures": [list(x) for x in files[f]]}
            jobs.append((f"{BASE}/{p}/{f}", out / p / f.replace(".edf", ".npz"), files[f], args.keep_edf))
        print(f"{p}: {len(seizure)} seizure files, {len(clean)} clean files", flush=True)

    out.mkdir(parents=True, exist_ok=True)
    (out / "manifest.json").write_text(json.dumps(manifest, indent=1))
    print(f"{len(jobs)} files to fetch", flush=True)

    bad = 0
    with ThreadPoolExecutor(args.workers) as ex:
        for i, (name, status) in enumerate(ex.map(process, jobs), 1):
            print(f"[{i}/{len(jobs)}] {name}: {status}", flush=True)
            bad += status.startswith("FAILED")
    print("done" if not bad else f"{bad} failures: rerun to resume", flush=True)
    sys.exit(1 if bad else 0)


if __name__ == "__main__":
    main()
