import { useState } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { CheckCircle2, KeyRound, LoaderCircle } from 'lucide-react';
import { toast } from 'sonner';
import type { User } from '@/types';
import { gerarSenha, redefinirSenha } from '@/lib/adminApi';
import { BotaoCopiar, CampoSenha } from './AdminUi';

interface RedefinirSenhaDialogProps {
  usuario: User | null;
  onClose: () => void;
}

const RedefinirSenhaDialog = ({ usuario, onClose }: RedefinirSenhaDialogProps) => {
  const [senha, setSenha] = useState('');
  const [salvando, setSalvando] = useState(false);
  const [concluida, setConcluida] = useState(false);
  const [alvo, setAlvo] = useState<string | null>(null);

  if (usuario && alvo !== usuario.id) {
    setAlvo(usuario.id);
    setSenha(gerarSenha());
    setConcluida(false);
  }

  const fechar = () => { if (!salvando) { setAlvo(null); onClose(); } };

  const salvar = async () => {
    if (!usuario) return;
    if (senha.length < 6) { toast.error('A senha precisa ter ao menos 6 caracteres.'); return; }
    setSalvando(true);
    try {
      await redefinirSenha(usuario.id, senha);
      setConcluida(true);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Não foi possível redefinir a senha.');
    } finally {
      setSalvando(false);
    }
  };

  const credenciais = usuario ? `Email: ${usuario.email}\nSenha temporária: ${senha}` : '';

  return (
    <Dialog open={!!usuario} onOpenChange={(open) => { if (!open) fechar(); }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><KeyRound className="h-5 w-5 text-[#1655d8]" /> Redefinir senha</DialogTitle>
          <DialogDescription>{usuario?.name} · {usuario?.email}</DialogDescription>
        </DialogHeader>

        {concluida ? (
          <div className="space-y-3">
            <div className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
              Senha alterada. A senha anterior deixou de funcionar. Repasse a nova senha à pessoa por um canal seguro.
            </div>
            <pre className="whitespace-pre-wrap rounded-lg bg-[#f8faff] p-3 font-mono text-xs text-[#21355e]">{credenciais}</pre>
            <DialogFooter className="gap-2 sm:gap-0">
              <BotaoCopiar texto={credenciais} rotulo="Copiar acesso" />
              <Button onClick={fechar} className="bg-[#1655d8] hover:bg-[#1046bc]">Concluir</Button>
            </DialogFooter>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="nova-senha">Nova senha temporária</Label>
              <CampoSenha id="nova-senha" valor={senha} onChange={setSenha} />
              <p className="text-[11px] text-muted-foreground">Geramos uma senha aleatória; você pode trocar por outra.</p>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={fechar} disabled={salvando}>Cancelar</Button>
              <Button onClick={() => void salvar()} disabled={salvando} className="bg-[#1655d8] hover:bg-[#1046bc]">
                {salvando ? <LoaderCircle className="h-4 w-4 animate-spin" /> : 'Redefinir senha'}
              </Button>
            </DialogFooter>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
};

export default RedefinirSenhaDialog;
