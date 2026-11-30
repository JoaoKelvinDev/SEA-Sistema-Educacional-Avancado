import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { isoParaPrazo } from '@/lib/seaRpc';

interface CampoPrazoProps {
  /** Valor no formato de <input type="datetime-local"> ('' = sem prazo). */
  valor: string;
  onChange: (valor: string) => void;
  id?: string;
}

const emDias = (dias: number) => {
  const d = new Date();
  d.setDate(d.getDate() + dias);
  d.setHours(23, 59, 0, 0);
  return isoParaPrazo(d.toISOString());
};

const atalhos = [
  { rotulo: 'Amanhã', dias: 1 },
  { rotulo: 'Em 7 dias', dias: 7 },
  { rotulo: 'Em 15 dias', dias: 15 },
];

const CampoPrazo = ({ valor, onChange, id = 'prazo-atividade' }: CampoPrazoProps) => (
  <div>
    <Label htmlFor={id}>Prazo de entrega (opcional)</Label>
    <div className="mt-1.5 flex flex-wrap items-center gap-2">
      <Input
        id={id}
        type="datetime-local"
        value={valor}
        min={isoParaPrazo(new Date().toISOString())}
        onChange={(e) => onChange(e.target.value)}
        className="h-9 w-auto"
      />
      {atalhos.map((a) => (
        <button
          key={a.dias}
          type="button"
          onClick={() => onChange(emDias(a.dias))}
          className="h-8 rounded-full border border-[#dce8fb] px-3 text-xs font-medium text-[#61779f] transition-colors hover:border-[#1655d8]/40 hover:text-[#1655d8]"
        >
          {a.rotulo}
        </button>
      ))}
      {valor && (
        <button type="button" onClick={() => onChange('')} className="h-8 px-2 text-xs font-medium text-red-600 hover:underline">
          Sem prazo
        </button>
      )}
    </div>
    <p className="mt-1 text-[11px] text-muted-foreground">
      Depois do prazo o envio fica bloqueado. Atalhos encerram às 23:59.
    </p>
  </div>
);

export default CampoPrazo;
