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
