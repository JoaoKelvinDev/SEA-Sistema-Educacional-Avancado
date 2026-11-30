import { useState } from 'react';
import Header from '@/components/shared/Header';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { BookOpen, MessageSquare, Trophy, Star, Award, CalendarClock, Lock, History, PlayCircle } from 'lucide-react';
import ChatDuvidasModal from './ChatDuvidasModal';
import ResolverAtividadeCard from './ResolverAtividadeCard';
import ConquistasModal from './ConquistasModal';
import HistoricoModal from './HistoricoModal';
import { useAuth } from '@/contexts/AuthContext';
import { useData } from '@/contexts/DataContext';
import { getConquistasDesbloqueadas } from '@/lib/conquistas';
import { classePrazo, compararPrazo, infoPrazo } from '@/lib/prazo';
import RankingTurmaCard from './RankingTurmaCard';
import ProgressoMateriaCard from './ProgressoMateriaCard';

const DashboardAluno = () => {
  const [showChat, setShowChat] = useState(false);
  const [showConquistas, setShowConquistas] = useState(false);
  const [showHistorico, setShowHistorico] = useState(false);
  const [atividadeAtual, setAtividadeAtual] = useState<string | null>(null);
  const { user } = useAuth();
  const { getAtividadesByAluno, getRespostasByAluno, atividades } = useData();

  const atividadesDisponiveis = user?.turma ? getAtividadesByAluno(user.turma) : [];
  const respostasAluno = user ? getRespostasByAluno(user.id) : [];
  
  const naoRespondidas = atividadesDisponiveis
    .filter(ativ => !respostasAluno.some(resp => resp.atividadeId === ativ.id))
    .sort((a, b) => compararPrazo(a.prazo, b.prazo));
  const atividadesPendentes = naoRespondidas.filter(ativ => !infoPrazo(ativ.prazo).encerrado);
  const atividadesEncerradas = naoRespondidas.filter(ativ => infoPrazo(ativ.prazo).encerrado);

  const pontosTotais = user?.pontos || 0;
  const atividadesConcluidas = atividadesDisponiveis.filter((atividade) =>
    respostasAluno.some((resposta) => resposta.atividadeId === atividade.id)
  ).length;
  const conquistasDesbloqueadas = getConquistasDesbloqueadas(respostasAluno, atividades);

  const temRascunho = (atividadeId: string) => {
    if (!user) return false;
    try {
      const salvo = JSON.parse(localStorage.getItem(`sea:rascunho:${user.id}:${atividadeId}`) || '{}');
      return Object.values(salvo).some((v) => typeof v === 'string' && v.trim());
    } catch {
      return false;
    }
  };

  const handleIniciarAtividade = (atividadeId: string) => {
    setAtividadeAtual(atividadeId);
  };

  const handleFecharAtividade = () => {
    setAtividadeAtual(null);
  };

  if (atividadeAtual) {
    const atividade = atividades.find(a => a.id === atividadeAtual);
    if (atividade && user) {
      return (
        <ResolverAtividadeCard
          atividade={atividade}
          onClose={handleFecharAtividade}
        />
      );
    }
  }

  return (
    <div className="min-h-screen bg-[#f8faff]">
      <Header />
      
      <main className="container mx-auto max-w-[1280px] px-4 py-7 animate-fade-in">
        <div className="mb-6">
          <h2 className="mb-1 text-3xl font-bold tracking-tight text-[#122554]">
            Meu Painel
          </h2>
          <p className="text-sm text-[#6d82aa]">
            Bem-vindo de volta, {user?.name}! Continue seus estudos
          </p>
        </div>

        <div className="mb-4 grid grid-cols-3 gap-2 sm:gap-4">
          {[
            { rotulo: 'Pontos', titulo: 'Pontos Totais', valor: pontosTotais, detalhe: 'Pontuação acumulada', Icone: Trophy, cor: 'bg-amber-50 text-amber-500' },
            {
              rotulo: 'Concluídas', titulo: 'Atividades Concluídas', valor: atividadesConcluidas,
              detalhe: `${atividadesDisponiveis.length > 0 ? Math.round((atividadesConcluidas / atividadesDisponiveis.length) * 100) : 0}% do total`,
              Icone: BookOpen, cor: 'bg-emerald-50 text-emerald-600',
            },
            { rotulo: 'Conquistas', titulo: 'Conquistas', valor: conquistasDesbloqueadas.size, detalhe: 'Badges desbloqueados', Icone: Award, cor: 'bg-violet-50 text-violet-600' },
          ].map(({ rotulo, titulo, valor, detalhe, Icone, cor }) => (
            <Card key={rotulo} className="flex flex-col items-start gap-2 rounded-lg border-[#dce8fb] bg-white p-3 shadow-none transition-shadow hover:shadow-md sm:min-h-[116px] sm:flex-row sm:items-center sm:gap-4 sm:p-5">
              <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg sm:h-11 sm:w-11 sm:rounded-xl ${cor}`}>
                <Icone className="h-4 w-4 sm:h-5 sm:w-5" />
              </div>
              <div className="min-w-0">
                <p className="truncate text-[11px] font-medium text-[#7185a9] sm:text-xs">
                  <span className="sm:hidden">{rotulo}</span><span className="hidden sm:inline">{titulo}</span>
                </p>
                <h3 className="text-xl font-bold text-[#122554] sm:mt-1 sm:text-2xl">{valor}</h3>
                <p className="hidden text-[11px] text-[#8194b6] sm:block">{detalhe}</p>
              </div>
              {rotulo === 'Pontos' && <Star className="ml-auto hidden h-4 w-4 text-amber-400 sm:block" />}
            </Card>
          ))}
        </div>

        <div className="mb-4 grid grid-cols-3 gap-2 sm:gap-3">
          {[
            { texto: 'Chat de Dúvidas', curto: 'Dúvidas', Icone: MessageSquare, acao: () => setShowChat(true), primario: true },
            { texto: 'Minhas Conquistas', curto: 'Conquistas', Icone: Trophy, acao: () => setShowConquistas(true), primario: false },
            { texto: 'Histórico', curto: 'Histórico', Icone: History, acao: () => setShowHistorico(true), primario: false },
          ].map(({ texto, curto, Icone, acao, primario }) => (
            <Button
              key={texto}
              onClick={acao}
              variant={primario ? 'default' : 'outline'}
              aria-label={texto}
              className={`flex h-16 flex-col gap-1 rounded-lg px-2 text-xs font-semibold shadow-none sm:h-14 sm:flex-row sm:gap-3 sm:text-sm ${
                primario ? 'bg-[#1655d8] hover:bg-[#1046bc]' : 'border-[#dce8fb] bg-white text-[#21355e] hover:bg-blue-50'
              }`}
            >
              <Icone className="h-5 w-5" />
              <span className="sm:hidden">{curto}</span><span className="hidden sm:inline">{texto}</span>
            </Button>
          ))}
        </div>

        <Card className="mb-4 rounded-lg border-[#dce8fb] bg-white p-4 shadow-none">
          <div className="mb-4 flex items-center gap-3"><div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-50 text-blue-600"><BookOpen className="h-4 w-4" /></div><div><h3 className="text-sm font-bold text-[#122554]">Atividades Pendentes</h3><p className="text-[11px] text-[#7185a9]">Continue de onde parou e mantenha seu progresso.</p></div></div>
          {atividadesPendentes.length === 0 ? (
            <div className="py-12 text-center">
              <BookOpen className="mx-auto mb-4 h-12 w-12 text-[#9bb0d3]" />
              <p className="text-muted-foreground">
                Nenhuma atividade pendente no momento! 🎉
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
              {atividadesPendentes.map((ativ) => (
                <div
                  key={ativ.id}
                    className="rounded-lg border border-[#e1eafb] bg-[#f8faff] p-4 transition-colors hover:bg-blue-50/60 animate-scale-in"
                >
                  <div className="flex items-start justify-between mb-4">
                    <div className="flex-1">
                      <h4 className="mb-2 text-sm font-bold text-[#21355e]">
                        {ativ.titulo}
                      </h4>
                      <div className="flex flex-wrap gap-2 text-xs text-[#7185a9]">
                        <span className="rounded-full bg-blue-100 px-2 py-1 text-blue-700">
                          {ativ.materia}
                        </span>
                        <span>{ativ.professorNome}</span>
                        <span>•</span>
                        <span>{ativ.questoes.length} questões</span>
                      </div>
                      {(() => {
                        const prazo = infoPrazo(ativ.prazo);
                        return (
                          <span className={`mt-2 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${classePrazo[prazo.situacao]}`}>
                            <CalendarClock className="h-3 w-3" /> {prazo.texto}
                          </span>
                        );
                      })()}
                      <p className="mt-2 line-clamp-2 text-xs text-[#7185a9]">
                        {ativ.descricao}
                      </p>
                    </div>
                  </div>
                  <Button
                    onClick={() => handleIniciarAtividade(ativ.id)}
                    className="mt-3 h-10 w-full bg-[#1655d8] text-xs font-semibold hover:bg-[#1046bc]"
                  >
                    {temRascunho(ativ.id) ? (
                      <><PlayCircle className="mr-2 h-4 w-4" /> Continuar atividade</>
                    ) : (
                      <><BookOpen className="mr-2 h-4 w-4" /> Iniciar Atividade</>
                    )}
                  </Button>
                </div>
              ))}
            </div>
          )}

          {atividadesEncerradas.length > 0 && (
            <div className="mt-5 border-t border-[#eef3fc] pt-4">
              <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-[#7185a9]">
                <Lock className="h-3.5 w-3.5" /> Prazo encerrado ({atividadesEncerradas.length})
              </p>
              <ul className="grid grid-cols-1 gap-2 lg:grid-cols-2">
                {atividadesEncerradas.map((ativ) => (
                  <li key={ativ.id} className="flex items-center justify-between gap-3 rounded-lg border border-red-100 bg-red-50/40 px-3 py-2 text-xs">
                    <span className="min-w-0 truncate font-semibold text-[#21355e]">{ativ.titulo}</span>
                    <span className="shrink-0 text-[11px] text-red-700">{infoPrazo(ativ.prazo).texto}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Card>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_1.4fr]">
          <RankingTurmaCard turma={user?.turma} versao={pontosTotais} />
          <ProgressoMateriaCard respostas={respostasAluno} atividades={atividades} />
        </div>
      </main>

      <ChatDuvidasModal
        isOpen={showChat}
        onClose={() => setShowChat(false)}
      />

      <ConquistasModal
        isOpen={showConquistas}
        onClose={() => setShowConquistas(false)}
      />

      <HistoricoModal
        isOpen={showHistorico}
        onClose={() => setShowHistorico(false)}
      />
    </div>
  );
};

export default DashboardAluno;
