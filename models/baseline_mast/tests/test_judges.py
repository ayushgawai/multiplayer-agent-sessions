"""AnthropicJudge never raises for endpoint failures and never exposes its key."""

import pytest

from models.baseline_mast.judges import AnthropicJudge


def test_missing_key_fails_at_construction(monkeypatch):
    monkeypatch.delenv("MAST_TEST_KEY", raising=False)
    with pytest.raises(ValueError):
        AnthropicJudge("some-model", api_key_env="MAST_TEST_KEY")


def test_unreachable_endpoint_returns_error_not_exception(monkeypatch):
    monkeypatch.setenv("MAST_TEST_KEY", "secret-value")
    judge = AnthropicJudge(
        "some-model", base_url="http://127.0.0.1:9", api_key_env="MAST_TEST_KEY", timeout_s=2
    )
    call = judge.judge("prompt")
    assert call.error and call.raw_response == ""
    assert judge.model_id == "some-model"
    assert "secret-value" not in str(judge.model_settings)
    assert judge.model_settings["base_url"] == "127.0.0.1:9"


def test_human_majority_vote_treats_nan_as_missing():
    from models.baseline_mast.run_batch import human_majority_labels

    raw = (
        "[{'failure mode': '1.1 Disobey', 'annotator_1': True, 'annotator_2': False, 'annotator_3': True},"
        " {'failure mode': '3.2 Verify', 'annotator_1': False, 'annotator_2': False, 'annotator_3': nan},"
        " {'failure mode': '3.3 Check', 'annotator_1': True, 'annotator_2': False, 'annotator_3': nan}]"
    )
    assert human_majority_labels(raw) == {"1.1": True, "3.2": False, "3.3": None}
