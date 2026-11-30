import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';

// ---------------------------------------------------------------
// smart-action (Edge Function, somente admin)
// ---------------------------------------------------------------

async function smartAction<T>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke('smart-action', { body });
  if (error) {
    // Para respostas não-2xx o corpo JSON vem em error.context (Response).
    let mensagem = 'Não foi possível concluir a ação.';
    const contexto = (error as { context?: Response }).context;
    if (contexto && typeof contexto.json === 'function') {
      try {
        const corpo = await contexto.json();
        if (corpo?.error) mensagem = String(corpo.error);
      } catch { /* mantém a mensagem padrão */ }
    }
    throw new Error(mensagem);
  }
  return data as T;
}

export interface NovaConta { name: string; email: string; password: string; turma?: string }

export const criarProfessor = (conta: NovaConta) =>
  smartAction<{ success: boolean; user: { id: string } }>({ action: 'criar_professor', ...conta });

export const criarAluno = (conta: NovaConta) =>
  smartAction<{ success: boolean; user: { id: string } }>({ action: 'criar_aluno', ...conta });

export interface ResultadoLinha { linha: number; email: string; ok: boolean; erro?: string; id?: string }
export const criarAlunosLote = (alunos: NovaConta[]) =>
  smartAction<{ success: boolean; criados: number; falhas: number; resultados: ResultadoLinha[] }>({
    action: 'criar_alunos_lote', alunos,
  });

export const definirAtivo = (userId: string, ativo: boolean) =>
  smartAction<{ success: boolean }>({ action: 'definir_ativo', userId, ativo });

export const redefinirSenha = (userId: string, password: string) =>
  smartAction<{ success: boolean }>({ action: 'redefinir_senha', userId, password });

/** Senha temporária legível (sem caracteres ambíguos como 0/O, 1/l). */
export function gerarSenha(tamanho = 10): string {
  const letras = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ';
  const numeros = '23456789';
  const todos = letras + numeros;
  const bytes = new Uint32Array(tamanho);
  crypto.getRandomValues(bytes);
  const chars = Array.from(bytes, (b) => todos[b % todos.length]);
  // Garante ao menos um número.
  chars[bytes[0] % tamanho] = numeros[bytes[1] % numeros.length];
  return chars.join('');
}

// ---------------------------------------------------------------
// Turmas e indicadores (RPCs da Etapa 7)
// ---------------------------------------------------------------

const erroRpc = (error: { message?: string } | null, padrao: string) => new Error(error?.message || padrao);

export async function listarTurmas(): Promise<string[]> {
  const { data, error } = await supabase.from('turmas').select('nome').order('nome');
  if (error) throw erroRpc(error, 'Não foi possível carregar as turmas.');
  return (data ?? []).map((t) => t.nome as string);
}

export async function criarTurma(nome: string) {
  const { error } = await supabase.rpc('criar_turma', { p_nome: nome });
  if (error) throw erroRpc(error, 'Não foi possível criar a turma.');
}

export async function renomearTurma(atual: string, novo: string) {
  const { error } = await supabase.rpc('renomear_turma', { p_nome_atual: atual, p_nome_novo: novo });
  if (error) throw erroRpc(error, 'Não foi possível renomear a turma.');
}

export async function excluirTurma(nome: string) {
  const { error } = await supabase.rpc('excluir_turma', { p_nome: nome });
  if (error) throw erroRpc(error, 'Não foi possível excluir a turma.');
}

export interface IndicadoresAdmin {
  totais: {
    alunos: number; professores: number; admins: number; inativos: number; turmas: number;
    atividadesPublicadas: number; rascunhos: number; entregas: number;
  };
  porTurma: Array<{
    turma: string; alunos: number; professores: number; atividades: number; entregas: number;
    mediaPercentual: number | null;
  }>;
}

export async function indicadoresAdmin(): Promise<IndicadoresAdmin> {
  const { data, error } = await supabase.rpc('indicadores_admin');
  if (error) throw erroRpc(error, 'Não foi possível carregar os indicadores.');
  return data as IndicadoresAdmin;
}

/** Lista de turmas com recarga manual. */
export function useTurmas() {
  const [turmas, setTurmas] = useState<string[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);

  const recarregar = useCallback(async () => {
    setCarregando(true);
    try {
      setTurmas(await listarTurmas());
      setErro(null);
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Erro ao carregar turmas.');
    } finally {
      setCarregando(false);
    }
  }, []);

  useEffect(() => { void recarregar(); }, [recarregar]);
  return { turmas, carregando, erro, recarregar };
}

// ---------------------------------------------------------------
// LGPD: exportação e exclusão dos dados de um aluno
// ---------------------------------------------------------------

export const excluirAluno = (userId: string, confirmarEmail: string) =>
  smartAction<{ success: boolean }>({ action: 'excluir_aluno', userId, confirmarEmail });

/** Reúne tudo o que o SEA guarda sobre o aluno e baixa como JSON. */
export async function exportarDadosAluno(alunoId: string): Promise<void> {
  const [perfil, respostas] = await Promise.all([
    supabase.from('profiles').select('id, email, name, role, turma, pontos, badges, ativo, created_at, updated_at').eq('id', alunoId).maybeSingle(),
    supabase.from('respostas').select('id, atividade_id, respostas, pontuacao, feedback, correcao, ajustada_em, created_at').eq('aluno_id', alunoId),
  ]);
  if (perfil.error || !perfil.data) throw new Error('Não foi possível ler o perfil do aluno.');
  if (respostas.error) throw new Error('Não foi possível ler as respostas do aluno.');

  const ids = [...new Set((respostas.data ?? []).map((r) => r.atividade_id))];
  const atividades = ids.length
    ? await supabase.from('atividades').select('id, titulo, materia, professor_nome').in('id', ids)
    : { data: [], error: null };
  if (atividades.error) throw new Error('Não foi possível ler as atividades.');
  const porId = new Map((atividades.data ?? []).map((a) => [a.id, a]));

  const conteudo = {
    geradoEm: new Date().toISOString(),
    observacao: 'Dados pessoais mantidos pelo SEA sobre este aluno (LGPD, art. 18).',
    perfil: perfil.data,
    respostas: (respostas.data ?? []).map((r) => ({ ...r, atividade: porId.get(r.atividade_id) ?? null })),
  };
  const blob = new Blob([JSON.stringify(conteudo, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `sea-dados-${perfil.data.email.replace(/[^a-z0-9]+/gi, '-')}.json`;
  a.click();
  URL.revokeObjectURL(url);
}
