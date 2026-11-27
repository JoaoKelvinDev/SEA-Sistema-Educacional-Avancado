-- ============================================================================
-- SEA - Criação de usuários de teste (admin, professor, alunos)
-- Execute no SQL Editor do Supabase APÓS rodar o bootstrap.sql
-- ============================================================================

-- ------------------------------------------------------------
-- 1. Cria usuários no auth.users (com senha criptografada)
-- ------------------------------------------------------------
-- Senha para todos: "Teste2020" (hash bcrypt gerado com custo 10)
-- Hash: $2a$10$8K1p/a0dHRxiowR8kqJxUuLzO8YqQ7vJ5Z9J5J5J5J5J5J5J5J5J5J5J5J
-- Nota: O Supabase usa crypt() do PostgreSQL com bcrypt. O hash acima é ilustrativo.
-- O ideal é criar via Dashboard ou usar supabase auth admin API.
-- Este script usa a função auth.admin.create_user via service_role (precisa de Edge Function ou CLI).

-- Como workaround, vamos inserir direto em auth.users e profiles
-- ATENÇÃO: Em produção, use o Dashboard ou a Edge Function smart-action.
-- Para teste local, isto funciona se você definir a senha via Dashboard depois.

-- ------------------------------------------------------------
-- OPÇÃO RECOMENDADA: Use o Dashboard do Supabase
-- ------------------------------------------------------------
-- 1. Vá em Authentication > Users > Add user
-- 2. Crie estes 4 usuários com senha "Teste2020":
--    - admin@sea.com      → depois edite raw_app_meta_data: {"sea_role": "admin"}
--    - profsea@gmail.com  → depois edite raw_app_meta_data: {"sea_role": "professor"}
--    - alunosea@gmail.com → raw_app_meta_data: {"sea_role": "aluno"} + user_metadata: {"turma": "1º Ano A"}
--    - joao2@gmail.com    → raw_app_meta_data: {"sea_role": "aluno"} + user_metadata: {"turma": "1º Ano A"}

-- ------------------------------------------------------------
-- 2. ALTERNATIVA: Script para rodar via psql/CLI com service_role
-- ------------------------------------------------------------
-- Se você tem o Supabase CLI logado no projeto, pode rodar:
--
-- supabase functions invoke smart-action --data '{"email":"profsea@gmail.com","name":"Professor Teste","password":"Teste2020"}' \
--   --header "Authorization: Bearer <SEU_ACCESS_TOKEN_DE_ADMIN>"
--
-- Mas precisa do admin já logado para pegar o token.

-- ------------------------------------------------------------
-- 3. APÓS CRIAR OS USUÁRIOS NO AUTH: Vincular professor às turmas
-- ------------------------------------------------------------
-- Rode ESTE trecho DEPOIS que os 4 usuários existirem em auth.users
-- (substitua os UUIDs pelos IDs reais criados):

/*
-- Exemplo com placeholders - SUBSTITUA PELOS UUIDs REAIS:
-- SELECT id, email FROM auth.users WHERE email IN ('admin@sea.com', 'profsea@gmail.com', 'alunosea@gmail.com', 'joao2@gmail.com');

-- Supondo IDs (PEGUE OS REAIS COM O SELECT ACIMA):
-- admin_id      := 'uuid-do-admin'
-- professor_id  := 'uuid-do-professor'
-- aluno1_id     := 'uuid-do-aluno1'
-- aluno2_id     := 'uuid-do-aluno2'

-- Vincula professor às turmas (admin executa):
SELECT public.set_professor_turmas(
  '<professor_id_aqui>'::uuid,
  ARRAY['1º Ano A', '1º Ano B', '2º Ano A']
);

-- Verifica vínculos:
SELECT * FROM public.professor_turmas;

-- Verifica perfis criados pelo trigger:
SELECT id, email, name, role, turma, ativo FROM public.profiles ORDER BY role, name;
*/

-- ------------------------------------------------------------
-- 4. DADOS DE TESTE ADICIONAIS (opcional)
-- ------------------------------------------------------------
-- Atividade de exemplo (professor cria via frontend, mas pode inserir direto):
/*
INSERT INTO public.atividades (titulo, descricao, professor_id, professor_nome, materia, turmas, questoes, publicada)
VALUES (
  'Equações do 2º Grau - Revisão',
  'Revisão de equações quadráticas para o ENEM',
  '<professor_id_aqui>'::uuid,
  'Professor Teste',
  'Matemática',
  ARRAY['1º Ano A'],
  '[
    {"enunciado": "Qual o discriminante da equação x² - 5x + 6 = 0?", "tipo": "multipla_escolha", "alternativas": ["1", "4", "9", "16"], "gabarito": "1", "pontos": 10},
    {"enunciado": "As raízes de x² - 5x + 6 = 0 são:", "tipo": "multipla_escolha", "alternativas": ["2 e 3", "-2 e -3", "1 e 6", "0 e 5"], "gabarito": "2 e 3", "pontos": 10},
    {"enunciado": "Explique como resolver uma equação do 2º grau usando a fórmula de Bhaskara.", "tipo": "dissertativa", "gabarito": "Deve citar: calcular discriminante (delta = b² - 4ac), se delta < 0 não há raízes reais, se delta = 0 raiz única (-b/2a), se delta > 0 duas raízes ((-b ± √delta)/2a).", "pontos": 20}
  ]'::jsonb,
  true
);
*/

-- ------------------------------------------------------------
-- RESUMO DO QUE FAZER NO DASHBOARD (mais simples):
-- ------------------------------------------------------------
-- 1. Authentication > Users > Add user (4x):
--    • admin@sea.com / Teste2020 → User Metadata > raw_app_meta_data: {"sea_role": "admin"}
--    • profsea@gmail.com / Teste2020 → raw_app_meta_data: {"sea_role": "professor"}
--    • alunosea@gmail.com / Teste2020 → raw_app_meta_data: {"sea_role": "aluno"} + user_metadata: {"name": "Aluno Teste 1", "turma": "1º Ano A"}
--    • joao2@gmail.com / Teste2020 → raw_app_meta_data: {"sea_role": "aluno"} + user_metadata: {"name": "João Silva", "turma": "1º Ano A"}
--
-- 2. Após criar todos, pegue o UUID do professor:
--    SELECT id FROM auth.users WHERE email = 'profsea@gmail.com';
--
-- 3. No SQL Editor, rode:
--    SELECT public.set_professor_turmas('<UUID_DO_PROFESSOR>'::uuid, ARRAY['1º Ano A', '1º Ano B']);
--
-- 4. Pronto! Teste no frontend:
--    • Login como professor → cria atividade → publica para "1º Ano A"
--    • Login como aluno → vê atividade → responde → ganha pontos
--    • Login como admin → vê relatórios