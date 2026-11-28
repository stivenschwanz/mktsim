import json
from collections.abc import Callable
from typing import Any
from urllib.error import URLError
from urllib.request import Request, urlopen

from pydantic import BaseModel

Completion = Callable[[str, str, dict[str, Any]], str]


class ModelUnavailable(Exception):
    pass


def ollama_completion(base_url: str, timeout: float = 5) -> Completion:
    endpoint = base_url.rstrip("/") + "/api/chat"

    def complete(model: str, prompt: str, schema: dict[str, Any]) -> str:
        payload = {
            "model": model,
            "stream": False,
            "format": schema,
            "options": {"temperature": 0, "num_predict": 96},
            "messages": [
                {
                    "role": "system",
                    "content": "You model a buyer in a market simulation. Return only the requested JSON.",
                },
                {"role": "user", "content": prompt},
            ],
        }
        request = Request(
            endpoint,
            data=json.dumps(payload).encode(),
            headers={"Content-Type": "application/json"},
        )
        try:
            with urlopen(request, timeout=timeout) as response:
                data = json.loads(response.read(65536))
            content = data["message"]["content"]
            if not isinstance(content, str):
                raise TypeError("Invalid Ollama response.")
            return content
        except (URLError, TimeoutError, ValueError, KeyError, TypeError) as error:
            raise ModelUnavailable(
                "Ollama did not return a usable response."
            ) from error

    return complete


def structured[T: BaseModel](
    complete: Completion, model: str, prompt: str, schema: type[T]
) -> T:
    return schema.model_validate_json(
        complete(model, prompt, schema.model_json_schema())
    )
