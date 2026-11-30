import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2.110.0';

// Ações administrativas do SEA. Somente um admin ativo pode chamar.
//   (sem action) | criar_professor : { email, name, password }
//   criar_aluno                    : { email, name, password, turma }
//   criar_alunos_lote              : { alunos: [{ email, name, password, turma }] } (até 100)
//   definir_ativo                  : { userId, ativo }
//   redefinir_senha                : { userId, password }
//   excluir_aluno                  : { userId, confirmarEmail } (LGPD: apaga conta, respostas e pontos)

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const MAX_BODY_BYTES = 65_536;
const MAX_LOTE = 100;
const BAN_DURATION = '876000h'; // ~100 anos: conta desativada não faz login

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

class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Input = Record<string, unknown>;
type NovaConta = { email: string; name: string; password: string; turma?: string };

function lerConta(input: Input, exigeTurma: boolean): NovaConta {
  const email = typeof input.email === 'string' ? input.email.trim().toLowerCase() : '';
  const name = typeof input.name === 'string' ? input.name.trim() : '';
  const password = typeof input.password === 'string' ? input.password : '';
  const turma = typeof input.turma === 'string' ? input.turma.trim() : '';
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new HttpError(400, 'Informe um email valido.');
  }
  if (!name || name.length > 120) {
    throw new HttpError(400, 'Informe um nome com ate 120 caracteres.');
  }
  if (password.length < 6 || password.length > 1_024) {
    throw new HttpError(400, 'Informe uma senha entre 6 e 1024 caracteres.');
  }
  if (exigeTurma && !turma) {
    throw new HttpError(400, 'Informe a turma do aluno.');
  }
  return { email, name, password, ...(exigeTurma ? { turma } : {}) };
}

async function criarConta(
  backend: SupabaseClient,
  conta: NovaConta,
  role: 'professor' | 'aluno',
): Promise<string> {
  const { data: created, error: createError } = await backend.auth.admin.createUser({
    email: conta.email,
    password: conta.password,
    email_confirm: true,
    app_metadata: { sea_role: role },
    user_metadata: { name: conta.name, role, ...(conta.turma ? { turma: conta.turma } : {}) },
  });
  if (createError || !created.user) {
    if (createError?.code === 'email_exists' || createError?.code === 'user_already_exists') {
      throw new HttpError(409, 'Ja existe uma conta com este email.');
    }
    const status = createError?.status === 400 || createError?.status === 422 ? 400 : 500;
    throw new HttpError(status, 'Nao foi possivel criar a conta. Verifique o email e os requisitos da senha.');
  }

  const { data: profile, error: profileError } = await backend
    .from('profiles')
    .select('role, ativo, turma')
    .eq('id', created.user.id)
    .maybeSingle();
  if (
    profileError || profile?.role !== role || profile.ativo !== true ||
    (role === 'aluno' && profile.turma !== conta.turma)
  ) {
    throw new HttpError(500, 'A conta foi criada, mas o perfil precisa ser verificado pela administracao. Nao repita o cadastro.');
  }
  return created.user.id;
}

async function turmasExistentes(backend: SupabaseClient, nomes: string[]): Promise<Set<string>> {
  if (nomes.length === 0) return new Set();
  const { data, error } = await backend.from('turmas').select('nome').in('nome', [...new Set(nomes)]);
  if (error) throw new HttpError(503, 'Nao foi possivel verificar as turmas.');
  return new Set((data ?? []).map((t) => t.nome as string));
}

async function alvoGerenciavel(backend: SupabaseClient, input: Input, callerId: string) {
  const userId = typeof input.userId === 'string' ? input.userId : '';
  if (!UUID_RE.test(userId)) throw new HttpError(400, 'Informe o usuario.');
  if (userId === callerId) throw new HttpError(400, 'Voce nao pode alterar a propria conta por aqui.');
  const { data: alvo, error } = await backend
    .from('profiles').select('id, role, ativo').eq('id', userId).maybeSingle();
  if (error) throw new HttpError(503, 'Nao foi possivel verificar o usuario.');
  if (!alvo) throw new HttpError(404, 'Usuario nao encontrado.');
  if (alvo.role !== 'aluno' && alvo.role !== 'professor') {
    throw new HttpError(403, 'Somente contas de alunos e professores podem ser alteradas.');
  }
  return alvo;
}

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: corsHeaders });
  }
  if (req.method !== 'POST') {
    return jsonResponse(405, { error: 'Metodo nao permitido.' });
  }

  const token = req.headers.get('Authorization')?.match(/^Bearer\s+(\S+)$/i)?.[1];
  if (!token) {
    return jsonResponse(401, { error: 'Autenticacao obrigatoria.' });
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!supabaseUrl || !serviceRoleKey) {
    return jsonResponse(500, { error: 'Configuracao do servidor indisponivel.' });
  }

  try {
    const backend = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });

    // Valida o token no Auth; nunca confia em um JWT apenas decodificado.
    const { data: authData, error: authError } = await backend.auth.getUser(token);
    if (authError || !authData.user) {
      return jsonResponse(401, { error: 'Sessao invalida ou expirada.' });
    }

    // A autorizacao vem do perfil atual no banco, nao dos metadados do usuario.
    const { data: caller, error: callerError } = await backend
      .from('profiles').select('role, ativo').eq('id', authData.user.id).maybeSingle();
    if (callerError) {
      return jsonResponse(503, { error: 'Nao foi possivel verificar a permissao.' });
    }
    if (caller?.role !== 'admin' || caller.ativo !== true) {
      return jsonResponse(403, { error: 'Somente um administrador ativo pode executar esta acao.' });
    }

    let input: Input;
    try {
      const text = await req.text();
      if (new TextEncoder().encode(text).byteLength > MAX_BODY_BYTES) {
        return jsonResponse(413, { error: 'Requisicao muito grande.' });
      }
      const parsed = JSON.parse(text);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error();
      input = parsed as Input;
    } catch {
      return jsonResponse(400, { error: 'Envie um objeto JSON valido.' });
    }

    const action = typeof input.action === 'string' ? input.action : 'criar_professor';

    switch (action) {
      case 'criar_professor': {
        const id = await criarConta(backend, lerConta(input, false), 'professor');
        // Retorna apenas o identificador necessario; nunca o objeto completo do Auth.
        return jsonResponse(200, { success: true, user: { id } });
      }

      case 'criar_aluno': {
        const conta = lerConta(input, true);
        const existentes = await turmasExistentes(backend, [conta.turma!]);
        if (!existentes.has(conta.turma!)) throw new HttpError(400, 'Turma nao encontrada.');
        const id = await criarConta(backend, conta, 'aluno');
        return jsonResponse(200, { success: true, user: { id } });
      }

      case 'criar_alunos_lote': {
        const lista = Array.isArray(input.alunos) ? input.alunos : null;
        if (!lista || lista.length === 0 || lista.length > MAX_LOTE) {
          throw new HttpError(400, `Envie de 1 a ${MAX_LOTE} alunos.`);
        }
        const existentes = await turmasExistentes(
          backend,
          lista.map((a) => (a && typeof a === 'object' && typeof (a as Input).turma === 'string'
            ? ((a as Input).turma as string).trim() : '')).filter(Boolean),
        );
        const vistos = new Set<string>();
        const resultados: Array<{ linha: number; email: string; ok: boolean; erro?: string; id?: string }> = [];
        for (const [i, item] of lista.entries()) {
          const email = item && typeof item === 'object' && typeof (item as Input).email === 'string'
            ? ((item as Input).email as string).trim().toLowerCase() : '';
          try {
            if (!item || typeof item !== 'object' || Array.isArray(item)) throw new HttpError(400, 'Linha invalida.');
            const conta = lerConta(item as Input, true);
            if (vistos.has(conta.email)) throw new HttpError(409, 'Email repetido na lista.');
            vistos.add(conta.email);
            if (!existentes.has(conta.turma!)) throw new HttpError(400, 'Turma nao encontrada.');
            const id = await criarConta(backend, conta, 'aluno');
            resultados.push({ linha: i + 1, email, ok: true, id });
          } catch (e) {
            resultados.push({
              linha: i + 1, email, ok: false,
              erro: e instanceof HttpError ? e.message : 'Falha inesperada nesta linha.',
            });
          }
        }
        const criados = resultados.filter((r) => r.ok).length;
        return jsonResponse(200, { success: criados > 0, criados, falhas: resultados.length - criados, resultados });
      }

      case 'definir_ativo': {
        if (typeof input.ativo !== 'boolean') throw new HttpError(400, 'Informe se a conta fica ativa.');
        const alvo = await alvoGerenciavel(backend, input, authData.user.id);
        const { error: banError } = await backend.auth.admin.updateUserById(alvo.id, {
          ban_duration: input.ativo ? 'none' : BAN_DURATION,
        });
        if (banError) throw new HttpError(500, 'Nao foi possivel alterar o acesso da conta.');
        const { error: updError } = await backend
          .from('profiles').update({ ativo: input.ativo, updated_at: new Date().toISOString() }).eq('id', alvo.id);
        if (updError) {
          // Desfaz o bloqueio no Auth para não deixar os dois lados divergentes.
          await backend.auth.admin.updateUserById(alvo.id, { ban_duration: alvo.ativo ? 'none' : BAN_DURATION });
          throw new HttpError(500, 'Nao foi possivel alterar a situacao da conta.');
        }
        return jsonResponse(200, { success: true, user: { id: alvo.id, ativo: input.ativo } });
      }

      case 'redefinir_senha': {
        const password = typeof input.password === 'string' ? input.password : '';
        if (password.length < 6 || password.length > 1_024) {
          throw new HttpError(400, 'Informe uma senha entre 6 e 1024 caracteres.');
        }
        const alvo = await alvoGerenciavel(backend, input, authData.user.id);
        const { error } = await backend.auth.admin.updateUserById(alvo.id, { password });
        if (error) throw new HttpError(400, 'Nao foi possivel redefinir a senha. Verifique os requisitos.');
        return jsonResponse(200, { success: true, user: { id: alvo.id } });
      }

      case 'excluir_aluno': {
        const alvo = await alvoGerenciavel(backend, input, authData.user.id);
        if (alvo.role !== 'aluno') throw new HttpError(403, 'Somente contas de alunos podem ser excluidas por aqui.');
        const { data: perfil, error: perfilError } = await backend
          .from('profiles').select('email').eq('id', alvo.id).maybeSingle();
        if (perfilError || !perfil) throw new HttpError(503, 'Nao foi possivel verificar o aluno.');
        const confirmar = typeof input.confirmarEmail === 'string' ? input.confirmarEmail.trim().toLowerCase() : '';
        if (confirmar !== String(perfil.email).toLowerCase()) {
          throw new HttpError(400, 'Digite o email do aluno para confirmar a exclusao.');
        }
        // Respostas primeiro (FK restrict); o perfil sai junto com o usuario do Auth (cascade).
        const { error: respError } = await backend.from('respostas').delete().eq('aluno_id', alvo.id);
        if (respError) throw new HttpError(500, 'Nao foi possivel apagar as respostas do aluno.');
        const { error: delError } = await backend.auth.admin.deleteUser(alvo.id);
        if (delError) throw new HttpError(500, 'As respostas foram apagadas, mas a conta nao. Tente de novo.');
        return jsonResponse(200, { success: true, user: { id: alvo.id } });
      }

      default:
        return jsonResponse(400, { error: 'Acao desconhecida.' });
    }
  } catch (e) {
    if (e instanceof HttpError) return jsonResponse(e.status, { error: e.message });
    return jsonResponse(500, { error: 'Nao foi possivel concluir a acao.' });
  }
});
