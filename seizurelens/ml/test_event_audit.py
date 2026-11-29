"""Tests for event boundaries, gaps and three-way classification."""
import numpy as np

import event_audit as audit


def test_three_way_boundaries():
    assert audit.category(np.array([1, 1, 0, 0]), .5) == 'present'
    assert audit.category(np.array([1, 0, 0, 0]), .5) == 'borderline'
    assert audit.category(np.array([0, 0, 0, 0]), .5) == 'absent'


def test_spans_do_not_cross_file_or_time_gaps():
    count = audit.SPAN * 2
    centers = np.arange(count) * 2.0
    files = np.repeat([1, 2], audit.SPAN)
    assert audit.contiguous(np.arange(audit.SPAN), centers, files)
    assert not audit.contiguous(np.arange(1, audit.SPAN + 1), centers, files)
    centers[10:] += 2
    assert not audit.contiguous(np.arange(audit.SPAN), centers, files)


def test_baseline_excluded_from_interictal_controls():
    n = audit.SPAN * 2
    data = {'pat': np.array(['p'] * n), 'lab': np.zeros(n), 'seg': np.full(n, -1),
            'fid': np.ones(n), 'ctr': np.arange(n) * 2.0,
            'base': np.array([True] * audit.SPAN + [False] * audit.SPAN)}
    positive, control = audit.collect_spans('p', data, 0)
    assert not positive
    assert len(control) == 1
    assert not data['base'][control[0]].any()


def test_delay_selects_later_contiguous_postictal_windows():
    n = audit.SPAN + 20
    data = {'pat': np.array(['p'] * n), 'lab': np.full(n, 2), 'seg': np.full(n, 4),
            'fid': np.ones(n), 'ctr': np.arange(n) * 2.0, 'base': np.zeros(n, dtype=bool)}
    early, _ = audit.collect_spans('p', data, 0)
    later, _ = audit.collect_spans('p', data, 30)
    assert early[0][0] == 0
    assert later[0][0] == 15
    missing, _ = audit.collect_spans('p', data, 60)
    assert not missing
