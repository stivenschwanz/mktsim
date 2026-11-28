import json
from http.client import HTTPException
from typing import Any
from urllib.parse import urlsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener

from mktsim.simulation.ollama import Completion, ModelUnavailable


class NoRedirect(HTTPRedirectHandler):
    max_redirections = 0


def cloud_completion(base_url: str, api_key: str, timeout: float = 5) -> Completion:
    url = urlsplit(base_url)
    if (
        url.scheme != "https"
        or not url.hostname
        or url.username is not None
        or url.query
        or url.fragment
    ):
        raise ValueError("MKTSIM_CLOUD_LLM_URL must be an HTTPS API base URL.")
    endpoint = base_url.rstrip("/") + "/chat/completions"
    opener = build_opener(NoRedirect())

    def complete(model: str, prompt: str, schema: dict[str, Any]) -> str:
        payload = {
            "model": model,
            "stream": False,
            "response_format": {"type": "json_object"},
            "max_tokens": 256,
            "messages": [
                {
                    "role": "system",
                    "content": "Return only JSON matching this schema: "
                    + json.dumps(schema),
                },
                {"role": "user", "content": prompt},
            ],
        }
        request = Request(
            endpoint,
            data=json.dumps(payload).encode(),
            headers={
                "Content-Type": "application/json",
                "Authorization": f"Bearer {api_key}",
            },
        )
        try:
            with opener.open(request, timeout=timeout) as response:
                data = json.loads(response.read(65536))
            content = data["choices"][0]["message"]["content"]
            if not isinstance(content, str):
                raise TypeError("Invalid cloud model response.")
            return content
        except (
            OSError,
            HTTPException,
            ValueError,
            KeyError,
            IndexError,
            TypeError,
        ) as error:
            raise ModelUnavailable(
                "The cloud model did not return a usable response."
            ) from error

    return complete
