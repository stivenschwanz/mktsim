# Market Simulator (MktSim)

Simulador multiagente para avaliar modelos de negócio por Monte Carlo.

## Executar

Requer Python 3.12 com uv e Node.js 24 com pnpm 11.

```sh
uv sync --locked
uv run --locked python scripts/simulate_example.py
```

Para usar a interface, inicie a API na raiz do repositório.

```sh
uv run --locked fastapi dev
```

Em outro terminal, inicie o Next.js e abra `http://localhost:3000`.

```sh
cd web
pnpm install --frozen-lockfile
pnpm dev
```

Use **Carregar exemplo**, edite o JSON conforme desejado e clique em **Simular**.
A página mantém as duas execuções mais recentes enquanto estiver aberta.
O servidor Next.js usa a API em `http://127.0.0.1:8000` por padrão.
Defina `KARGUEIRO_API_URL` no processo do Next.js para usar outro endereço.
A API fornece o exemplo via `GET /example` e recebe o experimento via
`POST /simulate`. Cada resposta inclui o cenário, a semente e as amostras.

## Cenário de compra e venda

A cada rodada, o motor sorteia o preço máximo de cada comprador e o preço
pedido por cada vendedor, uniformemente nas faixas configuradas, em centavos.
A ordem dos compradores muda a cada passo. Cada comprador pendente consulta
um vendedor com estoque. O cenário pode selecionar esse vendedor por sorteio
ou pelo menor preço. Se o preço pedido couber no orçamento do comprador,
uma unidade é vendida por esse preço. Cada comprador pode concluir uma compra
por rodada. Estoques e populações são reiniciados na rodada seguinte.

O pseudocódigo das métricas aceita `COUNT(attempts)`, `COUNT(sales)` e
`SUM(sales.price)`, com divisão opcional entre duas expressões. Uma divisão
por zero retorna zero. A conversão do exemplo mede vendas por tentativa,
incluindo novas tentativas do mesmo comprador. Receita é o valor bruto das
transações simuladas, em reais. P05, P50 e P95 são percentis empíricos por rodada.

## Validação

```sh
uv run --locked ruff check .
uv run --locked mypy src
uv run --locked pytest
uv build
cd web
pnpm lint
pnpm tsc --noEmit
pnpm test
pnpm build
```

FastAPI, Pydantic e Next.js com React implementam a API tipada, a validação
dos cenários e a interface. Ruff, mypy, pytest, ESLint e TypeScript verificam
o código. Os lockfiles registram as versões usadas pelos dois projetos.

## GitHub Pages

O workflow de Pages exporta a interface como arquivos estáticos. Selecione
**GitHub Actions** como fonte em **Settings → Pages** para habilitar o deploy.
No site estático, as simulações são executadas no navegador. Essa versão usa
as mesmas regras do cenário e um gerador aleatório próprio. Uma mesma semente
reproduz os resultados dentro de cada versão, mas os resultados individuais
podem diferir entre o navegador e a API Python.

Para gerar a versão estática localmente, instale as dependências de `web/` e
execute o seguinte comando nesse diretório.

```sh
NEXT_PUBLIC_STATIC_SIMULATION=1 PAGES_BASE_PATH=/mktsim pnpm build
```

O resultado fica em `web/out/`. Para servir a partir da raiz de um domínio,
omita `PAGES_BASE_PATH`.
