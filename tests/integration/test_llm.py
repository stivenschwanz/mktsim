from dataclasses import replace
from typing import Any

import pytest
from fastapi.testclient import TestClient

from mktsim.api import main
from mktsim.scenarios.example import purchase_and_sale
from mktsim.simulation.llm import LlmExperiment, compare, replay
from mktsim.simulation.ollama import ModelUnavailable, ollama_completion


def experiment(mode: str) -> LlmExperiment:
    return LlmExperiment.model_validate(
        {
            "experiment": purchase_and_sale().model_copy(update={"rounds": 2}),
            "mode": mode,
            "model": "example-model",
            "max_calls": 2,
        }
    )


def test_generated_policy_compares_and_replays_using_one_call() -> None:
    def complete(model: str, prompt: str, schema: dict[str, Any]) -> str:
        assert model == "example-model"
        assert "Buyer profile:" in prompt
        assert "max_budget_percent" in schema["properties"]
        return '{"max_budget_percent": 0, "exit_after_step": 1}'

    result = compare(experiment("generated"), complete)
    assert result.model_calls == 1
    assert result.fallback_rate == 0
    assert result.simulation.distributions[0].mean == 0
    assert result.baseline.distributions[0].mean > 0
    assert replay(result.trace) == result.simulation


def test_live_calls_are_limited_and_fallbacks_are_replayable() -> None:
    count = 0

    def complete(model: str, prompt: str, schema: dict[str, Any]) -> str:
        nonlocal count
        count += 1
        assert "budget_cents" in prompt
        if count == 1:
            raise ModelUnavailable("offline")
        return '{"action": "exit"}'

    result = compare(experiment("live"), complete)
    assert count == result.model_calls == 2
    assert result.failed_model_calls == 1
    assert 0 < result.fallback_rate < 1
    assert result.trace.decisions[1].action == "exit"
    assert replay(result.trace) == result.simulation


def test_invalid_generated_response_uses_baseline() -> None:
    result = compare(experiment("generated"), lambda *_: '{"max_budget_percent": 150}')
    assert result.fallback_rate == 1
    assert result.failed_model_calls == 1
    assert result.simulation == result.baseline


def test_replay_rejects_mismatched_observations() -> None:
    result = compare(experiment("live"), lambda *_: '{"action": "wait"}')
    entry = result.trace.decisions[0]
    entry.observation = replace(entry.observation, seller_id=-1)
    with pytest.raises(ValueError, match="does not match"):
        replay(result.trace)


def test_llm_api_and_replay(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(
        main, "ollama_completion", lambda _: lambda *_: '{"action": "exit"}'
    )
    client = TestClient(main.app)
    response = client.post(
        "/simulate/llm", json=experiment("live").model_dump(mode="json")
    )
    assert response.status_code == 200
    result = response.json()
    replayed = client.post("/simulate/replay", json=result["trace"])
    assert replayed.status_code == 200
    assert replayed.json() == result["simulation"]
    result["trace"]["decisions"].pop()
    assert client.post("/simulate/replay", json=result["trace"]).status_code == 422


def test_ollama_adapter_requests_structured_json(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    import io
    import json
    from urllib.request import Request

    def fake_open(request: Request, timeout: float) -> io.BytesIO:
        assert request.full_url == "http://localhost:11434/api/chat"
        assert timeout == 5
        assert request.data is not None
        body = json.loads(request.data)
        assert body["model"] == "example-model"
        assert body["format"] == {"type": "object"}
        assert body["stream"] is False
        return io.BytesIO(b'{"message": {"content": "{\\"action\\": \\"wait\\"}"}}')

    monkeypatch.setattr("mktsim.simulation.ollama.urlopen", fake_open)
    complete = ollama_completion("http://localhost:11434/")
    assert (
        complete("example-model", "Choose an action", {"type": "object"})
        == '{"action": "wait"}'
    )
