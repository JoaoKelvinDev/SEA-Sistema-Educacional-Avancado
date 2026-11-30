export type SituacaoPrazo = 'sem_prazo' | 'no_prazo' | 'proximo' | 'hoje' | 'encerrado';

export interface InfoPrazo {
  situacao: SituacaoPrazo;
  texto: string;
  encerrado: boolean;
}

const DIA_MS = 24 * 60 * 60 * 1000;

const formatarDataCurta = (data: Date) =>
  data.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

export function infoPrazo(prazo?: string | null, agora: Date = new Date()): InfoPrazo {
  if (!prazo) return { situacao: 'sem_prazo', texto: 'Sem prazo', encerrado: false };
  const limite = new Date(prazo);
  if (Number.isNaN(limite.getTime())) return { situacao: 'sem_prazo', texto: 'Sem prazo', encerrado: false };

  const restante = limite.getTime() - agora.getTime();
  if (restante <= 0) {
    return { situacao: 'encerrado', texto: `Prazo encerrado em ${formatarDataCurta(limite)}`, encerrado: true };
  }
  const mesmoDia = limite.toDateString() === agora.toDateString();
  if (mesmoDia) {
    return {
      situacao: 'hoje',
      texto: `Vence hoje às ${limite.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`,
      encerrado: false,
    };
  }
  const dias = Math.ceil(restante / DIA_MS);
  return {
    situacao: dias <= 2 ? 'proximo' : 'no_prazo',
    texto: dias === 1 ? 'Vence amanhã' : `Vence em ${dias} dias`,
    encerrado: false,
  };
}

export const classePrazo: Record<SituacaoPrazo, string> = {
  sem_prazo: 'bg-slate-100 text-slate-600',
  no_prazo: 'bg-emerald-50 text-emerald-700',
  proximo: 'bg-amber-50 text-amber-700',
  hoje: 'bg-orange-100 text-orange-700',
  encerrado: 'bg-red-50 text-red-700',
};

/** Ordena pelo prazo mais próximo; atividades sem prazo ficam por último. */
export function compararPrazo(a?: string | null, b?: string | null): number {
  if (!a && !b) return 0;
  if (!a) return 1;
  if (!b) return -1;
  return new Date(a).getTime() - new Date(b).getTime();
}
