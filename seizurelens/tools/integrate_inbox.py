"""Auto-integrator: places work that arrives from claude-2 into the repo and commits it locally. Never pushes.

How it works
  Every 30 s it asks Tailscale for waiting Taildrop files, then looks in the inbox folders (Downloads and a
  Taildrop folder) for files named PLACEMENT*.txt. A PLACEMENT file lists one file per line:
      <file name as sent> -> <path relative to seizurelens/>
  When every listed file is present, the batch is checked and, if clean, copied into place and committed
  with `[auto] integrate ...`. The code is NEVER executed by this script.

Safety rules
  - destinations must stay inside seizurelens/ and never touch .git
  - a batch containing risky code patterns is quarantined whole (received/quarantine/<batch>/REASON.txt)
  - binaries (.glb .png .gif .mp4 .zip ...) and files over 2 MB are kept in received/<batch>/, never committed
  - nothing is pushed

Usage:  python integrate_inbox.py --loop            (run forever)
        python integrate_inbox.py --once            (one pass)
        --root <dir> and --inbox <dir> (repeatable) override the project and inbox folders (used by the tests)
"""
import argparse
import json
import re
import shutil
import subprocess
import sys
import time
from pathlib import Path

NEVER_COMMIT = {".glb", ".gltf", ".png", ".jpg", ".jpeg", ".gif", ".mp4", ".webm", ".zip", ".bin", ".exe", ".dll",
                ".onnx", ".task", ".pt", ".edf", ".npz", ".pdf", ".pptx"}
SCAN_EXT = {".js", ".mjs", ".ts", ".py", ".sh", ".ps1", ".bat", ".cmd", ".html", ".htm"}
MAX_BYTES = 2_000_000
RISKY = re.compile(
    r"child_process|execSync|\bspawn\s*\(|\beval\s*\(|new\s+Function\s*\(|process\.env|rm\s+-rf|Remove-Item|"
    r"Invoke-WebRequest|\bcurl\s|\bwget\s|XMLHttpRequest|WebSocket|sendBeacon|document\.cookie|os\.system|"
    r"subprocess|fetch\(\s*[`'\"]https?://|from\s+['\"]https?://|import\(\s*['\"]https?://")
WAIT_LOOPS = 40  # about 20 minutes of waiting for the rest of a batch


def log(root, msg):
    line = time.strftime("%Y-%m-%d %H:%M:%S ") + msg
    print(line, flush=True)
    d = root / "received"
    d.mkdir(exist_ok=True)
    with open(d / "integrator.log", "a", encoding="utf-8") as f:
        f.write(line + "\n")


def parse_placement(path):
    pairs = []
    for line in path.read_text(encoding="utf-8", errors="replace").splitlines():
        if " -> " in line:
            src, dest = (s.strip() for s in line.split(" -> ", 1))
            if src and dest:
                pairs.append((src, dest))
    return pairs


def find_file(name, inboxes):
    for box in inboxes:
        p = box / name
        if p.is_file():
            return p
    return None


def safe_dest(root, dest):
    p = Path(dest)
    if p.is_absolute() or ".." in p.parts or (p.parts and p.parts[0].lower().startswith(".git")):
        return None
    full = (root / p).resolve()
    return full if str(full).startswith(str(root.resolve())) else None


def scan(path):
    if path.suffix.lower() in SCAN_EXT:
        text = path.read_text(encoding="utf-8", errors="replace")
        m = RISKY.search(text)
        if m:
            return f"{path.name}: risky pattern '{m.group(0).strip()}'"
    if path.name == "package.json":
        try:
            scripts = json.loads(path.read_text(encoding="utf-8")).get("scripts", {})
        except ValueError:
            return "package.json is not valid JSON"
        bad = [k for k in scripts if k in ("preinstall", "install", "postinstall", "prepare")]
        if bad:
            return f"package.json has install-time scripts {bad}"
    return None


def process(root, placement, inboxes):
    """Returns 'waiting', 'quarantined' or 'done'."""
    batch = placement.stem.replace("PLACEMENT-", "").replace("PLACEMENT", "batch") or "batch"
    pairs = parse_placement(placement)
    if not pairs:
        log(root, f"{placement.name}: no 'a -> b' lines, ignored")
        return "done"
    found = [(find_file(src, inboxes), src, dest) for src, dest in pairs]
    missing = [src for p, src, _ in found if p is None]
    if missing:
        log(root, f"{placement.name}: waiting for {missing}")
        return "waiting"
    keep_dir = root / "received" / batch
    quarantine = root / "received" / "quarantine" / batch
    reasons, plan = [], []
    for p, src, dest in found:
        target = safe_dest(root, dest)
        if target is None:
            reasons.append(f"{src}: destination '{dest}' is not allowed")
            continue
        r = scan(p)
        if r:
            reasons.append(r)
        plan.append((p, target, dest))
    if reasons:
        quarantine.mkdir(parents=True, exist_ok=True)
        for p, _, _ in plan:
            shutil.copy2(p, quarantine / p.name)
        (quarantine / "REASON.txt").write_text("\n".join(reasons), encoding="utf-8")
        log(root, f"{placement.name}: QUARANTINED, nothing committed: {reasons}")
        return "quarantined"
    committed = []
    for p, target, dest in plan:
        if p.suffix.lower() in NEVER_COMMIT or p.stat().st_size > MAX_BYTES:
            keep_dir.mkdir(parents=True, exist_ok=True)
            shutil.copy2(p, keep_dir / p.name)
            log(root, f"{p.name}: binary or large, kept in received/{batch}/ and not committed")
            continue
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(p, target)
        committed.append(str(target.relative_to(root.parent)).replace("\\", "/"))
    if committed:
        git = ["git", "-C", str(root.parent)]
        subprocess.run(git + ["add", "--"] + committed, check=True, capture_output=True)
        msg = f"[auto] integrate {batch} from claude-2 ({len(committed)} files)\n\nPlaced by tools/integrate_inbox.py; " \
              "code was scanned but not executed or reviewed.\n\nCo-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>"
        r = subprocess.run(git + ["commit", "-q", "-m", msg, "--"] + committed, capture_output=True, text=True)
        log(root, f"{placement.name}: committed {len(committed)} files" if r.returncode == 0
            else f"{placement.name}: nothing new to commit ({r.stdout.strip()[:80]})")
    return "done"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--loop", action="store_true")
    ap.add_argument("--once", action="store_true")
    ap.add_argument("--root", default=str(Path(__file__).resolve().parent.parent))
    ap.add_argument("--inbox", action="append")
    args = ap.parse_args()
    root = Path(args.root).resolve()
    inboxes = [Path(p) for p in args.inbox] if args.inbox else [Path.home() / "Downloads"]
    taildrop = root / "received" / "taildrop"
    if not args.inbox:
        taildrop.mkdir(parents=True, exist_ok=True)
        inboxes.append(taildrop)
    state_file = root / "received" / ".state.json"
    state_file.parent.mkdir(exist_ok=True)
    state = json.loads(state_file.read_text()) if state_file.exists() else {}
    if args.loop and sys.platform == "win32":
        # Stop Windows from idle-sleeping while this loop runs (a closed lid still sleeps).
        # It lasts only as long as this process and does not change any setting.
        import ctypes
        ctypes.windll.kernel32.SetThreadExecutionState(0x80000001)  # ES_CONTINUOUS | ES_SYSTEM_REQUIRED
        log(root, "keeping the PC awake while the integrator runs")
    log(root, f"integrator started; inboxes {[str(i) for i in inboxes]}")
    while True:
        if not args.inbox:
            subprocess.run(["tailscale", "file", "get", "--conflict=rename", str(taildrop)], capture_output=True)
        for box in inboxes:
            for pl in sorted(box.glob("PLACEMENT*.txt")):
                key = f"{pl.name}|{pl.stat().st_mtime_ns}|{pl.stat().st_size}"
                if state.get(key, {}).get("status") in ("done", "quarantined"):
                    continue
                tries = state.get(key, {}).get("tries", 0) + 1
                status = process(root, pl, inboxes)
                if status == "waiting" and tries > WAIT_LOOPS:
                    status = "done"
                    log(root, f"{pl.name}: gave up waiting")
                state[key] = {"status": status, "tries": tries}
                state_file.write_text(json.dumps(state, indent=1))
        if args.once or not args.loop:
            return
        time.sleep(30)


if __name__ == "__main__":
    sys.exit(main())
