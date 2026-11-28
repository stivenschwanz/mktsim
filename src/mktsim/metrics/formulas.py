import re
from collections.abc import Mapping

_ATOM = r"(?:COUNT\((?:attempts|sales)\)|SUM\(sales\.price\))"
_FORMULA = re.compile(rf"{_ATOM}(?: / {_ATOM})?")


def validate_formula(formula: str) -> str:
    if not _FORMULA.fullmatch(formula):
        raise ValueError(
            "Use COUNT(attempts), COUNT(sales), or SUM(sales.price), with optional division."
        )
    return formula


def evaluate(formula: str, totals: Mapping[str, float]) -> float:
    numerator, separator, denominator = formula.partition(" / ")
    if not separator:
        return totals[numerator]
    divisor = totals[denominator]
    return totals[numerator] / divisor if divisor else 0.0
