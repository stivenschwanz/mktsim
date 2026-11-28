import { compareBrowserPolicies, parseLlmExperiment } from "./browser-llm.ts";
import type { LlmMode } from "./browser-llm.ts";

type CloudSettings = { baseUrl: string; apiKey: string; model: string };

function completionEndpoint(baseUrl: string): string {
  const url = URL.parse(baseUrl);
  if (!url || url.protocol !== "https:" || url.username || url.password || url.search || url.hash) {
    throw new Error("Enter an HTTPS API base URL without credentials, query parameters, or a fragment.");
  }
  url.pathname = url.pathname.replace(/\/+$/, "") + "/chat/completions";
  return url.href;
}

export async function runBrowserCloud(input: unknown, mode: LlmMode, settings: CloudSettings) {
  const endpoint = completionEndpoint(settings.baseUrl.trim());
  const apiKey = settings.apiKey.trim();
  const model = settings.model.trim();
  if (!apiKey || !model) throw new Error("Enter the provider API key and model ID.");

  let providerError: string | undefined;
  const result = await compareBrowserPolicies(parseLlmExperiment(input), mode, async (prompt, schema) => {
    let response;
    try {
      response = await fetch(endpoint, {
        method: "POST",
        credentials: "omit",
        redirect: "error",
        cache: "no-store",
        referrerPolicy: "no-referrer",
        signal: AbortSignal.timeout(5000),
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
        body: JSON.stringify({
          model,
          stream: false,
          response_format: { type: "json_object" },
          max_tokens: 256,
          messages: [
            { role: "system", content: "Return only JSON matching this schema: " + schema },
            { role: "user", content: prompt },
          ],
        }),
      });
    } catch {
      providerError = "Could not reach the provider. Check the URL and whether it allows browser requests from this site.";
      throw new Error(providerError);
    }
    if (!response.ok) {
      providerError = `The provider returned HTTP ${response.status}. Check the API key, model ID, and account access.`;
      throw new Error(providerError);
    }
    const data = await response.json();
    const content: unknown = data?.choices?.[0]?.message?.content;
    if (typeof content !== "string") throw new Error("The provider did not return a model message.");
    return content;
  }, model);
  return { ...result, provider_error: providerError };
}
