import subprocess
import sys
from pathlib import Path

SCRIPT = Path(__file__).resolve().parent / "integrate_inbox.py"


def run(root, inbox):
    return subprocess.run([sys.executable, str(SCRIPT), "--once", "--root", str(root), "--inbox", str(inbox)],
                          capture_output=True, text=True)


def make_repo(tmp_path):
    repo = tmp_path / "repo"
    (repo / "seizurelens").mkdir(parents=True)
    for cmd in (["init", "-q"], ["config", "user.email", "t@t"], ["config", "user.name", "t"]):
        subprocess.run(["git", "-C", str(repo)] + cmd, check=True)
    (repo / "seizurelens" / "keep.txt").write_text("x")
    subprocess.run(["git", "-C", str(repo), "add", "."], check=True)
    subprocess.run(["git", "-C", str(repo), "commit", "-q", "-m", "init"], check=True)
    inbox = tmp_path / "inbox"
    inbox.mkdir()
    return repo, inbox


def commits(repo):
    return subprocess.run(["git", "-C", str(repo), "log", "--oneline"], capture_output=True, text=True).stdout.count("\n")


def test_clean_batch_is_placed_and_committed_binaries_kept_out(tmp_path):
    repo, inbox = make_repo(tmp_path)
    (inbox / "b1_a.ts").write_text("export const a = 1;\n")
    (inbox / "b1_model.glb").write_bytes(b"glTF")
    (inbox / "PLACEMENT-b1.txt").write_text("note\nb1_a.ts -> app/src/a.ts\nb1_model.glb -> assets/model.glb\n")
    run(repo / "seizurelens", inbox)
    assert (repo / "seizurelens" / "app" / "src" / "a.ts").read_text() == "export const a = 1;\n"
    assert not (repo / "seizurelens" / "assets" / "model.glb").exists()          # binary is never placed in git
    assert (repo / "seizurelens" / "received" / "b1" / "b1_model.glb").exists()  # but it is kept
    assert commits(repo) == 2


def test_risky_or_escaping_batches_are_quarantined(tmp_path):
    repo, inbox = make_repo(tmp_path)
    (inbox / "x.js").write_text("require('child_process').execSync('whoami')\n")
    (inbox / "PLACEMENT-bad.txt").write_text("x.js -> app/x.js\n")
    (inbox / "y.txt").write_text("hello")
    (inbox / "PLACEMENT-escape.txt").write_text("y.txt -> ../outside.txt\n")
    run(repo / "seizurelens", inbox)
    assert not (repo / "seizurelens" / "app" / "x.js").exists()
    assert not (repo.parent / "outside.txt").exists()
    assert commits(repo) == 1  # nothing committed
    assert (repo / "seizurelens" / "received" / "quarantine" / "bad" / "REASON.txt").exists()
    assert (repo / "seizurelens" / "received" / "quarantine" / "escape" / "REASON.txt").exists()
