-- NitesFinance: esquema inicial
--
-- Tudo gira em torno de uma "casa" (household). Cada dado financeiro pertence a uma casa
-- e só pode ser lido ou alterado por quem é membro dela (RLS). A segunda pessoa entra
-- por convite: quem já está na casa convida pelo e-mail e, no primeiro login com esse
-- e-mail, o app chama accept_household_invite().
--
-- Valores sempre positivos; o tipo (kind) diz se é despesa, receita ou transferência.
-- Transferência entre contas da casa (ex: pagar a fatura do cartão) fica fora dos totais.

-- ---------------------------------------------------------------------------
-- Schema privado: funções auxiliares que não devem ficar expostas na API
-- ---------------------------------------------------------------------------
create schema if not exists private;
grant usage on schema private to authenticated;

create function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Casa e membros
-- ---------------------------------------------------------------------------
create table public.households (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 1 and 80),
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.household_members (
  household_id uuid not null references public.households (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'member')),
  display_name text,
  email text,
  joined_at timestamptz not null default now(),
  primary key (household_id, user_id)
);

-- Cada pessoa participa de uma casa só: o app trabalha sempre com "a casa".
create unique index household_members_user_id_key on public.household_members (user_id);

create table public.household_invites (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  email text not null check (email = lower(trim(email)) and email like '%_@_%'),
  invited_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  accepted_at timestamptz,
  accepted_by uuid
);

create unique index household_invites_pending_key
  on public.household_invites (household_id, email)
  where accepted_at is null;
create index household_invites_pending_email_idx
  on public.household_invites (email)
  where accepted_at is null;

-- Usada pelas políticas de RLS. security definer pra consultar household_members
-- sem cair na própria política da tabela.
create function private.is_household_member(p_household_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.household_members m
    where m.household_id = p_household_id
      and m.user_id = (select auth.uid())
  );
$$;

revoke all on function private.is_household_member(uuid) from public;
grant execute on function private.is_household_member(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Contas, categorias, importações, recorrentes e movimentações
-- ---------------------------------------------------------------------------
create table public.accounts (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 60),
  type text not null default 'checking'
    check (type in ('checking', 'savings', 'credit_card', 'cash', 'other')),
  institution text,
  archived boolean not null default false,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, household_id)
);

create index accounts_household_id_idx on public.accounts (household_id);

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 40),
  kind text not null check (kind in ('expense', 'income')),
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, household_id)
);

create unique index categories_household_kind_name_key
  on public.categories (household_id, kind, lower(name));

-- Uma linha por arquivo importado. Apagar a importação apaga as movimentações dela
-- (é o "desfazer importação"). O arquivo em si não é guardado.
create table public.imports (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  account_id uuid not null,
  file_name text not null,
  file_format text not null check (file_format in ('ofx', 'csv')),
  total_rows integer not null default 0 check (total_rows >= 0),
  imported_rows integer not null default 0 check (imported_rows >= 0),
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  unique (id, household_id),
  foreign key (account_id, household_id)
    references public.accounts (id, household_id) on delete restrict
);

create index imports_household_id_idx on public.imports (household_id);
create index imports_account_idx on public.imports (account_id, household_id);

create table public.recurring_transactions (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  description text not null check (char_length(trim(description)) between 1 and 120),
  kind text not null default 'expense' check (kind in ('expense', 'income')),
  amount numeric(14, 2) not null check (amount > 0),
  day_of_month smallint not null check (day_of_month between 1 and 31),
  category_id uuid,
  account_id uuid,
  starts_on date not null default current_date,
  ends_on date,
  active boolean not null default true,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, household_id),
  check (ends_on is null or ends_on >= starts_on),
  foreign key (category_id, household_id)
    references public.categories (id, household_id) on delete set null (category_id),
  foreign key (account_id, household_id)
    references public.accounts (id, household_id) on delete set null (account_id)
);

create index recurring_transactions_household_id_idx on public.recurring_transactions (household_id);
create index recurring_transactions_category_idx on public.recurring_transactions (category_id, household_id);
create index recurring_transactions_account_idx on public.recurring_transactions (account_id, household_id);

create table public.transactions (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  kind text not null check (kind in ('expense', 'income', 'transfer')),
  amount numeric(14, 2) not null check (amount > 0),
  occurred_on date not null,
  description text not null check (char_length(trim(description)) between 1 and 300),
  notes text,
  category_id uuid,
  account_id uuid,
  source text not null default 'manual' check (source in ('manual', 'import', 'recurring')),
  import_id uuid,
  -- Identificador da linha no extrato (FITID do OFX ou hash da linha do CSV): evita
  -- importar a mesma movimentação duas vezes na mesma conta.
  external_id text,
  recurring_id uuid,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (source <> 'import' or (import_id is not null and account_id is not null)),
  check (external_id is null or account_id is not null),
  foreign key (category_id, household_id)
    references public.categories (id, household_id) on delete set null (category_id),
  foreign key (account_id, household_id)
    references public.accounts (id, household_id) on delete restrict,
  foreign key (import_id, household_id)
    references public.imports (id, household_id) on delete cascade,
  foreign key (recurring_id, household_id)
    references public.recurring_transactions (id, household_id) on delete set null (recurring_id)
);

create index transactions_household_date_idx on public.transactions (household_id, occurred_on desc);
create index transactions_category_idx on public.transactions (category_id, household_id);
create index transactions_account_idx on public.transactions (account_id, household_id);
create index transactions_import_idx on public.transactions (import_id, household_id);
create index transactions_recurring_idx on public.transactions (recurring_id, household_id);
create unique index transactions_account_external_id_key
  on public.transactions (account_id, external_id)
  where external_id is not null;

-- updated_at automático
create trigger households_set_updated_at before update on public.households
  for each row execute function private.set_updated_at();
create trigger accounts_set_updated_at before update on public.accounts
  for each row execute function private.set_updated_at();
create trigger categories_set_updated_at before update on public.categories
  for each row execute function private.set_updated_at();
create trigger recurring_transactions_set_updated_at before update on public.recurring_transactions
  for each row execute function private.set_updated_at();
create trigger transactions_set_updated_at before update on public.transactions
  for each row execute function private.set_updated_at();

-- ---------------------------------------------------------------------------
-- Resumo mensal (base do comparativo mês a mês). security_invoker: respeita o RLS
-- de quem consulta.
-- ---------------------------------------------------------------------------
create view public.monthly_summary
with (security_invoker = true)
as
select
  t.household_id,
  date_trunc('month', t.occurred_on)::date as month,
  coalesce(sum(t.amount) filter (where t.kind = 'income'), 0)::numeric(14, 2) as income,
  coalesce(sum(t.amount) filter (where t.kind = 'expense'), 0)::numeric(14, 2) as expense
from public.transactions t
group by t.household_id, date_trunc('month', t.occurred_on);

-- ---------------------------------------------------------------------------
-- Permissões e RLS: só usuários logados, e só dentro da própria casa
-- ---------------------------------------------------------------------------
revoke all on public.households, public.household_members, public.household_invites,
  public.accounts, public.categories, public.imports, public.recurring_transactions,
  public.transactions, public.monthly_summary
  from anon;

grant select, update on public.households to authenticated;
grant select on public.household_members to authenticated;
grant select, insert, delete on public.household_invites to authenticated;
grant select, insert, update, delete on public.accounts, public.categories, public.imports,
  public.recurring_transactions, public.transactions
  to authenticated;
grant select on public.monthly_summary to authenticated;

alter table public.households enable row level security;
alter table public.household_members enable row level security;
alter table public.household_invites enable row level security;
alter table public.accounts enable row level security;
alter table public.categories enable row level security;
alter table public.imports enable row level security;
alter table public.recurring_transactions enable row level security;
alter table public.transactions enable row level security;

create policy "membros veem a casa" on public.households
  for select to authenticated
  using (private.is_household_member(id));
create policy "membros editam a casa" on public.households
  for update to authenticated
  using (private.is_household_member(id))
  with check (private.is_household_member(id));

create policy "membros veem quem está na casa" on public.household_members
  for select to authenticated
  using (private.is_household_member(household_id));

create policy "membros veem os convites" on public.household_invites
  for select to authenticated
  using (private.is_household_member(household_id));
create policy "membros convidam" on public.household_invites
  for insert to authenticated
  with check (
    private.is_household_member(household_id)
    and invited_by = (select auth.uid())
    and accepted_at is null
    and accepted_by is null
  );
create policy "membros cancelam convites pendentes" on public.household_invites
  for delete to authenticated
  using (private.is_household_member(household_id) and accepted_at is null);

create policy "membros gerenciam as contas" on public.accounts
  for all to authenticated
  using (private.is_household_member(household_id))
  with check (private.is_household_member(household_id));
create policy "membros gerenciam as categorias" on public.categories
  for all to authenticated
  using (private.is_household_member(household_id))
  with check (private.is_household_member(household_id));
create policy "membros gerenciam as importações" on public.imports
  for all to authenticated
  using (private.is_household_member(household_id))
  with check (private.is_household_member(household_id));
create policy "membros gerenciam as recorrentes" on public.recurring_transactions
  for all to authenticated
  using (private.is_household_member(household_id))
  with check (private.is_household_member(household_id));
create policy "membros gerenciam as movimentações" on public.transactions
  for all to authenticated
  using (private.is_household_member(household_id))
  with check (private.is_household_member(household_id));

-- ---------------------------------------------------------------------------
-- Funções chamadas pelo app (supabase.rpc)
-- ---------------------------------------------------------------------------

-- Cria a casa de quem está logado, já com categorias padrão. Devolve o id da casa.
create function public.create_household(p_name text)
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
begin
  if v_user_id is null then
    raise exception 'Faça login para criar a casa.' using errcode = '42501';
  end if;

  if exists (select 1 from public.household_members where user_id = v_user_id) then
    raise exception 'Você já participa de uma casa.' using errcode = 'P0001';
  end if;

  select lower(u.email), coalesce(u.raw_user_meta_data ->> 'full_name', u.raw_user_meta_data ->> 'name')
    into v_email, v_name
    from auth.users u
   where u.id = v_user_id;

  insert into public.households (name, created_by)
  values (trim(p_name), v_user_id)
  returning id into v_household_id;

  insert into public.household_members (household_id, user_id, role, display_name, email)
  values (v_household_id, v_user_id, 'owner', v_name, v_email);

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

-- Coloca quem está logado na casa que convidou o e-mail dele. Devolve o id da casa,
-- ou null se não houver convite. Se a pessoa já está numa casa, só devolve essa casa.
create function public.accept_household_invite()
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_household_id uuid;
  v_invite_id uuid;
  v_email text;
  v_name text;
begin
  if v_user_id is null then
    raise exception 'Faça login para aceitar o convite.' using errcode = '42501';
  end if;

  select m.household_id into v_household_id
    from public.household_members m
   where m.user_id = v_user_id;
  if v_household_id is not null then
    return v_household_id;
  end if;

  -- Só e-mail confirmado (o Google já entrega confirmado).
  select lower(u.email), coalesce(u.raw_user_meta_data ->> 'full_name', u.raw_user_meta_data ->> 'name')
    into v_email, v_name
    from auth.users u
   where u.id = v_user_id
     and u.email_confirmed_at is not null;
  if v_email is null then
    return null;
  end if;

  select i.id, i.household_id
    into v_invite_id, v_household_id
    from public.household_invites i
   where i.email = v_email
     and i.accepted_at is null
   order by i.created_at
   limit 1
   for update;
  if v_invite_id is null then
    return null;
  end if;

  insert into public.household_members (household_id, user_id, role, display_name, email)
  values (v_household_id, v_user_id, 'member', v_name, v_email);

  update public.household_invites
     set accepted_at = now(), accepted_by = v_user_id
   where id = v_invite_id;

  return v_household_id;
end;
$$;

revoke all on function public.create_household(text) from public, anon;
revoke all on function public.accept_household_invite() from public, anon;
grant execute on function public.create_household(text) to authenticated;
grant execute on function public.accept_household_invite() to authenticated;
