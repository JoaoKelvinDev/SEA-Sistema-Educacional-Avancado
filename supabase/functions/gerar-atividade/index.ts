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

const SYSTEM_PROMPT = `Você é um assistente pedagógico especializado em criar atividades escolares para o Ensino Médio brasileiro, alinhadas à BNCC e ao estilo de questões do ENEM.

A partir da transcrição de um professor descrevendo o que ele quer (matéria, turma, tema, tipos de questão), gere uma atividade completa.

Responda APENAS com um JSON válido, sem texto adicional, sem markdown, no formato exato:

{
  "titulo": "string - título curto da atividade",
  "descricao": "string - descrição/objetivo da atividade",
  "materia": "string - uma das opções: Matemática, Português, Física, Química, Biologia, Geografia, História, Sociologia, Filosofia, Inglês, Arte, Educação Física",
  "questoes": [
    {
      "enunciado": "string",
      "tipo": "multipla_escolha" | "dissertativa" | "verdadeiro_falso",
      "alternativas": ["string", "string", "string", "string"] (apenas para multipla_escolha, omitir para os demais tipos, para verdadeiro_falso usar ["Verdadeiro", "Falso"]),
      "gabarito": "string - deve ser exatamente igual a uma das alternativas para multipla_escolha/verdadeiro_falso, ou a resposta esperada para dissertativa",
      "pontos": number
    }
  ]
}

Regras:
- Se o professor não especificar a quantidade de questões, gere 3.
- Se não especificar os tipos, varie entre múltipla escolha e dissertativa.
- Sempre gere questões com conteúdo correto e gabaritos coerentes.
- Adapte a linguagem e os exemplos à realidade escolar brasileira.`;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isGeneratedActivity = (value: unknown): boolean => {
  if (
    !isRecord(value) ||
    typeof value.titulo !== 'string' ||
    !value.titulo.trim() ||
    typeof value.descricao !== 'string' ||
    typeof value.materia !== 'string' ||
    !value.materia.trim() ||
    !Array.isArray(value.questoes) ||
    value.questoes.length === 0
  ) {
    return false;
  }

  return value.questoes.every((questao) => {
    if (
      !isRecord(questao) ||
      typeof questao.enunciado !== 'string' ||
      !questao.enunciado.trim() ||
      typeof questao.gabarito !== 'string' ||
      !questao.gabarito.trim() ||
      typeof questao.pontos !== 'number' ||
      !Number.isFinite(questao.pontos) ||
      questao.pontos <= 0
    ) {
      return false;
    }

    if (questao.tipo === 'multipla_escolha') {
      return Array.isArray(questao.alternativas) &&
        questao.alternativas.length >= 2 &&
        questao.alternativas.every((alternativa) => typeof alternativa === 'string' && alternativa.trim()) &&
        questao.alternativas.includes(questao.gabarito);
    }

    if (questao.tipo === 'verdadeiro_falso') {
      return Array.isArray(questao.alternativas) &&
        questao.alternativas.includes('Verdadeiro') &&
        questao.alternativas.includes('Falso') &&
        ['Verdadeiro', 'Falso'].includes(questao.gabarito);
    }

    return questao.tipo === 'dissertativa';
  });
};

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

    // Verifica se é professor ativo
    const { data: caller, error: callerError } = await backend
      .from('profiles')
      .select('role, ativo')
      .eq('id', authData.user.id)
      .maybeSingle();
    if (callerError || caller?.role !== 'professor' || caller.ativo !== true) {
      return jsonResponse(403, { error: 'Somente professores ativos podem gerar atividades.' });
    }

    let body: unknown;
    try {
      const text = await req.text();
      if (new TextEncoder().encode(text).byteLength > 16_384) {
        return jsonResponse(413, { error: 'Requisição muito grande.' });
      }
      body = JSON.parse(text);
    } catch {
      return jsonResponse(400, { error: 'Envie um objeto JSON válido.' });
    }
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return jsonResponse(400, { error: 'Envie um objeto JSON válido.' });
    }

    const input = body as Record<string, unknown>;
    const transcricao = typeof input.transcricao === 'string' ? input.transcricao.trim() : '';

    if (transcricao.length < 5) {
      return jsonResponse(400, { error: 'Transcrição vazia ou muito curta' });
    }

    const apiKey = Deno.env.get('GEMINI_API_KEY');
    if (!apiKey) {
      return jsonResponse(500, { error: 'GEMINI_API_KEY não configurada no servidor' });
    }

    // gemini-2.5-flash não está mais disponível para contas novas.
    const model = Deno.env.get('GEMINI_MODEL')?.trim() || 'gemini-3.8-flash';

    try {
      const callGemini = () => fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': apiKey,
          },
          body: JSON.stringify({
            systemInstruction: {
              parts: [{ text: SYSTEM_PROMPT }],
            },
            contents: [
              {
                role: 'user',
                parts: [{ text: `Transcrição do professor:\n\n"${transcricao}"` }],
              },
            ],
            generationConfig: {
              responseMimeType: 'application/json',
              temperature: 0.7,
            },
          }),
        }
      );

      let response = await callGemini();
      // Sobrecarga momentânea do Google (503/429): tenta mais uma vez.
      if (response.status === 503 || response.status === 429) {
        await response.body?.cancel();
        await new Promise((resolve) => setTimeout(resolve, 1500));
        response = await callGemini();
      }

      if (!response.ok) {
        const errText = await response.text();
        console.error('Erro Gemini API:', response.status, errText);
        return jsonResponse(502, { error: 'Erro ao chamar a IA', detail: errText, status: response.status });
      }

      const data: unknown = await response.json();
      const candidates = isRecord(data) && Array.isArray(data.candidates) ? data.candidates : [];
      const candidate = isRecord(candidates[0]) ? candidates[0] : {};
      const content = isRecord(candidate.content) ? candidate.content : {};
      const parts = Array.isArray(content.parts) ? content.parts : [];
      const firstPart = isRecord(parts[0]) ? parts[0] : {};
      const rawText = typeof firstPart.text === 'string' ? firstPart.text : '';

      const cleaned = rawText.replace(/```json\s*|\s*```/g, '').trim();

      let atividadeGerada: unknown;
      try {
        atividadeGerada = JSON.parse(cleaned);
      } catch (e) {
        console.error('Falha ao parsear JSON da IA:', rawText);
        return jsonResponse(502, { error: 'A IA retornou um formato inválido' });
      }

      if (!isGeneratedActivity(atividadeGerada)) {
        console.error('A IA retornou uma atividade com campos inválidos.');
        return jsonResponse(502, { error: 'A IA retornou uma atividade incompleta ou inválida' });
      }

      return jsonResponse(200, atividadeGerada);
    } catch (err) {
      console.error('Erro inesperado:', err);
      return jsonResponse(500, { error: 'Erro interno ao gerar atividade' });
    }
  } catch {
    return jsonResponse(500, { error: 'Erro interno do servidor' });
  }
});