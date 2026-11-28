from dataclasses import dataclass
from random import Random

from mktsim.scenarios.models import MoneyRange, Scenario
from mktsim.simulation.policies import (
    BuyerObservation,
    BuyerPolicy,
    SellerPolicy,
    affordability_policy,
    fixed_price,
)


@dataclass
class Seller:
    seller_id: int
    price_cents: int
    stock: int


@dataclass(frozen=True)
class Transaction:
    step: int
    buyer_id: int
    seller_id: int
    price_cents: int


@dataclass
class Round:
    attempts: int
    sales: list[Transaction]


def sample_price(rng: Random, prices: MoneyRange) -> int:
    return rng.randint(int(prices.minimum * 100), int(prices.maximum * 100))


def simulate_round(
    scenario: Scenario,
    rng: Random,
    buyer_policy: BuyerPolicy = affordability_policy,
    seller_policy: SellerPolicy = fixed_price,
) -> Round:
    buyers = [
        (buyer_id, sample_price(rng, scenario.buyers.willingness_to_pay))
        for buyer_id in range(scenario.buyers.count)
    ]
    sellers = [
        Seller(
            seller_id,
            seller_policy(sample_price(rng, scenario.sellers.asking_price)),
            scenario.sellers.units_per_seller,
        )
        for seller_id in range(scenario.sellers.count)
    ]
    random_matching = scenario.rules.matching == "random_available_seller"
    if not random_matching:
        sellers.sort(key=lambda seller: (-seller.price_cents, -seller.seller_id))
    result = Round(attempts=0, sales=[])
    for step in range(1, scenario.rules.steps + 1):
        if not buyers or not sellers:
            break
        rng.shuffle(buyers)
        remaining = []
        for buyer_id, maximum in buyers:
            if not sellers:
                break
            index = rng.randrange(len(sellers)) if random_matching else len(sellers) - 1
            seller = sellers[index]
            result.attempts += 1
            action = buyer_policy(
                BuyerObservation(
                    buyer_id,
                    seller.seller_id,
                    step,
                    scenario.rules.steps,
                    maximum,
                    seller.price_cents,
                )
            )
            if action == "exit":
                continue
            if action != "buy" or maximum < seller.price_cents:
                remaining.append((buyer_id, maximum))
                continue
            result.sales.append(
                Transaction(step, buyer_id, seller.seller_id, seller.price_cents)
            )
            seller.stock -= 1
            if seller.stock == 0:
                sellers[index] = sellers[-1]
                sellers.pop()
        buyers = remaining
    return result
