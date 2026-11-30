import { useEffect, useState } from 'react';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Medal, Trophy } from 'lucide-react';
import { rankingTurma, type PosicaoRanking } from '@/lib/seaRpc';

interface RankingTurmaCardProps {
  turma?: string;
  /** Muda quando os pontos do aluno mudam, para recarregar o ranking. */
  versao?: number;
}

const LIMITE = 10;

const corMedalha = (posicao: number) =>
  posicao === 1 ? 'bg-amber-100 text-amber-600'
    : posicao === 2 ? 'bg-slate-200 text-slate-600'
      : posicao === 3 ? 'bg-orange-100 text-orange-700'
        : 'bg-blue-50 text-[#61779f]';

const RankingTurmaCard = ({ turma, versao }: RankingTurmaCardProps) => {
  const [ranking, setRanking] = useState<PosicaoRanking[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    let ativo = true;
    setErro(null);
    rankingTurma()
      .then((dados) => { if (ativo) setRanking(dados); })
      .catch((e: Error) => { if (ativo) setErro(e.message); });
    return () => { ativo = false; };
  }, [versao]);

  const eu = ranking?.find((p) => p.eu);
  const visiveis = ranking?.slice(0, LIMITE) ?? [];
  const euForaDoTopo = eu && !visiveis.some((p) => p.eu);

  return (
    <Card className="rounded-lg border-[#dce8fb] bg-white p-4 shadow-none">
      <div className="mb-4 flex items-center gap-3">
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-50 text-amber-500">
          <Trophy className="h-4 w-4" />
        </div>
        <div className="min-w-0">
          <h3 className="text-sm font-bold text-[#122554]">Ranking da Turma</h3>
          <p className="truncate text-[11px] text-[#7185a9]">
            {turma ? `${turma} · ` : ''}{eu ? `Você está em ${eu.posicao}º lugar` : 'Classificação por pontos'}
          </p>
        </div>
      </div>

      {erro ? (
        <p className="py-6 text-center text-xs text-red-600">{erro}</p>
      ) : ranking === null ? (
        <div className="space-y-2">
          {[0, 1, 2].map((i) => <Skeleton key={i} className="h-9 w-full" />)}
        </div>
      ) : ranking.length === 0 ? (
        <p className="py-6 text-center text-xs text-[#7185a9]">Ainda não há alunos classificados.</p>
      ) : (
        <ol className="space-y-1.5">
          {visiveis.map((p, i) => (
            <LinhaRanking key={`${p.posicao}-${p.nome}-${i}`} posicao={p} />
          ))}
          {euForaDoTopo && (
            <>
              <li className="py-0.5 text-center text-[10px] text-[#9bb0d3]">• • •</li>
              <LinhaRanking posicao={eu} />
            </>
          )}
        </ol>
      )}
    </Card>
  );
};

const LinhaRanking = ({ posicao: p }: { posicao: PosicaoRanking }) => (
  <li
    className={`flex items-center gap-3 rounded-lg px-2.5 py-2 text-xs ${
      p.eu ? 'border border-[#1655d8]/30 bg-blue-50 font-semibold' : 'bg-[#f8faff]'
    }`}
  >
    <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${corMedalha(p.posicao)}`}>
      {p.posicao <= 3 ? <Medal className="h-3.5 w-3.5" /> : p.posicao}
    </span>
    <span className="min-w-0 flex-1 truncate text-[#21355e]">
      {p.nome}{p.eu && <span className="ml-1 text-[10px] font-medium text-[#1655d8]">(você)</span>}
    </span>
    <span className="shrink-0 font-bold text-[#122554]">{p.pontos} pts</span>
  </li>
);

export default RankingTurmaCard;
