# Identidade visual

> Como a marca aparece em tudo que o MazyOS gera e nas telas do app.
> As skills de conteúdo, carrossel e post leem esse arquivo antes de criar qualquer visual.
> Edite quando a marca evoluir.

**Direção escolhida:** A — Verde-água (dezembro de 2026). Comparativo das três direções: https://claude.ai/artifact/38jWBt1JyiR2mriHkzRUBG

---

## Cores

- **Fundo principal:** `#F6F8F8` (off-white frio)

- **Cor de destaque / CTA:** `#0F766E` (verde-água). Botão principal, links, receitas e valores positivos. Texto branco por cima.

- **Texto principal:** `#102A2A`

- **Texto secundário:** `#4B5E5E` (rótulos, datas, categorias)

- **Fundo alternativo / cards:** `#FFFFFF` (cards e painéis sobre o fundo principal)

- **Destaque suave:** `#D5F2EE` (etiquetas, item selecionado), com texto `#115E59` por cima

- **Despesas nos gráficos:** `#869595` (cinza-esverdeado neutro; ajustado de `#7C8F8F` pra ficar bem distinguível do verde das receitas, inclusive pra daltônicos)

- **Bordas:** `#DDE5E5` (cards e divisórias), `#CBD5D5` (botão secundário e campos)

- **Erro e ação destrutiva:** `#B42318`. Só pra falha do sistema (ex: extrato que não importou) e botão de excluir.

- **Cor proibida:** vermelho pra mostrar despesa, gasto ou limite estourado. Despesa aparece em tom neutro: o app informa, não dá bronca.

---

## Tipografia

- **Títulos e destaques:** Inter (Google Fonts)

- **Corpo, subtítulos e botões:** Inter

- **Peso do título:** 600–700. Corpo 400, rótulos e botões 500–600.

- **Valores em dinheiro:** sempre com `font-variant-numeric: tabular-nums`, pra os números alinharem em listas e tabelas.

---

## Estilo geral

Limpo e sério, com um toque leve: base neutra e fria, muito espaço em branco, uma única cor de destaque. Nada de gradiente, sombra pesada ou ilustração decorativa. A informação (saldo, gastos, comparativo) é o visual.

---

## Elementos-chave

- Bordas: 1px `#DDE5E5` nos cards; divisórias de lista em `#EEF2F2`
- Border-radius dos cards: 16px (cards internos e blocos de resumo: 12px)
- Botões: 44px de altura, raio 10px. Principal: fundo `#0F766E`, texto branco. Secundário: fundo branco, borda `#CBD5D5`, texto `#102A2A`
- Sombras: nenhuma; a separação vem da borda e do contraste entre fundo e card

---

## O que NUNCA fazer

- Vermelho ou tom de alerta pra despesa
- Emoji
- Gradiente, sombra pesada ou mais de uma cor de destaque na mesma tela
- Texto secundário mais claro que `#4B5E5E` (perde leitura)

---

## Logo

- **Arquivo:** ainda não existe. Nas prévias, um quadrado verde-água com "N" branco marca o lugar.
- **Versão pra fundo escuro:** *(quando existir)*
- **Onde usar:** topo do app, tela de login, ícone do navegador
- **Tamanho sugerido:** largura entre 120-200px nos HTMLs

---

## Observações adicionais

Mapeamento pros tokens do shadcn-vue (converter pro formato que a versão instalada usar, HSL ou OKLCH):

| Token | Cor |
|---|---|
| `--background` | `#F6F8F8` |
| `--foreground` | `#102A2A` |
| `--card` / `--popover` | `#FFFFFF` |
| `--primary` | `#0F766E` |
| `--primary-foreground` | `#FFFFFF` |
| `--secondary` / `--muted` | `#EEF2F2` |
| `--muted-foreground` | `#4B5E5E` |
| `--accent` | `#D5F2EE` |
| `--accent-foreground` | `#115E59` |
| `--border` | `#DDE5E5` |
| `--input` | `#CBD5D5` |
| `--ring` | `#0F766E` |
| `--destructive` | `#B42318` |
| `--chart-1` (receitas) | `#0F766E` |
| `--chart-2` (despesas) | `#869595` |

Tema escuro: ainda não definido.
