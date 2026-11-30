import type { Atividade, Questao, RespostaAluno, User } from '@/types';
import { infoPrazo } from '@/lib/prazo';

export const pontosMaximos = (atividade: Atividade) =>
  atividade.questoes.reduce((total, q) => total + (q.pontos || 0), 0);

export const percentual = (obtido: number, maximo: number) =>
  maximo > 0 ? Math.round((obtido / maximo) * 100) : 0;

export interface DesempenhoQuestao {
  atividade: Atividade;
  questao: Questao;
  indice: number;
  respostas: number;
  /** Média de aproveitamento na questão (0–100). */
  acerto: number;
}

/** Acerto médio por questão, usando a correção por questão gravada no servidor. */
export function desempenhoPorQuestao(atividades: Atividade[], respostas: RespostaAluno[]): DesempenhoQuestao[] {
  const resultado: DesempenhoQuestao[] = [];
  atividades.forEach((atividade) => {
    const daAtividade = respostas.filter((r) => r.atividadeId === atividade.id && r.correcao);
    if (daAtividade.length === 0) return;
    atividade.questoes.forEach((questao, indice) => {
      if (!questao.pontos) return;
      const soma = daAtividade.reduce((s, r) => s + (r.correcao?.[questao.id] ?? 0), 0);
      resultado.push({
        atividade, questao, indice,
        respostas: daAtividade.length,
        acerto: Math.round((soma / (daAtividade.length * questao.pontos)) * 100),
      });
    });
  });
  return resultado;
}

export type SituacaoEntrega = 'entregue' | 'pendente' | 'atrasada';

export interface EntregaAluno {
  aluno: User;
  resposta?: RespostaAluno;
  situacao: SituacaoEntrega;
}

/** Situação de cada aluno das turmas da atividade. */
export function entregasDaAtividade(atividade: Atividade, alunos: User[], respostas: RespostaAluno[]): EntregaAluno[] {
  const encerrada = infoPrazo(atividade.prazo).encerrado;
  return alunos
    .filter((a) => a.turma && atividade.turmas.includes(a.turma))
    .map((aluno) => {
      const resposta = respostas.find((r) => r.atividadeId === atividade.id && r.alunoId === aluno.id);
      const situacao: SituacaoEntrega = resposta ? 'entregue' : encerrada ? 'atrasada' : 'pendente';
      return { aluno, resposta, situacao };
    })
    .sort((a, b) => {
      const ordem = { atrasada: 0, pendente: 1, entregue: 2 };
      return ordem[a.situacao] - ordem[b.situacao] || a.aluno.name.localeCompare(b.aluno.name);
    });
}

export interface AlunoAtencao {
  aluno: User;
  media: number | null;
  atrasadas: number;
  pendentes: number;
  motivos: string[];
}

/** Alunos com média abaixo de 60% ou com atividades vencidas sem entrega. */
export function alunosQuePrecisamDeAtencao(
  atividades: Atividade[], alunos: User[], respostas: RespostaAluno[],
): AlunoAtencao[] {
  const publicadas = atividades.filter((a) => a.publicada);
  return alunos
    .map((aluno) => {
      const daTurma = publicadas.filter((a) => aluno.turma && a.turmas.includes(aluno.turma));
      const entregues = daTurma
        .map((a) => ({ a, r: respostas.find((r) => r.atividadeId === a.id && r.alunoId === aluno.id) }))
        .filter((x) => x.r);
      const media = entregues.length
        ? Math.round(entregues.reduce((s, { a, r }) => s + percentual(r!.pontuacao ?? 0, pontosMaximos(a)), 0) / entregues.length)
        : null;
      const semEntrega = daTurma.filter((a) => !respostas.some((r) => r.atividadeId === a.id && r.alunoId === aluno.id));
      const atrasadas = semEntrega.filter((a) => infoPrazo(a.prazo).encerrado).length;
      const motivos: string[] = [];
      if (media !== null && media < 60) motivos.push(`Média de ${media}%`);
      if (atrasadas > 0) motivos.push(`${atrasadas} ${atrasadas === 1 ? 'atividade vencida' : 'atividades vencidas'} sem entrega`);
      return { aluno, media, atrasadas, pendentes: semEntrega.length - atrasadas, motivos };
    })
    .filter((x) => x.motivos.length > 0)
    .sort((a, b) => b.atrasadas - a.atrasadas || (a.media ?? 101) - (b.media ?? 101));
}
