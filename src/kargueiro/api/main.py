from fastapi import FastAPI

from kargueiro.scenarios.example import purchase_and_sale
from kargueiro.scenarios.models import Experiment
from kargueiro.simulation.experiment import Result, run

app = FastAPI(title="Kargueiro")


@app.get("/example")
def example() -> Experiment:
    return purchase_and_sale()


@app.post("/simulate")
def simulate(experiment: Experiment) -> Result:
    return run(experiment)
