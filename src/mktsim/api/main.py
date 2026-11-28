import os

from fastapi import FastAPI, HTTPException

from mktsim.scenarios.example import purchase_and_sale
from mktsim.scenarios.models import Experiment
from mktsim.simulation.experiment import Result, run
from mktsim.simulation.llm import Comparison, LlmExperiment, Trace, compare, replay
from mktsim.simulation.ollama import ollama_completion

app = FastAPI(title="MktSim")


@app.get("/example")
def example() -> Experiment:
    return purchase_and_sale()


@app.post("/simulate")
def simulate(experiment: Experiment) -> Result:
    return run(experiment)


@app.post("/simulate/llm")
def simulate_llm(request: LlmExperiment) -> Comparison:
    base_url = os.environ.get("MKTSIM_OLLAMA_URL", "http://127.0.0.1:11434")
    return compare(request, ollama_completion(base_url))


@app.post("/simulate/replay")
def replay_llm(trace: Trace) -> Result:
    try:
        return replay(trace)
    except ValueError as error:
        raise HTTPException(status_code=422, detail=str(error)) from error
