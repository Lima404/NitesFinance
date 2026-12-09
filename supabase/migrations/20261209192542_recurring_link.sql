-- NitesFinance: "Repete todo mês" ao lançar ou importar uma movimentação
--
-- A movimentação marcada fica ligada a uma despesa (ou receita) recorrente pelo recurring_id.
-- Se o app indicar uma recorrente que já existe (mesma descrição), liga a ela; se não, cria uma.
-- Valor, dia e categoria da recorrente seguem a ocorrência mais recente: importar um extrato
-- antigo não muda a regra. Tudo roda com as permissões de quem chama (security invoker), então
-- o RLS da casa continua valendo.

-- Liga a uma recorrente existente da casa ou cria uma nova. Devolve o id da recorrente.
-- p_rename: atualiza a descrição da recorrente (vem do formulário; a do extrato é texto do banco).
create function private.link_recurring(
  p_household_id uuid,
  p_recurring_id uuid,
  p_kind text,
  p_amount numeric,
  p_occurred_on date,
  p_description text,
  p_category_id uuid,
  p_account_id uuid,
  p_transaction_id uuid,
  p_rename boolean
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id uuid;
begin
  select r.id into v_id
    from public.recurring_transactions r
   where r.id = p_recurring_id
     and r.household_id = p_household_id;

  if v_id is null then
    insert into public.recurring_transactions (
      household_id, description, kind, amount, day_of_month, category_id, account_id, starts_on
    )
    values (
      p_household_id, left(trim(p_description), 120), p_kind, p_amount,
      extract(day from p_occurred_on)::smallint, p_category_id, p_account_id, p_occurred_on
    )
    returning id into v_id;
    return v_id;
  end if;

  -- Marcar de novo uma recorrente parada volta a repetir.
  update public.recurring_transactions r
     set active = true,
         ends_on = null,
         starts_on = least(r.starts_on, p_occurred_on)
   where r.id = v_id;

  update public.recurring_transactions r
     set description = case when p_rename then left(trim(p_description), 120) else r.description end,
         kind = p_kind,
         amount = p_amount,
         day_of_month = extract(day from p_occurred_on)::smallint,
         category_id = p_category_id,
         account_id = coalesce(p_account_id, r.account_id)
   where r.id = v_id
     and not exists (
       select 1
         from public.transactions t
        where t.recurring_id = v_id
          and t.occurred_on > p_occurred_on
          and t.id is distinct from p_transaction_id
     );

  return v_id;
end;
$$;

revoke all on function private.link_recurring(uuid, uuid, text, numeric, date, text, uuid, uuid, uuid, boolean) from public, anon;
grant execute on function private.link_recurring(uuid, uuid, text, numeric, date, text, uuid, uuid, uuid, boolean) to authenticated;

-- Cria (p_transaction_id nulo) ou edita uma movimentação, cuidando do "Repete todo mês" junto:
-- ou grava as duas coisas, ou nada. Desmarcar tira a recorrente da lista (fica parada).
-- p_recurring_id: recorrente com a mesma descrição que o app encontrou (opcional).
create function public.save_transaction(
  p_household_id uuid,
  p_transaction_id uuid,
  p_kind text,
  p_amount numeric,
  p_occurred_on date,
  p_description text,
  p_category_id uuid,
  p_notes text,
  p_recurring boolean,
  p_recurring_id uuid
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_current uuid;
  v_account uuid;
  v_recurring uuid;
  v_id uuid;
begin
  if p_transaction_id is not null then
    select t.recurring_id, t.account_id into v_current, v_account
      from public.transactions t
     where t.id = p_transaction_id
       and t.household_id = p_household_id;
    if not found then
      raise exception 'Movimentação não encontrada.' using errcode = 'P0002';
    end if;
  end if;

  if p_recurring and p_kind in ('expense', 'income') then
    v_recurring := private.link_recurring(
      p_household_id, coalesce(v_current, p_recurring_id), p_kind, p_amount, p_occurred_on,
      p_description, p_category_id, v_account, p_transaction_id, true
    );
  elsif v_current is not null then
    update public.recurring_transactions set active = false where id = v_current;
  end if;

  if p_transaction_id is null then
    insert into public.transactions (
      household_id, kind, amount, occurred_on, description, category_id, notes, source, recurring_id
    )
    values (
      p_household_id, p_kind, p_amount, p_occurred_on, trim(p_description), p_category_id,
      p_notes, 'manual', v_recurring
    )
    returning id into v_id;
  else
    update public.transactions
       set kind = p_kind,
           amount = p_amount,
           occurred_on = p_occurred_on,
           description = trim(p_description),
           category_id = p_category_id,
           notes = p_notes,
           recurring_id = v_recurring
     where id = p_transaction_id
    returning id into v_id;
  end if;

  return v_id;
end;
$$;

revoke all on function public.save_transaction(uuid, uuid, text, numeric, date, text, uuid, text, boolean, uuid) from public, anon;
grant execute on function public.save_transaction(uuid, uuid, text, numeric, date, text, uuid, text, boolean, uuid) to authenticated;

-- Importação: cada linha pode vir com "recurring" (e "recurring_id", quando o app já achou a
-- recorrente). Linhas marcadas com a mesma descrição e sem recorrente indicada viram uma só.
--
-- p_rows: [{ "kind", "amount", "occurred_on", "description", "category_id", "external_id",
--            "recurring", "recurring_id" }]
-- Devolve: { "import_id", "imported", "skipped" }. Se nada for novo, não cria a importação.
create or replace function public.import_transactions(
  p_account_id uuid,
  p_file_name text,
  p_file_format text,
  p_rows jsonb
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_household_id uuid;
  v_import_id uuid;
  v_total integer;
  v_imported integer;
  v_links jsonb := '{}'::jsonb;
  v_row record;
begin
  select a.household_id into v_household_id
    from public.accounts a
   where a.id = p_account_id;
  if v_household_id is null then
    raise exception 'Conta não encontrada.' using errcode = 'P0002';
  end if;

  if jsonb_typeof(p_rows) is distinct from 'array' then
    raise exception 'Lista de movimentações inválida.' using errcode = '22023';
  end if;
  v_total := jsonb_array_length(p_rows);
  if v_total = 0 or v_total > 5000 then
    raise exception 'A importação precisa ter entre 1 e 5000 movimentações.' using errcode = '22023';
  end if;

  insert into public.imports (household_id, account_id, file_name, file_format, total_rows)
  values (v_household_id, p_account_id, left(p_file_name, 200), p_file_format, v_total)
  returning id into v_import_id;

  -- Uma ligação por recorrente indicada, ou por tipo + descrição, usando a linha mais recente.
  for v_row in
    select distinct on (link_key) *
      from (
        select coalesce(r.recurring_id::text, r.kind || '|' || lower(trim(r.description))) as link_key,
               r.recurring_id, r.kind, r.amount, r.occurred_on, r.description, r.category_id
          from jsonb_to_recordset(p_rows) as r (
            kind text, amount numeric, occurred_on date, description text,
            category_id uuid, recurring boolean, recurring_id uuid
          )
         where r.recurring and r.kind in ('expense', 'income')
      ) marked
     order by link_key, occurred_on desc
  loop
    v_links := v_links || jsonb_build_object(
      v_row.link_key,
      private.link_recurring(
        v_household_id, v_row.recurring_id, v_row.kind, v_row.amount, v_row.occurred_on,
        v_row.description, v_row.category_id, p_account_id, null, false
      )
    );
  end loop;

  insert into public.transactions (
    household_id, kind, amount, occurred_on, description, category_id,
    account_id, source, import_id, external_id, recurring_id
  )
  select v_household_id, r.kind, r.amount, r.occurred_on, r.description, r.category_id,
         p_account_id, 'import', v_import_id, r.external_id,
         case when r.recurring and r.kind in ('expense', 'income') then
           (v_links ->> coalesce(r.recurring_id::text, r.kind || '|' || lower(trim(r.description))))::uuid
         end
    from jsonb_to_recordset(p_rows) as r (
      kind text, amount numeric, occurred_on date, description text,
      category_id uuid, external_id text, recurring boolean, recurring_id uuid
    )
  on conflict (account_id, external_id) where external_id is not null do nothing;
  get diagnostics v_imported = row_count;

  if v_imported = 0 then
    delete from public.imports where id = v_import_id;
    v_import_id := null;
  else
    update public.imports set imported_rows = v_imported where id = v_import_id;
  end if;

  return jsonb_build_object(
    'import_id', v_import_id,
    'imported', v_imported,
    'skipped', v_total - v_imported
  );
end;
$$;
