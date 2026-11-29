import numpy as np

from train import label_windows, segment_ids


def test_label_zones():
    c = np.arange(0, 6000, 2.0) + 2.0
    lab = label_windows(c, [(3000, 3040)])
    at = lambda t: lab[int((t - 2) / 2)]
    assert at(100) == 0            # far before: interictal
    assert at(2800) == -1          # within 5 min before: excluded
    assert at(3020) == 1           # inside the seizure: ictal
    assert at(3100) == 2           # 1 min after: postictal
    assert at(3500) == -1          # 8 min after: transition, excluded
    assert at(5000) == 0           # more than 30 min after: interictal


def test_segment_ids_only_postictal():
    c = np.arange(0, 6000, 2.0) + 2.0
    seg = segment_ids(c, [(3000, 3040), (4000, 4010)])
    assert seg[int((3100 - 2) / 2)] == 0
    assert seg[int((4100 - 2) / 2)] == 1
    assert seg[int((100 - 2) / 2)] == -1


def test_post_seconds_reaches_the_workers(tmp_path):
    """Regression: with Python 3.14 'forkserver' workers, a module-level setting never arrived."""
    from multiprocessing import Pool

    import train

    rng = np.random.default_rng(0)
    p = tmp_path / "chb99"
    p.mkdir()
    np.savez(p / "a.npz", x=rng.normal(0, 10, (4, 256 * 2400)).astype(np.float32), fs=np.float32(256),
             seizures=np.array([[600, 640]], dtype=np.int32))
    counts = {}
    with Pool(2) as pool:
        for post_s in (120, 300):
            _, lab, *_ = pool.map(train.file_features, [(0, p / "a.npz", post_s)])[0]
            counts[post_s] = int((lab == 2).sum())
    assert counts[300] > counts[120] > 0
