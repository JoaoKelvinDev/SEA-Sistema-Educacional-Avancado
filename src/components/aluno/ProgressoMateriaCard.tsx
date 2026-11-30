import { useMemo, useState } from 'react';
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Card } from '@/components/ui/card';
import { BarChart3 } from 'lucide-react';
import type { Atividade, RespostaAluno } from '@/types';

interface ProgressoMateriaCardProps {
  respostas: RespostaAluno[];
  atividades: Atividade[];
}

type Visao = 'materia' | 'tempo';

const pontosMaximos = (atividade: Atividade) =>
  atividade.questoes.reduce((total, q) => total + (q.pontos || 0), 0);

const corDoAproveitamento = (pct: number) => (pct >= 80 ? '#10b981' : pct >= 60 ? '#1655d8' : '#f59e0b');

const ProgressoMateriaCard = ({ respostas, atividades }: ProgressoMateriaCardProps) => {
  const [visao, setVisao] = useState<Visao>('materia');

  const entregas = useMemo(() => respostas
    .map((r) => {
      const atividade = atividades.find((a) => a.id === r.atividadeId);
      if (!atividade) return null;
      const max = pontosMaximos(atividade);
      return {
        materia: atividade.materia,
        titulo: atividade.titulo,
        data: r.dataEnvio,
        pct: max > 0 ? Math.round(((r.pontuacao ?? 0) / max) * 100) : 0,
      };
    })
    .filter((e): e is NonNullable<typeof e> => e !== null)
    .sort((a, b) => new Date(a.data).getTime() - new Date(b.data).getTime()), [respostas, atividades]);

  const porMateria = useMemo(() => {
    const grupos = new Map<string, number[]>();
    entregas.forEach((e) => grupos.set(e.materia, [...(grupos.get(e.materia) ?? []), e.pct]));
    return [...grupos.entries()]
      .map(([materia, lista]) => ({
        materia,
        aproveitamento: Math.round(lista.reduce((s, v) => s + v, 0) / lista.length),
        atividades: lista.length,
      }))
      .sort((a, b) => b.aproveitamento - a.aproveitamento);
  }, [entregas]);

  const linhaDoTempo = useMemo(() => entregas.map((e, i) => ({
    indice: i + 1,
    data: new Date(e.data).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }),
    titulo: e.titulo,
    aproveitamento: e.pct,
  })), [entregas]);

  const media = entregas.length
    ? Math.round(entregas.reduce((s, e) => s + e.pct, 0) / entregas.length)
    : null;

  return (
    <Card className="rounded-lg border-[#dce8fb] bg-white p-4 shadow-none">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
            <BarChart3 className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-[#122554]">Meu Progresso</h3>
            <p className="text-[11px] text-[#7185a9]">
              {media === null ? 'Conclua atividades para ver seu desempenho.' : `Aproveitamento médio: ${media}%`}
            </p>
          </div>
        </div>
        <div className="flex rounded-lg border border-[#dce8fb] bg-[#f8faff] p-0.5 text-[11px] font-semibold">
          {(['materia', 'tempo'] as Visao[]).map((v) => (
            <button
              key={v}
              type="button"
              onClick={() => setVisao(v)}
              aria-pressed={visao === v}
              className={`rounded-md px-3 py-1 transition-colors ${visao === v ? 'bg-white text-[#1655d8] shadow-sm' : 'text-[#61779f] hover:text-[#1655d8]'}`}
            >
              {v === 'materia' ? 'Por matéria' : 'Ao longo do tempo'}
            </button>
          ))}
        </div>
      </div>

      {entregas.length === 0 ? (
        <div className="flex h-[220px] items-center justify-center rounded-lg bg-[#f8faff] text-xs text-[#7185a9]">
          Seu gráfico aparece aqui depois da primeira atividade concluída.
        </div>
      ) : visao === 'materia' ? (
        <div className="space-y-3">
          {porMateria.map((m) => (
            <div key={m.materia}>
              <div className="mb-1 flex items-center justify-between text-xs">
                <span className="font-semibold text-[#21355e]">{m.materia}</span>
                <span className="text-[#7185a9]">
                  {m.aproveitamento}% · {m.atividades} {m.atividades === 1 ? 'atividade' : 'atividades'}
                </span>
              </div>
              <div className="h-2.5 overflow-hidden rounded-full bg-[#eef3fc]">
                <div
                  className="h-full rounded-full transition-all"
                  style={{ width: `${m.aproveitamento}%`, backgroundColor: corDoAproveitamento(m.aproveitamento) }}
                />
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="h-[220px]">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={linhaDoTempo} margin={{ top: 8, right: 8, left: -24, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#eef3fc" />
              <XAxis dataKey="data" tick={{ fontSize: 10, fill: '#7185a9' }} axisLine={false} tickLine={false} />
              <YAxis domain={[0, 100]} tick={{ fontSize: 10, fill: '#7185a9' }} axisLine={false} tickLine={false} />
              <Tooltip
                formatter={(v: number) => [`${v}%`, 'Aproveitamento']}
                labelFormatter={(_, payload) => payload?.[0]?.payload?.titulo ?? ''}
              />
              <Line type="monotone" dataKey="aproveitamento" stroke="#1655d8" strokeWidth={2.5} dot={{ r: 4, fill: '#1655d8' }} activeDot={{ r: 6 }} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}
    </Card>
  );
};

export default ProgressoMateriaCard;
