import { useState } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { BookOpen, CalendarClock, Copy, Edit, Eye, LoaderCircle, Search, Trash2, Users } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useData } from '@/contexts/DataContext';
import { toast } from 'sonner';
import { Atividade } from '@/types';
import { classePrazo, infoPrazo } from '@/lib/prazo';
import { entregasDaAtividade } from '@/lib/analiseTurma';
import VisualizarAtividadeModal from '@/components/shared/VisualizarAtividadeModal';
import EditarAtividadeModal from '@/components/professor/EditarAtividadeModal';
import RespostasAtividadeModal from '@/components/professor/RespostasAtividadeModal';

interface MinhasAtividadesModalProps {
  isOpen: boolean;
  onClose: () => void;
}

type Filtro = 'todas' | 'publicadas' | 'rascunhos';

const MinhasAtividadesModal = ({ isOpen, onClose }: MinhasAtividadesModalProps) => {
  const { user } = useAuth();
  const { getAtividadesByProfessor, getRespostasByAtividade, deleteAtividade, alunos, respostas } = useData();
  const [filtro, setFiltro] = useState<Filtro>('todas');
  const [busca, setBusca] = useState('');
  const [visualizar, setVisualizar] = useState<Atividade | null>(null);
  const [editar, setEditar] = useState<Atividade | null>(null);
  const [verRespostas, setVerRespostas] = useState<Atividade | null>(null);
  const [duplicar, setDuplicar] = useState<Atividade | null>(null);
  const [excluir, setExcluir] = useState<Atividade | null>(null);
  const [excluindo, setExcluindo] = useState(false);

  const todas = (user ? getAtividadesByProfessor(user.id) : [])
    .slice()
    .sort((a, b) => new Date(b.dataCriacao).getTime() - new Date(a.dataCriacao).getTime());
  const termo = busca.trim().toLowerCase();
  const visiveis = todas.filter((a) =>
    (filtro === 'todas' || (filtro === 'publicadas' ? a.publicada : !a.publicada))
    && (!termo || `${a.titulo} ${a.materia} ${a.turmas.join(' ')}`.toLowerCase().includes(termo)));
  const contar = (f: Filtro) => todas.filter((a) => f === 'todas' || (f === 'publicadas' ? a.publicada : !a.publicada)).length;

  const confirmarExclusao = async () => {
    if (!excluir) return;
    setExcluindo(true);
    try {
      await deleteAtividade(excluir.id);
      toast.success('Atividade excluída.');
      setExcluir(null);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Erro ao excluir atividade.');
    } finally {
      setExcluindo(false);
    }
  };

  return (
    <>
      <Dialog open={isOpen} onOpenChange={onClose}>
        <DialogContent className="max-h-[88vh] overflow-y-auto sm:max-w-4xl">
          <DialogHeader>
            <DialogTitle className="text-[#122554]">Minhas Atividades</DialogTitle>
            <DialogDescription>Acompanhe entregas, duplique para outras turmas e gerencie rascunhos.</DialogDescription>
          </DialogHeader>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <Tabs value={filtro} onValueChange={(v) => setFiltro(v as Filtro)} className="sm:flex-1">
              <TabsList className="grid w-full grid-cols-3">
                <TabsTrigger value="todas">Todas ({contar('todas')})</TabsTrigger>
                <TabsTrigger value="publicadas">Publicadas ({contar('publicadas')})</TabsTrigger>
                <TabsTrigger value="rascunhos">Rascunhos ({contar('rascunhos')})</TabsTrigger>
              </TabsList>
            </Tabs>
            <div className="relative sm:w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9bb0d3]" />
              <Input
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                placeholder="Buscar título, matéria ou turma"
                aria-label="Buscar atividades"
                className="h-10 pl-9"
              />
            </div>
          </div>

          {visiveis.length === 0 ? (
            <div className="py-12 text-center">
              <BookOpen className="mx-auto mb-3 h-12 w-12 text-[#9bb0d3]" />
              <p className="text-sm text-[#7185a9]">
                {termo ? 'Nenhuma atividade encontrada para essa busca.' : filtro === 'rascunhos' ? 'Nenhum rascunho salvo.' : 'Nenhuma atividade ainda.'}
              </p>
            </div>
          ) : (
            <ul className="space-y-3">
              {visiveis.map((ativ) => {
                const qtdRespostas = getRespostasByAtividade(ativ.id).length;
                const entregas = entregasDaAtividade(ativ, alunos.filter((a) => a.ativo !== false), respostas);
                const prazo = infoPrazo(ativ.prazo);
                const podeEditar = !ativ.publicada || qtdRespostas === 0;
                return (
                  <li key={ativ.id} className="rounded-lg border border-[#dce8fb] bg-white p-4">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="mb-1 flex flex-wrap items-center gap-2">
                          <h4 className="font-bold text-[#21355e]">{ativ.titulo}</h4>
                          <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${ativ.publicada ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}>
                            {ativ.publicada ? 'Publicada' : 'Rascunho'}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 text-xs text-[#7185a9]">
                          <span className="rounded-full bg-blue-100 px-2 py-0.5 font-medium text-blue-700">{ativ.materia}</span>
                          <span>{ativ.turmas.join(', ') || 'Sem turma'}</span>
                          <span aria-hidden="true">•</span>
                          <span>{ativ.questoes.length} questões</span>
                          {ativ.prazo && (
                            <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-semibold ${classePrazo[prazo.situacao]}`}>
                              <CalendarClock className="h-3 w-3" /> {prazo.texto}
                            </span>
                          )}
                        </div>
                      </div>
                      {ativ.publicada && (
                        <div className="text-right">
                          <p className="text-lg font-bold leading-none text-[#122554]">{qtdRespostas}<span className="text-xs font-medium text-[#7185a9]">/{entregas.length}</span></p>
                          <p className="text-[11px] text-[#7185a9]">entregas</p>
                        </div>
                      )}
                    </div>

                    <div className="mt-3 flex flex-wrap gap-2 border-t border-[#eef3fc] pt-3">
                      {ativ.publicada && (
                        <Button size="sm" onClick={() => setVerRespostas(ativ)} className="h-8 bg-[#1655d8] text-xs hover:bg-[#1046bc]">
                          <Users className="mr-1.5 h-3.5 w-3.5" /> Respostas
                        </Button>
                      )}
                      <Button size="sm" variant="outline" onClick={() => setVisualizar(ativ)} className="h-8 text-xs">
                        <Eye className="mr-1.5 h-3.5 w-3.5" /> Visualizar
                      </Button>
                      {podeEditar && (
                        <Button size="sm" variant="outline" onClick={() => setEditar(ativ)} className="h-8 text-xs">
                          <Edit className="mr-1.5 h-3.5 w-3.5" /> Editar
                        </Button>
                      )}
                      <Button size="sm" variant="outline" onClick={() => setDuplicar(ativ)} className="h-8 text-xs">
                        <Copy className="mr-1.5 h-3.5 w-3.5" /> Duplicar
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => setExcluir(ativ)}
                        disabled={qtdRespostas > 0}
                        title={qtdRespostas > 0 ? 'Atividades com respostas não podem ser excluídas' : undefined}
                        className="ml-auto h-8 text-xs text-red-600 hover:bg-red-50 hover:text-red-700"
                      >
                        <Trash2 className="mr-1.5 h-3.5 w-3.5" /> Excluir
                      </Button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </DialogContent>
      </Dialog>

      <VisualizarAtividadeModal isOpen={!!visualizar} onClose={() => setVisualizar(null)} atividade={visualizar} />
      <EditarAtividadeModal isOpen={!!editar} onClose={() => setEditar(null)} atividade={editar} />
      <RespostasAtividadeModal atividade={verRespostas} onClose={() => setVerRespostas(null)} />
      <DuplicarAtividadeDialog atividade={duplicar} onClose={() => setDuplicar(null)} />

      <AlertDialog open={!!excluir} onOpenChange={(open) => { if (!open && !excluindo) setExcluir(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir atividade?</AlertDialogTitle>
            <AlertDialogDescription>
              "{excluir?.titulo}" será removida para todos os alunos. Essa ação não pode ser desfeita.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={excluindo}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => { e.preventDefault(); void confirmarExclusao(); }}
              disabled={excluindo}
              className="bg-red-600 hover:bg-red-700"
            >
              {excluindo ? <LoaderCircle className="h-4 w-4 animate-spin" /> : 'Excluir'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
};

const DuplicarAtividadeDialog = ({ atividade, onClose }: { atividade: Atividade | null; onClose: () => void }) => {
  const { user } = useAuth();
  const { addAtividade, professorTurmas } = useData();
  const minhasTurmas = professorTurmas.filter((v) => v.professorId === user?.id).map((v) => v.turma);
  const [titulo, setTitulo] = useState('');
  const [turmas, setTurmas] = useState<string[]>([]);
  const [salvando, setSalvando] = useState(false);
  const [origem, setOrigem] = useState<string | null>(null);

  // Reinicia o formulário quando abre para outra atividade.
  if (atividade && origem !== atividade.id) {
    setOrigem(atividade.id);
    setTitulo(`${atividade.titulo} (cópia)`);
    setTurmas([]);
  }

  const alternar = (turma: string) =>
    setTurmas((atual) => (atual.includes(turma) ? atual.filter((t) => t !== turma) : [...atual, turma]));

  const salvar = async () => {
    if (!atividade || !user) return;
    if (!titulo.trim()) { toast.error('Informe um título.'); return; }
    if (turmas.length === 0) { toast.error('Escolha ao menos uma turma.'); return; }
    setSalvando(true);
    try {
      await addAtividade({
        titulo: titulo.trim(),
        descricao: atividade.descricao,
        professorId: user.id,
        professorNome: user.name,
        materia: atividade.materia,
        turmas,
        questoes: atividade.questoes,
        publicada: false,
        prazo: null,
      });
      toast.success('Cópia criada como rascunho. Revise e publique quando quiser.');
      setOrigem(null);
      onClose();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Não foi possível duplicar.');
    } finally {
      setSalvando(false);
    }
  };

  return (
    <Dialog open={!!atividade} onOpenChange={(open) => { if (!open && !salvando) { setOrigem(null); onClose(); } }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Duplicar atividade</DialogTitle>
          <DialogDescription>A cópia é criada como rascunho, sem prazo e sem respostas.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="titulo-copia">Título</Label>
            <Input id="titulo-copia" value={titulo} onChange={(e) => setTitulo(e.target.value)} maxLength={200} />
          </div>
          <div className="space-y-1.5">
            <Label>Turmas da cópia</Label>
            {minhasTurmas.length === 0 ? (
              <p className="text-xs text-[#7185a9]">Nenhuma turma vinculada a você.</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {minhasTurmas.map((t) => (
                  <Button
                    key={t}
                    type="button"
                    size="sm"
                    variant={turmas.includes(t) ? 'default' : 'outline'}
                    aria-pressed={turmas.includes(t)}
                    onClick={() => alternar(t)}
                    className="h-8 text-xs"
                  >
                    {t}{atividade?.turmas.includes(t) && <span className="ml-1 opacity-70">(original)</span>}
                  </Button>
                ))}
              </div>
            )}
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={salvando}>Cancelar</Button>
          <Button onClick={() => void salvar()} disabled={salvando} className="bg-[#1655d8] hover:bg-[#1046bc]">
            {salvando ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <><Copy className="mr-1.5 h-4 w-4" /> Criar cópia</>}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default MinhasAtividadesModal;
