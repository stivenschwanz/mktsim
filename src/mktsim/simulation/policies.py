from dataclasses import dataclass
from typing import Literal, Protocol

Action = Literal["buy", "wait", "exit"]


@dataclass(frozen=True)
class BuyerObservation:
    buyer_id: int
    seller_id: int
    step: int
    steps: int
    budget_cents: int
    asking_price_cents: int


class BuyerPolicy(Protocol):
    def __call__(self, observation: BuyerObservation) -> Action: ...


class SellerPolicy(Protocol):
    def __call__(self, sampled_price_cents: int) -> int: ...


def affordability_policy(observation: BuyerObservation) -> Action:
    return (
        "buy" if observation.asking_price_cents <= observation.budget_cents else "wait"
    )


def fixed_price(sampled_price_cents: int) -> int:
    return sampled_price_cents
