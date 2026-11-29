"""Tests 3 and 5 (plan): split disjointness, label-mapping bijection - plus alignment sanity."""
import numpy as np
import pytest

from src.data import labels as L
from src.data.align import align_doc
from src.data.sampling import sample_negatives
from src.data.segment import segment
from src.schema import GoldSpan, Span
from src.utils.paths import RAW


def test_label_mapping_bijection():
    # every native label maps to exactly one known family; nothing silently dropped
    for lab in L.UTOS_LABELS:
        assert L.UTOS_FAMILY[lab] in L.FAMILIES
    assert set(L.UTOS_FAMILY) == set(L.UTOS_LABELS)
    assert len(L.CUAD_CATEGORIES) == 41 and len(set(L.CUAD_CATEGORIES)) == 41
    assert len(L.CUAD_EXTRACTION) == 8
    covered = set(L.CUAD_FAMILY) | set(L.CUAD_EXTRACTION)
    assert covered == set(L.CUAD_CATEGORIES), covered ^ set(L.CUAD_CATEGORIES)
    assert not (set(L.CUAD_FAMILY) & set(L.CUAD_EXTRACTION))  # dropped, not double-mapped
    assert set(L.CUAD_RISK_SUBSET) <= set(L.CUAD_FAMILY)
    assert len(L.CUAD_RISK_SUBSET) == 12
    for fam in L.FAMILIES:  # every family is reachable from at least one native label
        assert fam in set(L.UTOS_FAMILY.values()) | set(L.CUAD_FAMILY.values())


def test_alignment_rule_and_ceiling():
    raw = "Intro sentence here that is long enough. The liability of Seller shall not exceed $100. Another closing sentence follows."
    units = segment("d", raw)
    s = raw.index("The liability")
    e = raw.index("$100.") + 5
    gold = [GoldSpan(Span("d", s, e, raw[s:e]), "Cap On Liability")]
    al = align_doc(units, gold)
    pos = al.positives["Cap On Liability"]
    assert len(pos) == 1 and units[next(iter(pos))].text.startswith("The liability")
    assert al.recovered[0][1] is True and al.recovered[0][2] > 0.95


def test_multi_sentence_gold_marks_each_inside_unit():
    raw = "Preamble text goes here for padding. First clause sentence is here. Second clause sentence is there. Trailer text follows after."
    units = segment("d", raw)
    s = raw.index("First clause")
    e = raw.index("there.") + 6
    al = align_doc(units, [GoldSpan(Span("d", s, e, raw[s:e]), "X")])
    assert len(al.positives["X"]) == 2  # neither covers 50% of the gold, but both lie inside it


def test_negative_sampling_stays_in_positive_documents():
    docs = ["a"] * 6 + ["b"] * 6 + ["c"] * 6
    pos = np.array([1, 0, 0, 0, 0, 0] + [0] * 6 + [0] * 6, dtype=bool)  # only doc 'a' has a positive
    keep = sample_negatives(docs, pos, ratio=3, seed=1, category="x")
    kept_docs = {d for d, k in zip(docs, keep) if k}
    assert kept_docs == {"a"} and keep.sum() == 4 and keep[0]
    again = sample_negatives(docs, pos, ratio=3, seed=1, category="x")
    assert (keep == again).all()  # deterministic


@pytest.mark.skipif(not (RAW / "cuad" / "CUADv1.json").exists(), reason="CUAD not downloaded")
def test_cuad_split_disjoint_and_official_sizes():
    from src.data.cuad import load_cuad

    docs = load_cuad()
    by = {}
    for d in docs.values():
        by.setdefault(d.split, []).append(d.doc_id)
    assert {k: len(v) for k, v in by.items()} == {"train": 348, "dev": 60, "test": 102}
    assert not (set(by["train"]) & set(by["test"])) and not (set(by["dev"]) & set(by["test"]))
    assert not (set(by["train"]) & set(by["dev"]))


@pytest.mark.skipif(not (RAW / "unfair_tos" / "train.parquet").exists(), reason="Unfair-ToS not downloaded")
def test_unfair_tos_official_sizes():
    pytest.importorskip("pandas")
    pytest.importorskip("pyarrow")
    from src.data.unfair_tos import load_unfair_tos

    d = load_unfair_tos()
    assert (len(d["train"]), len(d["dev"]), len(d["test"])) == (5532, 2275, 1607)
