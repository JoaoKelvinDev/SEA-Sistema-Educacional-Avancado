import { supabase } from '@/lib/supabase';
import type { Questao } from '@/types';

export interface PosicaoRanking {
  posicao: number;
  nome: string;
  pontos: number;
  eu: boolean;
}

export interface QuestaoRevisada extends Questao {
  respostaAluno: string | null;
  pontosObtidos: number;
}

export interface RevisaoResposta {
  atividadeId: string;
  titulo: string;
  materia: string;
  pontuacao: number;
  pontosMaximos: number;
  feedback: string | null;
  enviadaEm: string;
  ajustadaEm: string | null;
  questoes: QuestaoRevisada[];
}

export async function rankingTurma(turma?: string): Promise<PosicaoRanking[]> {
  const { data, error } = await supabase.rpc('ranking_turma', turma ? { p_turma: turma } : {});
  if (error) throw new Error(error.message || 'Não foi possível carregar o ranking.');
  return (data ?? []) as PosicaoRanking[];
}

export async function revisarResposta(atividadeId: string): Promise<RevisaoResposta> {
  const { data, error } = await supabase.rpc('revisar_resposta', { p_atividade_id: atividadeId });
  if (error) throw new Error(error.message || 'Não foi possível carregar a correção.');
  return data as RevisaoResposta;
}
