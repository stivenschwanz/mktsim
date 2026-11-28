from fastapi.testclient import TestClient

from kargueiro.api.main import app

client = TestClient(app)


def test_example_runs_through_api() -> None:
    example = client.get("/example")
    assert example.status_code == 200
    body = example.json() | {"rounds": 3}
    response = client.post("/simulate", json=body)
    assert response.status_code == 200
    result = response.json()
    assert result["experiment"] == body
    assert [len(item["samples"]) for item in result["distributions"]] == [3, 3, 3]


def test_bad_experiment_returns_validation_error() -> None:
    response = client.post("/simulate", json={"rounds": 0})
    assert response.status_code == 422
