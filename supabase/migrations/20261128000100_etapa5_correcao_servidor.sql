-- Etapa 5: correção e crédito de pontos no servidor.
-- Alunos recebem questões sem gabarito; respostas e pontuação são gravadas
-- juntas em uma única transação autenticada.

begin;

create or replace function public.listar_atividades()
returns table (
  id uuid,
  titulo text,
  descricao text,
  professor_id uuid,
  professor_nome text,
  materia text,
  turmas text[],
  questoes jsonb,
  publicada boolean,
  created_at timestamptz,
  updated_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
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
  select
    a.id, a.titulo, a.descricao, a.professor_id, a.professor_nome,
    a.materia, a.turmas,
    case
      when caller_role = 'aluno' then coalesce((
        select pg_catalog.jsonb_agg(q.questao - 'gabarito' order by q.ordinalidade)
        from pg_catalog.jsonb_array_elements(a.questoes) with ordinality as q(questao, ordinalidade)
      ), '[]'::jsonb)
      else a.questoes
    end,
    a.publicada, a.created_at, a.updated_at
  from public.atividades a
  where caller_role = 'admin'
     or (caller_role = 'professor' and a.professor_id = caller_id
         and sea_private.can_manage_activity(a.professor_id, a.turmas))
     or (caller_role = 'aluno' and a.publicada is true
         and sea_private.can_read_student_activity(a.professor_id, a.turmas))
  order by a.created_at desc;
end;
$function$;

create or replace function public.enviar_resposta(
  p_atividade_id uuid,
  p_respostas jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  caller_id uuid := (select auth.uid());
  caller_role text := sea_private.current_active_role();
  activity_row public.atividades%rowtype;
  question jsonb;
  question_id text;
  expected text;
  submitted text;
  normalized_expected text;
  normalized_submitted text;
  answer_tokens text[];
  token text;
  total_keywords integer;
  found_keywords integer;
  earned integer := 0;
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

  select a.* into activity_row
  from public.atividades a
  where a.id = p_atividade_id and a.publicada is true;
  if not found then
    raise exception using errcode = 'P0002', message = 'Atividade não encontrada.';
  end if;

  -- Serializa tentativas concorrentes do mesmo aluno na mesma atividade.
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_atividade_id::text || ':' || caller_id::text, 0)
  );
  if exists (
    select 1 from public.respostas r
    where r.atividade_id = p_atividade_id and r.aluno_id = caller_id
  ) then
    raise exception using errcode = '23505', message = 'Esta atividade já foi enviada por este aluno.';
  end if;

  if (select pg_catalog.count(*) from pg_catalog.jsonb_object_keys(p_respostas))
     <> pg_catalog.jsonb_array_length(activity_row.questoes) then
    raise exception using errcode = '22023', message = 'Responda todas as questões antes de enviar.';
  end if;

  for question in select value from pg_catalog.jsonb_array_elements(activity_row.questoes)
  loop
    question_id := question ->> 'id';
    expected := coalesce(question ->> 'gabarito', '');
    submitted := p_respostas ->> question_id;
    if question_id is null
       or pg_catalog.jsonb_typeof(p_respostas -> question_id) is distinct from 'string'
       or submitted is null
       or pg_catalog.btrim(submitted) = '' then
      raise exception using errcode = '22023', message = 'Há uma questão sem resposta.';
    end if;

    normalized_expected := pg_catalog.translate(
      pg_catalog.lower(pg_catalog.btrim(expected)),
      'áàâãäéèêëíìîïóòôõöúùûüç',
      'aaaaaeeeeiiiiooooouuuuc'
    );
    normalized_submitted := pg_catalog.translate(
      pg_catalog.lower(pg_catalog.btrim(submitted)),
      'áàâãäéèêëíìîïóòôõöúùûüç',
      'aaaaaeeeeiiiiooooouuuuc'
    );
    if question ->> 'tipo' in ('multipla_escolha', 'verdadeiro_falso') then
      if normalized_submitted = normalized_expected then
        earned := earned + coalesce((question ->> 'pontos')::integer, 0);
      end if;
    elsif question ->> 'tipo' = 'dissertativa' then
      select coalesce(pg_catalog.array_agg(distinct word), '{}'::text[])
        into answer_tokens
      from pg_catalog.regexp_split_to_table(normalized_submitted, '[^[:alnum:]_]+') as words(word)
      where pg_catalog.char_length(word) > 3;

      total_keywords := 0;
      found_keywords := 0;
      for token in
        select word
        from pg_catalog.regexp_split_to_table(normalized_expected, '[^[:alnum:]_]+') as words(word)
        where pg_catalog.char_length(word) > 3
      loop
        total_keywords := total_keywords + 1;
        if token = any(answer_tokens) then
          found_keywords := found_keywords + 1;
        end if;
      end loop;

      if total_keywords > 0 and found_keywords::numeric / total_keywords >= 0.3 then
        earned := earned + pg_catalog.round(
          coalesce((question ->> 'pontos')::integer, 0)::numeric
          * found_keywords::numeric / total_keywords
        )::integer;
      elsif total_keywords = 0 and normalized_submitted = normalized_expected then
        earned := earned + coalesce((question ->> 'pontos')::integer, 0);
      end if;
    else
      raise exception using errcode = '22023', message = 'Tipo de questão inválido na atividade.';
    end if;
  end loop;

  insert into public.respostas (atividade_id, aluno_id, respostas, pontuacao, feedback)
  values (
    p_atividade_id,
    caller_id,
    p_respostas,
    earned,
    'Você obteve ' || earned::text || ' pontos nesta atividade!'
  )
  returning id into response_id;

  update public.profiles
  set pontos = pontos + earned,
      updated_at = pg_catalog.now()
  where id = caller_id;

  return pg_catalog.jsonb_build_object(
    'id', response_id,
    'pontuacao', earned,
    'pontosAtualizados', true,
    'feedback', 'Você obteve ' || earned::text || ' pontos nesta atividade!'
  );
end;
$function$;

-- Impede leitura direta da coluna de questões, que contém gabaritos. A RPC
-- acima é o único caminho de leitura do cliente e aplica a visibilidade por papel.
revoke select on public.atividades from authenticated;
grant select (id, titulo, descricao, professor_id, professor_nome, materia, turmas,
              publicada, created_at, updated_at) on public.atividades to authenticated;

-- A nota não pode mais ser escolhida pelo navegador nem creditada por UPDATE.
revoke insert (atividade_id, aluno_id, respostas, pontuacao, feedback)
  on public.respostas from authenticated;
revoke update (pontos) on public.profiles from authenticated;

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

  if new.pontos is distinct from old.pontos then
    raise exception using errcode = '42501',
      message = 'A pontuacao so pode ser atualizada pelo servidor ao corrigir uma atividade.';
  end if;
  return new;
end;
$function$;

revoke execute on function public.listar_atividades() from public, anon, authenticated;
revoke execute on function public.enviar_resposta(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.listar_atividades() to authenticated;
grant execute on function public.enviar_resposta(uuid, jsonb) to authenticated;

commit;
