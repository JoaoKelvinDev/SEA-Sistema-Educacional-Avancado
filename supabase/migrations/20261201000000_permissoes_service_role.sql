-- Fase 1: torna explícitas as permissões do service_role.
--
-- Em produção elas vieram dos privilégios padrão do projeto quando as tabelas
-- foram criadas. Em um banco novo (Supabase local, CI, projeto de teste) esses
-- padrões não concedem SELECT/INSERT/UPDATE/DELETE, e as Edge Functions
-- (smart-action) param de funcionar. Em produção esta migration não altera nada.

begin;

grant select, insert, update, delete
  on public.profiles, public.atividades, public.respostas,
     public.professor_turmas, public.turmas
  to service_role;

grant execute on function
  public.listar_atividades(),
  public.enviar_resposta(uuid, jsonb),
  public.revisar_resposta(uuid),
  public.ajustar_pontuacao(uuid, text, integer),
  public.ranking_turma(text),
  public.indicadores_admin(),
  public.criar_turma(text),
  public.renomear_turma(text, text),
  public.excluir_turma(text)
  to service_role;

commit;
