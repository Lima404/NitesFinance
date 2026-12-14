-- NitesFinance: outras casas usando o app, cada uma separada
--
-- Até aqui a única porta de entrada era o convite, que coloca a pessoa dentro da casa de
-- quem convidou. Agora quem administra o app (app_admins) pode liberar um e-mail pra criar
-- a própria casa (household_passes). A pessoa liberada cria a conta, cai na tela de
-- boas-vindas, cria a casa dela e convida quem mora com ela. Os dados de cada casa
-- continuam isolados pelas mesmas regras de sempre (is_household_member); quem administra
-- vê só a lista de e-mails liberados, nunca os dados das outras casas.

-- ---------------------------------------------------------------------------
-- Quem administra o app
-- ---------------------------------------------------------------------------
create table public.app_admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

-- Começa com quem criou a primeira casa. Num projeto vazio, a primeira pessoa que criar
-- uma casa vira administradora (ver create_household).
insert into public.app_admins (user_id)
select h.created_by
  from public.households h
 where h.created_by is not null
 order by h.created_at
 limit 1;

create function private.is_app_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.app_admins a where a.user_id = (select auth.uid())
  );
$$;

revoke all on function private.is_app_admin() from public;
grant execute on function private.is_app_admin() to authenticated;

revoke all on public.app_admins from anon, authenticated;
grant select on public.app_admins to authenticated;
alter table public.app_admins enable row level security;

-- Cada pessoa só consegue ver se ela mesma administra (pro app mostrar a área certa).
create policy "cada um vê se administra" on public.app_admins
  for select to authenticated
  using (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- E-mails liberados pra criar uma casa nova
-- ---------------------------------------------------------------------------
create table public.household_passes (
  id uuid primary key default gen_random_uuid(),
  email text not null check (email = lower(trim(email)) and email like '%_@_%'),
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  used_at timestamptz,
  used_by uuid
);

create unique index household_passes_pending_key
  on public.household_passes (email)
  where used_at is null;

revoke all on public.household_passes from anon, authenticated;
grant select, insert, delete on public.household_passes to authenticated;
alter table public.household_passes enable row level security;

create policy "admin vê as liberações" on public.household_passes
  for select to authenticated
  using (private.is_app_admin());
create policy "admin libera" on public.household_passes
  for insert to authenticated
  with check (
    private.is_app_admin()
    and created_by = (select auth.uid())
    and used_at is null
    and used_by is null
  );
create policy "admin cancela liberação pendente" on public.household_passes
  for delete to authenticated
  using (private.is_app_admin() and used_at is null);

-- ---------------------------------------------------------------------------
-- Conta nova: aceita convite pendente ou liberação pendente
-- ---------------------------------------------------------------------------
create or replace function public.hook_require_invite(event jsonb)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_email text := lower(trim(event -> 'user' ->> 'email'));
begin
  if v_email is not null and (
    exists (
      select 1
        from public.household_invites i
       where i.email = v_email
         and i.accepted_at is null
    )
    or exists (
      select 1
        from public.household_passes p
       where p.email = v_email
         and p.used_at is null
    )
  ) then
    return '{}'::jsonb;
  end if;

  return jsonb_build_object(
    'error', jsonb_build_object(
      'http_code', 403,
      'message', 'Esse e-mail não foi convidado para o NitesFinance.'
    )
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- Criar casa: só com liberação (ou quem administra). Gasta a liberação.
-- ---------------------------------------------------------------------------
create or replace function public.create_household(p_name text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_household_id uuid;
  v_email text;
  v_name text;
  v_confirmed boolean;
  v_pass_id uuid;
  v_bootstrap boolean := false;
begin
  if v_user_id is null then
    raise exception 'Faça login para criar a casa.' using errcode = '42501';
  end if;

  if exists (select 1 from public.household_members where user_id = v_user_id) then
    raise exception 'Você já participa de uma casa.' using errcode = 'P0001';
  end if;

  select lower(u.email), coalesce(u.raw_user_meta_data ->> 'full_name', u.raw_user_meta_data ->> 'name'),
         u.email_confirmed_at is not null
    into v_email, v_name, v_confirmed
    from auth.users u
   where u.id = v_user_id;

  if not exists (select 1 from public.app_admins a where a.user_id = v_user_id) then
    if not exists (select 1 from public.app_admins) then
      -- Projeto vazio: quem cria a primeira casa passa a administrar o app.
      v_bootstrap := true;
    else
      if v_confirmed then
        select p.id into v_pass_id
          from public.household_passes p
         where p.email = v_email
           and p.used_at is null
         order by p.created_at
         limit 1
         for update;
      end if;
      if v_pass_id is null then
        raise exception 'Esse e-mail não foi liberado pra criar uma casa.'
          using errcode = 'P0001', hint = 'not_allowed';
      end if;
    end if;
  end if;

  insert into public.households (name, created_by)
  values (trim(p_name), v_user_id)
  returning id into v_household_id;

  insert into public.household_members (household_id, user_id, role, display_name, email)
  values (v_household_id, v_user_id, 'owner', v_name, v_email);

  if v_pass_id is not null then
    update public.household_passes
       set used_at = now(), used_by = v_user_id
     where id = v_pass_id;
  end if;

  if v_bootstrap then
    insert into public.app_admins (user_id) values (v_user_id);
  end if;

  insert into public.categories (household_id, name, kind)
  select v_household_id, c.name, c.kind
  from (values
    ('Moradia', 'expense'),
    ('Contas da casa', 'expense'),
    ('Mercado', 'expense'),
    ('Alimentação fora', 'expense'),
    ('Transporte', 'expense'),
    ('Saúde', 'expense'),
    ('Lazer', 'expense'),
    ('Compras', 'expense'),
    ('Assinaturas', 'expense'),
    ('Educação', 'expense'),
    ('Outros', 'expense'),
    ('Salário', 'income'),
    ('Renda extra', 'income'),
    ('Rendimentos', 'income'),
    ('Outros', 'income')
  ) as c (name, kind);

  return v_household_id;
end;
$$;
