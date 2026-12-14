# NitesFinance

Sistema de gestão financeira da casa, de uso pessoal (dois usuários).

**Stack:** Vue 3 + TypeScript, Pinia, Vue Router, Tailwind CSS v4, shadcn-vue, ApexCharts. Backend no Supabase (Postgres e login com Google).

## Rodar localmente

Precisa de Node 22.18+ ou 24.12+.

```bash
npm install
cp .env.example .env   # e preencha com os dados do Supabase (abaixo)
npm run dev            # http://localhost:5173
```

Sem o `.env` preenchido, o app abre uma tela explicando o que falta.

## Configurar o Supabase e o login com Google

1. **Projeto:** crie um projeto no [Supabase](https://supabase.com) (região São Paulo, `sa-east-1`).
2. **Chaves:** em *Project Settings › API Keys*, copie a URL do projeto e a chave **publishable** pro `.env`. A chave *secret* (ou `service_role`) nunca vai pro front.
3. **Credencial no Google:** no [Google Cloud Console](https://console.cloud.google.com/apis/credentials), crie um *OAuth client ID* do tipo *Web application*. Em *Authorized redirect URIs*, coloque `https://SEU-PROJETO.supabase.co/auth/v1/callback`.
4. **Ligar o Google no Supabase:** em *Authentication › Sign In / Providers › Google*, ative e cole o *Client ID* e o *Client Secret* do passo 3.
5. **Endereços permitidos:** em *Authentication › URL Configuration*:
   - *Site URL:* `https://nitesfinance.vercel.app` (o endereço publicado)
   - *Redirect URLs:* `https://nitesfinance.vercel.app/**` e `http://localhost:5173/**`
6. **Só entra quem foi convidado:** em *Authentication › Auth Hooks*, adicione o hook *Before User Created* do tipo *Postgres*, schema `public`, função `hook_require_invite`. A partir daí, o Supabase só cria conta pra e-mail com convite pendente (Configurações › Convidar alguém) ou liberado pra criar uma casa nova (Configurações › Liberar uma casa nova, só pra quem administra o app). Quem já tem conta continua entrando normalmente. Num projeto novo, entre com a primeira conta (quem cria a casa) antes de ligar o hook.

Outras casas: cada família tem a própria casa, isolada pelas mesmas regras de acesso. Quem administra o app (tabela `app_admins`, começa com quem criou a primeira casa) libera o e-mail; a pessoa entra com o Google, cria a casa dela na tela de boas-vindas e convida quem mora com ela. Quem administra vê só a lista de e-mails liberados, nunca os dados das outras casas. Pra dar a outra pessoa o poder de liberar casas, inclua o `user_id` dela em `app_admins` pelo SQL Editor.

Não desligue *Allow new users to sign up*: isso bloquearia também quem foi convidado. Quem barra contas sem convite é o hook do passo 6.

## Como funciona o acesso

- A primeira pessoa entra, cria a casa (tela de boas-vindas) e convida a outra em **Configurações**.
- A convidada entra com o Google usando o e-mail convidado e cai direto na mesma casa.
- Qualquer outro e-mail é recusado na criação da conta (hook), e mesmo uma conta de fora não enxergaria nada: todas as tabelas têm RLS liberando só pros membros da casa.

## Importar extrato

Em **Importar extrato**, a pessoa envia o arquivo exportado do banco (CSV, OFX ou planilha do Excel em XLSX, até 5 MB) e confere as linhas antes de gravar.

- **Leitura** (`src/lib/import/`): OFX pelo bloco de cada transação; CSV com separador detectado, pulando linhas de título; XLSX (`xlsx.ts`, com a `fflate` pra abrir o zip) vira linhas de texto e segue como CSV, usando a primeira aba com data e valor. O .xls antigo não é aceito: a tela pede pra salvar como .xlsx ou CSV. O extrato da conta e a fatura do cartão do Nubank são reconhecidos pelo cabeçalho. Nos outros bancos, as colunas são adivinhadas pelo nome ou pelo conteúdo, e a pessoa pode ajustar.
- **Conta:** cada arquivo entra numa conta (conta corrente, cartão...). É o que permite saber o que já foi importado. Ali mesmo dá pra criar uma conta nova ou editar o nome e o tipo da escolhida (`components/import/AccountPicker.vue`).
- **Sugestões:** tipo pelo sinal do valor (na fatura de cartão em CSV, compra vem positiva); pagamento de fatura e aplicação/resgate viram transferência, que fica fora dos totais; categoria pelo que a casa já escolheu pra mesma descrição e, sem histórico, por palavras-chave.
- **Repetidas:** a mesma linha na mesma conta não entra duas vezes (índice único por `external_id`, que vem do banco ou é gerado da linha). Linha com mesma data e valor de um lançamento manual aparece como "Parece já lançada", desmarcada.
- **Gravação:** a função `import_transactions` grava tudo de uma vez (ou nada). No histórico dá pra desfazer uma importação inteira.

Arquivos de teste usam dados fictícios. Extratos reais ficam em `dados/`, fora do git.

## Visão geral

Mostra o mês escolhido (fica na URL, `?mes=2026-11`): resumo de receitas, despesas e saldo; gráfico de colunas dos últimos 6 meses com a comparação com o mês anterior; despesas por categoria (as maiores, e as menores juntas em "Outras"); últimas movimentações.

- As somas são feitas no banco pelas funções `monthly_totals` e `category_totals` (a API devolve no máximo 1000 linhas por consulta, então somar no navegador deixaria movimentações de fora). Transferências não entram.
- O gráfico usa ApexCharts carregado só nessa tela. Cores: `--chart-1` (receitas) e `--chart-2` (despesas), conferidas pra serem distinguíveis inclusive por daltônicos. Os valores também ficam numa tabela ("Ver os valores em tabela").

## Movimentações

Lista do mês agrupada por dia. O botão **Filtros** (mesmo formato do filtro do Mileto) filtra por tipo, categoria, conta e origem (lançada à mão ou extrato): dentro de uma seção vale qualquer opção marcada; entre seções, todas precisam bater. Os filtros ficam na URL (`?tipo=expense&categoria=<id>`), continuam valendo ao trocar de mês, e os totais do topo passam a somar só o que está filtrado. Lógica em `src/lib/transactionFilters.ts`.

O campo de valor (`components/MoneyInput.vue`) recebe só números e ajusta a vírgula sozinho: digitar 4590 vira 45,90.

## Despesas recorrentes

Ao lançar, editar ou importar uma movimentação, a caixinha **Repete todo mês** liga ela a uma recorrente (`recurring_transactions`, pelo `recurring_id`). A tela **Despesas recorrentes** mostra o que sai todo mês, o que já foi lançado no mês e o que falta, com a opção de parar de repetir.

- Gravação no banco, tudo junto ou nada: `save_transaction` (formulário) e `import_transactions` (importação). Se já existe recorrente com a mesma descrição (comparando sem maiúsculas, acentos, números e pontuação, também pelas descrições das movimentações já ligadas), a movimentação entra nela em vez de criar outra. Na importação, essas linhas já vêm marcadas.
- Valor, dia e categoria da recorrente seguem a ocorrência mais recente. Desmarcar a caixinha numa movimentação tira a recorrente da lista; marcar de novo traz de volta.
- Ainda não lança sozinho a cada mês: a lista serve pra ver o compromisso fixo e o que falta aparecer no mês.

## Orçamento

A tela **Orçamento** é a folha do mês: tudo o que a casa espera receber (entradas) e pagar (saídas), linha por linha, com valor previsto e, se quiser, dia de vencimento e categoria. Não depende das movimentações nem do extrato: cada linha é marcada à mão quando o dinheiro entra ou sai.

- Tabela `budget_entries` (uma linha por item do mês; `month` é sempre o dia 1º). Se o valor real foi diferente do previsto, ele fica em `paid_amount`.
- Mês vazio: dá pra copiar o último mês com orçamento (as linhas voltam em aberto) ou começar com as recorrentes ativas, pela função `fill_budget_month`.
- O resumo mostra o que entra, o que sai e a sobra no fim do mês, contando o valor real do que já foi pago e o previsto do que falta. Contas em `src/lib/budget.ts` (em centavos).
- A Visão geral mostra o orçamento do mês no topo (`src/components/overview/BudgetOverviewCard.vue`): sobra, quanto já entrou e saiu e as próximas contas em aberto.

## Feira (listas de compras)

A tela **Feira** guarda as listas do supermercado. Cada lista (ex: uma por mês) tem itens com nome, quantidade, unidade e categoria (seção do mercado). No mercado, marcar o item passa ele de **Falta pegar** pra **No carrinho**; desmarcar devolve.

- Tabelas `shopping_lists` e `shopping_items`; lista nova pela função `create_shopping_list`, que pode copiar os itens de outra lista (entram desmarcados).
- Os itens estão no Realtime do Supabase: o que um marca aparece no celular do outro sem recarregar.
- O nome do item fica sempre em maiúsculas. Enquanto digita, aparecem os itens já cadastrados em qualquer lista (sem diferenciar acento); escolher um completa nome, quantidade, unidade, categoria e lugar da última vez. Os que já estão na lista pra pegar não aparecem. Busca e seções ficam em `src/lib/shopping.ts`.
- Cada item diz **onde comprar** (coluna `store`: Supermercado, Mega Kilão, Feira ou Vô). Quando a lista tem itens de mais de um lugar, aparece um filtro em cima de "Falta pegar" e o lugar embaixo do nome. Lugar novo: incluir no `check` da coluna (migração) e em `SHOPPING_STORES`/`STORE_LABELS`.
- A quantidade aceita número ("2", "1,5"), fração ("1/4", "1 1/2") e porcentagem de uma unidade ("25%" = 1/4). Fica gravada como número com até 3 casas; frações comuns aparecem como fração ("1/4 kg").

## Casa (tarefas e compras)

A tela **Casa** tem duas abas, com uma tabela só no banco (`home_items`, separada pelo `kind`), sem ligação com as movimentações:

- **Tarefas**: consertos e manutenção (trocar uma tomada, a resistência do chuveiro). Só o nome; adiciona direto pelo campo no topo e marca quando fizer.
- **Comprar**: o que falta pra casa (gela-água, fruteira, varal). Valor de cada e prioridade (Alta, Média, Baixa) são obrigatórios; quantidade e link da loja são opcionais. O topo mostra quanto falta comprar, separado por prioridade. A lista vem pela prioridade, alta primeiro.
- O link é aceito com ou sem `https://` e só abre se for endereço de site (`normalizeUrl` em `src/lib/home.ts`; o banco também confere). A aba fica na URL (`?aba=comprar`).

## Categorias

A tela **Categorias** (no computador, no menu lateral; no celular, no menu da conta) lista as categorias de despesa e de receita, com quantas movimentações usam cada uma.

- Adicionar: campo no topo de cada lista. Nome repetido no mesmo tipo é recusado, sem diferenciar maiúscula nem acento (`src/lib/categories.ts`; o banco também tem índice único).
- Renomear muda o nome em tudo que já usa a categoria. A importação sugere algumas categorias pelo nome padrão (`src/lib/import/rules.ts`); renomeada, ela deixa de ser sugerida sozinha, e a janela avisa.
- Arquivar tira a categoria dos formulários sem mexer nas movimentações. Excluir deixa as movimentações, recorrentes e linhas do orçamento dela sem categoria.

## Publicar (Vercel)

O app está em **https://nitesfinance.vercel.app** (projeto `nitesfinance` na Vercel). Pra publicar uma versão nova a partir desta pasta:

```bash
npx vercel deploy --prod
```

- O build roda na Vercel com `VITE_SUPABASE_URL` e `VITE_SUPABASE_PUBLISHABLE_KEY` configuradas no projeto.
- `.vercelignore` funciona como lista do que pode subir: só o código do app. Arquivo novo na raiz que o build precise tem que ser liberado lá.
- `vercel.json` manda todas as rotas pro `index.html` (o Vue cuida delas) e adiciona cabeçalhos de segurança.

## Scripts

| Comando | O que faz |
|---|---|
| `npm run dev` | Servidor de desenvolvimento |
| `npm run build` | Checagem de tipos + build de produção em `dist/` |
| `npm run test:unit` | Testes (Vitest) |
| `npm run lint` | oxlint + ESLint (com correção automática) |
| `npm run format` | Prettier em `src/` |

## Estrutura

```
src/
├── components/        componentes do app (logo, estado vazio)
│   ├── import/        etapas da importação (arquivo, conta, colunas, conferência, histórico)
│   ├── overview/      cartões da Visão geral (mês a mês, despesas por categoria)
│   ├── transactions/  lista, resumo do mês, troca de mês e janela de lançamento
│   └── ui/            componentes do shadcn-vue (npx shadcn-vue@latest add <nome>)
├── composables/       lógica reaproveitada entre telas (movimentações do mês, Visão geral)
├── layouts/           layout com menu lateral (computador) e barra inferior (celular)
├── lib/               cliente do Supabase, formatação pt-BR, valores, datas, totais
│   └── import/        leitura de CSV/OFX, regras de categoria e conferência das linhas
├── router/            rotas e proteção por login
├── services/          leitura e gravação no banco (movimentações, importações, somas)
├── stores/            Pinia (auth, casa, categorias, contas)
└── views/             telas
supabase/
├── migrations/        estrutura do banco (SQL), na ordem em que foi aplicada
└── tests/             teste das regras de acesso
```

As cores e a fonte seguem `identidade/design-guide.md` e estão aplicadas como variáveis em `src/assets/main.css`.
