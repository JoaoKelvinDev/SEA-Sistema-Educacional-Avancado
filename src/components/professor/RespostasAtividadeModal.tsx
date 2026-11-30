import { useMemo, useState } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { CalendarClock, ChevronDown, LoaderCircle, PenLine, Users } from 'lucide-react';
import { toast } from 'sonner';
import type { Atividade, Questao, RespostaAluno } from '@/types';
import { useData } from '@/contexts/DataContext';
import { classePrazo, infoPrazo } from '@/lib/prazo';
import { ajustarPontuacao } from '@/lib/seaRpc';
import {
  desempenhoPorQuestao, entregasDaAtividade, percentual, pontosMaximos, type SituacaoEntrega,
} from '@/lib/analiseTurma';

interface RespostasAtividadeModalProps {
  atividade: Atividade | null;
  onClose: () => void;
}

const situacaoEstilo: Record<SituacaoEntrega, { texto: string; classe: string }> = {
  entregue: { texto: 'Entregue', classe: 'bg-emerald-50 text-emerald-700' },
  pendente: { texto: 'Pendente', classe: 'bg-slate-100 text-slate-600' },
  atrasada: { texto: 'Não entregue (prazo vencido)', classe: 'bg-red-50 text-red-700' },
};

const corAcerto = (pct: number) => (pct >= 80 ? 'bg-emerald-500' : pct >= 60 ? 'bg-[#1655d8]' : pct >= 40 ? 'bg-amber-400' : 'bg-red-500');

const RespostasAtividadeModal = ({ atividade, onClose }: RespostasAtividadeModalProps) => {
  const { alunos, respostas } = useData();
  const [aberto, setAberto] = useState<string | null>(null);

  const entregas = useMemo(
    () => (atividade ? entregasDaAtividade(atividade, alunos.filter((a) => a.ativo !== false), respostas) : []),
    [atividade, alunos, respostas],
  );
  const questoes = useMemo(
    () => (atividade ? desempenhoPorQuestao([atividade], respostas).sort((a, b) => a.acerto - b.acerto) : []),
    [atividade, respostas],
  );

  if (!atividade) return null;

  const maximo = pontosMaximos(atividade);
  const entregues = entregas.filter((e) => e.resposta);
  const media = entregues.length
    ? Math.round(entregues.reduce((s, e) => s + percentual(e.resposta!.pontuacao ?? 0, maximo), 0) / entregues.length)
    : null;
  const prazo = infoPrazo(atividade.prazo);
  const contagem = (s: SituacaoEntrega) => entregas.filter((e) => e.situacao === s).length;

  return (
    <Dialog open={!!atividade} onOpenChange={(open) => { if (!open) { setAberto(null); onClose(); } }}>
      <DialogContent className="max-h-[90vh] sm:max-w-4xl">
        <DialogHeader>
          <DialogTitle className="text-[#122554]">{atividade.titulo}</DialogTitle>
          <DialogDescription asChild>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="rounded-full bg-blue-100 px-2 py-0.5 font-medium text-blue-700">{atividade.materia}</span>
              <span>{atividade.turmas.join(', ')}</span>
              <span aria-hidden="true">•</span>
              <span>{atividade.questoes.length} questões · {maximo} pts</span>
              <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-semibold ${classePrazo[prazo.situacao]}`}>
                <CalendarClock className="h-3 w-3" /> {prazo.texto}
              </span>
            </div>
          </DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {[
            { rotulo: 'Entregas', valor: `${entregues.length}/${entregas.length}` },
            { rotulo: 'Média da turma', valor: media === null ? '—' : `${media}%` },
            { rotulo: 'Pendentes', valor: String(contagem('pendente')) },
            { rotulo: 'Vencidas sem entrega', valor: String(contagem('atrasada')), alerta: contagem('atrasada') > 0 },
          ].map((c) => (
            <div key={c.rotulo} className={`rounded-lg border p-3 ${c.alerta ? 'border-red-200 bg-red-50/50' : 'border-[#dce8fb] bg-[#f8faff]'}`}>
              <p className="text-[11px] text-[#7185a9]">{c.rotulo}</p>
              <p className={`text-xl font-bold ${c.alerta ? 'text-red-700' : 'text-[#122554]'}`}>{c.valor}</p>
            </div>
          ))}
        </div>

        <Tabs defaultValue="alunos">
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="alunos">Alunos ({entregas.length})</TabsTrigger>
            <TabsTrigger value="questoes">Questões com mais erros</TabsTrigger>
          </TabsList>

          <TabsContent value="alunos">
            <ScrollArea className="h-[46vh] pr-3">
              {entregas.length === 0 ? (
                <div className="py-12 text-center text-sm text-[#7185a9]">
                  <Users className="mx-auto mb-3 h-10 w-10 text-[#9bb0d3]" />
                  Nenhum aluno nas turmas desta atividade.
                </div>
              ) : (
                <ul className="space-y-2">
                  {entregas.map(({ aluno, resposta, situacao }) => {
                    const expandido = aberto === aluno.id;
                    const pct = resposta ? percentual(resposta.pontuacao ?? 0, maximo) : null;
                    return (
                      <li key={aluno.id} className="rounded-lg border border-[#e1eafb] bg-white">
                        <button
                          type="button"
                          disabled={!resposta}
                          onClick={() => setAberto(expandido ? null : aluno.id)}
                          aria-expanded={resposta ? expandido : undefined}
                          className="flex w-full items-center gap-3 p-3 text-left disabled:cursor-default enabled:hover:bg-[#f8faff]"
                        >
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-blue-50 text-xs font-bold text-[#1655d8]">
                            {aluno.name.slice(0, 1).toUpperCase()}
                          </span>
                          <span className="min-w-0 flex-1">
                            <strong className="block truncate text-sm text-[#21355e]">{aluno.name}</strong>
                            <small className="text-[11px] text-[#7185a9]">
                              {aluno.turma}
                              {resposta && ` · enviada em ${new Date(resposta.dataEnvio).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}`}
                              {resposta?.ajustadaEm && ' · nota revisada'}
                            </small>
                          </span>
                          <span className={`hidden shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold sm:inline ${situacaoEstilo[situacao].classe}`}>
                            {situacaoEstilo[situacao].texto}
                          </span>
                          {resposta && (
                            <>
                              <span className="shrink-0 text-right">
                                <strong className="block text-sm text-[#122554]">{resposta.pontuacao ?? 0}/{maximo}</strong>
                                <small className="text-[11px] text-[#7185a9]">{pct}%</small>
                              </span>
                              <ChevronDown className={`h-4 w-4 shrink-0 text-[#90a6cb] transition-transform ${expandido ? 'rotate-180' : ''}`} />
                            </>
                          )}
                        </button>
                        {expandido && resposta && <DetalheResposta atividade={atividade} resposta={resposta} />}
                      </li>
                    );
                  })}
                </ul>
              )}
            </ScrollArea>
          </TabsContent>

          <TabsContent value="questoes">
            <ScrollArea className="h-[46vh] pr-3">
              {questoes.length === 0 ? (
                <p className="py-12 text-center text-sm text-[#7185a9]">As estatísticas aparecem depois das primeiras entregas.</p>
              ) : (
                <ul className="space-y-2">
                  {questoes.map(({ questao, indice, acerto, respostas: total }) => (
                    <li key={questao.id} className="rounded-lg border border-[#e1eafb] p-3">
                      <div className="mb-1.5 flex items-center justify-between gap-3 text-xs">
                        <span className="font-semibold text-[#21355e]">Questão {indice + 1}</span>
                        <span className="text-[#7185a9]">{acerto}% de acerto · {total} {total === 1 ? 'resposta' : 'respostas'}</span>
                      </div>
                      <div className="mb-2 h-2 overflow-hidden rounded-full bg-[#eef3fc]">
                        <div className={`h-full rounded-full ${corAcerto(acerto)}`} style={{ width: `${Math.max(acerto, 2)}%` }} />
                      </div>
                      <p className="text-sm text-[#21355e]">{questao.enunciado}</p>
                      <p className="mt-1 text-[11px] text-emerald-700"><strong>Gabarito:</strong> {questao.gabarito}</p>
                    </li>
                  ))}
                </ul>
              )}
            </ScrollArea>
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
};

const DetalheResposta = ({ atividade, resposta }: { atividade: Atividade; resposta: RespostaAluno }) => (
  <div className="space-y-2 border-t border-[#eef3fc] bg-[#f8faff] p-3">
    {atividade.questoes.map((q, i) => (
      <QuestaoDoAluno key={q.id} questao={q} indice={i} resposta={resposta} />
    ))}
  </div>
);

const QuestaoDoAluno = ({ questao, indice, resposta }: { questao: Questao; indice: number; resposta: RespostaAluno }) => {
  const { refetch } = useData();
  const obtidos = resposta.correcao?.[questao.id];
  const [valor, setValor] = useState(String(obtidos ?? 0));
  const [salvando, setSalvando] = useState(false);
  const dada = resposta.respostas[questao.id];
  const dissertativa = questao.tipo === 'dissertativa';
  const certo = obtidos !== undefined && obtidos >= questao.pontos;

  const salvar = async () => {
    const pontos = Number(valor);
    if (!Number.isInteger(pontos) || pontos < 0 || pontos > questao.pontos) {
      toast.error(`Informe um número inteiro de 0 a ${questao.pontos}.`);
      return;
    }
    setSalvando(true);
    try {
      const r = await ajustarPontuacao(resposta.id, questao.id, pontos);
      await refetch();
      toast.success(`Nota atualizada: ${r.pontuacao} pts (${r.diferenca >= 0 ? '+' : ''}${r.diferenca}).`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Não foi possível ajustar a nota.');
    } finally {
      setSalvando(false);
    }
  };

  return (
    <div className="rounded-md border border-[#e1eafb] bg-white p-3">
      <div className="mb-1 flex items-start justify-between gap-3">
        <p className="text-xs font-semibold text-[#21355e]">{indice + 1}. {questao.enunciado}</p>
        <span className={`shrink-0 text-xs font-bold ${certo ? 'text-emerald-700' : obtidos ? 'text-amber-700' : 'text-red-700'}`}>
          {obtidos ?? '—'}/{questao.pontos}
        </span>
      </div>
      <div className="grid gap-2 text-xs sm:grid-cols-2">
        <p><span className="text-[#7185a9]">Resposta: </span><span className="whitespace-pre-wrap text-[#21355e]">{dada || '—'}</span></p>
        <p><span className="text-emerald-700">Gabarito: </span><span className="whitespace-pre-wrap text-[#21355e]">{questao.gabarito}</span></p>
      </div>
      {dissertativa && (
        <div className="mt-2 flex flex-wrap items-center gap-2 border-t border-dashed border-[#e1eafb] pt-2">
          <label htmlFor={`nota-${resposta.id}-${questao.id}`} className="flex items-center gap-1 text-[11px] font-semibold text-violet-700">
            <PenLine className="h-3 w-3" /> Ajustar nota
          </label>
          <Input
            id={`nota-${resposta.id}-${questao.id}`}
            type="number"
            inputMode="numeric"
            min={0}
            max={questao.pontos}
            value={valor}
            onChange={(e) => setValor(e.target.value)}
            className="h-8 w-20 text-xs"
          />
          <span className="text-[11px] text-[#7185a9]">de {questao.pontos}</span>
          <Button
            size="sm"
            onClick={() => void salvar()}
            disabled={salvando || valor === String(obtidos ?? 0)}
            className="h-8 bg-violet-600 text-xs hover:bg-violet-700"
          >
            {salvando ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" /> : 'Salvar nota'}
          </Button>
        </div>
      )}
    </div>
  );
};

export default RespostasAtividadeModal;
