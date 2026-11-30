import { useState } from 'react';
import { useData } from '@/contexts/DataContext';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Edit2, GraduationCap, KeyRound, LoaderCircle, Power, Search, UserPlus } from 'lucide-react';
import { toast } from 'sonner';
import type { User } from '@/types';
import { criarProfessor, definirAtivo, gerarSenha } from '@/lib/adminApi';
import { BotaoCopiar, CampoSenha, ConfirmarAcao, SeloStatus } from './AdminUi';
import RedefinirSenhaDialog from './RedefinirSenhaDialog';

interface GerenciarProfessoresProps {
  turmas: string[];
  onMudanca: () => void;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const GerenciarProfessores = ({ turmas, onMudanca }: GerenciarProfessoresProps) => {
  const { professores, professorTurmas, professorTurmasError, isLoading, updateUser, saveProfessorTurmas, refetch } = useData();
  const [busca, setBusca] = useState('');
  const [novo, setNovo] = useState(false);
  const [editarNome, setEditarNome] = useState<User | null>(null);
  const [turmasDe, setTurmasDe] = useState<User | null>(null);
  const [senhaDe, setSenhaDe] = useState<User | null>(null);
  const [statusDe, setStatusDe] = useState<User | null>(null);

  const turmasDoProfessor = (id: string) => professorTurmas.filter((v) => v.professorId === id).map((v) => v.turma).sort();
  const termo = busca.trim().toLowerCase();
  const filtrados = professores
    .filter((p) => !termo || `${p.name} ${p.email} ${turmasDoProfessor(p.id).join(' ')}`.toLowerCase().includes(termo))
    .sort((a, b) => a.name.localeCompare(b.name));

  const alternarStatus = async () => {
    if (!statusDe) return;
    const ativar = statusDe.ativo === false;
    await definirAtivo(statusDe.id, ativar);
    await refetch();
    onMudanca();
    toast.success(`${statusDe.name} foi ${ativar ? 'reativado' : 'desativado'}.`);
  };

  return (
    <Card className="rounded-lg border-[#dce8fb] bg-white p-4 shadow-none sm:p-5">
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h3 className="text-base font-bold text-[#122554]">Professores</h3>
          <p className="text-xs text-[#7185a9]">{professores.length} cadastrados · turmas definem o que cada um pode gerenciar</p>
        </div>
        <Button onClick={() => setNovo(true)} className="h-9 bg-[#1655d8] text-xs hover:bg-[#1046bc]">
          <UserPlus className="mr-1.5 h-4 w-4" /> Novo professor
        </Button>
      </div>

      {professorTurmasError && (
        <div className="mb-3 flex items-center justify-between gap-3 rounded-lg bg-amber-50 p-3 text-xs text-amber-800">
          {professorTurmasError}
          <Button variant="outline" size="sm" disabled={isLoading} onClick={() => void refetch()}>Atualizar dados</Button>
        </div>
      )}

      <div className="relative mb-3 sm:max-w-sm">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9bb0d3]" />
        <Input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar por nome, email ou turma" aria-label="Buscar professores" className="h-9 pl-9" />
      </div>

      <div className="overflow-x-auto rounded-lg border border-[#e7eef9]">
        <Table>
          <TableHeader>
            <TableRow className="bg-[#f8faff]">
              <TableHead>Professor</TableHead>
              <TableHead>Turmas</TableHead>
              <TableHead>Situação</TableHead>
              <TableHead className="text-right">Ações</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtrados.length === 0 ? (
              <TableRow>
                <TableCell colSpan={4} className="py-10 text-center text-sm text-[#7185a9]">
                  {professores.length === 0 ? 'Nenhum professor cadastrado ainda.' : 'Nenhum professor encontrado.'}
                </TableCell>
              </TableRow>
            ) : filtrados.map((prof) => {
              const vinculos = turmasDoProfessor(prof.id);
              return (
                <TableRow key={prof.id} className={prof.ativo === false ? 'opacity-60' : undefined}>
                  <TableCell>
                    <p className="font-medium text-[#21355e]">{prof.name}</p>
                    <p className="text-xs text-[#7185a9]">{prof.email}</p>
                  </TableCell>
                  <TableCell>
                    {vinculos.length === 0 ? (
                      <span className="text-xs text-amber-700">Sem turma</span>
                    ) : (
                      <div className="flex flex-wrap gap-1">
                        {vinculos.map((t) => <span key={t} className="rounded-full bg-blue-50 px-2 py-0.5 text-[11px] font-medium text-blue-700">{t}</span>)}
                      </div>
                    )}
                  </TableCell>
                  <TableCell><SeloStatus ativo={prof.ativo !== false} /></TableCell>
                  <TableCell>
                    <div className="flex flex-wrap justify-end gap-2">
                      <Button size="sm" variant="outline" onClick={() => setTurmasDe(prof)} disabled={isLoading || !!professorTurmasError} className="h-8 text-xs">
                        <GraduationCap className="mr-1.5 h-3.5 w-3.5" /> Turmas
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => setEditarNome(prof)} className="h-8 text-xs">
                        <Edit2 className="mr-1.5 h-3.5 w-3.5" /> Nome
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => setSenhaDe(prof)} className="h-8 text-xs">
                        <KeyRound className="mr-1.5 h-3.5 w-3.5" /> Senha
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setStatusDe(prof)}
                        className={`h-8 text-xs ${prof.ativo === false ? 'text-emerald-700 hover:bg-emerald-50' : 'text-red-600 hover:bg-red-50'}`}
                      >
                        <Power className="mr-1.5 h-3.5 w-3.5" /> {prof.ativo === false ? 'Reativar' : 'Desativar'}
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>

      <NovoProfessorDialog aberto={novo} onFechar={() => setNovo(false)} onCriado={() => { void refetch(); onMudanca(); }} />
      <EditarNomeDialog
        usuario={editarNome}
        onFechar={() => setEditarNome(null)}
        onSalvar={async (nome) => { await updateUser(editarNome!.id, { name: nome }); toast.success('Nome atualizado.'); }}
      />
      <TurmasProfessorDialog
        professor={turmasDe}
        turmas={turmas}
        selecionadasIniciais={turmasDe ? turmasDoProfessor(turmasDe.id) : []}
        onFechar={() => setTurmasDe(null)}
        onSalvar={async (lista) => { await saveProfessorTurmas(turmasDe!.id, lista); onMudanca(); toast.success('Turmas do professor atualizadas.'); }}
      />
      <RedefinirSenhaDialog usuario={senhaDe} onClose={() => setSenhaDe(null)} />
      <ConfirmarAcao
        aberto={!!statusDe}
        titulo={statusDe?.ativo === false ? 'Reativar professor?' : 'Desativar professor?'}
        descricao={statusDe?.ativo === false
          ? `${statusDe?.name} voltará a conseguir entrar no SEA.`
          : `${statusDe?.name} não conseguirá mais entrar. As atividades criadas continuam disponíveis para os alunos.`}
        confirmar={statusDe?.ativo === false ? 'Reativar' : 'Desativar'}
        perigo={statusDe?.ativo !== false}
        onConfirmar={alternarStatus}
        onFechar={() => setStatusDe(null)}
      />
    </Card>
  );
};

// ------------------------------------------------------------------

function NovoProfessorDialog({ aberto, onFechar, onCriado }: { aberto: boolean; onFechar: () => void; onCriado: () => void }) {
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [salvando, setSalvando] = useState(false);
  const [criado, setCriado] = useState<string | null>(null);
  const [abertoAntes, setAbertoAntes] = useState(false);

  if (aberto !== abertoAntes) {
    setAbertoAntes(aberto);
    if (aberto) { setForm({ name: '', email: '', password: gerarSenha() }); setCriado(null); }
  }

  const salvar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) return toast.error('Informe o nome.');
    if (!EMAIL_RE.test(form.email.trim())) return toast.error('Informe um email válido.');
    if (form.password.length < 6) return toast.error('A senha precisa ter ao menos 6 caracteres.');
    setSalvando(true);
    try {
      await criarProfessor({ name: form.name.trim(), email: form.email.trim(), password: form.password });
      setCriado(`Email: ${form.email.trim().toLowerCase()}\nSenha: ${form.password}`);
      onCriado();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Não foi possível criar o professor.');
    } finally {
      setSalvando(false);
    }
  };

  return (
    <Dialog open={aberto} onOpenChange={(o) => { if (!o && !salvando) onFechar(); }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{criado ? 'Professor cadastrado' : 'Novo professor'}</DialogTitle>
          <DialogDescription>
            {criado ? 'Repasse o acesso por um canal seguro e depois defina as turmas dele.' : 'A conta já fica ativa. As turmas são definidas em seguida.'}
          </DialogDescription>
        </DialogHeader>
        {criado ? (
          <div className="space-y-3">
            <pre className="whitespace-pre-wrap rounded-lg bg-[#f8faff] p-3 font-mono text-xs text-[#21355e]">{criado}</pre>
            <DialogFooter className="gap-2 sm:gap-0">
              <BotaoCopiar texto={criado} rotulo="Copiar acesso" />
              <Button onClick={onFechar} className="bg-[#1655d8] hover:bg-[#1046bc]">Concluir</Button>
            </DialogFooter>
          </div>
        ) : (
          <form onSubmit={salvar} className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="prof-nome">Nome completo</Label>
              <Input id="prof-nome" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} maxLength={120} autoFocus />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="prof-email">Email</Label>
              <Input id="prof-email" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="prof-senha">Senha inicial</Label>
              <CampoSenha id="prof-senha" valor={form.password} onChange={(password) => setForm({ ...form, password })} />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={onFechar} disabled={salvando}>Cancelar</Button>
              <Button type="submit" disabled={salvando} className="bg-[#1655d8] hover:bg-[#1046bc]">
                {salvando ? <LoaderCircle className="h-4 w-4 animate-spin" /> : 'Cadastrar professor'}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}

function EditarNomeDialog({ usuario, onFechar, onSalvar }: { usuario: User | null; onFechar: () => void; onSalvar: (nome: string) => Promise<void> }) {
  const [nome, setNome] = useState('');
  const [alvo, setAlvo] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  if (usuario && alvo !== usuario.id) { setAlvo(usuario.id); setNome(usuario.name); }

  const salvar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nome.trim()) return toast.error('Informe o nome.');
    setSalvando(true);
    try { await onSalvar(nome.trim()); setAlvo(null); onFechar(); }
    catch (err) { toast.error(err instanceof Error ? err.message : 'Não foi possível salvar.'); }
    finally { setSalvando(false); }
  };

  return (
    <Dialog open={!!usuario} onOpenChange={(o) => { if (!o && !salvando) { setAlvo(null); onFechar(); } }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader><DialogTitle>Editar nome</DialogTitle><DialogDescription>{usuario?.email}</DialogDescription></DialogHeader>
        <form onSubmit={salvar} className="space-y-3">
          <Input aria-label="Nome" value={nome} onChange={(e) => setNome(e.target.value)} maxLength={120} autoFocus />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onFechar} disabled={salvando}>Cancelar</Button>
            <Button type="submit" disabled={salvando} className="bg-[#1655d8] hover:bg-[#1046bc]">
              {salvando ? <LoaderCircle className="h-4 w-4 animate-spin" /> : 'Salvar'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

interface TurmasProfessorDialogProps {
  professor: User | null;
  turmas: string[];
  selecionadasIniciais: string[];
  onFechar: () => void;
  onSalvar: (turmas: string[]) => Promise<void>;
}

function TurmasProfessorDialog({ professor, turmas, selecionadasIniciais, onFechar, onSalvar }: TurmasProfessorDialogProps) {
  const [selecionadas, setSelecionadas] = useState<string[]>([]);
  const [alvo, setAlvo] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  if (professor && alvo !== professor.id) { setAlvo(professor.id); setSelecionadas(selecionadasIniciais); }

  const salvar = async () => {
    setSalvando(true);
    try { await onSalvar(selecionadas); setAlvo(null); onFechar(); }
    catch (err) { toast.error(err instanceof Error ? err.message : 'Não foi possível salvar as turmas.'); }
    finally { setSalvando(false); }
  };

  return (
    <Dialog open={!!professor} onOpenChange={(o) => { if (!o && !salvando) { setAlvo(null); onFechar(); } }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Turmas de {professor?.name}</DialogTitle>
          <DialogDescription>O professor só cria atividades e vê alunos das turmas marcadas.</DialogDescription>
        </DialogHeader>
        {turmas.length === 0 ? (
          <p className="text-sm text-[#7185a9]">Nenhuma turma cadastrada. Crie turmas na aba "Turmas".</p>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            {turmas.map((t) => (
              <label key={t} className="flex cursor-pointer items-center gap-2 rounded-lg border border-[#e1eafb] p-2.5 text-sm hover:bg-[#f8faff]">
                <Checkbox
                  checked={selecionadas.includes(t)}
                  onCheckedChange={(c) => setSelecionadas((atual) => (c === true ? [...atual, t] : atual.filter((x) => x !== t)))}
                />
                {t}
              </label>
            ))}
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={onFechar} disabled={salvando}>Cancelar</Button>
          <Button onClick={() => void salvar()} disabled={salvando} className="bg-[#1655d8] hover:bg-[#1046bc]">
            {salvando ? <LoaderCircle className="h-4 w-4 animate-spin" /> : 'Salvar turmas'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default GerenciarProfessores;
