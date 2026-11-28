import json
from collections.abc import Iterator
from dataclasses import asdict
from time import monotonic
from typing import Final, Literal, Self

from pydantic import Field, ValidationError, model_validator

from mktsim.scenarios.models import Experiment, Specification
from mktsim.simulation.experiment import Result, run
from mktsim.simulation.ollama import Completion, ModelUnavailable, structured
from mktsim.simulation.policies import Action, BuyerObservation, affordability_policy

PROMPT_VERSION: Final = "buyer-v1"
MAX_DECISIONS = 5000
LIVE_TIMEOUT_SECONDS = 25


class LlmExperiment(Specification):
    experiment: Experiment
    mode: Literal["generated", "live"]
    provider: Literal["ollama", "cloud"] = "ollama"
    model: str = Field(min_length=1, max_length=100)
    max_calls: int = Field(default=10, ge=1, le=50)

    @model_validator(mode="after")
    def limit_trace(self) -> Self:
        scenario = self.experiment.scenario
        if (
            self.experiment.rounds * scenario.buyers.count * scenario.rules.steps
            > MAX_DECISIONS
        ):
            raise ValueError("Use at most 5,000 possible buyer decisions in LLM mode.")
        return self


class Decision(Specification):
    action: Action


class GeneratedPolicy(Specification):
    max_budget_percent: int = Field(ge=0, le=100, strict=True)
    exit_after_step: int | None = Field(ge=1, default=None, strict=True)

    def decide(self, observation: BuyerObservation) -> Action:
        if observation.asking_price_cents * 100 <= (
            observation.budget_cents * self.max_budget_percent
        ):
            return "buy"
        if (
            self.exit_after_step is not None
            and observation.step >= self.exit_after_step
        ):
            return "exit"
        return "wait"


class RecordedDecision(Specification):
    observation: BuyerObservation
    action: Action
    fallback: bool


class Trace(Specification):
    request: LlmExperiment
    prompt_version: Literal["buyer-v1"] = PROMPT_VERSION
    generated_policy: GeneratedPolicy | None = None
    decisions: list[RecordedDecision] = Field(max_length=MAX_DECISIONS)


class Comparison(Specification):
    baseline: Result
    simulation: Result
    trace: Trace
    model_calls: int
    failed_model_calls: int
    fallback_rate: float
    elapsed_seconds: float


def compare(request: LlmExperiment, complete: Completion) -> Comparison:
    start = monotonic()
    profile = request.experiment.scenario.buyers.model_dump(mode="json")
    profile_json = json.dumps(profile)
    calls = failures = 0
    generated = None
    decisions: list[RecordedDecision] = []

    if request.mode == "generated":
        calls += 1
        try:
            generated = structured(
                complete,
                request.model,
                f"Buyer profile: {profile_json}. Choose a maximum percentage of each buyer's "
                "budget they are willing to spend. Optionally set the step at which they stop "
                "searching if an offer is too expensive.",
                GeneratedPolicy,
            )
        except (ModelUnavailable, ValidationError):
            failures += 1

    def decide(observation: BuyerObservation) -> Action:
        nonlocal calls, failures
        fallback = False
        if generated is not None:
            action = generated.decide(observation)
        elif (
            request.mode == "live"
            and calls < request.max_calls
            and monotonic() - start < LIVE_TIMEOUT_SECONDS
        ):
            calls += 1
            try:
                decision = structured(
                    complete,
                    request.model,
                    f"Buyer profile: {profile_json}. Observation: {json.dumps(asdict(observation))}. "
                    "Choose buy, wait for another offer, or exit this round. Stay within the budget.",
                    Decision,
                )
                action = decision.action
            except (ModelUnavailable, ValidationError):
                failures += 1
                action = affordability_policy(observation)
                fallback = True
        else:
            action = affordability_policy(observation)
            fallback = True

        if (
            action == "buy"
            and observation.asking_price_cents > observation.budget_cents
        ):
            action = affordability_policy(observation)
            fallback = True
        decisions.append(
            RecordedDecision(observation=observation, action=action, fallback=fallback)
        )
        return action

    baseline = run(request.experiment, paired_rounds=True)
    simulation = run(request.experiment, decide, paired_rounds=True)
    return Comparison(
        baseline=baseline,
        simulation=simulation,
        trace=Trace(request=request, generated_policy=generated, decisions=decisions),
        model_calls=calls,
        failed_model_calls=failures,
        fallback_rate=sum(decision.fallback for decision in decisions)
        / max(1, len(decisions)),
        elapsed_seconds=monotonic() - start,
    )


def replay(trace: Trace) -> Result:
    decisions: Iterator[RecordedDecision] = iter(trace.decisions)

    def decide(observation: BuyerObservation) -> Action:
        entry = next(decisions, None)
        if entry is None or entry.observation != observation:
            raise ValueError("The decision trace does not match this experiment.")
        return entry.action

    result = run(trace.request.experiment, decide, paired_rounds=True)
    if next(decisions, None) is not None:
        raise ValueError("The decision trace contains unused decisions.")
    return result
