from kargueiro.scenarios.models import Experiment


def purchase_and_sale() -> Experiment:
    return Experiment.model_validate(
        {
            "scenario": {
                "name": "Compra e venda",
                "buyers": {
                    "description": "Compradores que buscam uma unidade e têm preços máximos variados.",
                    "count": 80,
                    "willingness_to_pay": {"minimum": "60.00", "maximum": "140.00"},
                },
                "sellers": {
                    "description": "Vendedores com preço fixo por rodada e estoque limitado.",
                    "count": 12,
                    "asking_price": {"minimum": "75.00", "maximum": "125.00"},
                    "units_per_seller": 6,
                },
                "rules": {"matching": "random_available_seller", "steps": 5},
                "metrics": [
                    {"name": "Receita", "formula": "SUM(sales.price)", "unit": "BRL"},
                    {
                        "name": "Conversão",
                        "formula": "COUNT(sales) / COUNT(attempts)",
                        "unit": "ratio",
                    },
                    {"name": "Transações", "formula": "COUNT(sales)", "unit": "count"},
                ],
            },
            "rounds": 200,
            "seed": 42,
        }
    )
