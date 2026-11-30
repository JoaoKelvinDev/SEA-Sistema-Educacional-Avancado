import { useMemo, useState } from 'react';
import { useData } from '@/contexts/DataContext';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { CheckCircle2, Download, FileUp, KeyRound, LoaderCircle, MoreHorizontal, Power, Search, Trash2, UserPlus, XCircle } from 'lucide-react';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { toast } from 'sonner';
import type { User } from '@/types';
import { criarAluno, criarAlunosLote, definirAtivo, excluirAluno, exportarDadosAluno, gerarSenha, type ResultadoLinha } from '@/lib/adminApi';
import { BotaoCopiar, CampoSenha, ConfirmarAcao, SeloStatus } from './AdminUi';
import RedefinirSenhaDialog from './RedefinirSenhaDialog';

interface GerenciarAlunosProps {
  turmas: string[];
  onMudanca: () => void;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const TODAS = '__todas__';

export default function GerenciarAlunos({ turmas, onMudanca }: GerenciarAlunosProps) {
  const { alunos, updateUser, refetch } = useData();
  const [busca, setBusca] = useState('');
  const [filtroTurma, setFiltroTurma] = useState(TODAS);
  const [filtroStatus, setFiltroStatus] = useState<'todos' | 'ativos' | 'inativos'>('todos');
  const [novo, setNovo] = useState(false);
  const [importar, setImportar] = useState(false);
  const [senhaDe, setSenhaDe] = useState<User | null>(null);
  const [statusDe, setStatusDe] = useState<User | null>(null);
  const [movendo, setMovendo] = useState<string | null>(null);
  const [excluirDe, setExcluirDe] = useState<User | null>(null);

  const exportar = async (aluno: User) => {
    try {
      await exportarDadosAluno(aluno.id);
      toast.success(`Dados de ${aluno.name} exportados.`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Não foi possível exportar.');
    }
  };

  const termo = busca.trim().toLowerCase();
  const filtrados = alunos
    .filter((a) => filtroTurma === TODAS || a.turma === filtroTurma)
    .filter((a) => filtroStatus === 'todos' || (filtroStatus === 'ativos' ? a.ativo !== false : a.ativo === false))
    .filter((a) => !termo || `${a.name} ${a.email} ${a.turma ?? ''}`.toLowerCase().includes(termo))
    .sort((a, b) => a.name.localeCompare(b.name));

  const trocarTurma = async (aluno: User, turma: string) => {
    if (turma === aluno.turma) return;
    setMovendo(aluno.id);
    try {
      await updateUser(aluno.id, { turma });
      toast.success(`${aluno.name} agora está na turma ${turma}.`);
      onMudanca();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Não foi possível trocar a turma.');
    } finally {
      setMovendo(null);
    }
  };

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
      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h3 className="text-base font-bold text-[#122554]">Alunos</h3>
          <p className="text-xs text-[#7185a9]">{alunos.length} cadastrados · {alunos.filter((a) => a.ativo === false).length} inativos</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => setImportar(true)} disabled={turmas.length === 0} className="h-9 border-[#dce8fb] text-xs">
            <FileUp className="mr-1.5 h-4 w-4" /> Importar lista
          </Button>
          <Button onClick={() => setNovo(true)} disabled={turmas.length === 0} className="h-9 bg-[#1655d8] text-xs hover:bg-[#1046bc]">
            <UserPlus className="mr-1.5 h-4 w-4" /> Novo aluno
          </Button>
        </div>
      </div>

      {turmas.length === 0 && (
        <p className="mb-3 rounded-lg bg-amber-50 p-3 text-xs text-amber-800">Crie uma turma na aba "Turmas" antes de cadastrar alunos.</p>
      )}

      <div className="mb-3 grid gap-2 sm:grid-cols-[1fr_180px_150px]">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9bb0d3]" />
          <Input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar por nome, email ou turma" aria-label="Buscar alunos" className="h-9 pl-9" />
        </div>
        <Select value={filtroTurma} onValueChange={setFiltroTurma}>
          <SelectTrigger className="h-9" aria-label="Filtrar por turma"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value={TODAS}>Todas as turmas</SelectItem>
            {turmas.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={filtroStatus} onValueChange={(v) => setFiltroStatus(v as typeof filtroStatus)}>
          <SelectTrigger className="h-9" aria-label="Filtrar por situação"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="todos">Todos</SelectItem>
            <SelectItem value="ativos">Ativos</SelectItem>
            <SelectItem value="inativos">Inativos</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div className="overflow-x-auto rounded-lg border border-[#e7eef9]">
        <Table>
          <TableHeader>
            <TableRow className="bg-[#f8faff]">
              <TableHead>Aluno</TableHead>
              <TableHead className="w-[170px]">Turma</TableHead>
              <TableHead>Pontos</TableHead>
              <TableHead>Situação</TableHead>
              <TableHead className="text-right">Ações</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtrados.length === 0 ? (
              <TableRow>
                <TableCell colSpan={5} className="py-10 text-center text-sm text-[#7185a9]">
                  {alunos.length === 0 ? 'Nenhum aluno cadastrado ainda.' : 'Nenhum aluno encontrado com esses filtros.'}
                </TableCell>
              </TableRow>
            ) : filtrados.map((aluno) => (
              <TableRow key={aluno.id} className={aluno.ativo === false ? 'opacity-60' : undefined}>
                <TableCell>
                  <p className="font-medium text-[#21355e]">{aluno.name}</p>
                  <p className="text-xs text-[#7185a9]">{aluno.email}</p>
                </TableCell>
                <TableCell>
                  <Select value={aluno.turma ?? ''} onValueChange={(t) => void trocarTurma(aluno, t)} disabled={movendo === aluno.id}>
                    <SelectTrigger className="h-8 text-xs" aria-label={`Turma de ${aluno.name}`}>
                      {movendo === aluno.id ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" /> : <SelectValue placeholder="Sem turma" />}
                    </SelectTrigger>
                    <SelectContent>
                      {turmas.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </TableCell>
                <TableCell className="text-sm font-semibold text-[#122554]">{aluno.pontos ?? 0}</TableCell>
                <TableCell><SeloStatus ativo={aluno.ativo !== false} /></TableCell>
                <TableCell>
                  <div className="flex justify-end gap-2">
                    <Button size="sm" variant="outline" onClick={() => setSenhaDe(aluno)} className="h-8 text-xs">
                      <KeyRound className="mr-1.5 h-3.5 w-3.5" /> Senha
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setStatusDe(aluno)}
                      className={`h-8 text-xs ${aluno.ativo === false ? 'text-emerald-700 hover:bg-emerald-50' : 'text-red-600 hover:bg-red-50'}`}
                    >
                      <Power className="mr-1.5 h-3.5 w-3.5" /> {aluno.ativo === false ? 'Reativar' : 'Desativar'}
                    </Button>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button size="sm" variant="outline" className="h-8 w-8 p-0" aria-label={`Mais ações para ${aluno.name}`}>
                          <MoreHorizontal className="h-4 w-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onSelect={() => void exportar(aluno)}>
                          <Download className="mr-2 h-4 w-4" /> Exportar dados (LGPD)
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem onSelect={() => setExcluirDe(aluno)} className="text-red-600 focus:text-red-700">
                          <Trash2 className="mr-2 h-4 w-4" /> Excluir conta e dados
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <NovoAlunoDialog aberto={novo} turmas={turmas} onFechar={() => setNovo(false)} onCriado={() => { void refetch(); onMudanca(); }} />
      <ImportarAlunosDialog aberto={importar} turmas={turmas} onFechar={() => setImportar(false)} onCriados={() => { void refetch(); onMudanca(); }} />
      <RedefinirSenhaDialog usuario={senhaDe} onClose={() => setSenhaDe(null)} />
      <ExcluirAlunoDialog aluno={excluirDe} onFechar={() => setExcluirDe(null)} onExcluido={() => { void refetch(); onMudanca(); }} />
      <ConfirmarAcao
        aberto={!!statusDe}
        titulo={statusDe?.ativo === false ? 'Reativar aluno?' : 'Desativar aluno?'}
        descricao={statusDe?.ativo === false
          ? `${statusDe?.name} voltará a conseguir entrar no SEA.`
          : `${statusDe?.name} não conseguirá mais entrar e sairá dos rankings. Respostas e pontos ficam guardados.`}
        confirmar={statusDe?.ativo === false ? 'Reativar' : 'Desativar'}
        perigo={statusDe?.ativo !== false}
        onConfirmar={alternarStatus}
        onFechar={() => setStatusDe(null)}
      />
    </Card>
  );
}

// ------------------------------------------------------------------

interface NovoAlunoDialogProps { aberto: boolean; turmas: string[]; onFechar: () => void; onCriado: () => void }

function NovoAlunoDialog({ aberto, turmas, onFechar, onCriado }: NovoAlunoDialogProps) {
  const vazio = { name: '', email: '', turma: '', password: '' };
  const [form, setForm] = useState(vazio);
  const [salvando, setSalvando] = useState(false);
  const [criado, setCriado] = useState<string | null>(null);
  const [abertoAntes, setAbertoAntes] = useState(false);

  if (aberto !== abertoAntes) {
    setAbertoAntes(aberto);
    if (aberto) { setForm({ ...vazio, turma: turmas[0] ?? '', password: gerarSenha() }); setCriado(null); }
  }

  const salvar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) return toast.error('Informe o nome.');
    if (!EMAIL_RE.test(form.email.trim())) return toast.error('Informe um email válido.');
    if (!form.turma) return toast.error('Escolha a turma.');
    if (form.password.length < 6) return toast.error('A senha precisa ter ao menos 6 caracteres.');
    setSalvando(true);
    try {
      await criarAluno({ ...form, name: form.name.trim(), email: form.email.trim() });
      setCriado(`Email: ${form.email.trim().toLowerCase()}\nSenha: ${form.password}`);
      onCriado();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Não foi possível criar o aluno.');
    } finally {
      setSalvando(false);
    }
  };

  return (
    <Dialog open={aberto} onOpenChange={(o) => { if (!o && !salvando) onFechar(); }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{criado ? 'Aluno cadastrado' : 'Novo aluno'}</DialogTitle>
          <DialogDescription>{criado ? 'Repasse o acesso ao aluno por um canal seguro.' : 'A conta já fica ativa, sem confirmação por email.'}</DialogDescription>
        </DialogHeader>
        {criado ? (
          <div className="space-y-3">
            <pre className="whitespace-pre-wrap rounded-lg bg-[#f8faff] p-3 font-mono text-xs text-[#21355e]">{criado}</pre>
            <DialogFooter className="gap-2 sm:gap-0">
              <BotaoCopiar texto={criado} rotulo="Copiar acesso" />
              <Button variant="outline" onClick={() => { setForm({ ...vazio, turma: form.turma, password: gerarSenha() }); setCriado(null); }}>Cadastrar outro</Button>
              <Button onClick={onFechar} className="bg-[#1655d8] hover:bg-[#1046bc]">Concluir</Button>
            </DialogFooter>
          </div>
        ) : (
          <form onSubmit={salvar} className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="aluno-nome">Nome completo</Label>
              <Input id="aluno-nome" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} maxLength={120} autoFocus />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="aluno-email">Email</Label>
              <Input id="aluno-email" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="aluno-turma">Turma</Label>
              <Select value={form.turma} onValueChange={(turma) => setForm({ ...form, turma })}>
                <SelectTrigger id="aluno-turma"><SelectValue placeholder="Escolha a turma" /></SelectTrigger>
                <SelectContent>{turmas.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="aluno-senha">Senha inicial</Label>
              <CampoSenha id="aluno-senha" valor={form.password} onChange={(password) => setForm({ ...form, password })} />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={onFechar} disabled={salvando}>Cancelar</Button>
              <Button type="submit" disabled={salvando} className="bg-[#1655d8] hover:bg-[#1046bc]">
                {salvando ? <LoaderCircle className="h-4 w-4 animate-spin" /> : 'Cadastrar aluno'}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}

// ------------------------------------------------------------------

interface LinhaImportacao { linha: number; name: string; email: string; turma: string; password: string; problema?: string }

function interpretarLista(texto: string, turmaPadrao: string, turmas: string[]): LinhaImportacao[] {
  const vistos = new Set<string>();
  return texto.split(/\r?\n/)
    .map((l, i) => ({ bruto: l.trim(), linha: i + 1 }))
    .filter(({ bruto }) => bruto && !/^nome\s*[;,\t]/i.test(bruto))
    .map(({ bruto, linha }) => {
      const [name = '', email = '', turma = '', password = ''] = bruto.split(/[;\t,]/).map((p) => p.trim());
      const item: LinhaImportacao = {
        linha, name, email: email.toLowerCase(), turma: turma || turmaPadrao, password: password || gerarSenha(),
      };
      if (!item.name) item.problema = 'Nome em branco';
      else if (!EMAIL_RE.test(item.email)) item.problema = 'Email inválido';
      else if (vistos.has(item.email)) item.problema = 'Email repetido na lista';
      else if (!turmas.includes(item.turma)) item.problema = `Turma "${item.turma || '—'}" não existe`;
      else if (item.password.length < 6) item.problema = 'Senha com menos de 6 caracteres';
      vistos.add(item.email);
      return item;
    });
}

interface ImportarAlunosDialogProps { aberto: boolean; turmas: string[]; onFechar: () => void; onCriados: () => void }

function ImportarAlunosDialog({ aberto, turmas, onFechar, onCriados }: ImportarAlunosDialogProps) {
  const [texto, setTexto] = useState('');
  const [turmaPadrao, setTurmaPadrao] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [resultado, setResultado] = useState<{ itens: LinhaImportacao[]; resultados: ResultadoLinha[] } | null>(null);
  const turmaEfetiva = turmaPadrao || turmas[0] || '';

  const itens = useMemo(() => interpretarLista(texto, turmaEfetiva, turmas), [texto, turmaEfetiva, turmas]);
  const validos = itens.filter((i) => !i.problema);

  const fechar = () => { if (enviando) return; setTexto(''); setResultado(null); onFechar(); };

  const enviar = async () => {
    if (validos.length === 0) return;
    if (validos.length > 100) { toast.error('Envie no máximo 100 alunos por vez.'); return; }
    setEnviando(true);
    try {
      const r = await criarAlunosLote(validos.map(({ name, email, turma, password }) => ({ name, email, turma, password })));
      setResultado({ itens: validos, resultados: r.resultados });
      if (r.criados > 0) onCriados();
      toast[r.falhas ? 'warning' : 'success'](`${r.criados} aluno(s) criado(s)${r.falhas ? `, ${r.falhas} com erro` : ''}.`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Não foi possível importar.');
    } finally {
      setEnviando(false);
    }
  };

  const credenciaisCriadas = resultado
    ? ['Nome;Email;Turma;Senha', ...resultado.resultados
      .map((r, i) => ({ r, item: resultado.itens[i] }))
      .filter(({ r }) => r.ok)
      .map(({ item }) => `${item.name};${item.email};${item.turma};${item.password}`)].join('\n')
    : '';

  return (
    <Dialog open={aberto} onOpenChange={(o) => { if (!o) fechar(); }}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Importar lista de alunos</DialogTitle>
          <DialogDescription>
            Uma pessoa por linha: <code className="rounded bg-muted px-1">Nome; email; turma; senha</code>. Turma e senha são opcionais
            (usamos a turma padrão e geramos a senha). Também aceita colar colunas de uma planilha.
          </DialogDescription>
        </DialogHeader>

        {resultado ? (
          <div className="space-y-3">
            <ul className="max-h-[45vh] space-y-1 overflow-y-auto rounded-lg border border-[#e7eef9] p-2 text-xs">
              {resultado.resultados.map((r, i) => (
                <li key={r.linha} className="flex items-center gap-2 rounded px-2 py-1 odd:bg-[#f8faff]">
                  {r.ok ? <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" /> : <XCircle className="h-4 w-4 shrink-0 text-red-600" />}
                  <span className="min-w-0 flex-1 truncate">{resultado.itens[i]?.name} · {r.email}</span>
                  <span className={r.ok ? 'text-emerald-700' : 'text-red-700'}>{r.ok ? 'Criado' : r.erro}</span>
                </li>
              ))}
            </ul>
            <p className="text-xs text-[#7185a9]">Copie os acessos criados agora: as senhas não ficam salvas para consulta depois.</p>
            <DialogFooter className="gap-2 sm:gap-0">
              {resultado.resultados.some((r) => r.ok) && <BotaoCopiar texto={credenciaisCriadas} rotulo="Copiar acessos (CSV)" />}
              <Button onClick={fechar} className="bg-[#1655d8] hover:bg-[#1046bc]">Concluir</Button>
            </DialogFooter>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-[1fr_200px]">
              <div className="space-y-1.5">
                <Label htmlFor="lista-alunos">Lista</Label>
                <Textarea
                  id="lista-alunos"
                  value={texto}
                  onChange={(e) => setTexto(e.target.value)}
                  rows={7}
                  spellCheck={false}
                  placeholder={'Ana Souza; ana@escola.com; 1º Ano A\nBruno Lima; bruno@escola.com'}
                  className="font-mono text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="turma-padrao">Turma padrão</Label>
                <Select value={turmaEfetiva} onValueChange={setTurmaPadrao}>
                  <SelectTrigger id="turma-padrao"><SelectValue /></SelectTrigger>
                  <SelectContent>{turmas.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent>
                </Select>
                <p className="text-[11px] text-muted-foreground">Usada nas linhas sem turma.</p>
              </div>
            </div>

            {itens.length > 0 && (
              <div className="rounded-lg border border-[#e7eef9]">
                <p className="border-b border-[#e7eef9] bg-[#f8faff] px-3 py-2 text-xs font-semibold text-[#21355e]">
                  Prévia: {validos.length} pronto(s) para criar{itens.length > validos.length && ` · ${itens.length - validos.length} com problema`}
                </p>
                <ul className="max-h-48 overflow-y-auto p-2 text-xs">
                  {itens.map((i) => (
                    <li key={i.linha} className="flex items-center gap-2 rounded px-2 py-1 odd:bg-[#f8faff]">
                      {i.problema ? <XCircle className="h-3.5 w-3.5 shrink-0 text-red-600" /> : <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />}
                      <span className="min-w-0 flex-1 truncate">{i.name || '—'} · {i.email || '—'} · {i.turma || '—'}</span>
                      {i.problema && <span className="shrink-0 text-red-700">{i.problema}</span>}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <DialogFooter>
              <Button variant="outline" onClick={fechar} disabled={enviando}>Cancelar</Button>
              <Button onClick={() => void enviar()} disabled={enviando || validos.length === 0} className="bg-[#1655d8] hover:bg-[#1046bc]">
                {enviando ? <><LoaderCircle className="mr-2 h-4 w-4 animate-spin" /> Criando…</> : `Criar ${validos.length} aluno(s)`}
              </Button>
            </DialogFooter>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

// ------------------------------------------------------------------

function ExcluirAlunoDialog({ aluno, onFechar, onExcluido }: { aluno: User | null; onFechar: () => void; onExcluido: () => void }) {
  const [confirmacao, setConfirmacao] = useState('');
  const [excluindo, setExcluindo] = useState(false);
  const [alvo, setAlvo] = useState<string | null>(null);
  if (aluno && alvo !== aluno.id) { setAlvo(aluno.id); setConfirmacao(''); }

  const confere = !!aluno && confirmacao.trim().toLowerCase() === aluno.email.toLowerCase();
  const fechar = () => { if (!excluindo) { setAlvo(null); onFechar(); } };

  const excluir = async () => {
    if (!aluno || !confere) return;
    setExcluindo(true);
    try {
      await excluirAluno(aluno.id, confirmacao.trim());
      toast.success(`Conta e dados de ${aluno.name} excluídos.`);
      onExcluido();
      setAlvo(null);
      onFechar();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Não foi possível excluir.');
    } finally {
      setExcluindo(false);
    }
  };

  return (
    <Dialog open={!!aluno} onOpenChange={(o) => { if (!o) fechar(); }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="text-red-700">Excluir conta e dados</DialogTitle>
          <DialogDescription>
            Use para pedidos de exclusão (LGPD). Apaga a conta de {aluno?.name}, as respostas, as notas e os pontos.
            Não dá para desfazer. Para só bloquear o acesso, use "Desativar".
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <p className="rounded-lg bg-amber-50 p-3 text-xs text-amber-800">
            Dica: antes de excluir, use "Exportar dados" se o responsável pediu uma cópia.
          </p>
          <div className="space-y-1.5">
            <Label htmlFor="confirmar-exclusao">Digite o email do aluno para confirmar</Label>
            <Input
              id="confirmar-exclusao"
              value={confirmacao}
              onChange={(e) => setConfirmacao(e.target.value)}
              placeholder={aluno?.email}
              autoComplete="off"
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={fechar} disabled={excluindo}>Cancelar</Button>
          <Button onClick={() => void excluir()} disabled={!confere || excluindo} className="bg-red-600 hover:bg-red-700">
            {excluindo ? <LoaderCircle className="h-4 w-4 animate-spin" /> : 'Excluir definitivamente'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
