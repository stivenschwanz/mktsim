type Context = { params: Promise<{ operation: string }> };

async function forward(request: Request, operation: string, expected: string) {
  if (operation !== expected) {
    return Response.json({ detail: "Operação desconhecida." }, { status: 404 });
  }
  const base = process.env.KARGUEIRO_API_URL ?? "http://127.0.0.1:8000";
  try {
    const response = await fetch(new URL(expected, base.endsWith("/") ? base : base + "/"), {
      method: request.method,
      body: request.method === "POST" ? await request.text() : undefined,
      headers: { "Content-Type": "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(30000),
    });
    return new Response(response.body, {
      status: response.status,
      headers: { "Content-Type": "application/json" },
    });
  } catch {
    return Response.json({ detail: "A API da simulação está indisponível." }, { status: 502 });
  }
}

export async function GET(request: Request, { params }: Context) {
  return forward(request, (await params).operation, "example");
}

export async function POST(request: Request, { params }: Context) {
  return forward(request, (await params).operation, "simulate");
}
