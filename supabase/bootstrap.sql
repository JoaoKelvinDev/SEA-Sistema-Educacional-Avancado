-- ============================================================================
-- SEA - Sistema Educacional Avançado
-- Bootstrap completo do banco de dados (esquema base + etapas 1-4 de segurança)
-- Execute este arquivo UMA VEZ no SQL Editor do Supabase para criar tudo do zero.
-- ============================================================================

-- ------------------------------------------------------------
-- 0. Extensões e configurações iniciais
-- ------------------------------------------------------------
create extension if not exists "uuid-ossp";
create extension if not exists "pgcrypto";

-- ------------------------------------------------------------
-- 1. Schema privado para funções auxiliares de segurança
-- ------------------------------------------------------------
create schema if not exists sea_private authorization postgres;
revoke all on schema sea_private from public, anon, authenticated;
grant usage on schema sea_private to authenticated, service_role;

-- ------------------------------------------------------------
-- 2. Tabela principal: profiles (perfis de usuários)
-- ------------------------------------------------------------
create table public.profiles (
  id uuid not null primary key references auth.users(id) on delete cascade,
  email text not null,
  name text not null,
  role text not null check (role in ('aluno', 'professor', 'admin')) default 'aluno',
  avatar text,
  turma text,
  pontos integer not null default 0,
  badges text[] not null default '{}',
  ativo boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists profiles_role_idx on public.profiles(role);
create index if not exists profiles_turma_idx on public.profiles(turma);
create index if not exists profiles_ativo_idx on public.profiles(ativo);

-- ------------------------------------------------------------
-- 3. Tabela: atividades
-- ------------------------------------------------------------
create table public.atividades (
  id uuid not null primary key default uuid_generate_v4(),
  titulo text not null,
  descricao text,
  professor_id uuid not null references public.profiles(id) on delete restrict,
  professor_nome text not null,
  materia text not null,
  turmas text[] not null default '{}',
  questoes jsonb not null default '[]',
  publicada boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists atividades_professor_id_idx on public.atividades(professor_id);
create index if not exists atividades_publicada_idx on public.atividades(publicada);
create index if not exists atividades_materia_idx on public.atividades(materia);

-- ------------------------------------------------------------
-- 4. Tabela: respostas
-- ------------------------------------------------------------
create table public.respostas (
  id uuid not null primary key default uuid_generate_v4(),
  atividade_id uuid not null references public.atividades(id) on delete restrict,
  aluno_id uuid not null references public.profiles(id) on delete restrict,
  respostas jsonb not null default '{}',
  pontuacao integer,
  feedback text,
  created_at timestamptz not null default now()
);

create index if not exists respostas_atividade_id_idx on public.respostas(atividade_id);
create index if not exists respostas_aluno_id_idx on public.respostas(aluno_id);

-- ------------------------------------------------------------
-- 5. Tabela: professor_turmas (vínculos professor ↔ turma)
-- ------------------------------------------------------------
create table public.professor_turmas (
  professor_id uuid not null references public.profiles(id) on delete restrict,
  turma text not null check (turma = btrim(turma) and char_length(turma) between 1 and 80),
  created_at timestamptz not null default now(),
  primary key (professor_id, turma)
);
alter table public.professor_turmas enable row level security;

-- ------------------------------------------------------------
-- 6. Funções auxiliares de segurança (sea_private.*)
-- ------------------------------------------------------------

-- 6.1 Retorna o papel do usuário autenticado (apenas se ativo)
create or replace function sea_private.current_active_role()
returns text language sql stable security definer set search_path = ''
as $function$
  select p.role from public.profiles p
  where p.id = (select auth.uid()) and p.ativo is true;
$function$;

-- 6.2 Verifica se o professor logado pode gerenciar a atividade (todas as turmas vinculadas a ele)
create or replace function sea_private.can_manage_activity(author_id uuid, activity_classes text[])
returns boolean language sql stable security definer set search_path = ''
as $function$
  select exists (
    select 1 from public.profiles p
    where p.id = author_id and p.id = (select auth.uid())
      and p.role = 'professor' and p.ativo is true
  )
  and activity_classes is not null
  and coalesce(pg_catalog.array_ndims(activity_classes), 1) = 1
  and not exists (
    select 1 from pg_catalog.unnest(activity_classes) c(turma)
    where c.turma is null or not exists (
      select 1 from public.professor_turmas v
      where v.professor_id = author_id and v.turma = c.turma
    )
  );
$function$;

-- 6.3 Verifica se o aluno logado pode ler a atividade (professor da atividade também vinculado à turma do aluno)
create or replace function sea_private.can_read_student_activity(author_id uuid, activity_classes text[])
returns boolean language sql stable security definer set search_path = ''
as $function$
  select exists (
    select 1 from public.profiles student
    join public.professor_turmas v on v.turma = student.turma and v.professor_id = author_id
    join public.profiles author on author.id = author_id and author.role = 'professor'
    where student.id = (select auth.uid())
      and student.role = 'aluno' and student.ativo is true
      and student.turma = any(activity_classes)
  );
$function$;

-- 6.4 Verifica se o aluno pode enviar resposta (atividade publicada + elegibilidade)
create or replace function sea_private.can_submit_activity(activity_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $function$
  select exists (
    select 1 from public.atividades a
    where a.id = activity_id and a.publicada is true
      and sea_private.can_read_student_activity(a.professor_id, a.turmas)
  );
$function$;

-- 6.5 Verifica se o professor pode ler respostas de um aluno específico
create or replace function sea_private.can_read_teacher_response(activity_id uuid, student_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $function$
  select exists (
    select 1 from public.atividades a
    join public.profiles student on student.id = student_id
    where a.id = activity_id
      and sea_private.can_manage_activity(a.professor_id, a.turmas)
      and student.role = 'aluno' and student.ativo is true
      and student.turma = any(a.turmas)
  );
$function$;

-- 6.6 Verifica se professor pode ver aluno (para RLS de profiles)
create or replace function sea_private.can_view_student(student_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $function$
  select exists (
    select 1 from public.profiles caller
    join public.professor_turmas v on v.professor_id = caller.id
    join public.profiles student on student.turma = v.turma
    where caller.id = (select auth.uid())
      and caller.role = 'professor' and caller.ativo is true
      and student.id = student_id
      and student.role = 'aluno' and student.ativo is true
  );
$function$;

-- 6.7 Valida se é professor (trigger professor_turmas)
create or replace function sea_private.require_professor()
returns trigger language plpgsql security invoker set search_path = ''
as $function$
begin
  if not exists (select 1 from public.profiles where id = new.professor_id and role = 'professor') then
    raise exception using errcode = '23514', message = 'O vinculo exige um perfil de professor.';
  end if;
  return new;
end;
$function$;

-- 6.8 Protege campos sensíveis do perfil (impede mudança de id, email, created_at, badges, role, turma, ativo, pontos por usuários não autorizados)
create or replace function sea_private.guard_profile_fields()
returns trigger language plpgsql security invoker set search_path = ''
as $function$
begin
  if current_user in ('postgres', 'service_role') then
    return new;
  end if;

  if new.id is distinct from old.id
    or new.email is distinct from old.email
    or new.created_at is distinct from old.created_at
    or new.badges is distinct from old.badges then
    raise exception using errcode = '42501',
      message = 'Estes campos do perfil sao gerenciados pelo backend.';
  end if;

  if sea_private.current_active_role() = 'admin' and old.role in ('aluno', 'professor') then
    if new.pontos is distinct from old.pontos then
      raise exception using errcode = '42501',
        message = 'A pontuacao nao pode ser editada pela gestao de usuarios.';
    end if;
    return new;
  end if;

  if new.turma is distinct from old.turma or new.ativo is distinct from old.ativo then
    raise exception using errcode = '42501',
      message = 'Somente um administrador ativo pode alterar turma e situacao da conta.';
  end if;

  -- Exceção temporária: preserva fluxo antigo de crédito ao próprio aluno
  -- Remover na etapa de envio e pontuação atômicos pelo servidor (Etapa 5)
  if new.pontos is distinct from old.pontos and (
    old.id = (select auth.uid()) and old.role = 'aluno' and old.ativo is true
  ) is not true then
    raise exception using errcode = '42501', message = 'Alteracao de pontos nao autorizada.';
  end if;
  return new;
end;
$function$;

-- 6.9 Protege o papel do perfil (impede clientes de definir role != 'aluno' no INSERT, ou mudar role no UPDATE)
create or replace function public.sea_guard_profile_role()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $function$
begin
  if current_user in ('postgres', 'service_role') then
    return new;
  end if;

  if tg_op = 'INSERT' then
    if new.role is distinct from 'aluno' then
      raise exception using
        errcode = '42501',
        message = 'Perfis criados diretamente devem ter papel de aluno.';
    end if;
  elsif new.role is distinct from old.role then
    raise exception using
      errcode = '42501',
      message = 'O papel do perfil so pode ser alterado pelo backend autorizado.';
  end if;

  return new;
end;
$function$;

-- ------------------------------------------------------------
-- 7. Triggers
-- ------------------------------------------------------------

-- 7.1 Trigger: handle_new_user (cria perfil no cadastro via Auth)
-- Lê role de app_metadata.sea_role (definido apenas por backend autorizado)
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  profile_role text := coalesce(new.raw_app_meta_data ->> 'sea_role', 'aluno');
begin
  if profile_role not in ('aluno', 'professor', 'admin') then
    raise exception using
      errcode = '22023',
      message = 'Papel de cadastro invalido na configuracao do backend.';
  end if;

  insert into public.profiles (id, email, name, role, turma)
  values (
    new.id,
    new.email,
    coalesce(
      nullif(pg_catalog.btrim(new.raw_user_meta_data ->> 'name'), ''),
      nullif(pg_catalog.split_part(new.email, '@', 1), ''),
      'Usuario'
    ),
    profile_role,
    new.raw_user_meta_data ->> 'turma'
  );

  -- Falha ao criar perfil cancela o cadastro inteiro
  return new;
end;
$function$;

create or replace trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

-- 7.2 Trigger: protege campos sensíveis do perfil
create trigger sea_guard_profile_fields
before update on public.profiles
for each row execute function sea_private.guard_profile_fields();

-- 7.3 Trigger: protege papel do perfil (INSERT/UPDATE)
create trigger sea_guard_profile_role
before insert or update on public.profiles
for each row execute function public.sea_guard_profile_role();

-- 7.4 Trigger: valida professor em professor_turmas
create trigger professor_turmas_require_professor
before insert or update on public.professor_turmas
for each row execute function sea_private.require_professor();

-- ------------------------------------------------------------
-- 8. RPC pública: set_professor_turmas (admin atribui turmas a professor)
-- ------------------------------------------------------------
create or replace function public.set_professor_turmas(p_professor_id uuid, p_turmas text[])
returns integer language plpgsql security invoker set search_path = ''
as $function$
declare
  total integer;
begin
  if sea_private.current_active_role() is distinct from 'admin' then
    raise exception using errcode = '42501',
      message = 'Somente um administrador ativo pode atribuir turmas.';
  end if;
  if p_turmas is null or pg_catalog.cardinality(p_turmas) > 100
    or pg_catalog.array_ndims(p_turmas) > 1
    or exists (select 1 from pg_catalog.unnest(p_turmas) t(turma)
      where turma is null or pg_catalog.char_length(pg_catalog.btrim(turma)) not between 1 and 80) then
    raise exception using errcode = '22023', message = 'Lista de turmas invalida.';
  end if;

  perform 1 from public.profiles where id = p_professor_id and role = 'professor' for update;
  if not found then
    raise exception using errcode = '22023', message = 'Professor nao encontrado.';
  end if;

  delete from public.professor_turmas where professor_id = p_professor_id;
  insert into public.professor_turmas (professor_id, turma)
  select distinct p_professor_id, pg_catalog.btrim(t.turma)
  from pg_catalog.unnest(p_turmas) t(turma);
  get diagnostics total = row_count;
  return total;
end;
$function$;

-- ------------------------------------------------------------
-- 9. Row Level Security (RLS) - Políticas
-- ------------------------------------------------------------

-- 9.1 Habilita RLS nas tabelas
alter table public.profiles enable row level security;
alter table public.atividades enable row level security;
alter table public.respostas enable row level security;

-- 9.2 Revoga permissões padrão e concede mínimas
revoke all on public.profiles from anon, authenticated;
revoke all on public.atividades from anon, authenticated;
revoke all on public.respostas from anon, authenticated;
revoke all on public.professor_turmas from public, anon, authenticated;
revoke create on schema public from public, anon, authenticated;

grant select on public.profiles to authenticated;
grant update (name, avatar, turma, ativo, pontos) on public.profiles to authenticated;

grant select, delete on public.atividades to authenticated;
grant insert (titulo, descricao, professor_id, professor_nome, materia, turmas, questoes, publicada) on public.atividades to authenticated;
grant update (titulo, descricao, materia, turmas, questoes, publicada) on public.atividades to authenticated;

grant select on public.respostas to authenticated;
grant insert (atividade_id, aluno_id, respostas, pontuacao, feedback) on public.respostas to authenticated;

grant select, insert, delete on public.professor_turmas to authenticated;
grant all on public.professor_turmas to service_role;

-- 9.3 Políticas: profiles
create policy profiles_read on public.profiles for select to authenticated
using (
  id = (select auth.uid())
  or (select sea_private.current_active_role()) = 'admin'
  or sea_private.can_view_student(id)
);

create policy profiles_update_self on public.profiles for update to authenticated
using (id = (select auth.uid()) and (select sea_private.current_active_role()) is not null)
with check (id = (select auth.uid()) and (select sea_private.current_active_role()) is not null);

create policy profiles_update_admin on public.profiles for update to authenticated
using ((select sea_private.current_active_role()) = 'admin' and role in ('aluno', 'professor'))
with check ((select sea_private.current_active_role()) = 'admin' and role in ('aluno', 'professor'));

-- 9.4 Políticas: professor_turmas
create policy professor_turmas_read on public.professor_turmas for select to authenticated
using (
  (select sea_private.current_active_role()) = 'admin'
  or (professor_id = (select auth.uid()) and (select sea_private.current_active_role()) = 'professor')
);

create policy professor_turmas_insert_admin on public.professor_turmas for insert to authenticated
with check ((select sea_private.current_active_role()) = 'admin');

create policy professor_turmas_delete_admin on public.professor_turmas for delete to authenticated
using ((select sea_private.current_active_role()) = 'admin');

-- 9.5 Políticas: atividades
create policy atividades_read on public.atividades for select to authenticated
using (
  (select sea_private.current_active_role()) = 'admin'
  or sea_private.can_manage_activity(professor_id, turmas)
  or (publicada is true and sea_private.can_read_student_activity(professor_id, turmas))
);

create policy atividades_insert_teacher on public.atividades for insert to authenticated
with check (
  sea_private.can_manage_activity(professor_id, turmas)
  and publicada is not null
  and (publicada is false or pg_catalog.cardinality(turmas) > 0)
);

create policy atividades_update_teacher on public.atividades for update to authenticated
using (sea_private.can_manage_activity(professor_id, turmas))
with check (
  sea_private.can_manage_activity(professor_id, turmas)
  and publicada is not null
  and (publicada is false or pg_catalog.cardinality(turmas) > 0)
);

create policy atividades_delete_teacher on public.atividades for delete to authenticated
using (sea_private.can_manage_activity(professor_id, turmas));

-- 9.6 Políticas: respostas
create policy respostas_read on public.respostas for select to authenticated
using (
  (select sea_private.current_active_role()) = 'admin'
  or (aluno_id = (select auth.uid()) and (select sea_private.current_active_role()) = 'aluno')
  or sea_private.can_read_teacher_response(atividade_id, aluno_id)
);

create policy respostas_insert_student on public.respostas for insert to authenticated
with check (
  aluno_id = (select auth.uid()) and sea_private.can_submit_activity(atividade_id)
);

-- ------------------------------------------------------------
-- 10. Revogação de EXECUTE público nas funções de segurança
-- ------------------------------------------------------------
revoke execute on function sea_private.current_active_role() from public, anon, authenticated, service_role;
revoke execute on function sea_private.can_manage_activity(uuid, text[]) from public, anon, authenticated, service_role;
revoke execute on function sea_private.can_read_student_activity(uuid, text[]) from public, anon, authenticated, service_role;
revoke execute on function sea_private.can_submit_activity(uuid) from public, anon, authenticated, service_role;
revoke execute on function sea_private.can_read_teacher_response(uuid, uuid) from public, anon, authenticated, service_role;
revoke execute on function sea_private.can_view_student(uuid) from public, anon, authenticated, service_role;
revoke execute on function sea_private.require_professor() from public, anon, authenticated, service_role;
revoke execute on function sea_private.guard_profile_fields() from public, anon, authenticated, service_role;
revoke execute on function public.sea_guard_profile_role() from public, anon, authenticated, service_role;
revoke execute on function public.handle_new_user() from public, anon, authenticated, service_role;
revoke execute on function public.set_professor_turmas(uuid, text[]) from public, anon, authenticated, service_role;

-- Concede EXECUTE apenas para authenticated e service_role onde necessário
grant execute on function sea_private.current_active_role() to authenticated, service_role;
grant execute on function sea_private.can_manage_activity(uuid, text[]) to authenticated, service_role;
grant execute on function sea_private.can_read_student_activity(uuid, text[]) to authenticated, service_role;
grant execute on function sea_private.can_submit_activity(uuid) to authenticated, service_role;
grant execute on function sea_private.can_read_teacher_response(uuid, uuid) to authenticated, service_role;
grant execute on function sea_private.can_view_student(uuid) to authenticated, service_role;
grant execute on function public.set_professor_turmas(uuid, text[]) to authenticated;
grant execute on function sea_private.require_professor() to service_role;
grant execute on function sea_private.guard_profile_fields() to service_role;
grant execute on function public.sea_guard_profile_role() to service_role;

-- ------------------------------------------------------------
-- 11. FK RESTRICT em respostas (protege atividade com respostas de ser excluída)
-- ------------------------------------------------------------
alter table public.respostas
  drop constraint if exists respostas_atividade_id_fkey,
  add constraint respostas_atividade_id_fkey
    foreign key (atividade_id) references public.atividades(id) on delete restrict;

-- ------------------------------------------------------------
-- 12. Índices adicionais de performance
-- ------------------------------------------------------------
create index if not exists atividades_professor_publicada_idx on public.atividades(professor_id, publicada);
create index if not exists respostas_atividade_aluno_idx on public.respostas(atividade_id, aluno_id);

-- ------------------------------------------------------------
-- FIM DO BOOTSTRAP
-- ------------------------------------------------------------
-- Após executar este script:
-- 1. Crie o primeiro admin via Supabase Auth (email/password)
-- 2. No Dashboard do Supabase > Authentication > Users, edite o usuário
--    e defina em "User Metadata" (raw_app_meta_data): {"sea_role": "admin"}
-- 3. Faça login no frontend como admin e use a aba "Configurações" > "Professores"
--    para vincular professores às turmas via botão "Turmas"
-- 4. Teste o fluxo completo: professor cria atividade → aluno responde → relatórios
-- ------------------------------------------------------------