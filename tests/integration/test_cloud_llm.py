import io
import json
from urllib.request import Request

import pytest
from fastapi.testclient import TestClient

from mktsim.api.main import app
from mktsim.scenarios.example import purchase_and_sale
from mktsim.simulation import cloud


def payload() -> dict[str, object]:
    experiment = purchase_and_sale().model_copy(update={"rounds": 2})
    return {
        "experiment": experiment.model_dump(mode="json"),
        "provider": "cloud",
        "mode": "generated",
        "model": "test-model",
    }


def test_cloud_policy_uses_configured_provider_and_replays(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("MKTSIM_CLOUD_LLM_URL", "https://models.example/v1/")
    monkeypatch.setenv("MKTSIM_CLOUD_LLM_API_KEY", "test-token")

    class Provider:
        def open(self, request: Request, timeout: float) -> io.BytesIO:
            assert timeout == 5
            assert request.full_url == "https://models.example/v1/chat/completions"
            assert request.get_header("Authorization") == "Bearer test-token"
            assert request.data is not None
            body = json.loads(request.data)
            assert body["model"] == "test-model"
            assert body["response_format"] == {"type": "json_object"}
            assert "max_budget_percent" in body["messages"][0]["content"]
            reply = {"choices": [{"message": {"content": '{"max_budget_percent":0}'}}]}
            return io.BytesIO(json.dumps(reply).encode())

    monkeypatch.setattr(cloud, "build_opener", lambda *_: Provider())
    client = TestClient(app)
    response = client.post("/simulate/llm", json=payload())
    assert response.status_code == 200
    result = response.json()
    assert result["model_calls"] == 1
    assert result["fallback_rate"] == 0
    assert result["trace"]["request"]["provider"] == "cloud"
    assert "test-token" not in response.text
    assert client.post("/simulate/replay", json=result["trace"]).json() == result["simulation"]


@pytest.mark.parametrize("url", ["", "http://models.example/v1"])
def test_cloud_configuration_errors_are_reported(
    monkeypatch: pytest.MonkeyPatch, url: str
) -> None:
    monkeypatch.setenv("MKTSIM_CLOUD_LLM_URL", url)
    monkeypatch.setenv("MKTSIM_CLOUD_LLM_API_KEY", "test-token")
    response = TestClient(app).post("/simulate/llm", json=payload())
    assert response.status_code == 503
    assert "test-token" not in response.text
