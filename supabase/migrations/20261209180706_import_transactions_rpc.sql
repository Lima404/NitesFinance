-- NitesFinance: gravar uma importação de extrato de uma vez só
--
-- Cria o registro da importação e as movimentações numa única transação: ou entra tudo,
-- ou nada. Linhas que já foram importadas antes na mesma conta (mesmo external_id) são
-- puladas sem erro. Roda com as permissões de quem chama (security invoker), então as
-- regras de RLS da casa continuam valendo: só dá pra importar numa conta da própria casa.
--
-- p_rows: [{ "kind", "amount", "occurred_on", "description", "category_id", "external_id" }]
-- Devolve: { "import_id", "imported", "skipped" }. Se nada for novo, não cria a importação.

create function public.import_transactions(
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

  insert into public.transactions (
    household_id, kind, amount, occurred_on, description, category_id,
    account_id, source, import_id, external_id
  )
  select v_household_id, r.kind, r.amount, r.occurred_on, r.description, r.category_id,
         p_account_id, 'import', v_import_id, r.external_id
    from jsonb_to_recordset(p_rows) as r (
      kind text, amount numeric, occurred_on date, description text,
      category_id uuid, external_id text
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

revoke all on function public.import_transactions(uuid, text, text, jsonb) from public, anon;
grant execute on function public.import_transactions(uuid, text, text, jsonb) to authenticated;
