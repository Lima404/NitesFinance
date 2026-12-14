-- Teste das regras de acesso (RLS) do NitesFinance.
--
-- Simula três pessoas: A cria a casa, B é convidada, C é alguém de fora que conseguiu logar.
-- No fim, confere a regra de que só cria conta quem tem convite ou liberação de casa pendente.
-- Tudo roda dentro de uma transação e é desfeito no final: o "raise exception" da última
-- linha cancela tudo, inclusive os usuários de teste. O resultado aparece na mensagem de erro.
-- Rodar no SQL Editor do Supabase (ou pelo conector), com o papel padrão (postgres).

do $$
declare
  a uuid := gen_random_uuid();
  b uuid := gen_random_uuid();
  c uuid := gen_random_uuid();
  d uuid := gen_random_uuid();
  h uuid; h2 uuid; hc uuid; cat_a uuid; acc_a uuid; imp_a uuid;
  t1 uuid; t2 uuid; rule uuid;
  sl1 uuid; sl2 uuid;
  n int;
  v text;
  r text := '';
begin
  insert into auth.users (id, email, email_confirmed_at, aud, role, raw_user_meta_data) values
    (a, 'a@teste.dev', now(), 'authenticated', 'authenticated', '{"full_name":"Pessoa A"}'),
    (b, 'b@teste.dev', now(), 'authenticated', 'authenticated', '{"full_name":"Pessoa B"}'),
    (c, 'c@teste.dev', now(), 'authenticated', 'authenticated', '{"full_name":"Pessoa C"}'),
    (d, 'semcasa@teste.dev', now(), 'authenticated', 'authenticated', '{"full_name":"Pessoa D"}');

  -- Quem administra liberou A e C pra criar casa (num projeto com administrador, criar
  -- casa exige liberação). D entrou mas não foi liberada.
  insert into public.household_passes (email) values ('a@teste.dev'), ('c@teste.dev');

  execute 'set local role authenticated';

  -- A cria a casa, uma conta, movimentações e convida B
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  h := public.create_household('Casa de teste');
  select count(*) into n from public.categories;
  r := r || format(E'1. A criou a casa com %s categorias padrão\n', n);
  insert into public.accounts (household_id, name, type) values (h, 'Conta teste', 'checking') returning id into acc_a;
  select id into cat_a from public.categories where kind = 'expense' and name = 'Mercado';
  insert into public.transactions (household_id, kind, amount, occurred_on, description, category_id, account_id)
    values (h, 'expense', 412.35, '2026-12-07', 'Mercado', cat_a, acc_a);
  insert into public.transactions (household_id, kind, amount, occurred_on, description)
    values (h, 'income', 3400, '2026-12-05', 'Salário');
  insert into public.household_invites (household_id, email) values (h, 'b@teste.dev');
  begin
    h2 := public.create_household('Segunda casa');
    r := r || E'2. A criou uma segunda casa: SIM (FALHA)\n';
  exception when others then
    r := r || E'2. A tenta criar uma segunda casa: bloqueado\n';
  end;

  -- C, de fora, não vê nada e não consegue mexer
  perform set_config('request.jwt.claims', json_build_object('sub', c, 'role', 'authenticated')::text, true);
  select count(*) into n from public.transactions;
  r := r || format(E'3. C vê movimentações da casa de A: %s\n', n);
  select count(*) into n from public.households;
  r := r || format(E'4. C vê casas: %s\n', n);
  select count(*) into n from public.household_invites;
  r := r || format(E'5. C vê convites: %s\n', n);
  r := r || format(E'6. C tenta aceitar convite: %s\n', coalesce(public.accept_household_invite()::text, 'nenhum convite'));
  begin
    insert into public.transactions (household_id, kind, amount, occurred_on, description)
      values (h, 'expense', 1, current_date, 'invasão');
    r := r || E'7. C inseriu na casa de A: SIM (FALHA)\n';
  exception when insufficient_privilege then
    r := r || E'7. C tenta inserir na casa de A: bloqueado\n';
  end;
  select count(*) into n from public.monthly_totals(h, '2000-01-01', '2100-01-01');
  r := r || format(E'7a. C vê somas por mês da casa de A: %s\n', n);
  select count(*) into n from public.category_totals(h, '2000-01-01', '2100-01-01');
  r := r || format(E'7b. C vê somas por categoria da casa de A: %s\n', n);
  begin
    insert into public.household_invites (household_id, email) values (h, 'c@teste.dev');
    r := r || E'8. C se convidou pra casa de A: SIM (FALHA)\n';
  exception when insufficient_privilege then
    r := r || E'8. C tenta se convidar pra casa de A: bloqueado\n';
  end;
  update public.transactions set amount = 1 where household_id = h;
  get diagnostics n = row_count;
  r := r || format(E'9. C alterou movimentações de A: %s linhas\n', n);
  delete from public.transactions where household_id = h;
  get diagnostics n = row_count;
  r := r || format(E'10. C apagou movimentações de A: %s linhas\n', n);
  hc := public.create_household('Casa C');
  begin
    insert into public.transactions (household_id, kind, amount, occurred_on, description, category_id)
      values (hc, 'expense', 1, current_date, 'x', cat_a);
    r := r || E'11. C usou categoria da casa de A: SIM (FALHA)\n';
  exception when foreign_key_violation then
    r := r || E'11. C tenta usar categoria da casa de A na própria casa: bloqueado\n';
  end;

  -- B aceita o convite e vê os dados da casa
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  h2 := public.accept_household_invite();
  r := r || format(E'12. B aceitou o convite e entrou na casa certa: %s\n', h2 = h);
  select count(*) into n from public.transactions;
  r := r || format(E'13. B vê movimentações da casa: %s\n', n);
  select count(*) into n from public.household_members;
  r := r || format(E'14. B vê membros da casa: %s\n', n);
  select format(E'15. Resumo mensal visto por B: %s mês(es), receitas %s, despesas %s\n',
                count(*), coalesce(sum(income), 0), coalesce(sum(expense), 0))
    into v
    from public.monthly_summary;
  r := r || v;
  select format(E'15a. Somas por mês vistas por B (Visão geral): %s mês(es), receitas %s, despesas %s\n',
                count(*), coalesce(sum(income), 0), coalesce(sum(expense), 0))
    into v
    from public.monthly_totals(h, '2000-01-01', '2100-01-01');
  r := r || v;

  -- Importação: a mesma linha do extrato não entra duas vezes; desfazer apaga as linhas
  insert into public.imports (household_id, account_id, file_name, file_format)
    values (h, acc_a, 'extrato.ofx', 'ofx') returning id into imp_a;
  insert into public.transactions (household_id, kind, amount, occurred_on, description, account_id, source, import_id, external_id)
    values (h, 'expense', 50, '2026-12-08', 'Padaria', acc_a, 'import', imp_a, 'FITID-1');
  begin
    insert into public.transactions (household_id, kind, amount, occurred_on, description, account_id, source, import_id, external_id)
      values (h, 'expense', 50, '2026-12-08', 'Padaria', acc_a, 'import', imp_a, 'FITID-1');
    r := r || E'16. Mesma linha do extrato importada duas vezes: SIM (FALHA)\n';
  exception when unique_violation then
    r := r || E'16. Mesma linha do extrato importada duas vezes: recusada\n';
  end;
  delete from public.imports where id = imp_a;
  select count(*) into n from public.transactions where import_id is not null;
  r := r || format(E'17. Depois de desfazer a importação, sobraram %s linhas importadas\n', n);

  -- "Repete todo mês" (B, da casa): grava a movimentação e a recorrente juntas
  t1 := public.save_transaction(h, null, 'expense', 1200, '2026-11-05', 'Aluguel', cat_a, null, true, null);
  select recurring_id into rule from public.transactions where id = t1;
  t2 := public.save_transaction(h, null, 'expense', 1250, '2026-12-06', 'Aluguel', cat_a, null, true, rule);
  perform public.save_transaction(h, t1, 'expense', 1100, '2026-11-05', 'Aluguel', cat_a, null, true, null);
  select format(E'17a. Duas ocorrências do aluguel: %s recorrente, valor %s (o do mês mais recente)\n',
                count(*), max(amount))
    into v from public.recurring_transactions where household_id = h;
  r := r || v;
  perform public.save_transaction(h, t2, 'expense', 1250, '2026-12-06', 'Aluguel', cat_a, null, false, null);
  select format(E'17b. Desmarcar "Repete todo mês": recorrente ativa=%s\n', active)
    into v from public.recurring_transactions where id = rule;
  r := r || v;
  perform public.import_transactions(acc_a, 'extrato.csv', 'csv', jsonb_build_array(
    jsonb_build_object('kind','expense','amount',55.9,'occurred_on','2026-11-10','description','NETFLIX.COM','external_id','r1','recurring',true),
    jsonb_build_object('kind','expense','amount',59.9,'occurred_on','2026-12-10','description','Netflix.com','external_id','r2','recurring',true),
    jsonb_build_object('kind','transfer','amount',900,'occurred_on','2026-12-12','description','Fatura','external_id','r3','recurring',true)
  ));
  select format(E'17c. Importação com dois Netflix marcados: %s recorrente(s) nova(s); transferência ligada: %s\n',
                (select count(*) from public.recurring_transactions where description ilike 'netflix%'),
                (select count(*) from public.transactions where kind = 'transfer' and recurring_id is not null))
    into v;
  r := r || v;
  perform set_config('request.jwt.claims', json_build_object('sub', c, 'role', 'authenticated')::text, true);
  select count(*) into n from public.recurring_transactions;
  r := r || format(E'17d. C vê recorrentes da casa: %s\n', n);
  begin
    perform public.save_transaction(h, null, 'expense', 1, current_date, 'invasão', null, null, true, rule);
    r := r || E'17e. C gravou com "Repete todo mês" na casa: SIM (FALHA)\n';
  exception when insufficient_privilege then
    r := r || E'17e. C tenta gravar com "Repete todo mês" na casa: bloqueado\n';
  end;
  begin
    perform public.save_transaction(h, t1, 'expense', 1, current_date, 'invasão', null, null, false, null);
    r := r || E'17f. C editou movimentação da casa: SIM (FALHA)\n';
  exception when sqlstate 'P0002' then
    r := r || E'17f. C tenta editar movimentação da casa: não encontrada\n';
  end;

  -- Feira (listas de compras): B, da casa, cria, copia e marca; C não vê nem mexe
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  sl1 := public.create_shopping_list(h, '  Feira de teste  ');
  insert into public.shopping_items (household_id, list_id, name, category, quantity, unit, checked, checked_at)
  values (h, sl1, 'Arroz', 'Mercearia', 5, 'kg', true, now()),
         (h, sl1, 'Banana', 'Hortifrúti', 1.5, 'kg', false, null);
  sl2 := public.create_shopping_list(h, 'Cópia', sl1);
  select format(E'17g. Lista nova com nome aparado: %s; cópia com %s itens, %s marcados (esperado 2 e 0)\n',
                (select name from public.shopping_lists where id = sl1),
                count(*), count(*) filter (where checked))
    from public.shopping_items where list_id = sl2
    into v;
  r := r || v;
  begin
    insert into public.shopping_items (household_id, list_id, name, quantity) values (h, sl1, 'X', 0);
    r := r || E'17h. Item com quantidade 0: ACEITO (FALHA)\n';
  exception when check_violation then
    r := r || E'17h. Item com quantidade 0: recusado\n';
  end;
  delete from public.shopping_lists where id = sl1;
  select count(*) into n from public.shopping_items where list_id = sl1;
  r := r || format(E'17i. Itens que sobraram da lista excluída: %s\n', n);
  perform set_config('request.jwt.claims', json_build_object('sub', c, 'role', 'authenticated')::text, true);
  select count(*) into n from public.shopping_items where list_id = sl2;
  r := r || format(E'17j. C vê itens da feira da casa: %s\n', n);
  update public.shopping_items set checked = true where list_id = sl2;
  get diagnostics n = row_count;
  r := r || format(E'17k. C marcou itens da feira da casa: %s\n', n);
  begin
    perform public.create_shopping_list(h, 'Invasão');
    r := r || E'17l. C criou lista na casa: SIM (FALHA)\n';
  exception when insufficient_privilege then
    r := r || E'17l. C tenta criar lista na casa: bloqueado\n';
  end;

  -- Orçamento do mês
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  insert into public.budget_entries (household_id, month, kind, description, amount, due_day, paid, paid_at, paid_amount)
  values (h, '2026-11-01', 'income', 'Salário', 5000, 5, true, now(), null),
         (h, '2026-11-01', 'expense', 'Luz', 200, 10, true, now(), 230);
  n := public.fill_budget_month(h, '2026-12-15', '2026-11-20');
  r := r || format(E'17m. Copiou %s linhas pro mês seguinte; em aberto: %s; valor real copiado: %s (esperado 2, 2, 0)\n',
    n,
    (select count(*) from public.budget_entries where household_id = h and month = '2026-12-01' and not paid),
    (select count(*) from public.budget_entries where household_id = h and month = '2026-12-01' and paid_amount is not null));
  begin
    insert into public.budget_entries (household_id, month, kind, description, amount)
    values (h, '2026-12-05', 'expense', 'X', 10);
    r := r || E'17n. Mês que não é dia 1º: ACEITO (FALHA)\n';
  exception when check_violation then
    r := r || E'17n. Mês que não é dia 1º: recusado\n';
  end;
  begin
    insert into public.budget_entries (household_id, month, kind, description, amount, due_day)
    values (h, '2026-12-01', 'expense', 'X', 10, 32);
    r := r || E'17o. Vencimento dia 32: ACEITO (FALHA)\n';
  exception when check_violation then
    r := r || E'17o. Vencimento dia 32: recusado\n';
  end;
  perform set_config('request.jwt.claims', json_build_object('sub', c, 'role', 'authenticated')::text, true);
  select count(*) into n from public.budget_entries where household_id = h;
  r := r || format(E'17p. C vê linhas do orçamento da casa: %s\n', n);
  update public.budget_entries set paid = true where household_id = h;
  get diagnostics n = row_count;
  r := r || format(E'17q. C marcou linhas do orçamento da casa: %s\n', n);
  -- C não enxerga as linhas da casa: a cópia não acha nada pra copiar.
  n := public.fill_budget_month(h, '2027-01-01', '2026-12-01');
  r := r || format(E'17r. Linhas que C conseguiu copiar no orçamento da casa: %s\n', n);

  -- Casa: tarefas e compras
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  insert into public.home_items (household_id, kind, title) values (h, 'task', 'Trocar tomada');
  insert into public.home_items (household_id, kind, title, price, quantity, url, priority)
  values (h, 'purchase', 'Varal', 89.9, 2, 'https://loja.com.br/varal', 'high');
  r := r || E'17s. B cadastrou tarefa e compra: ok\n';
  begin
    insert into public.home_items (household_id, kind, title, priority) values (h, 'purchase', 'Sem valor', 'low');
    r := r || E'17t. Compra sem valor: ACEITA (FALHA)\n';
  exception when check_violation then
    r := r || E'17t. Compra sem valor: recusada\n';
  end;
  begin
    insert into public.home_items (household_id, kind, title, price, priority)
    values (h, 'purchase', 'Link ruim', 10, 'low');
    update public.home_items set url = 'javascript:alert(1)' where household_id = h and title = 'Link ruim';
    r := r || E'17u. Link que não é site: ACEITO (FALHA)\n';
  exception when check_violation then
    r := r || E'17u. Link que não é site: recusado\n';
  end;
  perform set_config('request.jwt.claims', json_build_object('sub', c, 'role', 'authenticated')::text, true);
  select count(*) into n from public.home_items where household_id = h;
  r := r || format(E'17v. C vê itens da Casa: %s\n', n);
  update public.home_items set done = true where household_id = h;
  get diagnostics n = row_count;
  r := r || format(E'17w. C marcou itens da Casa: %s\n', n);

  -- Casas novas só com liberação, e só quem administra libera
  perform set_config('request.jwt.claims', json_build_object('sub', d, 'role', 'authenticated')::text, true);
  begin
    perform public.create_household('Casa de D');
    r := r || E'17x. D criou uma casa sem liberação: SIM (FALHA)\n';
  exception when others then
    r := r || format(E'17x. D tenta criar uma casa sem liberação: bloqueado (%s)\n', sqlerrm);
  end;
  perform set_config('request.jwt.claims', json_build_object('sub', c, 'role', 'authenticated')::text, true);
  select count(*) into n from public.household_passes;
  r := r || format(E'17y. C (não administra) vê liberações: %s\n', n);
  begin
    insert into public.household_passes (email) values ('amigo@teste.dev');
    r := r || E'17z. C liberou uma casa: SIM (FALHA)\n';
  exception when insufficient_privilege then
    r := r || E'17z. C tenta liberar uma casa: bloqueado\n';
  end;
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  select count(*) into n from public.app_admins;
  r := r || format(E'17za. A (não administra) se vê como administradora: %s\n', n);

  -- Conta nova só com convite (função chamada pelo Supabase Auth antes de criar a conta)
  begin
    perform public.hook_require_invite('{"user":{"email":"x@teste.dev"}}');
    r := r || E'18. O app chamou a função do convite: SIM (FALHA)\n';
  exception when insufficient_privilege then
    r := r || E'18. O app tenta chamar a função do convite: bloqueado\n';
  end;
  execute 'reset role';
  insert into public.household_invites (household_id, email, invited_by) values (h, 'd@teste.dev', a);
  r := r || format(E'19. Conta nova sem convite: %s\n',
    case when public.hook_require_invite('{"user":{"email":"c@teste.dev"}}') ? 'error'
         then 'recusada' else 'ACEITA (FALHA)' end);
  r := r || format(E'20. Conta nova com convite já usado: %s\n',
    case when public.hook_require_invite('{"user":{"email":"b@teste.dev"}}') ? 'error'
         then 'recusada' else 'ACEITA (FALHA)' end);
  r := r || format(E'21. Conta nova com convite pendente (e-mail com maiúsculas e espaços): %s\n',
    case when public.hook_require_invite('{"user":{"email":" D@Teste.dev "}}') = '{}'::jsonb
         then 'aceita' else 'RECUSADA (FALHA)' end);

  insert into public.household_passes (email) values ('e@teste.dev');
  r := r || format(E'22. Conta nova com liberação de casa pendente: %s\n',
    case when public.hook_require_invite('{"user":{"email":"e@teste.dev"}}') = '{}'::jsonb
         then 'aceita' else 'RECUSADA (FALHA)' end);
  r := r || format(E'23. Conta nova com liberação já usada (A): %s\n',
    case when public.hook_require_invite('{"user":{"email":"a@teste.dev"}}') ? 'error'
         then 'recusada' else 'ACEITA (FALHA)' end);

  raise exception E'RESULTADO DOS TESTES (tudo desfeito):\n%', r;
end $$;
