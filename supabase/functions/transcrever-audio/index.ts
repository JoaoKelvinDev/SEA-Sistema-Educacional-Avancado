import { createClient } from 'npm:@supabase/supabase-js@2.110.0';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const jsonResponse = (status: number, body: Record<string, unknown>) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
      ...(status === 405 ? { Allow: 'POST, OPTIONS' } : {}),
    },
  });

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: corsHeaders });
  }
  if (req.method !== 'POST') {
    return jsonResponse(405, { error: 'Método não permitido' });
  }

  const token = req.headers.get('Authorization')?.match(/^Bearer\s+(\S+)$/i)?.[1];
  if (!token) {
    return jsonResponse(401, { error: 'Autenticação obrigatória.' });
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!supabaseUrl || !serviceRoleKey) {
    return jsonResponse(500, { error: 'Configuração do servidor indisponível.' });
  }

  try {
    const backend = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });

    // Valida o token no Auth
    const { data: authData, error: authError } = await backend.auth.getUser(token);
    if (authError || !authData.user) {
      return jsonResponse(401, { error: 'Sessão inválida ou expirada.' });
    }

    // Verifica se é professor ativo (apenas professores criam atividades)
    const { data: caller, error: callerError } = await backend
      .from('profiles')
      .select('role, ativo')
      .eq('id', authData.user.id)
      .maybeSingle();
    if (callerError || caller?.role !== 'professor' || caller.ativo !== true) {
      return jsonResponse(403, { error: 'Somente professores ativos podem transcrever áudio.' });
    }

    let body: unknown;
    try {
      const text = await req.text();
      if (new TextEncoder().encode(text).byteLength > 50 * 1024 * 1024) { // 50MB max
        return jsonResponse(413, { error: 'Arquivo de áudio muito grande (máx 50MB).' });
      }
      body = JSON.parse(text);
    } catch {
      return jsonResponse(400, { error: 'Envie um objeto JSON válido.' });
    }
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return jsonResponse(400, { error: 'Envie um objeto JSON válido.' });
    }

    const input = body as Record<string, unknown>;
    const audio = typeof input.audio === 'string' ? input.audio : '';
    const mimeType = typeof input.mimeType === 'string' ? input.mimeType : '';

    if (!audio) {
      return jsonResponse(400, { error: 'Áudio não enviado' });
    }

    const apiKey = Deno.env.get('DEEPGRAM_API_KEY');
    if (!apiKey) {
      return jsonResponse(500, { error: 'DEEPGRAM_API_KEY não configurada no servidor' });
    }

    try {
      const buffer = new TextEncoder().encode(audio); // base64 string -> bytes
      // Decode base64
      const binaryString = atob(audio);
      const bytes = new Uint8Array(binaryString.length);
      for (let i = 0; i < binaryString.length; i++) {
        bytes[i] = binaryString.charCodeAt(i);
      }

      if (bytes.length < 1000) {
        return jsonResponse(400, { error: 'Áudio muito curto ou vazio' });
      }

      const contentType = mimeType || 'audio/webm';

      const params = new URLSearchParams({
        model: 'nova-3',
        language: 'pt-BR',
        smart_format: 'true',
        punctuate: 'true',
      });

      const response = await fetch(`https://api.deepgram.com/v1/listen?${params.toString()}`, {
        method: 'POST',
        headers: {
          Authorization: `Token ${apiKey}`,
          'Content-Type': contentType,
        },
        body: bytes,
      });

      if (!response.ok) {
        const errText = await response.text();
        console.error('Erro Deepgram API:', response.status, errText);
        return jsonResponse(502, { error: 'Erro ao transcrever áudio', detail: errText, status: response.status });
      }

      const data: unknown = await response.json();
      const results = isRecord(data) && isRecord(data.results) ? data.results : {};
      const channels = Array.isArray(results.channels) ? results.channels : [];
      const firstChannel = isRecord(channels[0]) ? channels[0] : {};
      const alternatives = Array.isArray(firstChannel.alternatives) ? firstChannel.alternatives : [];
      const firstAlternative = isRecord(alternatives[0]) ? alternatives[0] : {};
      const text = typeof firstAlternative.transcript === 'string'
        ? firstAlternative.transcript.trim()
        : '';

      if (!text) {
        return jsonResponse(422, { error: 'Não foi possível identificar fala no áudio enviado' });
      }

      return jsonResponse(200, { text });
    } catch (err) {
      console.error('Erro inesperado na transcrição:', err);
      return jsonResponse(500, { error: 'Erro interno ao transcrever áudio' });
    }
  } catch {
    return jsonResponse(500, { error: 'Erro interno do servidor' });
  }
});