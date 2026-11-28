from fastapi import FastAPI

from mktsim.scenarios.example import purchase_and_sale
from mktsim.scenarios.models import Experiment
from mktsim.simulation.experiment import Result, run

app = FastAPI(title="MktSim")


@app.get("/example")
def example() -> Experiment:
    return purchase_and_sale()


@app.post("/simulate")
def simulate(experiment: Experiment) -> Result:
    return run(experiment)
