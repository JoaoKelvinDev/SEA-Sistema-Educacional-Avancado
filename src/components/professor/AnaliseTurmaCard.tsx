import { useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Card } from '@/components/ui/card';
import { AlertTriangle, LineChart, ListX } from 'lucide-react';
import type { Atividade, RespostaAluno, User } from '@/types';
import {
  alunosQuePrecisamDeAtencao, desempenhoPorQuestao, percentual, pontosMaximos,
} from '@/lib/analiseTurma';

interface AnaliseTurmaCardProps {
  turmas: string[];
  atividades: Atividade[];
  respostas: RespostaAluno[];
  alunos: User[];
  onAbrirAtividade: (atividade: Atividade) => void;
}

const corBarra = (pct: number) => (pct >= 80 ? '#10b981' : pct >= 60 ? '#1655d8' : pct >= 40 ? '#f59e0b' : '#ef4444');
const encurtar = (texto: string, max = 14) => (texto.length > max ? `${texto.slice(0, max - 1)}…` : texto);

const AnaliseTurmaCard = ({ turmas, atividades, respostas, alunos, onAbrirAtividade }: AnaliseTurmaCardProps) => {
  const [turma, setTurma] = useState<string>(turmas[0] ?? '');
  const turmaAtual = turmas.includes(turma) ? turma : turmas[0] ?? '';

  const dados = useMemo(() => {
    const daTurma = atividades.filter((a) => a.publicada && a.turmas.includes(turmaAtual));
    const alunosTurma = alunos.filter((a) => a.turma === turmaAtual && a.ativo !== false);
    const idsAlunos = new Set(alunosTurma.map((a) => a.id));
    const respostasTurma = respostas.filter((r) => idsAlunos.has(r.alunoId));

    const porAtividade = daTurma
      .map((a) => {
        const rs = respostasTurma.filter((r) => r.atividadeId === a.id);
        const max = pontosMaximos(a);
        return {
          atividade: a,
          nome: encurtar(a.titulo),
          titulo: a.titulo,
          media: rs.length ? Math.round(rs.reduce((s, r) => s + percentual(r.pontuacao ?? 0, max), 0) / rs.length) : null,
          entregas: rs.length,
          data: a.dataCriacao,
        };
      })
      .sort((a, b) => new Date(a.data).getTime() - new Date(b.data).getTime());

    return {
      grafico: porAtividade.filter((a) => a.media !== null),
      semEntregas: porAtividade.filter((a) => a.media === null).length,
      questoes: desempenhoPorQuestao(daTurma, respostasTurma).filter((q) => q.acerto < 70).sort((a, b) => a.acerto - b.acerto).slice(0, 4),
      atencao: alunosQuePrecisamDeAtencao(daTurma, alunosTurma, respostasTurma).slice(0, 5),
      totalAlunos: alunosTurma.length,
    };
  }, [atividades, alunos, respostas, turmaAtual]);

  return (
    <Card className="mt-4 rounded-lg border-[#dce8fb] bg-white p-4 shadow-none">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-50 text-blue-600"><LineChart className="h-4 w-4" /></div>
          <div>
            <h3 className="text-sm font-bold text-[#122554]">Análise da Turma</h3>
            <p className="text-[11px] text-[#7185a9]">Média por atividade, questões difíceis e alunos que precisam de atenção.</p>
          </div>
        </div>
        {turmas.length > 1 && (
          <div role="tablist" aria-label="Turma" className="flex flex-wrap gap-1.5">
            {turmas.map((t) => (
              <button
                key={t}
                type="button"
                role="tab"
                aria-selected={t === turmaAtual}
                onClick={() => setTurma(t)}
                className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                  t === turmaAtual ? 'bg-[#1655d8] text-white' : 'border border-[#dce8fb] text-[#61779f] hover:text-[#1655d8]'
                }`}
              >
                {t}
              </button>
            ))}
          </div>
        )}
      </div>

      {turmas.length === 0 ? (
        <p className="py-8 text-center text-sm text-[#7185a9]">Nenhuma turma atribuída pela administração.</p>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1.5fr_1fr]">
          <div className="rounded-lg border border-[#e0eafb] p-3">
            <p className="mb-2 text-xs font-semibold text-[#21355e]">Média por atividade · {turmaAtual}</p>
            {dados.grafico.length === 0 ? (
              <div className="flex h-[220px] items-center justify-center text-center text-xs text-[#7185a9]">
                Ainda não há entregas nesta turma.
              </div>
            ) : (
              <div className="h-[220px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={dados.grafico} margin={{ top: 8, right: 4, left: -24, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#eef3fc" />
                    <XAxis dataKey="nome" tick={{ fontSize: 10, fill: '#7185a9' }} axisLine={false} tickLine={false} interval={0} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 10, fill: '#7185a9' }} axisLine={false} tickLine={false} />
                    <Tooltip
                      cursor={{ fill: '#f3f7ff' }}
                      formatter={(v: number) => [`${v}%`, 'Média']}
                      labelFormatter={(_, p) => {
                        const item = p?.[0]?.payload;
                        return item ? `${item.titulo} · ${item.entregas} ${item.entregas === 1 ? 'entrega' : 'entregas'}` : '';
                      }}
                    />
                    <Bar
                      dataKey="media"
                      radius={[4, 4, 0, 0]}
                      maxBarSize={44}
                      isAnimationActive={false}
                      cursor="pointer"
                      onClick={(item: { atividade?: Atividade }) => item.atividade && onAbrirAtividade(item.atividade)}
                    >
                      {dados.grafico.map((d) => <Cell key={d.atividade.id} fill={corBarra(d.media ?? 0)} />)}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
            <p className="mt-1 text-[11px] text-[#9bb0d3]">
              Clique numa barra para ver as respostas.{dados.semEntregas > 0 && ` ${dados.semEntregas} atividade(s) ainda sem entregas.`}
            </p>
          </div>

          <div className="space-y-4">
            <div className="rounded-lg border border-[#e0eafb] p-3">
              <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-[#21355e]">
                <AlertTriangle className="h-3.5 w-3.5 text-amber-500" /> Precisam de atenção
              </p>
              {dados.atencao.length === 0 ? (
                <p className="py-2 text-[11px] text-[#7185a9]">
                  {dados.totalAlunos === 0 ? 'Nenhum aluno nesta turma.' : 'Nenhum aluno com média abaixo de 60% ou entregas vencidas.'}
                </p>
              ) : (
                <ul className="space-y-1.5">
                  {dados.atencao.map(({ aluno, motivos }) => (
                    <li key={aluno.id} className="flex items-start justify-between gap-2 rounded-md bg-amber-50/60 px-2.5 py-1.5 text-xs">
                      <span className="font-semibold text-[#21355e]">{aluno.name}</span>
                      <span className="text-right text-[11px] text-amber-800">{motivos.join(' · ')}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="rounded-lg border border-[#e0eafb] p-3">
              <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-[#21355e]">
                <ListX className="h-3.5 w-3.5 text-red-500" /> Questões com mais erros
              </p>
              {dados.questoes.length === 0 ? (
                <p className="py-2 text-[11px] text-[#7185a9]">Nenhuma questão abaixo de 70% de acerto.</p>
              ) : (
                <ul className="space-y-2">
                  {dados.questoes.map(({ atividade, questao, indice, acerto }) => (
                    <li key={`${atividade.id}-${questao.id}`}>
                      <button
                        type="button"
                        onClick={() => onAbrirAtividade(atividade)}
                        className="w-full rounded-md px-1 text-left hover:bg-[#f8faff]"
                      >
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <span className="truncate text-[#61779f]">{encurtar(atividade.titulo, 24)} · Q{indice + 1}</span>
                          <strong className={acerto < 40 ? 'text-red-600' : 'text-amber-700'}>{acerto}%</strong>
                        </div>
                        <p className="truncate text-xs text-[#21355e]">{questao.enunciado}</p>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}
    </Card>
  );
};

export default AnaliseTurmaCard;
