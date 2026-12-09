-- NitesFinance: só entra quem foi convidado
--
-- Função chamada pelo Supabase Auth antes de criar qualquer conta nova (hook "Before User
-- Created"). Só deixa criar a conta se o e-mail tiver um convite pendente em
-- household_invites. Quem já tem conta continua entrando normalmente: o hook não roda
-- em logins, só na criação da conta.
--
-- Ligar no painel: Authentication > Auth Hooks > Before User Created > Postgres >
-- schema public, função hook_require_invite. Num projeto novo, crie a primeira conta
-- (quem monta a casa) antes de ligar o hook.

create function public.hook_require_invite(event jsonb)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_email text := lower(trim(event -> 'user' ->> 'email'));
begin
  if v_email is not null and exists (
    select 1
      from public.household_invites i
     where i.email = v_email
       and i.accepted_at is null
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

-- Só o Supabase Auth chama essa função; o app (anon/authenticated) não.
revoke all on function public.hook_require_invite(jsonb) from public, anon, authenticated;
grant usage on schema public to supabase_auth_admin;
grant execute on function public.hook_require_invite(jsonb) to supabase_auth_admin;
