// ============================================================================
// SEA - Cliente para Edge Functions do Supabase
// ============================================================================

const SUPABASE_FUNCTIONS_URL = import.meta.env.VITE_SUPABASE_FUNCTIONS_URL ||
  `https://${import.meta.env.VITE_SUPABASE_URL?.replace('https://', '').replace('.supabase.co', '')}.supabase.co/functions/v1`;

interface FunctionOptions {
  method?: 'POST' | 'GET';
  body?: unknown;
  headers?: Record<string, string>;
}

async function invokeFunction<T>(
  functionName: string,
  options: FunctionOptions = {},
  accessToken?: string
): Promise<T> {
  const url = `${SUPABASE_FUNCTIONS_URL}/${functionName}`;

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...options.headers,
  };

  if (accessToken) {
    headers['Authorization'] = `Bearer ${accessToken}`;
  }

  const response = await fetch(url, {
    method: options.method || 'POST',
    headers,
    body: options.body ? JSON.stringify(options.body) : undefined,
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({})) as Record<string, unknown>;
    const message = typeof errorData.error === 'string' ? errorData.error : 'Erro na função';
    const detail = typeof errorData.detail === 'string' ? errorData.detail : undefined;
    throw new Error(detail ? `${message}: ${detail}` : message);
  }

  return response.json() as Promise<T>;
}

// Tipos de resposta
export interface TranscreverAudioResponse {
  text: string;
}

export interface GerarAtividadeResponse {
  titulo: string;
  descricao: string;
  materia: string;
  questoes: Array<{
    enunciado: string;
    tipo: 'multipla_escolha' | 'dissertativa' | 'verdadeiro_falso';
    alternativas?: string[];
    gabarito: string;
    pontos: number;
  }>;
}

// Funções de conveniência
export async function transcreverAudio(
  audioBase64: string,
  mimeType: string,
  accessToken: string
): Promise<TranscreverAudioResponse> {
  return invokeFunction<TranscreverAudioResponse>('transcrever-audio', {
    body: { audio: audioBase64, mimeType },
  }, accessToken);
}

export async function gerarAtividade(
  transcricao: string,
  accessToken: string
): Promise<GerarAtividadeResponse> {
  return invokeFunction<GerarAtividadeResponse>('gerar-atividade', {
    body: { transcricao },
  }, accessToken);
}

export async function criarProfessor(
  email: string,
  name: string,
  password: string,
  accessToken: string
): Promise<{ success: boolean; user: { id: string } }> {
  return invokeFunction<{ success: boolean; user: { id: string } }>('smart-action', {
    body: { email, name, password },
  }, accessToken);
}