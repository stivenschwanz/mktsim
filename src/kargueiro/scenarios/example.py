from kargueiro.scenarios.models import Experiment


def purchase_and_sale() -> Experiment:
    return Experiment.model_validate(
        {
            "scenario": {
                "name": "Buying and Selling",
                "buyers": {
                    "description": "Buyers who each want one unit and vary in how much they are willing to pay.",
                    "count": 80,
                    "willingness_to_pay": {"minimum": "60.00", "maximum": "140.00"},
                },
                "sellers": {
                    "description": "Sellers with a fixed asking price per round and limited stock.",
                    "count": 12,
                    "asking_price": {"minimum": "75.00", "maximum": "125.00"},
                    "units_per_seller": 6,
                },
                "rules": {"matching": "random_available_seller", "steps": 5},
                "metrics": [
                    {"name": "Revenue", "formula": "SUM(sales.price)", "unit": "BRL"},
                    {
                        "name": "Conversion",
                        "formula": "COUNT(sales) / COUNT(attempts)",
                        "unit": "ratio",
                    },
                    {"name": "Transactions", "formula": "COUNT(sales)", "unit": "count"},
                ],
            },
            "rounds": 200,
            "seed": 42,
        }
    )
