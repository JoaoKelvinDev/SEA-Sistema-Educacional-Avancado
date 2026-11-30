import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import {
  ArrowLeft, CalendarClock, CheckCircle2, ChevronLeft, ChevronRight, ClipboardCheck,
  LoaderCircle, Save, Send, Trophy,
} from 'lucide-react';
import { toast } from 'sonner';
import { Atividade } from '@/types';
import { useData } from '@/contexts/DataContext';
import { useAuth } from '@/contexts/AuthContext';
import Header from '@/components/shared/Header';
import { classePrazo, infoPrazo } from '@/lib/prazo';
import RevisaoAtividadeModal from './RevisaoAtividadeModal';

interface ResolverAtividadeCardProps {
  atividade: Atividade;
  onClose: () => void;
}

type Respostas = Record<string, string>;
type Resultado = { pontuacao: number; maximo: number };

const LETRAS = 'ABCDEFGHIJ';
const tipoLabel = {
  multipla_escolha: 'Múltipla escolha',
  verdadeiro_falso: 'Verdadeiro ou falso',
  dissertativa: 'Dissertativa',
} as const;

const chaveRascunho = (userId: string, atividadeId: string) => `sea:rascunho:${userId}:${atividadeId}`;

function lerRascunho(chave: string): Respostas {
  try {
    const salvo = JSON.parse(localStorage.getItem(chave) || '{}');
    return salvo && typeof salvo === 'object' && !Array.isArray(salvo) ? salvo as Respostas : {};
  } catch {
    return {};
  }
}

const ResolverAtividadeCard = ({ atividade, onClose }: ResolverAtividadeCardProps) => {
  const { user } = useAuth();
  const { addResposta } = useData();
  const chave = user ? chaveRascunho(user.id, atividade.id) : null;

  const [respostas, setRespostas] = useState<Respostas>(() => (chave ? lerRascunho(chave) : {}));
  const [indice, setIndice] = useState(() => {
    // Retoma na primeira questão ainda sem resposta.
    const inicial = chave ? lerRascunho(chave) : {};
    const pendente = atividade.questoes.findIndex((q) => !inicial[q.id]?.trim());
    return pendente === -1 ? 0 : pendente;
  });
  const [enviando, setEnviando] = useState(false);
  const [confirmarEnvio, setConfirmarEnvio] = useState(false);
  const [confirmarSaida, setConfirmarSaida] = useState(false);
  const [resultado, setResultado] = useState<Resultado | null>(null);
  const [revisando, setRevisando] = useState(false);
  const avisouRascunho = useRef(false);

  const questoes = atividade.questoes;
  const questao = questoes[indice];
  const prazo = infoPrazo(atividade.prazo);
  const respondida = useCallback((id: string) => Boolean(respostas[id]?.trim()), [respostas]);
  const totalRespondidas = questoes.filter((q) => respondida(q.id)).length;
  const faltando = useMemo(() => questoes.map((q, i) => ({ q, i })).filter(({ q }) => !respondida(q.id)), [questoes, respondida]);
  const pontosMaximos = questoes.reduce((s, q) => s + (q.pontos || 0), 0);
  const temRespostas = totalRespondidas > 0;

  // Rascunho automático no navegador.
  useEffect(() => {
    if (!chave || resultado) return;
    if (Object.keys(respostas).length === 0) {
      localStorage.removeItem(chave);
    } else {
      localStorage.setItem(chave, JSON.stringify(respostas));
    }
  }, [chave, respostas, resultado]);

  useEffect(() => {
    if (avisouRascunho.current) return;
    avisouRascunho.current = true;
    if (Object.values(respostas).some((r) => r?.trim())) {
      toast.info('Retomamos suas respostas salvas neste dispositivo.');
    }
  }, [respostas]);

  // Avisa antes de fechar a aba com respostas não enviadas.
  useEffect(() => {
    if (!temRespostas || resultado) return;
    const handler = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [temRespostas, resultado]);

  const responder = (valor: string) => {
    if (!questao) return;
    setRespostas((atual) => ({ ...atual, [questao.id]: valor }));
  };

  const sair = () => {
    if (temRespostas && !resultado) setConfirmarSaida(true);
    else onClose();
  };

  const enviar = async () => {
    if (enviando) return;
    if (faltando.length > 0) {
      setConfirmarEnvio(false);
      setIndice(faltando[0].i);
      toast.error('Ainda há questões sem resposta.');
      return;
    }
    setEnviando(true);
    try {
      const r = await addResposta({ atividadeId: atividade.id, respostas });
      if (chave) localStorage.removeItem(chave);
      setConfirmarEnvio(false);
      setResultado({ pontuacao: r.pontuacao, maximo: pontosMaximos });
      if (!r.pontosAtualizados) {
        toast.warning('Resposta salva, mas os pontos não puderam ser atualizados. Avise a administração.');
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Não foi possível enviar suas respostas.');
      setConfirmarEnvio(false);
    } finally {
      setEnviando(false);
    }
  };

  if (resultado) {
    const pct = resultado.maximo > 0 ? Math.round((resultado.pontuacao / resultado.maximo) * 100) : 0;
    const mensagem = pct >= 80 ? 'Excelente trabalho!' : pct >= 60 ? 'Bom resultado!' : 'Continue praticando!';
    return (
      <div className="min-h-screen bg-[#f8faff]">
        <Header />
        <main className="container mx-auto max-w-xl px-4 py-12 animate-fade-in">
          <Card className="rounded-2xl border-[#dce8fb] p-8 text-center shadow-none animate-scale-in">
            <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-amber-50 text-amber-500">
              <Trophy className="h-8 w-8" />
            </div>
            <p className="text-sm font-semibold text-[#1655d8]">Atividade enviada</p>
            <h2 className="mt-1 text-2xl font-bold text-[#122554]">{mensagem}</h2>
            <p className="mt-1 text-sm text-[#7185a9]">{atividade.titulo}</p>
            <p className="mt-6 text-5xl font-bold text-[#122554]">
              {resultado.pontuacao}<span className="text-xl font-semibold text-[#7185a9]"> / {resultado.maximo} pts</span>
            </p>
            <div className="mx-auto mt-4 h-2.5 max-w-xs overflow-hidden rounded-full bg-[#e3ebfa]">
              <div className="h-full rounded-full bg-[#1655d8] transition-all duration-700" style={{ width: `${pct}%` }} />
            </div>
            <p className="mt-2 text-xs text-[#7185a9]">{pct}% de aproveitamento · os pontos já entraram no seu total</p>
            <div className="mt-8 grid gap-3 sm:grid-cols-2">
              <Button variant="outline" onClick={() => setRevisando(true)} className="h-11 border-[#dce8fb] font-semibold text-[#1655d8] hover:bg-blue-50">
                <ClipboardCheck className="mr-2 h-4 w-4" /> Ver correção
              </Button>
              <Button onClick={onClose} className="h-11 bg-[#1655d8] font-semibold hover:bg-[#1046bc]">
                Voltar ao painel
              </Button>
            </div>
          </Card>
        </main>
        <RevisaoAtividadeModal atividadeId={revisando ? atividade.id : null} onClose={() => setRevisando(false)} />
      </div>
    );
  }

  if (!questao) {
    return (
      <div className="min-h-screen bg-[#f8faff]">
        <Header />
        <main className="container mx-auto px-4 py-8">
          <Card className="mx-auto max-w-2xl p-8 text-center">
            <p className="mb-4 text-foreground">Esta atividade não possui questões disponíveis.</p>
            <Button onClick={onClose}>Voltar</Button>
          </Card>
        </main>
      </div>
    );
  }

  const ultima = indice === questoes.length - 1;
  const objetiva = questao.tipo !== 'dissertativa';

  return (
    <div className="min-h-screen bg-[#f8faff]">
      <Header />

      <main className="container mx-auto max-w-3xl px-4 py-6 animate-fade-in">
        <button
          type="button"
          onClick={sair}
          className="mb-4 inline-flex items-center gap-1.5 rounded-md text-xs font-semibold text-[#61779f] transition-colors hover:text-[#1655d8] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1655d8]"
        >
          <ArrowLeft className="h-4 w-4" /> Voltar ao painel
        </button>

        <div className="mb-5">
          <h2 className="text-2xl font-bold tracking-tight text-[#122554]">{atividade.titulo}</h2>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-[#7185a9]">
            <span className="rounded-full bg-blue-100 px-2 py-0.5 font-medium text-blue-700">{atividade.materia}</span>
            <span>{atividade.professorNome}</span>
            <span aria-hidden="true">•</span>
            <span>{pontosMaximos} pontos no total</span>
            {atividade.prazo && (
              <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-semibold ${classePrazo[prazo.situacao]}`}>
                <CalendarClock className="h-3 w-3" /> {prazo.texto}
              </span>
            )}
          </div>
        </div>

        {/* Mapa das questões */}
        <Card className="mb-4 rounded-lg border-[#dce8fb] p-4 shadow-none">
          <div className="mb-3 flex items-center justify-between text-xs">
            <span className="font-semibold text-[#21355e]">{totalRespondidas} de {questoes.length} respondidas</span>
            <span className="inline-flex items-center gap-1 text-[#7185a9]"><Save className="h-3 w-3" /> Rascunho salvo automaticamente</span>
          </div>
          <div className="mb-3 h-1.5 overflow-hidden rounded-full bg-[#e3ebfa]">
            <div className="h-full rounded-full bg-[#1655d8] transition-all" style={{ width: `${(totalRespondidas / questoes.length) * 100}%` }} />
          </div>
          <nav aria-label="Questões" className="flex flex-wrap gap-2">
            {questoes.map((q, i) => {
              const atual = i === indice;
              const feita = respondida(q.id);
              return (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => setIndice(i)}
                  aria-current={atual ? 'step' : undefined}
                  aria-label={`Questão ${i + 1}${feita ? ', respondida' : ', sem resposta'}`}
                  className={`flex h-9 w-9 items-center justify-center rounded-lg border text-xs font-bold transition-all focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1655d8] ${
                    atual ? 'border-[#1655d8] bg-[#1655d8] text-white shadow-sm'
                      : feita ? 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:border-emerald-300'
                        : 'border-[#dce8fb] bg-white text-[#61779f] hover:border-[#1655d8]/40'
                  }`}
                >
                  {i + 1}
                </button>
              );
            })}
          </nav>
        </Card>

        {/* Questão atual */}
        <Card key={questao.id} className="rounded-lg border-[#dce8fb] p-5 shadow-none animate-scale-in sm:p-7">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold uppercase tracking-wide text-[#7185a9]">
            <span>Questão {indice + 1} de {questoes.length} · {tipoLabel[questao.tipo] ?? questao.tipo}</span>
            <span className="rounded-full bg-amber-50 px-2 py-0.5 normal-case tracking-normal text-amber-700">
              {questao.pontos} ponto{questao.pontos !== 1 ? 's' : ''}
            </span>
          </div>
          <p className="mb-6 text-lg leading-relaxed text-[#21355e]">{questao.enunciado}</p>

          {objetiva && questao.alternativas ? (
            <div role="radiogroup" aria-label="Alternativas" className="grid gap-2.5">
              {questao.alternativas.map((alt, i) => {
                const marcada = respostas[questao.id] === alt;
                return (
                  <button
                    key={alt}
                    type="button"
                    role="radio"
                    aria-checked={marcada}
                    onClick={() => responder(alt)}
                    className={`flex min-h-[52px] items-center gap-3 rounded-xl border-2 px-4 py-3 text-left text-sm transition-all focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1655d8] ${
                      marcada ? 'border-[#1655d8] bg-blue-50 font-semibold text-[#122554]'
                        : 'border-[#e1eafb] bg-white text-[#21355e] hover:border-[#1655d8]/40 hover:bg-[#f8faff]'
                    }`}
                  >
                    <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                      marcada ? 'bg-[#1655d8] text-white' : 'bg-[#eef3fc] text-[#61779f]'
                    }`}>
                      {questao.tipo === 'verdadeiro_falso' ? (alt.startsWith('V') ? 'V' : 'F') : LETRAS[i]}
                    </span>
                    <span className="flex-1">{alt}</span>
                    {marcada && <CheckCircle2 className="h-5 w-5 shrink-0 text-[#1655d8]" aria-hidden="true" />}
                  </button>
                );
              })}
            </div>
          ) : (
            <div>
              <Textarea
                value={respostas[questao.id] || ''}
                onChange={(e) => responder(e.target.value)}
                placeholder="Escreva sua resposta com suas palavras…"
                aria-label={`Resposta da questão ${indice + 1}`}
                maxLength={4000}
                className="min-h-[180px] rounded-xl border-2 border-[#e1eafb] text-[15px] text-[#21355e] focus-visible:border-[#1655d8] focus-visible:ring-0"
              />
              <p className="mt-1.5 text-right text-[11px] text-[#9bb0d3]">{(respostas[questao.id] || '').length}/4000</p>
            </div>
          )}

          <div className="mt-6 flex items-center justify-between gap-3 border-t border-[#eef3fc] pt-5">
            <Button
              variant="outline"
              onClick={() => setIndice((i) => i - 1)}
              disabled={indice === 0}
              className="h-11 border-[#dce8fb] px-4 text-[#21355e]"
            >
              <ChevronLeft className="mr-1 h-4 w-4" /> Anterior
            </Button>
            {ultima ? (
              <Button onClick={() => setConfirmarEnvio(true)} className="h-11 bg-[#1655d8] px-6 font-semibold hover:bg-[#1046bc]">
                <Send className="mr-2 h-4 w-4" /> Revisar e enviar
              </Button>
            ) : (
              <Button onClick={() => setIndice((i) => i + 1)} className="h-11 bg-[#1655d8] px-6 font-semibold hover:bg-[#1046bc]">
                Próxima <ChevronRight className="ml-1 h-4 w-4" />
              </Button>
            )}
          </div>
        </Card>
      </main>

      <AlertDialog open={confirmarEnvio} onOpenChange={(open) => { if (!enviando) setConfirmarEnvio(open); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{faltando.length ? 'Faltam questões' : 'Enviar respostas?'}</AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-3 text-sm">
                {faltando.length ? (
                  <>
                    <p>Responda todas as questões antes de enviar. Ainda faltam:</p>
                    <div className="flex flex-wrap gap-2">
                      {faltando.map(({ i }) => (
                        <button
                          key={i}
                          type="button"
                          onClick={() => { setIndice(i); setConfirmarEnvio(false); }}
                          className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800 hover:bg-amber-100"
                        >
                          Questão {i + 1}
                        </button>
                      ))}
                    </div>
                  </>
                ) : (
                  <p>Você respondeu as {questoes.length} questões. Depois de enviar não é possível alterar as respostas.</p>
                )}
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={enviando}>{faltando.length ? 'Fechar' : 'Continuar revisando'}</AlertDialogCancel>
            {!faltando.length && (
              <AlertDialogAction
                onClick={(e) => { e.preventDefault(); void enviar(); }}
                disabled={enviando}
                className="bg-[#1655d8] hover:bg-[#1046bc]"
              >
                {enviando ? <><LoaderCircle className="mr-2 h-4 w-4 animate-spin" /> Enviando…</> : 'Enviar agora'}
              </AlertDialogAction>
            )}
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={confirmarSaida} onOpenChange={setConfirmarSaida}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Sair da atividade?</AlertDialogTitle>
            <AlertDialogDescription>
              Suas respostas ficam salvas neste dispositivo e você pode continuar depois. Elas só contam pontos quando você enviar.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Continuar respondendo</AlertDialogCancel>
            <AlertDialogAction onClick={onClose} className="bg-[#1655d8] hover:bg-[#1046bc]">Sair e continuar depois</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default ResolverAtividadeCard;
