"""Unit tests for the pure helpers in eval.qmsum_aux_eval (first draft by a delegated model, reviewed)."""

from eval.contracts.m1 import M1_CATEGORIES, qmsum_row_to_m1_input
from eval.qmsum_aux_eval import lead_scores, paired_bootstrap, project_output, top_k_summary


def _input(n_events=5, spans=None):
    spans = spans or [f"t{i}" for i in range(n_events)]
    row = {"id": "qmsum_test_1_s0", "query": "q", "context_spans": spans, "reference_summary": "r"}
    return qmsum_row_to_m1_input(row)


class TestTopKSummary:
    def test_picks_highest_scores(self):
        mi = _input()
        out = top_k_summary(mi, [0, 3, 1, 2, 0])
        assert out == "t1\nt2\nt3"

    def test_ties_break_by_earlier_index(self):
        mi = _input()
        out = top_k_summary(mi, [0, 1, 1, 1, 0], k=2)
        assert out == "t1\nt2"

    def test_transcript_order_output(self):
        mi = _input()
        out = top_k_summary(mi, [5, 1, 4, 2, 3])
        assert out == "t0\nt2\nt4"

    def test_collapses_whitespace(self):
        mi = _input(spans=["t0", "hello   world\n  foo", "t2"])
        out = top_k_summary(mi, [0, 2, 0], k=1)
        assert out == "hello world foo"

    def test_respects_k(self):
        mi = _input()
        out = top_k_summary(mi, [0, 1, 2, 3, 4], k=2)
        assert len(out.splitlines()) == 2


class TestProjectOutput:
    def test_category_order_and_skip_empty(self):
        out = project_output({"pending_actions": [{"text": "p1"}], "completed": [{"text": "c1"}], "in_progress": [], "blocked": [{"text": "b1"}], "decisions": []})
        assert out == "c1\nb1\np1"

    def test_item_text_only_collapsed(self):
        out = project_output({"completed": [{"text": "  a  b\nc  "}]})
        assert out == "a b c"

    def test_empty_all_categories_returns_empty(self):
        assert project_output({cat: [] for cat in M1_CATEGORIES}) == ""


class TestLeadScores:
    def test_first_highest(self):
        mi = _input(3)
        scores = lead_scores(mi)
        assert scores.index(max(scores)) == 0

    def test_monotonically_decreasing(self):
        mi = _input(4)
        scores = lead_scores(mi)
        assert scores == [0.0, -1.0, -2.0, -3.0]

    def test_length_matches_events(self):
        mi = _input(7)
        assert len(lead_scores(mi)) == 7


class TestPairedBootstrap:
    def test_identical_inputs_mean_zero(self):
        scores = [0.5, 0.3, 0.8, 0.2]
        result = paired_bootstrap(scores, scores, seed=42)
        assert result["mean_diff"] == 0.0
        assert result["ci95_low"] <= 0.0 <= result["ci95_high"]

    def test_shifted_inputs_mean_one(self):
        a = [1.0, 2.0, 3.0]
        b = [2.0, 3.0, 4.0]
        result = paired_bootstrap(a, b, seed=42)
        assert abs(result["mean_diff"] - 1.0) < 1e-9
        assert result["ci95_low"] > 0.0


def test_safe_projection_skips_malformed_items():
    from eval.qmsum_aux_eval import safe_projection

    output = {
        "completed": [{"text": "  a   b "}, "not a dict", {"no_text": 1}],
        "blocked": "not a list",
        "decisions": [{"text": "c"}],
    }
    assert safe_projection(output) == "a b\nc"
    assert safe_projection({"_raw_text": "garbage"}) == ""



def test_bertscore_empty_candidates_score_zero(monkeypatch):
    import sys
    import types

    from eval import qmsum_aux_eval

    seen = {}

    class FakeScorer:
        def __init__(self, **kwargs):
            pass

        def score(self, cands, refs):
            seen["cands"] = cands

            class T(list):
                def tolist(self):
                    return list(self)

            return None, None, T([0.9] * len(cands))

    monkeypatch.setitem(sys.modules, "bert_score", types.SimpleNamespace(BERTScorer=FakeScorer))
    mean, values = qmsum_aux_eval.bertscore_f1(["", "a b", "  "], ["x", "y", "z"])
    assert seen["cands"] == ["a b"]
    assert values == [0.0, 0.9, 0.0]
    assert abs(mean - 0.3) < 1e-9
