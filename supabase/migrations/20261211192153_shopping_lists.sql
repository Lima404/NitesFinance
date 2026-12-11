-- NitesFinance: listas de compras do supermercado (Feira)
--
-- A casa pode ter várias listas (ex: uma por mês). Cada item tem nome, seção do mercado
-- (categoria), quantidade e unidade. Marcar o item quer dizer que ele já está no carrinho.
-- Os itens entram no Realtime pra que, no mercado, o que um marca apareça no celular do outro.

create table public.shopping_lists (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 80),
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  unique (id, household_id)
);

create index shopping_lists_household_id_idx on public.shopping_lists (household_id, created_at desc);

create table public.shopping_items (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  list_id uuid not null,
  name text not null check (char_length(trim(name)) between 1 and 80),
  category text not null default 'Outros' check (char_length(trim(category)) between 1 and 40),
  quantity numeric(10, 3) not null default 1 check (quantity > 0),
  unit text not null default 'un' check (unit in ('un', 'kg', 'g', 'l', 'ml', 'pct', 'cx', 'dz')),
  checked boolean not null default false,
  checked_at timestamptz,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  foreign key (list_id, household_id)
    references public.shopping_lists (id, household_id) on delete cascade
);

create index shopping_items_list_idx on public.shopping_items (list_id, household_id);
create index shopping_items_household_id_idx on public.shopping_items (household_id);

grant select, insert, update, delete on public.shopping_lists, public.shopping_items to authenticated;

alter table public.shopping_lists enable row level security;
alter table public.shopping_items enable row level security;

create policy "membros gerenciam as listas de compras" on public.shopping_lists
  for all to authenticated
  using (private.is_household_member(household_id))
  with check (private.is_household_member(household_id));
create policy "membros gerenciam os itens das listas" on public.shopping_items
  for all to authenticated
  using (private.is_household_member(household_id))
  with check (private.is_household_member(household_id));

-- Cria uma lista. Com p_copy_from, já começa com os itens daquela lista, todos desmarcados.
create function public.create_shopping_list(
  p_household_id uuid,
  p_name text,
  p_copy_from uuid default null
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id uuid;
begin
  insert into public.shopping_lists (household_id, name)
  values (p_household_id, left(trim(p_name), 80))
  returning id into v_id;

  if p_copy_from is not null then
    insert into public.shopping_items (household_id, list_id, name, category, quantity, unit, created_at)
    select p_household_id, v_id, i.name, i.category, i.quantity, i.unit, i.created_at
      from public.shopping_items i
     where i.list_id = p_copy_from
       and i.household_id = p_household_id;
  end if;

  return v_id;
end;
$$;

revoke execute on function public.create_shopping_list(uuid, text, uuid) from public, anon;
grant execute on function public.create_shopping_list(uuid, text, uuid) to authenticated;

alter publication supabase_realtime add table public.shopping_items;
