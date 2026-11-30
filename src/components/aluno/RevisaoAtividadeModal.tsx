import { useEffect, useState } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Skeleton } from '@/components/ui/skeleton';
import { CheckCircle2, CircleAlert, ClipboardCheck, PenLine, XCircle } from 'lucide-react';
import { revisarResposta, type QuestaoRevisada, type RevisaoResposta } from '@/lib/seaRpc';

interface RevisaoAtividadeModalProps {
  atividadeId: string | null;
  onClose: () => void;
}

const tipoLabel: Record<QuestaoRevisada['tipo'], string> = {
  multipla_escolha: 'Múltipla escolha',
  verdadeiro_falso: 'Verdadeiro ou falso',
  dissertativa: 'Dissertativa',
};

const situacao = (q: QuestaoRevisada) => {
  if (q.pontosObtidos >= q.pontos && q.pontos > 0) return 'certa' as const;
  if (q.pontosObtidos > 0) return 'parcial' as const;
  return 'errada' as const;
};

const estilos = {
  certa: { borda: 'border-emerald-200', fundo: 'bg-emerald-50/60', texto: 'text-emerald-700', Icone: CheckCircle2, rotulo: 'Correta' },
  parcial: { borda: 'border-amber-200', fundo: 'bg-amber-50/60', texto: 'text-amber-700', Icone: CircleAlert, rotulo: 'Parcial' },
  errada: { borda: 'border-red-200', fundo: 'bg-red-50/50', texto: 'text-red-700', Icone: XCircle, rotulo: 'Incorreta' },
};

const RevisaoAtividadeModal = ({ atividadeId, onClose }: RevisaoAtividadeModalProps) => {
  const [revisao, setRevisao] = useState<RevisaoResposta | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    if (!atividadeId) return;
    let ativo = true;
    setRevisao(null);
    setErro(null);
    revisarResposta(atividadeId)
      .then((dados) => { if (ativo) setRevisao(dados); })
      .catch((e: Error) => { if (ativo) setErro(e.message); });
    return () => { ativo = false; };
  }, [atividadeId]);

  const pct = revisao && revisao.pontosMaximos > 0
    ? Math.round((revisao.pontuacao / revisao.pontosMaximos) * 100)
    : 0;

  return (
    <Dialog open={!!atividadeId} onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="max-h-[88vh] sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-[#122554]">
            <ClipboardCheck className="h-5 w-5 text-[#1655d8]" />
            {revisao ? revisao.titulo : 'Revisão da atividade'}
          </DialogTitle>
          <DialogDescription>
            {revisao
              ? `${revisao.materia} · enviada em ${new Date(revisao.enviadaEm).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}`
              : 'Veja o gabarito e os pontos de cada questão.'}
          </DialogDescription>
        </DialogHeader>

        {erro ? (
          <p className="py-10 text-center text-sm text-red-600">{erro}</p>
        ) : !revisao ? (
          <div className="space-y-3">
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-28 w-full" />
            <Skeleton className="h-28 w-full" />
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-4 rounded-lg border border-[#dce8fb] bg-[#f8faff] p-4">
              <div>
                <p className="text-[11px] font-medium text-[#7185a9]">Sua nota</p>
                <p className="text-2xl font-bold text-[#122554]">
                  {revisao.pontuacao}<span className="text-sm font-semibold text-[#7185a9]"> / {revisao.pontosMaximos} pts</span>
                </p>
              </div>
              <div className="min-w-[140px] flex-1">
                <div className="mb-1 flex justify-between text-[11px] text-[#7185a9]">
                  <span>Aproveitamento</span><span className="font-semibold text-[#21355e]">{pct}%</span>
                </div>
                <div className="h-2.5 overflow-hidden rounded-full bg-[#e3ebfa]">
                  <div className="h-full rounded-full bg-[#1655d8]" style={{ width: `${pct}%` }} />
                </div>
              </div>
              {revisao.ajustadaEm && (
                <span className="flex items-center gap-1 rounded-full bg-violet-50 px-2.5 py-1 text-[11px] font-semibold text-violet-700">
                  <PenLine className="h-3 w-3" /> Nota revisada pelo professor
                </span>
              )}
            </div>

            <ScrollArea className="h-[52vh] pr-3">
              <div className="space-y-3">
                {revisao.questoes.map((q, i) => {
                  const s = estilos[situacao(q)];
                  const objetiva = q.tipo !== 'dissertativa';
                  return (
                    <div key={q.id} className={`rounded-lg border ${s.borda} ${s.fundo} p-4`}>
                      <div className="mb-2 flex items-start justify-between gap-3">
                        <div>
                          <p className="text-[11px] font-semibold uppercase tracking-wide text-[#7185a9]">
                            Questão {i + 1} · {tipoLabel[q.tipo] ?? q.tipo}
                          </p>
                          <p className="mt-1 text-sm font-semibold text-[#21355e]">{q.enunciado}</p>
                        </div>
                        <span className={`flex shrink-0 items-center gap-1 text-xs font-bold ${s.texto}`}>
                          <s.Icone className="h-4 w-4" /> {q.pontosObtidos}/{q.pontos}
                        </span>
                      </div>

                      {objetiva && q.alternativas?.length ? (
                        <ul className="mt-2 grid gap-1.5 sm:grid-cols-2">
                          {q.alternativas.map((alt) => {
                            const correta = alt === q.gabarito;
                            const marcada = alt === q.respostaAluno;
                            return (
                              <li
                                key={alt}
                                className={`rounded-md border px-2.5 py-1.5 text-xs ${
                                  correta ? 'border-emerald-300 bg-white font-semibold text-emerald-800'
                                    : marcada ? 'border-red-300 bg-white text-red-700'
                                      : 'border-transparent bg-white/60 text-[#61779f]'
                                }`}
                              >
                                <span className={marcada && !correta ? 'line-through' : undefined}>{alt}</span>
                                {correta && <span className="ml-1 text-[10px] no-underline">✓ gabarito</span>}
                                {marcada && <span className="ml-1 text-[10px]">(sua resposta)</span>}
                              </li>
                            );
                          })}
                        </ul>
                      ) : (
                        <div className="mt-2 grid gap-2 sm:grid-cols-2">
                          <div className="rounded-md bg-white p-2.5">
                            <p className="mb-1 text-[10px] font-semibold uppercase text-[#7185a9]">Sua resposta</p>
                            <p className="whitespace-pre-wrap text-xs text-[#21355e]">{q.respostaAluno || '—'}</p>
                          </div>
                          <div className="rounded-md bg-white p-2.5">
                            <p className="mb-1 text-[10px] font-semibold uppercase text-emerald-700">Resposta esperada</p>
                            <p className="whitespace-pre-wrap text-xs text-[#21355e]">{q.gabarito}</p>
                          </div>
                        </div>
                      )}
                      <p className={`mt-2 text-[11px] font-semibold ${s.texto}`}>{s.rotulo}</p>
                    </div>
                  );
                })}
              </div>
            </ScrollArea>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
};

export default RevisaoAtividadeModal;
