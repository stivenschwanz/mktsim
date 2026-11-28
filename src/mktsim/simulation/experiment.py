from random import Random
from statistics import fmean

from pydantic import BaseModel

from mktsim.metrics.formulas import evaluate
from mktsim.scenarios.models import Experiment, Metric
from mktsim.simulation.market import simulate_round
from mktsim.simulation.policies import BuyerPolicy, affordability_policy


class Distribution(BaseModel):
    metric: Metric
    mean: float
    p05: float
    p50: float
    p95: float
    samples: list[float]


class Result(BaseModel):
    experiment: Experiment
    distributions: list[Distribution]


def percentile(ordered: list[float], fraction: float) -> float:
    position = fraction * (len(ordered) - 1)
    lower = int(position)
    upper = min(lower + 1, len(ordered) - 1)
    return ordered[lower] + (position - lower) * (ordered[upper] - ordered[lower])


def run(
    experiment: Experiment,
    buyer_policy: BuyerPolicy = affordability_policy,
    *,
    paired_rounds: bool = False,
) -> Result:
    rng = Random(experiment.seed)
    metrics = experiment.scenario.metrics
    values: list[list[float]] = [[] for _ in metrics]
    for _ in range(experiment.rounds):
        round_rng = Random(rng.getrandbits(64)) if paired_rounds else rng
        result = simulate_round(experiment.scenario, round_rng, buyer_policy)
        totals = {
            "COUNT(attempts)": float(result.attempts),
            "COUNT(sales)": float(len(result.sales)),
            "SUM(sales.price)": sum(sale.price_cents for sale in result.sales) / 100,
        }
        for metric, samples in zip(metrics, values, strict=True):
            samples.append(evaluate(metric.formula, totals))

    distributions = []
    for metric, samples in zip(metrics, values, strict=True):
        ordered = sorted(samples)
        distributions.append(
            Distribution(
                metric=metric,
                mean=fmean(samples),
                p05=percentile(ordered, 0.05),
                p50=percentile(ordered, 0.50),
                p95=percentile(ordered, 0.95),
                samples=samples,
            )
        )
    return Result(experiment=experiment, distributions=distributions)
