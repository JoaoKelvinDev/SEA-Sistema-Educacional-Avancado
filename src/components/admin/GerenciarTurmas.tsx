import { useState } from 'react';
import { useData } from '@/contexts/DataContext';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ArrowRightLeft, GraduationCap, LoaderCircle, Pencil, Plus, Trash2, Users } from 'lucide-react';
import { toast } from 'sonner';
import { criarTurma, excluirTurma, renomearTurma, type IndicadoresAdmin } from '@/lib/adminApi';
import { ConfirmarAcao } from './AdminUi';

interface GerenciarTurmasProps {
  turmas: string[];
  porTurma: IndicadoresAdmin['porTurma'];
  onMudanca: () => Promise<void> | void;
}

const GerenciarTurmas = ({ turmas, porTurma, onMudanca }: GerenciarTurmasProps) => {
  const { alunos, professores, professorTurmas, atividades, refetch } = useData();
  const [nova, setNova] = useState('');
  const [criando, setCriando] = useState(false);
  const [renomear, setRenomear] = useState<string | null>(null);
  const [excluir, setExcluir] = useState<string | null>(null);
  const [professoresDe, setProfessoresDe] = useState<string | null>(null);
  const [moverDe, setMoverDe] = useState<string | null>(null);

  const atualizarTudo = async () => { await Promise.all([refetch(), onMudanca()]); };

  const criar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nova.trim()) return;
    setCriando(true);
    try {
      await criarTurma(nova.trim());
      toast.success(`Turma "${nova.trim()}" criada.`);
      setNova('');
      await atualizarTudo();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Não foi possível criar a turma.');
    } finally {
      setCriando(false);
    }
  };

  const contagem = (turma: string) => {
    const ind = porTurma.find((p) => p.turma === turma);
    return {
      alunos: alunos.filter((a) => a.turma === turma).length,
      professores: professorTurmas.filter((v) => v.turma === turma).length,
      atividades: atividades.filter((a) => a.turmas.includes(turma)).length,
      entregas: ind?.entregas ?? 0,
      media: ind?.mediaPercentual ?? null,
    };
  };

  return (
    <Card className="rounded-lg border-[#dce8fb] bg-white p-4 shadow-none sm:p-5">
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h3 className="text-base font-bold text-[#122554]">Turmas</h3>
          <p className="text-xs text-[#7185a9]">Organize turmas, vincule professores e mova alunos.</p>
        </div>
        <form onSubmit={criar} className="flex gap-2">
          <Input
            value={nova}
            onChange={(e) => setNova(e.target.value)}
            placeholder="Ex.: 2º Ano A"
            aria-label="Nome da nova turma"
            maxLength={80}
            className="h-9 w-44"
          />
          <Button type="submit" disabled={criando || !nova.trim()} className="h-9 bg-[#1655d8] text-xs hover:bg-[#1046bc]">
            {criando ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <><Plus className="mr-1 h-4 w-4" /> Criar turma</>}
          </Button>
        </form>
      </div>

      {turmas.length === 0 ? (
        <p className="py-10 text-center text-sm text-[#7185a9]">Nenhuma turma cadastrada. Crie a primeira acima.</p>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {turmas.map((turma) => {
            const c = contagem(turma);
            const emUso = c.alunos + c.professores + c.atividades > 0;
            return (
              <div key={turma} className="rounded-lg border border-[#dce8fb] p-4">
                <div className="mb-3 flex items-center gap-3">
                  <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-50 text-blue-600"><GraduationCap className="h-5 w-5" /></div>
                  <div className="min-w-0 flex-1">
                    <h4 className="truncate font-bold text-[#21355e]">{turma}</h4>
                    <p className="text-[11px] text-[#7185a9]">
                      {c.media === null ? 'Sem entregas ainda' : `Média ${c.media}% · ${c.entregas} entregas`}
                    </p>
                  </div>
                </div>
                <dl className="mb-3 grid grid-cols-3 gap-2 text-center">
                  {[['Alunos', c.alunos], ['Professores', c.professores], ['Atividades', c.atividades]].map(([rotulo, valor]) => (
                    <div key={rotulo as string} className="rounded-md bg-[#f8faff] py-1.5">
                      <dd className="text-lg font-bold text-[#122554]">{valor}</dd>
                      <dt className="text-[10px] text-[#7185a9]">{rotulo}</dt>
                    </div>
                  ))}
                </dl>
                <div className="flex flex-wrap gap-1.5">
                  <Button size="sm" variant="outline" onClick={() => setProfessoresDe(turma)} className="h-8 text-xs"><Users className="mr-1 h-3.5 w-3.5" /> Professores</Button>
                  <Button size="sm" variant="outline" onClick={() => setMoverDe(turma)} disabled={c.alunos === 0 || turmas.length < 2} className="h-8 text-xs"><ArrowRightLeft className="mr-1 h-3.5 w-3.5" /> Mover alunos</Button>
                  <Button size="sm" variant="outline" onClick={() => setRenomear(turma)} className="h-8 text-xs"><Pencil className="mr-1 h-3.5 w-3.5" /> Renomear</Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => setExcluir(turma)}
                    disabled={emUso}
                    title={emUso ? 'Só é possível excluir turmas sem alunos, professores e atividades' : undefined}
                    className="h-8 text-xs text-red-600 hover:bg-red-50 hover:text-red-700"
                  >
                    <Trash2 className="mr-1 h-3.5 w-3.5" /> Excluir
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <RenomearTurmaDialog turma={renomear} onFechar={() => setRenomear(null)} onSalvar={async (novo) => {
        await renomearTurma(renomear!, novo);
        toast.success(`Turma renomeada para "${novo}". Alunos, professores e atividades foram atualizados.`);
        await atualizarTudo();
      }} />

      <ProfessoresTurmaDialog
        turma={professoresDe}
        professores={professores.filter((p) => p.ativo !== false)}
        onFechar={() => setProfessoresDe(null)}
        onSalvo={atualizarTudo}
      />

      <MoverAlunosDialog
        origem={moverDe}
        turmas={turmas}
        alunos={alunos.filter((a) => a.turma === moverDe)}
        onFechar={() => setMoverDe(null)}
        onSalvo={atualizarTudo}
      />

      <ConfirmarAcao
        aberto={!!excluir}
        titulo="Excluir turma?"
        descricao={`A turma "${excluir}" será removida.`}
        confirmar="Excluir"
        perigo
        onConfirmar={async () => { await excluirTurma(excluir!); toast.success('Turma excluída.'); await atualizarTudo(); }}
        onFechar={() => setExcluir(null)}
      />
    </Card>
  );
};

// ------------------------------------------------------------------

function RenomearTurmaDialog({ turma, onFechar, onSalvar }: { turma: string | null; onFechar: () => void; onSalvar: (novo: string) => Promise<void> }) {
  const [nome, setNome] = useState('');
  const [alvo, setAlvo] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  if (turma && alvo !== turma) { setAlvo(turma); setNome(turma); }

  const salvar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nome.trim() || nome.trim() === turma) { onFechar(); return; }
    setSalvando(true);
    try { await onSalvar(nome.trim()); setAlvo(null); onFechar(); }
    catch (err) { toast.error(err instanceof Error ? err.message : 'Não foi possível renomear.'); }
    finally { setSalvando(false); }
  };

  return (
    <Dialog open={!!turma} onOpenChange={(o) => { if (!o && !salvando) { setAlvo(null); onFechar(); } }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Renomear turma</DialogTitle>
          <DialogDescription>Alunos, vínculos de professores e atividades acompanham o novo nome.</DialogDescription>
        </DialogHeader>
        <form onSubmit={salvar} className="space-y-3">
          <Input aria-label="Novo nome" value={nome} onChange={(e) => setNome(e.target.value)} maxLength={80} autoFocus />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onFechar} disabled={salvando}>Cancelar</Button>
            <Button type="submit" disabled={salvando} className="bg-[#1655d8] hover:bg-[#1046bc]">
              {salvando ? <LoaderCircle className="h-4 w-4 animate-spin" /> : 'Renomear'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

interface ProfessoresTurmaDialogProps {
  turma: string | null;
  professores: { id: string; name: string; email: string }[];
  onFechar: () => void;
  onSalvo: () => Promise<void>;
}

function ProfessoresTurmaDialog({ turma, professores, onFechar, onSalvo }: ProfessoresTurmaDialogProps) {
  const { professorTurmas, saveProfessorTurmas } = useData();
  const [marcados, setMarcados] = useState<string[]>([]);
  const [alvo, setAlvo] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const turmasDe = (id: string) => professorTurmas.filter((v) => v.professorId === id).map((v) => v.turma);

  if (turma && alvo !== turma) {
    setAlvo(turma);
    setMarcados(professorTurmas.filter((v) => v.turma === turma).map((v) => v.professorId));
  }

  const salvar = async () => {
    if (!turma) return;
    setSalvando(true);
    try {
      // Atualiza só quem mudou, preservando as outras turmas de cada professor.
      for (const p of professores) {
        const atuais = turmasDe(p.id);
        const tem = atuais.includes(turma);
        const quer = marcados.includes(p.id);
        if (tem === quer) continue;
        await saveProfessorTurmas(p.id, quer ? [...atuais, turma] : atuais.filter((t) => t !== turma));
      }
      toast.success(`Professores da turma ${turma} atualizados.`);
      await onSalvo();
      setAlvo(null);
      onFechar();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Não foi possível salvar.');
    } finally {
      setSalvando(false);
    }
  };

  return (
    <Dialog open={!!turma} onOpenChange={(o) => { if (!o && !salvando) { setAlvo(null); onFechar(); } }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Professores · {turma}</DialogTitle>
          <DialogDescription>Marque quem leciona nesta turma.</DialogDescription>
        </DialogHeader>
        {professores.length === 0 ? (
          <p className="text-sm text-[#7185a9]">Nenhum professor ativo cadastrado.</p>
        ) : (
          <div className="max-h-72 space-y-1.5 overflow-y-auto">
            {professores.map((p) => (
              <label key={p.id} className="flex cursor-pointer items-center gap-3 rounded-lg border border-[#e1eafb] p-2.5 hover:bg-[#f8faff]">
                <Checkbox
                  checked={marcados.includes(p.id)}
                  onCheckedChange={(c) => setMarcados((atual) => (c === true ? [...atual, p.id] : atual.filter((x) => x !== p.id)))}
                />
                <span className="min-w-0">
                  <span className="block text-sm font-medium text-[#21355e]">{p.name}</span>
                  <span className="block truncate text-xs text-[#7185a9]">{p.email}</span>
                </span>
              </label>
            ))}
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={onFechar} disabled={salvando}>Cancelar</Button>
          <Button onClick={() => void salvar()} disabled={salvando} className="bg-[#1655d8] hover:bg-[#1046bc]">
            {salvando ? <LoaderCircle className="h-4 w-4 animate-spin" /> : 'Salvar'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

interface MoverAlunosDialogProps {
  origem: string | null;
  turmas: string[];
  alunos: { id: string; name: string; email: string }[];
  onFechar: () => void;
  onSalvo: () => Promise<void>;
}

function MoverAlunosDialog({ origem, turmas, alunos, onFechar, onSalvo }: MoverAlunosDialogProps) {
  const { updateUser } = useData();
  const [marcados, setMarcados] = useState<string[]>([]);
  const [destino, setDestino] = useState('');
  const [alvo, setAlvo] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const destinos = turmas.filter((t) => t !== origem);

  if (origem && alvo !== origem) {
    setAlvo(origem);
    setMarcados(alunos.map((a) => a.id));
    setDestino(destinos[0] ?? '');
  }

  const mover = async () => {
    if (!destino || marcados.length === 0) return;
    setSalvando(true);
    let movidos = 0;
    try {
      for (const id of marcados) {
        await updateUser(id, { turma: destino });
        movidos++;
      }
      toast.success(`${movidos} aluno(s) movido(s) para ${destino}.`);
      await onSalvo();
      setAlvo(null);
      onFechar();
    } catch (err) {
      toast.error(`${movidos} movido(s) antes do erro: ${err instanceof Error ? err.message : 'falha ao mover.'}`);
      await onSalvo();
    } finally {
      setSalvando(false);
    }
  };

  const todos = marcados.length === alunos.length;

  return (
    <Dialog open={!!origem} onOpenChange={(o) => { if (!o && !salvando) { setAlvo(null); onFechar(); } }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Mover alunos de {origem}</DialogTitle>
          <DialogDescription>Pontos e respostas acompanham o aluno. Ele passa a ver as atividades da nova turma.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="turma-destino">Mover para</Label>
            <Select value={destino} onValueChange={setDestino}>
              <SelectTrigger id="turma-destino"><SelectValue placeholder="Escolha a turma" /></SelectTrigger>
              <SelectContent>{destinos.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="rounded-lg border border-[#e1eafb]">
            <label className="flex cursor-pointer items-center gap-3 border-b border-[#e1eafb] bg-[#f8faff] p-2.5 text-xs font-semibold text-[#21355e]">
              <Checkbox checked={todos} onCheckedChange={(c) => setMarcados(c === true ? alunos.map((a) => a.id) : [])} />
              Selecionar todos ({marcados.length}/{alunos.length})
            </label>
            <div className="max-h-56 overflow-y-auto p-1">
              {alunos.map((a) => (
                <label key={a.id} className="flex cursor-pointer items-center gap-3 rounded-md p-2 hover:bg-[#f8faff]">
                  <Checkbox
                    checked={marcados.includes(a.id)}
                    onCheckedChange={(c) => setMarcados((atual) => (c === true ? [...atual, a.id] : atual.filter((x) => x !== a.id)))}
                  />
                  <span className="min-w-0 text-sm text-[#21355e]">{a.name} <span className="text-xs text-[#7185a9]">· {a.email}</span></span>
                </label>
              ))}
            </div>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onFechar} disabled={salvando}>Cancelar</Button>
          <Button onClick={() => void mover()} disabled={salvando || !destino || marcados.length === 0} className="bg-[#1655d8] hover:bg-[#1046bc]">
            {salvando ? <LoaderCircle className="h-4 w-4 animate-spin" /> : `Mover ${marcados.length}`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default GerenciarTurmas;
