-- Etapa 7: turmas como tabela, prazo nas atividades, correção por questão,
-- revisão do aluno, ajuste de nota pelo professor, ranking e indicadores.

begin;

-- ------------------------------------------------------------------
-- 1. Turmas
-- ------------------------------------------------------------------
create table if not exists public.turmas (
  nome text primary key
    check (nome = pg_catalog.btrim(nome) and pg_catalog.char_length(nome) between 1 and 80),
  created_at timestamptz not null default pg_catalog.now()
);

insert into public.turmas (nome)
select distinct t from (
  select turma as t from public.profiles where turma is not null
  union select turma from public.professor_turmas
  union select pg_catalog.unnest(turmas) from public.atividades
) s
where t is not null and pg_catalog.btrim(t) <> ''
on conflict do nothing;

alter table public.turmas enable row level security;
revoke all on public.turmas from public, anon, authenticated;
grant select on public.turmas to authenticated;
grant all on public.turmas to service_role;
drop policy if exists turmas_read on public.turmas;
create policy turmas_read on public.turmas for select to authenticated
using ((select sea_private.current_active_role()) is not null);

alter table public.profiles
  drop constraint if exists profiles_turma_fkey,
  add constraint profiles_turma_fkey foreign key (turma)
    references public.turmas(nome) on update cascade on delete restrict;
alter table public.professor_turmas
  drop constraint if exists professor_turmas_turma_fkey,
  add constraint professor_turmas_turma_fkey foreign key (turma)
    references public.turmas(nome) on update cascade on delete restrict;

-- Turmas citadas por uma atividade precisam existir (array não aceita FK).
create or replace function sea_private.check_atividade_turmas()
returns trigger language plpgsql security definer set search_path = ''
as $function$
begin
  if exists (
    select 1 from pg_catalog.unnest(new.turmas) t(nome)
    where not exists (select 1 from public.turmas x where x.nome = t.nome)
  ) then
    raise exception using errcode = '23503', message = 'A atividade cita uma turma que não existe.';
  end if;
  return new;
end;
$function$;
drop trigger if exists atividades_check_turmas on public.atividades;
create trigger atividades_check_turmas
before insert or update of turmas on public.atividades
for each row execute function sea_private.check_atividade_turmas();

create or replace function public.criar_turma(p_nome text)
returns text language plpgsql security definer set search_path = ''
as $function$
declare
  v_nome text := pg_catalog.btrim(coalesce(p_nome, ''));
begin
  if sea_private.current_active_role() is distinct from 'admin' then
    raise exception using errcode = '42501', message = 'Somente um administrador ativo pode gerenciar turmas.';
  end if;
  if pg_catalog.char_length(v_nome) not between 1 and 80 then
    raise exception using errcode = '22023', message = 'Informe um nome de turma com até 80 caracteres.';
  end if;
  insert into public.turmas (nome) values (v_nome);
  return v_nome;
exception when unique_violation then
  raise exception using errcode = '23505', message = 'Já existe uma turma com este nome.';
end;
$function$;

create or replace function public.renomear_turma(p_nome_atual text, p_nome_novo text)
returns text language plpgsql security definer set search_path = ''
as $function$
declare
  v_novo text := pg_catalog.btrim(coalesce(p_nome_novo, ''));
begin
  if sea_private.current_active_role() is distinct from 'admin' then
    raise exception using errcode = '42501', message = 'Somente um administrador ativo pode gerenciar turmas.';
  end if;
  if pg_catalog.char_length(v_novo) not between 1 and 80 then
    raise exception using errcode = '22023', message = 'Informe um nome de turma com até 80 caracteres.';
  end if;
  if not exists (select 1 from public.turmas where nome = p_nome_atual) then
    raise exception using errcode = 'PT404', message = 'Turma não encontrada.';
  end if;
  if v_novo = p_nome_atual then
    return v_novo;
  end if;
  if exists (select 1 from public.turmas where nome = v_novo) then
    raise exception using errcode = '23505', message = 'Já existe uma turma com este nome.';
  end if;

  -- Cria o novo nome, move as atividades e remove o antigo; perfis e vínculos
  -- seguem pelo ON UPDATE CASCADE.
  update public.turmas set nome = v_novo where nome = p_nome_atual;
  update public.atividades
  set turmas = pg_catalog.array_replace(turmas, p_nome_atual, v_novo),
      updated_at = pg_catalog.now()
  where p_nome_atual = any(turmas);
  return v_novo;
end;
$function$;

create or replace function public.excluir_turma(p_nome text)
returns void language plpgsql security definer set search_path = ''
as $function$
begin
  if sea_private.current_active_role() is distinct from 'admin' then
    raise exception using errcode = '42501', message = 'Somente um administrador ativo pode gerenciar turmas.';
  end if;
  if exists (select 1 from public.profiles where turma = p_nome)
     or exists (select 1 from public.professor_turmas where turma = p_nome)
     or exists (select 1 from public.atividades where p_nome = any(turmas)) then
    raise exception using errcode = '23503',
      message = 'A turma tem alunos, professores ou atividades. Mova-os antes de excluir.';
  end if;
  delete from public.turmas where nome = p_nome;
  if not found then
    raise exception using errcode = 'PT404', message = 'Turma não encontrada.';
  end if;
end;
$function$;

-- ------------------------------------------------------------------
-- 2. Prazo nas atividades e correção por questão nas respostas
-- ------------------------------------------------------------------
alter table public.atividades add column if not exists prazo timestamptz;
grant select (prazo) on public.atividades to authenticated;
grant insert (prazo), update (prazo) on public.atividades to authenticated;

alter table public.respostas
  add column if not exists correcao jsonb,
  add column if not exists ajustada_em timestamptz,
  add column if not exists ajustada_por uuid references public.profiles(id) on delete set null;

-- Pontos obtidos em uma questão (mesma regra da Etapa 5).
create or replace function sea_private.pontuar_questao(question jsonb, submitted text)
returns integer language plpgsql immutable set search_path = ''
as $function$
declare
  max_points integer := coalesce((question ->> 'pontos')::integer, 0);
  normalized_expected text;
  normalized_submitted text;
  answer_tokens text[];
  token text;
  total_keywords integer := 0;
  found_keywords integer := 0;
begin
  normalized_expected := pg_catalog.translate(
    pg_catalog.lower(pg_catalog.btrim(coalesce(question ->> 'gabarito', ''))),
    'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc');
  normalized_submitted := pg_catalog.translate(
    pg_catalog.lower(pg_catalog.btrim(coalesce(submitted, ''))),
    'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc');

  if question ->> 'tipo' in ('multipla_escolha', 'verdadeiro_falso') then
    return case when normalized_submitted = normalized_expected then max_points else 0 end;
  elsif question ->> 'tipo' = 'dissertativa' then
    select coalesce(pg_catalog.array_agg(distinct word), '{}'::text[]) into answer_tokens
    from pg_catalog.regexp_split_to_table(normalized_submitted, '[^[:alnum:]_]+') as words(word)
    where pg_catalog.char_length(word) > 3;

    for token in
      select word from pg_catalog.regexp_split_to_table(normalized_expected, '[^[:alnum:]_]+') as words(word)
      where pg_catalog.char_length(word) > 3
    loop
      total_keywords := total_keywords + 1;
      if token = any(answer_tokens) then
        found_keywords := found_keywords + 1;
      end if;
    end loop;

    if total_keywords > 0 and found_keywords::numeric / total_keywords >= 0.3 then
      return pg_catalog.round(max_points::numeric * found_keywords::numeric / total_keywords)::integer;
    elsif total_keywords = 0 and normalized_submitted = normalized_expected then
      return max_points;
    end if;
    return 0;
  end if;
  raise exception using errcode = '22023', message = 'Tipo de questão inválido na atividade.';
end;
$function$;

create or replace function sea_private.pontos_maximos(questoes jsonb)
returns integer language sql immutable set search_path = ''
as $function$
  select coalesce(pg_catalog.sum(coalesce((q ->> 'pontos')::integer, 0)), 0)::integer
  from pg_catalog.jsonb_array_elements(coalesce(questoes, '[]'::jsonb)) q;
$function$;

create or replace function public.enviar_resposta(p_atividade_id uuid, p_respostas jsonb)
returns jsonb language plpgsql security definer set search_path = ''
as $function$
declare
  caller_id uuid := (select auth.uid());
  caller_role text := sea_private.current_active_role();
  activity_row public.atividades%rowtype;
  question jsonb;
  question_id text;
  submitted text;
  points integer;
  earned integer := 0;
  breakdown jsonb := '{}'::jsonb;
  response_id uuid;
begin
  if caller_id is null or caller_role is distinct from 'aluno' then
    raise exception using errcode = '42501', message = 'Somente um aluno ativo pode enviar respostas.';
  end if;
  if p_respostas is null or pg_catalog.jsonb_typeof(p_respostas) is distinct from 'object' then
    raise exception using errcode = '22023', message = 'Formato de respostas inválido.';
  end if;
  if not sea_private.can_submit_activity(p_atividade_id) then
    raise exception using errcode = '42501', message = 'Atividade indisponível para este aluno.';
  end if;

  select a.* into activity_row from public.atividades a
  where a.id = p_atividade_id and a.publicada is true;
  if not found then
    raise exception using errcode = 'PT404', message = 'Atividade não encontrada.';
  end if;
  if activity_row.prazo is not null and pg_catalog.now() > activity_row.prazo then
    raise exception using errcode = '42501', message = 'O prazo desta atividade terminou.';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_atividade_id::text || ':' || caller_id::text, 0));
  if exists (select 1 from public.respostas r
             where r.atividade_id = p_atividade_id and r.aluno_id = caller_id) then
    raise exception using errcode = '23505', message = 'Esta atividade já foi enviada por este aluno.';
  end if;

  if (select pg_catalog.count(*) from pg_catalog.jsonb_object_keys(p_respostas))
     <> pg_catalog.jsonb_array_length(activity_row.questoes) then
    raise exception using errcode = '22023', message = 'Responda todas as questões antes de enviar.';
  end if;

  for question in select value from pg_catalog.jsonb_array_elements(activity_row.questoes)
  loop
    question_id := question ->> 'id';
    submitted := p_respostas ->> question_id;
    if question_id is null
       or pg_catalog.jsonb_typeof(p_respostas -> question_id) is distinct from 'string'
       or submitted is null or pg_catalog.btrim(submitted) = '' then
      raise exception using errcode = '22023', message = 'Há uma questão sem resposta.';
    end if;
    points := sea_private.pontuar_questao(question, submitted);
    earned := earned + points;
    breakdown := breakdown || pg_catalog.jsonb_build_object(question_id, points);
  end loop;

  insert into public.respostas (atividade_id, aluno_id, respostas, pontuacao, feedback, correcao)
  values (p_atividade_id, caller_id, p_respostas, earned,
          'Você obteve ' || earned::text || ' pontos nesta atividade!', breakdown)
  returning id into response_id;

  update public.profiles set pontos = pontos + earned, updated_at = pg_catalog.now()
  where id = caller_id;

  return pg_catalog.jsonb_build_object(
    'id', response_id, 'pontuacao', earned, 'pontosAtualizados', true,
    'feedback', 'Você obteve ' || earned::text || ' pontos nesta atividade!');
end;
$function$;

-- listar_atividades passa a devolver o prazo (muda o tipo de retorno).
drop function if exists public.listar_atividades();
create function public.listar_atividades()
returns table (
  id uuid, titulo text, descricao text, professor_id uuid, professor_nome text,
  materia text, turmas text[], questoes jsonb, publicada boolean, prazo timestamptz,
  created_at timestamptz, updated_at timestamptz
)
language plpgsql stable security definer set search_path = ''
as $function$
declare
  caller_id uuid := (select auth.uid());
  caller_role text := sea_private.current_active_role();
begin
  if caller_id is null or caller_role is null then
    raise exception using errcode = '42501', message = 'Sessão ativa obrigatória.';
  end if;
  if caller_role not in ('admin', 'professor', 'aluno') then
    raise exception using errcode = '42501', message = 'Papel não autorizado.';
  end if;

  return query
  select a.id, a.titulo, a.descricao, a.professor_id, a.professor_nome, a.materia, a.turmas,
    case when caller_role = 'aluno' then coalesce((
        select pg_catalog.jsonb_agg(q.questao - 'gabarito' order by q.ordinalidade)
        from pg_catalog.jsonb_array_elements(a.questoes) with ordinality as q(questao, ordinalidade)
      ), '[]'::jsonb)
      else a.questoes end,
    a.publicada, a.prazo, a.created_at, a.updated_at
  from public.atividades a
  where caller_role = 'admin'
     or (caller_role = 'professor' and a.professor_id = caller_id
         and sea_private.can_manage_activity(a.professor_id, a.turmas))
     or (caller_role = 'aluno' and a.publicada is true
         and sea_private.can_read_student_activity(a.professor_id, a.turmas))
  order by a.created_at desc;
end;
$function$;

-- ------------------------------------------------------------------
-- 3. Revisão da atividade corrigida (aluno, só depois de enviar)
-- ------------------------------------------------------------------
create or replace function public.revisar_resposta(p_atividade_id uuid)
returns jsonb language plpgsql stable security definer set search_path = ''
as $function$
declare
  caller_id uuid := (select auth.uid());
  r public.respostas%rowtype;
  a public.atividades%rowtype;
begin
  if caller_id is null or sea_private.current_active_role() is distinct from 'aluno' then
    raise exception using errcode = '42501', message = 'Somente um aluno ativo pode revisar suas respostas.';
  end if;
  select * into r from public.respostas
  where atividade_id = p_atividade_id and aluno_id = caller_id;
  if not found then
    raise exception using errcode = 'PT404', message = 'Você ainda não enviou esta atividade.';
  end if;
  select * into a from public.atividades where id = p_atividade_id;

  return pg_catalog.jsonb_build_object(
    'atividadeId', a.id, 'titulo', a.titulo, 'materia', a.materia,
    'pontuacao', r.pontuacao, 'pontosMaximos', sea_private.pontos_maximos(a.questoes),
    'feedback', r.feedback, 'enviadaEm', r.created_at, 'ajustadaEm', r.ajustada_em,
    'questoes', coalesce((
      select pg_catalog.jsonb_agg(
        q.questao || pg_catalog.jsonb_build_object(
          'respostaAluno', r.respostas ->> (q.questao ->> 'id'),
          'pontosObtidos', coalesce((r.correcao ->> (q.questao ->> 'id'))::integer,
            sea_private.pontuar_questao(q.questao, r.respostas ->> (q.questao ->> 'id')))
        ) order by q.ordinalidade)
      from pg_catalog.jsonb_array_elements(a.questoes) with ordinality q(questao, ordinalidade)
    ), '[]'::jsonb)
  );
end;
$function$;

-- ------------------------------------------------------------------
-- 4. Ajuste de nota de questão dissertativa (professor da atividade ou admin)
-- ------------------------------------------------------------------
create or replace function public.ajustar_pontuacao(
  p_resposta_id uuid, p_questao_id text, p_pontos integer
)
returns jsonb language plpgsql security definer set search_path = ''
as $function$
declare
  caller_id uuid := (select auth.uid());
  caller_role text := sea_private.current_active_role();
  r public.respostas%rowtype;
  a public.atividades%rowtype;
  question jsonb;
  breakdown jsonb;
  new_total integer;
  diff integer;
begin
  if caller_id is null or caller_role not in ('professor', 'admin') then
    raise exception using errcode = '42501', message = 'Somente professor ou administrador ativo pode ajustar notas.';
  end if;

  select * into r from public.respostas where id = p_resposta_id for update;
  if not found then
    raise exception using errcode = 'PT404', message = 'Resposta não encontrada.';
  end if;
  select * into a from public.atividades where id = r.atividade_id;
  if caller_role = 'professor' and not sea_private.can_read_teacher_response(r.atividade_id, r.aluno_id) then
    raise exception using errcode = '42501', message = 'Você não pode ajustar notas desta atividade.';
  end if;

  select q into question from pg_catalog.jsonb_array_elements(a.questoes) q
  where q ->> 'id' = p_questao_id;
  if question is null then
    raise exception using errcode = 'PT404', message = 'Questão não encontrada.';
  end if;
  if question ->> 'tipo' is distinct from 'dissertativa' then
    raise exception using errcode = '22023', message = 'Somente questões dissertativas podem ter a nota ajustada.';
  end if;
  if p_pontos is null or p_pontos < 0 or p_pontos > coalesce((question ->> 'pontos')::integer, 0) then
    raise exception using errcode = '22023', message = 'Pontos fora do limite da questão.';
  end if;

  -- Monta a correção completa (respostas antigas podem não ter o detalhe).
  select coalesce(pg_catalog.jsonb_object_agg(q ->> 'id',
           coalesce((r.correcao ->> (q ->> 'id'))::integer,
                    sea_private.pontuar_questao(q, r.respostas ->> (q ->> 'id')))), '{}'::jsonb)
    into breakdown
  from pg_catalog.jsonb_array_elements(a.questoes) q;
  breakdown := breakdown || pg_catalog.jsonb_build_object(p_questao_id, p_pontos);

  select coalesce(pg_catalog.sum(value::integer), 0)::integer into new_total
  from pg_catalog.jsonb_each_text(breakdown);
  diff := new_total - coalesce(r.pontuacao, 0);

  update public.respostas
  set correcao = breakdown, pontuacao = new_total,
      feedback = 'Você obteve ' || new_total::text || ' pontos nesta atividade (nota revisada pelo professor).',
      ajustada_em = pg_catalog.now(), ajustada_por = caller_id
  where id = r.id;

  update public.profiles set pontos = greatest(pontos + diff, 0), updated_at = pg_catalog.now()
  where id = r.aluno_id;

  return pg_catalog.jsonb_build_object('id', r.id, 'pontuacao', new_total, 'diferenca', diff, 'correcao', breakdown);
end;
$function$;

-- ------------------------------------------------------------------
-- 5. Ranking da turma (sem e-mail nem id para o aluno)
-- ------------------------------------------------------------------
create or replace function public.ranking_turma(p_turma text default null)
returns table (posicao integer, nome text, pontos integer, eu boolean)
language plpgsql stable security definer set search_path = ''
as $function$
declare
  caller_id uuid := (select auth.uid());
  caller_role text := sea_private.current_active_role();
  v_turma text;
begin
  if caller_role = 'aluno' then
    select p.turma into v_turma from public.profiles p where p.id = caller_id;
  elsif caller_role = 'professor' then
    if not exists (select 1 from public.professor_turmas v
                   where v.professor_id = caller_id and v.turma = p_turma) then
      raise exception using errcode = '42501', message = 'Turma não vinculada a este professor.';
    end if;
    v_turma := p_turma;
  elsif caller_role = 'admin' then
    v_turma := p_turma;
  else
    raise exception using errcode = '42501', message = 'Sessão ativa obrigatória.';
  end if;

  if v_turma is null then
    return;
  end if;

  return query
  select (pg_catalog.rank() over (order by p.pontos desc))::integer, p.name, p.pontos, p.id = caller_id
  from public.profiles p
  where p.turma = v_turma and p.role = 'aluno' and p.ativo is true
  order by p.pontos desc, p.name;
end;
$function$;

-- ------------------------------------------------------------------
-- 6. Indicadores gerais (admin)
-- ------------------------------------------------------------------
create or replace function public.indicadores_admin()
returns jsonb language plpgsql stable security definer set search_path = ''
as $function$
begin
  if sea_private.current_active_role() is distinct from 'admin' then
    raise exception using errcode = '42501', message = 'Somente um administrador ativo pode ver os indicadores.';
  end if;

  return pg_catalog.jsonb_build_object(
    'totais', (select pg_catalog.jsonb_build_object(
      'alunos', pg_catalog.count(*) filter (where role = 'aluno'),
      'professores', pg_catalog.count(*) filter (where role = 'professor'),
      'admins', pg_catalog.count(*) filter (where role = 'admin'),
      'inativos', pg_catalog.count(*) filter (where ativo is not true),
      'turmas', (select pg_catalog.count(*) from public.turmas),
      'atividadesPublicadas', (select pg_catalog.count(*) from public.atividades where publicada),
      'rascunhos', (select pg_catalog.count(*) from public.atividades where not publicada),
      'entregas', (select pg_catalog.count(*) from public.respostas)
    ) from public.profiles),
    'porTurma', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
        'turma', t.nome,
        'alunos', (select pg_catalog.count(*) from public.profiles p where p.turma = t.nome and p.role = 'aluno'),
        'professores', (select pg_catalog.count(*) from public.professor_turmas v where v.turma = t.nome),
        'atividades', (select pg_catalog.count(*) from public.atividades a where a.publicada and t.nome = any(a.turmas)),
        'entregas', (select pg_catalog.count(*) from public.respostas r
                     join public.profiles p on p.id = r.aluno_id where p.turma = t.nome),
        'mediaPercentual', (select pg_catalog.round(pg_catalog.avg(
                              100.0 * r.pontuacao / nullif(sea_private.pontos_maximos(a.questoes), 0)))
                            from public.respostas r
                            join public.atividades a on a.id = r.atividade_id
                            join public.profiles p on p.id = r.aluno_id
                            where p.turma = t.nome)
      ) order by t.nome)
      from public.turmas t
    ), '[]'::jsonb)
  );
end;
$function$;

-- ------------------------------------------------------------------
-- 7. Permissões de execução
-- ------------------------------------------------------------------
revoke execute on function sea_private.check_atividade_turmas() from public, anon, authenticated;
revoke execute on function sea_private.pontuar_questao(jsonb, text) from public, anon, authenticated;
revoke execute on function sea_private.pontos_maximos(jsonb) from public, anon, authenticated;

do $$
declare f text;
begin
  foreach f in array array[
    'public.criar_turma(text)', 'public.renomear_turma(text, text)', 'public.excluir_turma(text)',
    'public.enviar_resposta(uuid, jsonb)', 'public.listar_atividades()',
    'public.revisar_resposta(uuid)', 'public.ajustar_pontuacao(uuid, text, integer)',
    'public.ranking_turma(text)', 'public.indicadores_admin()'
  ] loop
    execute 'revoke execute on function ' || f || ' from public, anon';
    execute 'grant execute on function ' || f || ' to authenticated';
  end loop;
end $$;

commit;
