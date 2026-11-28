-- ============================================================================
-- SEA - Usuários de teste (admin, professor, alunos)
-- Pré-requisitos, nesta ordem:
--   1. bootstrap.sql
--   2. migrations/20261127_etapa5_correcao_servidor.sql
--   3. migrations/20261128_sync_role_from_app_metadata.sql
-- ============================================================================
--
-- COMO O PAPEL É DEFINIDO
--   O papel vem SOMENTE de app_metadata.sea_role (aluno | professor | admin),
--   que só o backend (service_role) consegue gravar. O Auth insere o usuário e
--   depois grava o app_metadata; o trigger on_auth_user_app_metadata_updated
--   (etapa 6) sincroniza profiles.role nesse momento. Sem sea_role = aluno.
--   NÃO é possível mudar o papel editando profiles pelo navegador.
--
-- ------------------------------------------------------------
-- 1. Criar os usuários (escolha UMA opção)
-- ------------------------------------------------------------
-- Opção A - Auth Admin API (recomendada; use a service_role key, nunca no frontend):
--
--   POST https://<REF>.supabase.co/auth/v1/admin/users
--   headers: apikey: <SERVICE_ROLE>, Authorization: Bearer <SERVICE_ROLE>
--   body:
--   { "email": "profsea@gmail.com", "password": "<senha, mín. 6 caracteres>",
--     "email_confirm": true,
--     "app_metadata":  { "sea_role": "professor" },
--     "user_metadata": { "name": "Professor Teste" } }
--
--   Para alunos inclua a turma: "user_metadata": { "name": "...", "turma": "1º Ano A" }
--
-- Opção B - Dashboard: Authentication > Users > Add user (marque auto-confirm).
--   Depois defina o papel pelo SQL abaixo (o trigger sincroniza o perfil):
--
--   update auth.users
--   set raw_app_meta_data = raw_app_meta_data || '{"sea_role": "admin"}'::jsonb
--   where email = 'admin@sea.com';
--
-- Professores também podem ser criados pelo admin no frontend
-- (Gerenciar Professores -> Edge Function smart-action).

-- ------------------------------------------------------------
-- 2. Turma de alunos criados sem turma (rodar no SQL Editor)
-- ------------------------------------------------------------
-- update public.profiles set turma = '1º Ano A'
-- where email = 'aluno@sea.com' and role = 'aluno';

-- ------------------------------------------------------------
-- 3. Vincular professor às turmas (rodar no SQL Editor)
-- ------------------------------------------------------------
-- No SQL Editor (papel postgres) insira direto. A RPC set_professor_turmas
-- exige um admin logado (auth.uid()) e é a usada pelo frontend.
--
-- insert into public.professor_turmas (professor_id, turma)
-- select id, t from public.profiles, unnest(array['1º Ano A', '1º Ano B']) t
-- where email = 'profsea@gmail.com' and role = 'professor'
-- on conflict do nothing;

-- ------------------------------------------------------------
-- 4. Conferência
-- ------------------------------------------------------------
-- select p.email, p.role, p.turma, p.ativo,
--        (select string_agg(turma, ', ') from public.professor_turmas pt
--          where pt.professor_id = p.id) as turmas_professor
-- from public.profiles p order by p.role, p.email;

-- ------------------------------------------------------------
-- 5. Atividade de exemplo (opcional; normalmente o professor cria pelo frontend)
-- ------------------------------------------------------------
-- Cada questão precisa de "id" (usado por enviar_resposta para corrigir).
/*
insert into public.atividades (titulo, descricao, professor_id, professor_nome, materia, turmas, questoes, publicada)
select
  'Equações do 2º Grau - Revisão',
  'Revisão de equações quadráticas para o ENEM',
  p.id, p.name, 'Matemática', array['1º Ano A'],
  '[
    {"id": "q1", "enunciado": "Qual o discriminante da equação x² - 5x + 6 = 0?", "tipo": "multipla_escolha", "alternativas": ["1", "4", "9", "16"], "gabarito": "1", "pontos": 10},
    {"id": "q2", "enunciado": "As raízes de x² - 5x + 6 = 0 são:", "tipo": "multipla_escolha", "alternativas": ["2 e 3", "-2 e -3", "1 e 6", "0 e 5"], "gabarito": "2 e 3", "pontos": 10},
    {"id": "q3", "enunciado": "Explique como resolver uma equação do 2º grau usando a fórmula de Bhaskara.", "tipo": "dissertativa", "gabarito": "Calcular o discriminante delta = b² - 4ac; delta negativo não há raízes reais; delta zero raiz única; delta positivo duas raízes.", "pontos": 20}
  ]'::jsonb,
  true
from public.profiles p where p.email = 'profsea@gmail.com' and p.role = 'professor';
*/
