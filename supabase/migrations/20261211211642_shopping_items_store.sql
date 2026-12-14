-- Onde cada item vai ser comprado: supermercado, Mega Kilão, feira ou na bodega do vô.
alter table public.shopping_items
  add column store text not null default 'supermercado'
  constraint shopping_items_store_check check (store in ('supermercado', 'mega_kilao', 'feira', 'vo'));

-- Copiar uma lista leva também o lugar de cada item.
create or replace function public.create_shopping_list(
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
    insert into public.shopping_items (household_id, list_id, name, category, quantity, unit, store, created_at)
    select p_household_id, v_id, i.name, i.category, i.quantity, i.unit, i.store, i.created_at
      from public.shopping_items i
     where i.list_id = p_copy_from
       and i.household_id = p_household_id;
  end if;

  return v_id;
end;
$$;

revoke execute on function public.create_shopping_list(uuid, text, uuid) from public, anon;
grant execute on function public.create_shopping_list(uuid, text, uuid) to authenticated;
