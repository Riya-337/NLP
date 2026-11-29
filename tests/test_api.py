"""API contract tests (TF-IDF only: no GPU needed, runs against the trained artifacts)."""
import json

import pytest

from src.utils.paths import ARTIFACTS

pytestmark = pytest.mark.skipif(not (ARTIFACTS / "tfidf_utos" / "model.joblib").exists(), reason="TF-IDF model not trained")


@pytest.fixture(scope="module")
def client():
    from fastapi.testclient import TestClient

    from src.serve.app import app

    return TestClient(app)


def _stream(client, **body):
    r = client.post("/api/analyze", json=body)
    assert r.status_code == 200
    return [json.loads(l) for l in r.text.splitlines() if l.strip()]


def test_meta_and_samples(client):
    m = client.get("/api/meta").json()
    assert set(m["families"]) == {"liability_shifting", "exit_restriction", "unilateral_power", "dispute_capture", "rights_transfer", "obligation_expansion"}
    assert m["labels"]["Arbitration"]["family"] == "dispute_capture"
    assert "not legal advice" in m["disclaimer"].lower()
    s = client.get("/api/samples").json()
    assert len(s["consumer"]) > 500 and len(s["commercial"]) > 500


def test_analyze_stream_offsets_round_trip_and_structure(client):
    s = client.get("/api/samples").json()
    evs = _stream(client, text=s["consumer"], systems=["tfidf"], profile="auto")
    doc = next(e for e in evs if e["type"] == "doc")
    assert doc["profile"] == "consumer" and doc["detected"]["p_commercial"] < 0.5
    text = doc["text"]
    fs = next(e for e in evs if e["type"] == "findings")["findings"]
    assert len(fs) >= 6
    for f in fs:
        u = f["unit"]
        assert 0 <= u["start"] < u["end"] <= len(text)
        assert f["family"] and f["tier"] in ("strict", "balanced", "thorough") and 0 <= f["score"] <= 1
        for e in f["evidence"]:  # evidence is verbatim inside its unit, in the normalised text
            assert u["start"] <= e["start"] < e["end"] <= u["end"] and e["tier"] == 1
        for spans in f["evidence_budgets"].values():
            for a, b in spans:
                assert u["start"] <= a < b <= u["end"]
        ex = f["explanation"]
        assert ex["checks"]["all_ok"], ex
    assert evs[-1]["type"] == "done"


def test_commercial_profile_and_label_scope(client):
    s = client.get("/api/samples").json()
    evs = _stream(client, text=s["commercial"], systems=["tfidf"], profile="auto", label_scope="risk")
    assert next(e for e in evs if e["type"] == "doc")["profile"] == "commercial"
    from src.data.labels import CUAD_RISK_SUBSET

    fs = next(e for e in evs if e["type"] == "findings")["findings"]
    assert fs and {f["label"] for f in fs} <= set(CUAD_RISK_SUBSET)


def test_unavailable_system_reports_instead_of_crashing(client):
    evs = _stream(client, text="x " * 40, systems=["tfidf", "llm"], profile="consumer")
    kinds = [e["type"] for e in evs]
    assert "findings" in kinds and kinds[-1] == "done"
    llm = [e for e in evs if e.get("system") == "llm"]
    assert all(e["type"] in ("system_error", "findings", "system_start") for e in llm)


def test_probe_shows_comprehensiveness(client):
    unit = "we may suspend or terminate your account at any time , without notice ."
    s = unit.index("terminate")
    r = client.post("/api/probe", json={"system": "tfidf", "profile": "consumer", "label": "Unilateral termination", "unit_text": unit, "evidence": [[s - 15, s + 30]]})
    assert r.status_code == 200
    j = r.json()
    assert j["p_full"] > 0.5 and j["comp"] > 0.2, j  # removing the cited words must lower the score
    assert 0 <= j["p_without"] <= 1 and "terminate" not in j["text_without"]


def test_ground_endpoint_reports_tier(client):
    doc = "We may suspend or terminate your account at any time."
    assert client.post("/api/ground", json={"text": doc, "quote": "terminate your account"}).json()["tier"] == 1
    assert client.post("/api/ground", json={"text": doc, "quote": "WE MAY SUSPEND  OR TERMINATE"}).json()["tier"] == 2
    bad = client.post("/api/ground", json={"text": doc, "quote": "the provider may charge fees"}).json()
    assert bad["ok"] is False and bad["tier"] == 0
