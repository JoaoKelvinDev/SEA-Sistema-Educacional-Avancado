-- Etapa 6: sincroniza o papel do perfil com app_metadata.sea_role.
-- O Auth (auth.admin.createUser) insere o usuário e só depois grava o
-- app_metadata, então o trigger de INSERT (handle_new_user) não enxerga o
-- sea_role e o perfil nasce como 'aluno'. Este trigger de UPDATE corrige isso.
-- app_metadata só pode ser alterado por backend com service_role, nunca pelo
-- navegador, por isso é uma fonte confiável para o papel.

begin;

create or replace function public.sync_profile_role_from_app_metadata()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  new_role text := new.raw_app_meta_data ->> 'sea_role';
begin
  if new_role is null
     or new_role is not distinct from (old.raw_app_meta_data ->> 'sea_role') then
    return new;
  end if;

  if new_role not in ('aluno', 'professor', 'admin') then
    raise exception using
      errcode = '22023',
      message = 'Papel invalido em app_metadata.sea_role.';
  end if;

  update public.profiles
  set role = new_role,
      updated_at = pg_catalog.now()
  where id = new.id
    and role is distinct from new_role;

  return new;
end;
$function$;

revoke execute on function public.sync_profile_role_from_app_metadata()
  from public, anon, authenticated, service_role;

drop trigger if exists on_auth_user_app_metadata_updated on auth.users;
create trigger on_auth_user_app_metadata_updated
after update of raw_app_meta_data on auth.users
for each row execute function public.sync_profile_role_from_app_metadata();

-- Corrige perfis já criados cujo papel diverge do app_metadata.
update public.profiles p
set role = u.raw_app_meta_data ->> 'sea_role',
    updated_at = pg_catalog.now()
from auth.users u
where u.id = p.id
  and u.raw_app_meta_data ->> 'sea_role' in ('aluno', 'professor', 'admin')
  and p.role is distinct from u.raw_app_meta_data ->> 'sea_role';

commit;
