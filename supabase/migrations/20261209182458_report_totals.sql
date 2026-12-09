-- NitesFinance: somas pra Visão geral (evolução mês a mês e gastos por categoria)
--
-- As somas são feitas no banco: a API devolve no máximo 1000 linhas por consulta, então
-- somar no navegador deixaria movimentações de fora conforme o histórico cresce.
-- Roda com as permissões de quem chama (security invoker): o RLS da casa continua valendo.
-- Transferências (ex: pagamento da fatura) não entram nos totais.

create function public.monthly_totals(p_household_id uuid, p_from date, p_to date)
returns table (month text, income numeric, expense numeric)
language sql
stable
security invoker
set search_path = ''
as $$
  select
    to_char(t.occurred_on, 'YYYY-MM') as month,
    coalesce(sum(t.amount) filter (where t.kind = 'income'), 0) as income,
    coalesce(sum(t.amount) filter (where t.kind = 'expense'), 0) as expense
  from public.transactions t
  where t.household_id = p_household_id
    and t.occurred_on >= p_from
    and t.occurred_on < p_to
    and t.kind in ('income', 'expense')
  group by 1
  order by 1;
$$;

create function public.category_totals(
  p_household_id uuid,
  p_from date,
  p_to date,
  p_kind text default 'expense'
)
returns table (category_id uuid, total numeric, entries bigint)
language sql
stable
security invoker
set search_path = ''
as $$
  select t.category_id, sum(t.amount) as total, count(*) as entries
  from public.transactions t
  where t.household_id = p_household_id
    and t.occurred_on >= p_from
    and t.occurred_on < p_to
    and t.kind = p_kind
  group by t.category_id
  order by total desc;
$$;

revoke all on function public.monthly_totals(uuid, date, date) from public, anon;
grant execute on function public.monthly_totals(uuid, date, date) to authenticated;
revoke all on function public.category_totals(uuid, date, date, text) from public, anon;
grant execute on function public.category_totals(uuid, date, date, text) to authenticated;
