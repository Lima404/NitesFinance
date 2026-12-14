-- Orçamento do mês: tudo o que a casa espera receber e pagar, linha por linha.
-- Não depende das movimentações: é o planejamento, marcado à mão quando paga ou recebe.

create table public.budget_entries (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  -- Sempre o dia 1º do mês ("2026-12-01").
  month date not null check (extract(day from month) = 1),
  kind text not null check (kind in ('expense', 'income')),
  description text not null check (char_length(trim(description)) between 1 and 120),
  -- Valor previsto.
  amount numeric(14, 2) not null check (amount > 0),
  -- Valor que saiu ou entrou de fato, quando foi diferente do previsto.
  paid_amount numeric(14, 2) check (paid_amount > 0),
  due_day smallint check (due_day between 1 and 31),
  category_id uuid,
  paid boolean not null default false,
  paid_at timestamptz,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, household_id),
  foreign key (category_id, household_id)
    references public.categories (id, household_id) on delete set null (category_id)
);

create index budget_entries_household_month_idx on public.budget_entries (household_id, month);
create index budget_entries_category_idx on public.budget_entries (category_id, household_id);

create trigger budget_entries_set_updated_at before update on public.budget_entries
  for each row execute function private.set_updated_at();

grant select, insert, update, delete on public.budget_entries to authenticated;

alter table public.budget_entries enable row level security;

create policy "membros gerenciam o orçamento" on public.budget_entries
  for all to authenticated
  using (private.is_household_member(household_id))
  with check (private.is_household_member(household_id));

-- Começa o orçamento de um mês. Com p_copy_from (dia 1º de outro mês), copia as linhas daquele
-- mês, todas em aberto. Sem p_copy_from, usa as recorrentes ativas no mês.
-- Devolve quantas linhas entraram.
create function public.fill_budget_month(
  p_household_id uuid,
  p_month date,
  p_copy_from date default null
)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_month date := date_trunc('month', p_month)::date;
  v_count integer;
begin
  if p_copy_from is not null then
    insert into public.budget_entries
      (household_id, month, kind, description, amount, due_day, category_id)
    select p_household_id, v_month, e.kind, e.description, e.amount, e.due_day, e.category_id
      from public.budget_entries e
     where e.household_id = p_household_id
       and e.month = date_trunc('month', p_copy_from)::date
     order by e.created_at;
  else
    insert into public.budget_entries
      (household_id, month, kind, description, amount, due_day, category_id)
    select p_household_id, v_month, r.kind, r.description, r.amount, r.day_of_month, r.category_id
      from public.recurring_transactions r
     where r.household_id = p_household_id
       and r.active
       and r.starts_on < (v_month + interval '1 month')::date
       and (r.ends_on is null or r.ends_on >= v_month)
     order by r.kind desc, r.day_of_month;
  end if;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke execute on function public.fill_budget_month(uuid, date, date) from public, anon;
grant execute on function public.fill_budget_month(uuid, date, date) to authenticated;
