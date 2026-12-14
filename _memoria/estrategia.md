# Estratégia

> O que importa agora. Prioridades, metas, prazos.
> O Claude usa isso pra decidir o que sugerir primeiro e o que adiar.
> Atualize sempre que as prioridades mudarem.

## Fase

Base do app pronta (dezembro de 2026): Vue + Tailwind + shadcn-vue com a identidade verde-água, login com Google via Supabase, banco com RLS. Publicado na Vercel em https://nitesfinance.vercel.app. Acesso só por convite: tela de boas-vindas pra criar a casa e Configurações pra convidar; o Supabase recusa conta nova sem convite (hook hook_require_invite, que precisa estar ligado no painel). Lançamento manual de despesas e receitas pronto (Movimentações com mês, resumo e lista; Visão geral com o resumo do mês). Importação de extrato pronta (CSV, OFX e XLSX, Nubank conta e cartão reconhecidos, conferência antes de gravar, desfazer pelo histórico); falta testar com um extrato real do Nubank. Usando o projeto antigo Ai-invest-finance como referência de estrutura. Visão geral com gráficos pronta (mês a mês dos últimos 6 meses com comparação com o mês anterior, despesas por categoria). Movimentações com filtro (tipo, categoria, conta, origem, repetição) e campo de valor que só recebe números. Despesas recorrentes começadas: caixinha "Repete todo mês" no lançamento e na importação, e tela de Recorrentes com o total que sai por mês e o que falta lançar no mês (ainda não lança sozinho todo mês). Feira pronta (dezembro de 2026): listas de compras do supermercado, várias listas (ex: uma por mês), itens com categoria e quantidade, marcar o que já está no carrinho, atualização ao vivo entre os dois celulares. Orçamento do mês pronto (dezembro de 2026): folha com tudo o que entra e sai, valor previsto, vencimento, marcar como pago (com valor real quando muda), copiar do mês anterior ou começar pelas recorrentes; Importar extrato saiu da barra de baixo do celular (fica no topo). Casa pronta (dezembro de 2026): tarefas de manutenção e coisas pra comprar pra casa (valor de cada, quantidade, link e prioridade), com quanto falta comprar por prioridade; Recorrentes saiu da barra de baixo do celular (fica no topo). Tela de Categorias pronta (dezembro de 2026): adicionar, renomear, arquivar e excluir, com quantas movimentações usam cada uma. Várias casas prontas (dezembro de 2026): quem administra libera o e-mail de outra família (mãe, compadre), que cria a própria casa, separada da nossa. Próximo passo: comparar o orçamento com as movimentações.

## Prioridade principal

Ter logo uma versão simples que registre todas as movimentações da casa (importando extratos e lançando à mão) e mostre pra onde o dinheiro está indo.

## Gargalo atual

Mudança pra começar a vida a dois com orçamento apertado. Precisamos de um bom controle dos gastos pra melhorar a gestão e não passar aperto.

## Escopo da primeira versão

- Login com Google (Supabase), com os dados da casa compartilhados entre os dois
- Importar extratos dos bancos (OFX, CSV ou XLSX)
- Cadastrar despesas e receitas
- Cadastrar despesas recorrentes
- Dashboard com todos os gastos e ganhos
- Comparativo mês a mês

## O que pode esperar

- Integração com Open Finance via agregador (segunda fase: depende do backend e de confirmar custo e condições pra uso pessoal)

## Contexto com prazo

- Mudança em andamento (dezembro de 2026): quanto antes o controle de gastos estiver de pé, melhor.
