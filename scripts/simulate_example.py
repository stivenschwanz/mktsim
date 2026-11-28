from kargueiro.scenarios.example import purchase_and_sale
from kargueiro.simulation.experiment import run

if __name__ == "__main__":
    print(
        run(purchase_and_sale()).model_dump_json(
            indent=2, exclude={"distributions": {"__all__": {"samples"}}}
        )
    )
