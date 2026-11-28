from decimal import Decimal
from typing import Annotated, Literal, Self

from pydantic import AfterValidator, BaseModel, ConfigDict, Field, model_validator

from kargueiro.metrics.formulas import validate_formula

Money = Annotated[Decimal, Field(ge=0, le=1_000_000, decimal_places=2)]
Count = Annotated[int, Field(ge=1, le=500)]


class Specification(BaseModel):
    model_config = ConfigDict(extra="forbid")


class MoneyRange(Specification):
    minimum: Money
    maximum: Money

    @model_validator(mode="after")
    def ordered(self) -> Self:
        if self.minimum > self.maximum:
            raise ValueError("O mínimo deve ser menor ou igual ao máximo.")
        return self


class BuyerProfile(Specification):
    description: str = Field(min_length=1, max_length=300)
    count: Count
    willingness_to_pay: MoneyRange


class SellerProfile(Specification):
    description: str = Field(min_length=1, max_length=300)
    count: Count
    asking_price: MoneyRange
    units_per_seller: Count


class Rules(Specification):
    matching: Literal["random_available_seller", "cheapest_available_seller"]
    steps: Annotated[int, Field(ge=1, le=365)]


class Metric(Specification):
    name: str = Field(min_length=1, max_length=60)
    formula: Annotated[str, AfterValidator(validate_formula)]
    unit: Literal["BRL", "ratio", "count"]


class Scenario(Specification):
    name: str = Field(min_length=1, max_length=100)
    buyers: BuyerProfile
    sellers: SellerProfile
    rules: Rules
    metrics: list[Metric] = Field(min_length=1, max_length=12)

    @model_validator(mode="after")
    def unique_metric_names(self) -> Self:
        if len({metric.name for metric in self.metrics}) != len(self.metrics):
            raise ValueError("Os nomes das métricas devem ser únicos.")
        return self


class Experiment(Specification):
    scenario: Scenario
    rounds: Annotated[int, Field(ge=1, le=1000)] = 200
    seed: Annotated[int, Field(ge=0, le=2**53 - 1)] = 42

    @model_validator(mode="after")
    def bound_work(self) -> Self:
        scenario = self.scenario
        work = self.rounds * (
            scenario.buyers.count * scenario.rules.steps + scenario.sellers.count
        )
        if work > 4_000_000:
            raise ValueError("Reduza as rodadas, os passos ou o tamanho da população.")
        return self
