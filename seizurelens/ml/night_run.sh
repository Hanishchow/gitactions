#!/usr/bin/env bash
# Unattended overnight run on the celure server. Start (from anywhere):
#   setsid nohup bash ~/seizurelens/ml/night_run.sh > /dev/null 2>&1 < /dev/null &
# Stages: fetch 15 more CHB-MIT patients -> retrain on all (logreg only) -> rebuild autoresearch caches ->
# baseline checks -> unattended auto_search (4 h) -> final check on the held-out patients.
# Every stage is retried 3 times. Any real failure is written to ~/seizurelens/ALERT.txt (the PC watches that file
# and pops up a message). Progress: ~/seizurelens/night.log. Finished: ~/seizurelens/night.done exists.
# chb21 is skipped on purpose: it is the same person as chb01 (18 months later) and would leak into LOPO.
cd "$(dirname "$0")" || exit 1
ROOT=$(cd .. && pwd); PY=$ROOT/.venv/bin/python; LOG=$ROOT/night.log; ALERT=$ROOT/ALERT.txt
rm -f "$ROOT/night.done" "$ALERT"; : > "$LOG"
PATIENTS=chb04,chb06,chb07,chb09,chb12,chb13,chb14,chb15,chb16,chb17,chb18,chb19,chb22,chb23,chb24

alert() { { echo "[$(date -Is)] $1"; echo "--- last log lines:"; tail -25 "$LOG"; echo; } >> "$ALERT"; }
stage() {
  local name=$1 n; shift
  for n in 1 2 3; do
    echo "== $name, try $n, $(date +%T)" >> "$LOG"
    if "$@" >> "$LOG" 2>&1; then echo "== $name ok" >> "$LOG"; return 0; fi
    echo "!! $name failed (try $n)" >> "$LOG"; sleep 30
  done
  alert "STAGE $name FAILED 3 times"; return 1
}
finish() { echo "== finished $(date +%T)" >> "$LOG"; touch "$ROOT/night.done"; exit "$1"; }

avail=$(df --output=avail -BG ~ | tail -1 | tr -dc 0-9)
[ "${avail:-0}" -lt 2 ] && { alert "less than 2 GB free on the server disk, not starting"; finish 1; }

stage fetch $PY fetch_data.py --patients $PATIENTS --workers 4 || echo "(some files failed; continuing with what arrived)" >> "$LOG"
echo "== files: $(ls $ROOT/data/eeg4/*/*.npz | wc -l); disk: $(df -h ~ | tail -1)" >> "$LOG"
stage train $PY train.py --tasks post --models logreg --out-suffix _all --workers 6 || finish 1
cd autoresearch || finish 1
stage cache $PY make_cache.py ../../data/eeg4 ../../autoresearch_cache || finish 1
cp ../../autoresearch_cache/autoresearch_dev.npz . || { alert "could not copy the dev cache"; finish 1; }
stage baseline-dev $PY train.py
stage baseline-heldout $PY final_eval.py train.py autoresearch_dev.npz ../../autoresearch_cache/heldout.npz
stage search $PY auto_search.py 4 || finish 1
stage final-heldout $PY final_eval.py train_auto_best.py autoresearch_dev.npz ../../autoresearch_cache/heldout.npz
finish 0
