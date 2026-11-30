import { useCallback, useEffect, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import {
  BarChart3, BookOpen, FileClock, GraduationCap, LayoutDashboard, School, Send, UserX, Users,
} from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import Header from '@/components/shared/Header';
import GerenciarProfessores from './GerenciarProfessores';
import GerenciarAlunos from './GerenciarAlunos';
import GerenciarTurmas from './GerenciarTurmas';
import DesempenhoAlunosModal from '@/components/shared/DesempenhoAlunosModal';
import { indicadoresAdmin, useTurmas, type IndicadoresAdmin } from '@/lib/adminApi';

const corMedia = (pct: number) => (pct >= 80 ? '#10b981' : pct >= 60 ? '#1655d8' : pct >= 40 ? '#f59e0b' : '#ef4444');

export default function DashboardAdmin() {
  const [showDesempenhoAlunos, setShowDesempenhoAlunos] = useState(false);
  const [aba, setAba] = useState('visao');
  const [indicadores, setIndicadores] = useState<IndicadoresAdmin | null>(null);
  const [erroIndicadores, setErroIndicadores] = useState<string | null>(null);
  const { turmas, recarregar: recarregarTurmas } = useTurmas();

  const carregarIndicadores = useCallback(async () => {
    try {
      setIndicadores(await indicadoresAdmin());
      setErroIndicadores(null);
    } catch (e) {
      setErroIndicadores(e instanceof Error ? e.message : 'Erro ao carregar indicadores.');
    }
  }, []);

  useEffect(() => { void carregarIndicadores(); }, [carregarIndicadores]);

  const aoMudar = useCallback(async () => {
    await Promise.all([carregarIndicadores(), recarregarTurmas()]);
  }, [carregarIndicadores, recarregarTurmas]);

  const t = indicadores?.totais;
  const cards = [
    { titulo: 'Alunos', valor: t?.alunos, Icone: GraduationCap, cor: 'bg-emerald-50 text-emerald-600', aba: 'alunos' },
    { titulo: 'Professores', valor: t?.professores, Icone: Users, cor: 'bg-blue-50 text-blue-600', aba: 'professores' },
    { titulo: 'Turmas', valor: t?.turmas, Icone: School, cor: 'bg-violet-50 text-violet-600', aba: 'turmas' },
    { titulo: 'Atividades publicadas', valor: t?.atividadesPublicadas, Icone: BookOpen, cor: 'bg-orange-50 text-orange-500' },
    { titulo: 'Rascunhos', valor: t?.rascunhos, Icone: FileClock, cor: 'bg-slate-100 text-slate-600' },
    { titulo: 'Entregas', valor: t?.entregas, Icone: Send, cor: 'bg-sky-50 text-sky-600' },
    { titulo: 'Contas inativas', valor: t?.inativos, Icone: UserX, cor: 'bg-red-50 text-red-600' },
  ];

  const grafico = (indicadores?.porTurma ?? []).map((p) => ({ ...p, media: p.mediaPercentual ?? 0 }));

  return (
    <div className="min-h-screen bg-[#f8faff]">
      <Header />

      <main className="container mx-auto max-w-[1280px] px-4 py-7 animate-fade-in">
        <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="mb-1 text-3xl font-bold tracking-tight text-[#122554]">Painel Administrativo</h2>
            <p className="text-sm text-[#6d82aa]">Gerencie turmas, professores e alunos e acompanhe a plataforma.</p>
          </div>
          <Button onClick={() => setShowDesempenhoAlunos(true)} variant="outline" className="h-10 border-[#dce8fb] bg-white text-xs font-semibold text-[#1655d8] hover:bg-blue-50">
            <BarChart3 className="mr-2 h-4 w-4" /> Relatório de desempenho
          </Button>
        </div>

        <Tabs value={aba} onValueChange={setAba} className="space-y-4">
          <TabsList className="grid h-11 w-full grid-cols-4 rounded-lg border border-[#dce8fb] bg-white p-1">
            <TabsTrigger value="visao" className="gap-1.5 text-xs sm:text-sm"><LayoutDashboard className="hidden h-4 w-4 sm:block" /> Visão geral</TabsTrigger>
            <TabsTrigger value="turmas" className="gap-1.5 text-xs sm:text-sm"><School className="hidden h-4 w-4 sm:block" /> Turmas</TabsTrigger>
            <TabsTrigger value="professores" className="gap-1.5 text-xs sm:text-sm"><Users className="hidden h-4 w-4 sm:block" /> Professores</TabsTrigger>
            <TabsTrigger value="alunos" className="gap-1.5 text-xs sm:text-sm"><GraduationCap className="hidden h-4 w-4 sm:block" /> Alunos</TabsTrigger>
          </TabsList>

          <TabsContent value="visao" className="space-y-4">
            {erroIndicadores && (
              <div className="flex items-center justify-between gap-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">
                {erroIndicadores}
                <Button size="sm" variant="outline" onClick={() => void carregarIndicadores()}>Tentar de novo</Button>
              </div>
            )}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-7">
              {cards.map(({ titulo, valor, Icone, cor, aba: destino }) => {
                const conteudo = (
                  <>
                    <div className={`mb-2 flex h-9 w-9 items-center justify-center rounded-lg ${cor}`}><Icone className="h-4 w-4" /></div>
                    <p className="text-[11px] font-medium text-[#7185a9]">{titulo}</p>
                    {valor === undefined ? <Skeleton className="mt-1 h-7 w-10" /> : <p className="text-2xl font-bold text-[#122554]">{valor}</p>}
                  </>
                );
                return destino ? (
                  <button
                    key={titulo}
                    type="button"
                    onClick={() => setAba(destino)}
                    className="rounded-lg border border-[#dce8fb] bg-white p-4 text-left transition-shadow hover:shadow-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#1655d8]"
                  >
                    {conteudo}
                  </button>
                ) : (
                  <div key={titulo} className="rounded-lg border border-[#dce8fb] bg-white p-4">{conteudo}</div>
                );
              })}
            </div>

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1.4fr_1fr]">
              <Card className="rounded-lg border-[#dce8fb] bg-white p-4 shadow-none">
                <h3 className="text-sm font-bold text-[#122554]">Média de acerto por turma</h3>
                <p className="mb-3 text-[11px] text-[#7185a9]">Aproveitamento médio das entregas de cada turma.</p>
                {!indicadores ? (
                  <Skeleton className="h-[240px] w-full" />
                ) : grafico.length === 0 ? (
                  <p className="flex h-[240px] items-center justify-center text-xs text-[#7185a9]">Nenhuma turma cadastrada.</p>
                ) : (
                  <div className="h-[240px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={grafico} margin={{ top: 8, right: 4, left: -24, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#eef3fc" />
                        <XAxis dataKey="turma" tick={{ fontSize: 11, fill: '#7185a9' }} axisLine={false} tickLine={false} interval={0} />
                        <YAxis domain={[0, 100]} tick={{ fontSize: 10, fill: '#7185a9' }} axisLine={false} tickLine={false} />
                        <Tooltip
                          cursor={{ fill: '#f3f7ff' }}
                          formatter={(_v: number, _n, item) => {
                            const p = item?.payload as (typeof grafico)[number];
                            return [p.mediaPercentual === null ? 'Sem entregas' : `${p.mediaPercentual}% · ${p.entregas} entregas`, 'Média'];
                          }}
                        />
                        <Bar dataKey="media" radius={[4, 4, 0, 0]} maxBarSize={56} isAnimationActive={false}>
                          {grafico.map((g) => <Cell key={g.turma} fill={g.mediaPercentual === null ? '#dce8fb' : corMedia(g.media)} />)}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </Card>

              <Card className="rounded-lg border-[#dce8fb] bg-white p-4 shadow-none">
                <h3 className="text-sm font-bold text-[#122554]">Resumo por turma</h3>
                <p className="mb-3 text-[11px] text-[#7185a9]">Clique numa turma para gerenciá-la.</p>
                {!indicadores ? (
                  <div className="space-y-2">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-12 w-full" />)}</div>
                ) : (
                  <ul className="space-y-2">
                    {indicadores.porTurma.map((p) => (
                      <li key={p.turma}>
                        <button
                          type="button"
                          onClick={() => setAba('turmas')}
                          className="flex w-full items-center gap-3 rounded-lg border border-[#e7eef9] p-2.5 text-left hover:bg-[#f8faff]"
                        >
                          <span className="min-w-0 flex-1">
                            <strong className="block truncate text-xs text-[#21355e]">{p.turma}</strong>
                            <small className="text-[11px] text-[#7185a9]">
                              {p.alunos} alunos · {p.professores} prof. · {p.atividades} atividades
                            </small>
                          </span>
                          <span className="shrink-0 text-right">
                            <strong className="block text-sm text-[#122554]">{p.mediaPercentual === null ? '—' : `${p.mediaPercentual}%`}</strong>
                            <small className="text-[10px] text-[#7185a9]">{p.entregas} entregas</small>
                          </span>
                        </button>
                      </li>
                    ))}
                    {indicadores.porTurma.some((p) => p.professores === 0) && (
                      <li className="rounded-lg bg-amber-50 p-2.5 text-[11px] text-amber-800">
                        Há turma sem professor vinculado. Vincule na aba Turmas.
                      </li>
                    )}
                  </ul>
                )}
              </Card>
            </div>
          </TabsContent>

          <TabsContent value="turmas">
            <GerenciarTurmas turmas={turmas} porTurma={indicadores?.porTurma ?? []} onMudanca={aoMudar} />
          </TabsContent>
          <TabsContent value="professores">
            <GerenciarProfessores turmas={turmas} onMudanca={() => void aoMudar()} />
          </TabsContent>
          <TabsContent value="alunos">
            <GerenciarAlunos turmas={turmas} onMudanca={() => void aoMudar()} />
          </TabsContent>
        </Tabs>

        <DesempenhoAlunosModal isOpen={showDesempenhoAlunos} onClose={() => setShowDesempenhoAlunos(false)} />
      </main>
    </div>
  );
}
