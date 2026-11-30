import { useState, type ReactNode } from 'react';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Check, Copy, LoaderCircle, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { gerarSenha } from '@/lib/adminApi';

interface ConfirmarAcaoProps {
  aberto: boolean;
  titulo: string;
  descricao: ReactNode;
  confirmar: string;
  perigo?: boolean;
  onConfirmar: () => Promise<void>;
  onFechar: () => void;
}

/** Diálogo de confirmação que fica aberto enquanto a ação executa. */
export const ConfirmarAcao = ({ aberto, titulo, descricao, confirmar, perigo, onConfirmar, onFechar }: ConfirmarAcaoProps) => {
  const [executando, setExecutando] = useState(false);
  const executar = async () => {
    setExecutando(true);
    try {
      await onConfirmar();
      onFechar();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Não foi possível concluir a ação.');
    } finally {
      setExecutando(false);
    }
  };
  return (
    <AlertDialog open={aberto} onOpenChange={(open) => { if (!open && !executando) onFechar(); }}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{titulo}</AlertDialogTitle>
          <AlertDialogDescription asChild><div className="text-sm text-muted-foreground">{descricao}</div></AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={executando}>Cancelar</AlertDialogCancel>
          <AlertDialogAction
            onClick={(e) => { e.preventDefault(); void executar(); }}
            disabled={executando}
            className={perigo ? 'bg-red-600 hover:bg-red-700' : 'bg-[#1655d8] hover:bg-[#1046bc]'}
          >
            {executando ? <LoaderCircle className="h-4 w-4 animate-spin" /> : confirmar}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
};

async function copiarTexto(texto: string, aviso = 'Copiado!') {
  try {
    await navigator.clipboard.writeText(texto);
    toast.success(aviso);
  } catch {
    toast.error('Não foi possível copiar. Selecione e copie manualmente.');
  }
}

export const BotaoCopiar = ({ texto, rotulo = 'Copiar' }: { texto: string; rotulo?: string }) => {
  const [copiado, setCopiado] = useState(false);
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      onClick={() => { void copiarTexto(texto); setCopiado(true); setTimeout(() => setCopiado(false), 1500); }}
      className="h-9 shrink-0"
    >
      {copiado ? <Check className="mr-1.5 h-3.5 w-3.5 text-emerald-600" /> : <Copy className="mr-1.5 h-3.5 w-3.5" />}
      {rotulo}
    </Button>
  );
};

/** Campo de senha com gerador e botão de copiar (a senha fica visível para ser repassada). */
export const CampoSenha = ({ id, valor, onChange }: { id: string; valor: string; onChange: (v: string) => void }) => (
  <div className="flex gap-2">
    <Input
      id={id}
      type="text"
      autoComplete="new-password"
      spellCheck={false}
      value={valor}
      onChange={(e) => onChange(e.target.value)}
      placeholder="Mínimo de 6 caracteres"
      className="font-mono"
    />
    <Button type="button" variant="outline" size="sm" onClick={() => onChange(gerarSenha())} className="h-9 shrink-0" title="Gerar senha">
      <RefreshCw className="mr-1.5 h-3.5 w-3.5" /> Gerar
    </Button>
    {valor && <BotaoCopiar texto={valor} />}
  </div>
);

export const SeloStatus = ({ ativo }: { ativo: boolean }) => (
  <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${ativo ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'}`}>
    <span className={`h-1.5 w-1.5 rounded-full ${ativo ? 'bg-emerald-500' : 'bg-red-500'}`} />
    {ativo ? 'Ativo' : 'Inativo'}
  </span>
);
