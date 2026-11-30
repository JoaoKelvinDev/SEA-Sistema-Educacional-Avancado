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

export interface AjusteResultado {
  id: string;
  pontuacao: number;
  diferenca: number;
  correcao: Record<string, number>;
}

export async function ajustarPontuacao(respostaId: string, questaoId: string, pontos: number): Promise<AjusteResultado> {
  const { data, error } = await supabase.rpc('ajustar_pontuacao', {
    p_resposta_id: respostaId,
    p_questao_id: questaoId,
    p_pontos: pontos,
  });
  if (error) throw new Error(error.message || 'Não foi possível ajustar a nota.');
  return data as AjusteResultado;
}

/** Converte o valor de um <input type="datetime-local"> para ISO (ou null). */
export const prazoParaIso = (valor: string): string | null => (valor ? new Date(valor).toISOString() : null);

/** Converte um prazo ISO para o formato de <input type="datetime-local">, no fuso local. */
export const isoParaPrazo = (iso?: string | null): string => {
  if (!iso) return '';
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
