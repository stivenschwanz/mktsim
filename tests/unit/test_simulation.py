from collections import Counter
from random import Random

from mktsim.scenarios.example import purchase_and_sale
from mktsim.scenarios.models import Experiment
from mktsim.simulation.experiment import run
from mktsim.simulation.market import simulate_round


def test_market_respects_stock_and_one_purchase_per_buyer() -> None:
    scenario = purchase_and_sale().scenario
    result = simulate_round(scenario, Random(42))
    quantities = Counter(sale.seller_id for sale in result.sales)
    assert result.sales
    assert max(quantities.values()) <= scenario.sellers.units_per_seller
    assert len({sale.buyer_id for sale in result.sales}) == len(result.sales)
    assert all(7500 <= sale.price_cents <= 12500 for sale in result.sales)
    assert result.attempts >= len(result.sales)


def test_fixed_market_matches_stock_and_pays_asking_price() -> None:
    data = purchase_and_sale().model_dump()
    scenario = data["scenario"]
    scenario["buyers"].update(
        count=3, willingness_to_pay={"minimum": 80, "maximum": 80}
    )
    scenario["sellers"].update(
        count=1, units_per_seller=2, asking_price={"minimum": 80, "maximum": 80}
    )
    scenario["rules"]["matching"] = "cheapest_available_seller"
    data["rounds"] = 1
    result = run(Experiment.model_validate(data))
    assert [distribution.mean for distribution in result.distributions] == [
        160.0,
        1.0,
        2.0,
    ]


def test_example_is_reproducible() -> None:
    experiment = purchase_and_sale()
    first = run(experiment)
    assert first == run(experiment)
    assert first != run(experiment.model_copy(update={"seed": 43}))
    for series in first.distributions:
        assert len(series.samples) == 200
        assert (
            min(series.samples)
            <= series.p05
            <= series.p50
            <= series.p95
            <= max(series.samples)
        )


def test_buyer_policy_cannot_spend_above_budget() -> None:
    data = purchase_and_sale().model_dump()
    scenario = data["scenario"]
    scenario["buyers"].update(count=1, willingness_to_pay={"minimum": 1, "maximum": 1})
    scenario["sellers"].update(count=1, asking_price={"minimum": 2, "maximum": 2})
    experiment = Experiment.model_validate(data)
    result = simulate_round(experiment.scenario, Random(42), lambda _: "buy")
    assert result.attempts == experiment.scenario.rules.steps
    assert not result.sales
