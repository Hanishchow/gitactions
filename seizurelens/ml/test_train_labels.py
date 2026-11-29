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
