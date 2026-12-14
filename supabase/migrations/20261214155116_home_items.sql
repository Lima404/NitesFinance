-- Casa: tarefas de manutenção (trocar tomada, resistência do chuveiro) e coisas pra comprar
-- (gela-água, fruteira, varal). Uma tabela só, separada pelo kind. Sem ligação com as movimentações.

create table public.home_items (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  kind text not null check (kind in ('task', 'purchase')),
  title text not null check (char_length(trim(title)) between 1 and 120),
  -- Só compras: valor de cada unidade (obrigatório), quantidade e link (opcionais), prioridade (obrigatória).
  price numeric(14, 2) check (price > 0),
  quantity smallint check (quantity between 1 and 999),
  url text check (char_length(url) <= 2000 and url ~* '^https?://[^\s]+$'),
  priority text check (priority in ('high', 'medium', 'low')),
  done boolean not null default false,
  done_at timestamptz,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, household_id),
  constraint home_items_purchase_fields check (
    case kind
      when 'purchase' then price is not null and priority is not null
      else price is null and quantity is null and url is null and priority is null
    end
  )
);

create index home_items_household_kind_idx on public.home_items (household_id, kind);

create trigger home_items_set_updated_at before update on public.home_items
  for each row execute function private.set_updated_at();

grant select, insert, update, delete on public.home_items to authenticated;

alter table public.home_items enable row level security;

create policy "membros gerenciam a casa" on public.home_items
  for all to authenticated
  using (private.is_household_member(household_id))
  with check (private.is_household_member(household_id));
