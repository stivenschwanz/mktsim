import pytest
from pydantic import ValidationError

from kargueiro.metrics.formulas import evaluate
from kargueiro.scenarios.example import purchase_and_sale
from kargueiro.scenarios.models import Experiment


@pytest.mark.parametrize(
    "formula", ["__import__('os')", "COUNT(other)", "COUNT(sales) + COUNT(sales)"]
)
def test_rejects_unsupported_formula(formula: str) -> None:
    data = purchase_and_sale().model_dump()
    data["scenario"]["metrics"][0]["formula"] = formula
    with pytest.raises(ValidationError, match="optional division"):
        Experiment.model_validate(data)


def test_rejects_inverted_range() -> None:
    data = purchase_and_sale().model_dump()
    data["scenario"]["buyers"]["willingness_to_pay"]["maximum"] = 10
    with pytest.raises(ValidationError, match="minimum"):
        Experiment.model_validate(data)


def test_zero_denominator() -> None:
    assert (
        evaluate(
            "COUNT(sales) / COUNT(attempts)",
            {
                "COUNT(sales)": 0.0,
                "COUNT(attempts)": 0.0,
            },
        )
        == 0.0
    )
