# NitesFinance — MazyOS

> Molde de criador solo adaptado pra um projeto pessoal de software.

## O que é esse workspace

Projeto pessoal: sistema web de gestão financeira da casa, pra mim e minha noiva. Aqui fica o código do app e a memória do projeto.

**Estrutura de pastas:**
- `src/` — código do app (Vue). Detalhes da estrutura e comandos no `README.md`
- `supabase/migrations/` — estrutura do banco, uma migração por mudança (versionada no git)
- `supabase/tests/rls_check.sql` — teste das regras de acesso (roda e desfaz tudo)
- `_memoria/` — o que é o projeto, tom dos textos, prioridades atuais
- `identidade/` — cores, fontes e logo do app (direção A, verde-água)
- `dados/` — extratos bancários reais pra testar a importação (fora do git)
- `saidas/` — análises e documentos pontuais
- `scripts/` — utilitários
- `marketing/` — vem do MazyOS, não é usado nesse projeto

## Quem sou

Desenvolvo o NitesFinance sozinho, pra uso meu e da minha noiva. Estamos nos mudando pra começar a vida a dois e precisamos controlar bem os gastos num começo financeiramente apertado.

## O que o sistema faz (primeira versão)

- Login com Google, com os dados da casa compartilhados entre nós dois
- Importação de extratos dos bancos (OFX, CSV ou XLSX)
- Cadastro de despesas e receitas
- Despesas recorrentes
- Orçamento do mês (entradas e saídas planejadas, marcadas à mão quando pagas)
- Listas de compras do supermercado (Feira)
- Casa: tarefas de manutenção e coisas pra comprar pra casa (valor e prioridade)
- Dashboard com todos os gastos e ganhos
- Comparativo mês a mês

Depois: Open Finance via agregador (Pluggy, Belvo ou similar), chamado pelo backend.

## Usuários

Nós dois, cada um com login Google, vendo os mesmos dados da casa. Outras famílias (ex: mãe, compadre) podem usar com a casa delas, separada da nossa, depois de liberadas. Não é produto comercial.

## Stack

- **Front:** Vue 3 + TypeScript, Pinia, Tailwind CSS, shadcn-vue, ApexCharts
- **Backend:** Supabase (Postgres, autenticação com Google, Edge Functions quando precisar de chave secreta)

## Tom do app

Português do Brasil, sem emoji, sem tom de bronca. Simples e fácil de usar. Detalhes em `_memoria/preferencias.md`.

## Comandos

- `npm run dev` — desenvolvimento (precisa do `.env`, modelo em `.env.example`)
- `npm run build` — checagem de tipos + build
- `npm run test:unit -- --run` — testes
- `npm run lint` — oxlint + ESLint

## Regras do sistema

- Telas novas entram como rota filha do `AppLayout` em `src/router/index.ts` e no menu em `src/layouts/navigation.ts` (`navItems` pras telas do dia a dia, que aparecem na barra de baixo do celular, no máximo 5; `secondaryNavItems` pras de ajuste, como Configurações, que viram ícone no topo do celular, ou ficam no menu da conta com `mobileHeader: false`).
- Acesso só por convite: o Supabase recusa conta nova sem convite pendente (hook *Before User Created* → `public.hook_require_invite`, ligado no painel). Não desligar *Allow new users to sign up*, senão o convite também para de funcionar. Logado sem casa cai em `/boas-vindas`; quem foi convidado entra na casa sozinho (`stores/household.ts`).
- Várias casas: cada família tem a sua, separada pelo `household_id`. Casa nova só com liberação (`household_passes`), dada por quem está em `app_admins` (cartão "Liberar uma casa nova" em Configurações); `create_household` gasta a liberação. Quem administra nunca vê dados de outra casa. Função nova `security definer` tem que checar a casa de quem chama.
- Publicar: `npx vercel deploy --prod` nesta pasta. O `.vercelignore` é uma lista do que pode subir (só o código do app); arquivo novo na raiz que o build precise tem que ser liberado lá.
- Componentes do shadcn-vue se adicionam com `npx shadcn-vue@latest add <nome>`. Cores sempre pelas variáveis do tema (`bg-primary`, `text-muted-foreground`...), nunca hex solto.
- ApexCharts é importado sob demanda na tela que tem gráfico (`defineAsyncComponent`), nunca registrado no app inteiro (pesa ~1 MB).
- Dinheiro e datas sempre por `src/lib/format.ts`. Valor digitado pela pessoa passa por `parseAmount` (`src/lib/money.ts`); "hoje" e "mês atual" vêm de `src/lib/dates.ts`, no horário de Brasília. Somas em centavos (`toCents`), nunca somando reais direto.
- Leitura e gravação no banco ficam em `src/services/`; as telas não chamam `supabase.from(...)` de movimentação direto.
- Somas pra gráfico e relatório são feitas no banco (funções `monthly_totals`, `category_totals`): a API devolve no máximo 1000 linhas por consulta. Cor nova de gráfico passa pelo validador da skill `dataviz` antes de entrar no tema.
- Banco: toda mudança vira um arquivo em `supabase/migrations/<versão>_<nome>.sql`, aplicado no Supabase com o mesmo conteúdo (a versão é a que o Supabase registrar). Depois, gerar de novo `src/types/database.ts` e rodar o `supabase/tests/rls_check.sql`.
- Toda tabela nova tem `household_id`, RLS ligado e política usando `private.is_household_member(household_id)`. Referências entre tabelas da casa usam chave composta `(id, household_id)`, pra nada apontar pra dado de outra casa.
- Valores sempre positivos em `amount`; o `kind` diz se é despesa, receita ou transferência. Transferência (ex: pagar a fatura do cartão) não entra nos totais.
- Recorrentes: "Repete todo mês" liga a movimentação a uma linha de `recurring_transactions` pelo `recurring_id`. Criar ou editar movimentação passa pela função `save_transaction` (nunca insert/update direto), e a importação pela `import_transactions`: as duas cuidam da ligação no banco, junto com a gravação. O app só indica a recorrente que já existe com a mesma descrição (`src/lib/recurring.ts`), pra não duplicar.
- Orçamento: `budget_entries`, sem ligação com as movimentações (é o planejamento, marcado à mão). Mês vazio começa pela função `fill_budget_month` (copia outro mês ou usa as recorrentes). Valor real diferente do previsto vai em `paid_amount`; somas em `src/lib/budget.ts`.
- Feira (listas de compras): `shopping_lists` e `shopping_items`, sem ligação com as movimentações. Lista nova passa pela função `create_shopping_list` (que também copia itens de outra lista). `shopping_items` está na publicação `supabase_realtime`: a tela da lista escuta as mudanças (`watchShoppingItems` em `src/services/shopping.ts`) e recarrega os itens. Cada item tem `store` (onde comprar, valores fixos no `check` da coluna e em `SHOPPING_STORES`).
- Casa: `home_items`, sem ligação com as movimentações. `kind` = `task` (só o título) ou `purchase` (valor de cada e prioridade obrigatórios; quantidade e link opcionais). O `check` `home_items_purchase_fields` garante isso no banco; regras e somas em `src/lib/home.ts`.
- Importação: o arquivo é lido no navegador (`src/lib/import/`) e gravado pela função `import_transactions` (tudo ou nada). Toda linha importada tem conta e `external_id` (o do banco ou gerado da linha), e o índice único `(account_id, external_id)` impede repetir. Planilha do Excel (.xlsx) vira linhas de texto em `src/lib/import/xlsx.ts` (carregado só quando chega uma planilha) e segue o mesmo caminho do CSV; .xls antigo não é aceito. Layout novo de banco: perfil em `src/lib/import/csv.ts` com teste usando dados fictícios.

- Extratos bancários reais ficam em `dados/` (ignorado pelo git) e nunca vão pro repositório. Arquivos de exemplo pra teste usam dados fictícios.
- Chaves ficam no `.env` (ignorado pelo git). No front vai só a chave pública do Supabase; a `service_role` nunca entra no código do Vue.
- Toda tabela no Supabase com RLS ligado, liberando acesso só pros dois usuários da casa.
- Serviços que usam chave secreta (ex: agregador de Open Finance) são chamados pelo backend, nunca pelo front.
- Valores em reais e datas no padrão brasileiro.

## Ferramentas conectadas

- [x] Vercel: projeto **nitesfinance** (conta lima404), no ar em https://nitesfinance.vercel.app. Deploy pela CLI; o repositório do GitHub ainda não está conectado (pra publicar a cada push: `npx vercel git connect`).
- [x] Supabase: projeto **NitesFinance** (ref `bnjhfezkwhzzgiulzzwy`, região `sa-east-1`), na organização **Nites** (plano Free). O conector do Claude está autorizado só pra organização Nites; BARBOS e Atreides ficam na Lima404's Org (Pro) e não aparecem por aqui.
