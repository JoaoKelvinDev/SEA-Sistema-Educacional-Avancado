// Ambiente dos testes de integração do SEA.
//
// Roda contra um Supabase LOCAL (`supabase start`) ou outro ambiente de teste.
// Variáveis: SEA_TEST_URL, SEA_TEST_ANON_KEY, SEA_TEST_SERVICE_KEY.
// Por segurança, só aceita localhost/127.0.0.1, a menos que
// SEA_TEST_PERMITIR_REMOTO=1 seja definido de propósito. Nunca aponte para produção.

const URL_BASE = process.env.SEA_TEST_URL ?? 'http://127.0.0.1:55321';
const ANON = process.env.SEA_TEST_ANON_KEY;
const SERVICE = process.env.SEA_TEST_SERVICE_KEY;
const REF_PRODUCAO = 'livfgvgyarcfhntauwxi';

if (!ANON || !SERVICE) {
  throw new Error('Defina SEA_TEST_ANON_KEY e SEA_TEST_SERVICE_KEY (veja `supabase status -o env`).');
}
if (URL_BASE.includes(REF_PRODUCAO)) {
  throw new Error('Recusado: SEA_TEST_URL aponta para o projeto de produção.');
}
const host = new URL(URL_BASE).hostname;
if (!['127.0.0.1', 'localhost'].includes(host) && process.env.SEA_TEST_PERMITIR_REMOTO !== '1') {
  throw new Error(`Recusado: ${host} não é local. Use SEA_TEST_PERMITIR_REMOTO=1 só para um projeto de teste.`);
}

export const SENHA = 'Teste2020!';

async function pedir(method, caminho, { token, chave = ANON, corpo, cabecalhos = {} } = {}) {
  const r = await fetch(`${URL_BASE}${caminho}`, {
    method,
    headers: {
      apikey: chave,
      Authorization: `Bearer ${token ?? chave}`,
      'Content-Type': 'application/json',
      ...cabecalhos,
    },
    body: corpo === undefined ? undefined : JSON.stringify(corpo),
  });
  const texto = await r.text();
  let body;
  try { body = texto ? JSON.parse(texto) : null; } catch { body = texto; }
  return { status: r.status, body };
}

export const api = {
  get: (caminho, usuario) => pedir('GET', `/rest/v1/${caminho}`, { token: usuario.token }),
  post: (caminho, usuario, corpo, cabecalhos) => pedir('POST', `/rest/v1/${caminho}`, { token: usuario.token, corpo, cabecalhos }),
  patch: (caminho, usuario, corpo) => pedir('PATCH', `/rest/v1/${caminho}`, { token: usuario.token, corpo, cabecalhos: { Prefer: 'return=representation' } }),
  rpc: (fn, usuario, args = {}) => pedir('POST', `/rest/v1/rpc/${fn}`, { token: usuario.token, corpo: args }),
  funcao: (nome, usuario, corpo) => pedir('POST', `/functions/v1/${nome}`, { token: usuario.token, corpo }),
  servico: (method, caminho, corpo, cabecalhos) => pedir(method, caminho, { chave: SERVICE, corpo, cabecalhos }),
};

export async function login(email, senha = SENHA) {
  const r = await pedir('POST', '/auth/v1/token?grant_type=password', { corpo: { email, password: senha } });
  return { status: r.status, token: r.body?.access_token, id: r.body?.user?.id, body: r.body };
}

async function criarUsuario(email, nome, papel, turma) {
  const r = await api.servico('POST', '/auth/v1/admin/users', {
    email, password: SENHA, email_confirm: true,
    app_metadata: { sea_role: papel },
    user_metadata: { name: nome, ...(turma ? { turma } : {}) },
  });
  if (r.status >= 300) throw new Error(`Falha ao criar ${email}: ${r.status} ${JSON.stringify(r.body)}`);
  return r.body.id;
}

/**
 * Monta um cenário isolado (nomes com uma etiqueta única):
 * 2 turmas, 1 admin, 1 professor vinculado à turma A, alunos nas turmas A e B.
 */
export async function prepararCenario(prefixo) {
  const tag = `${prefixo}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const turmaA = `Teste ${tag} A`;
  const turmaB = `Teste ${tag} B`;
  const t = await api.servico('POST', '/rest/v1/turmas', [{ nome: turmaA }, { nome: turmaB }]);
  if (t.status >= 300) throw new Error(`Falha ao criar turmas: ${t.status} ${JSON.stringify(t.body)}`);

  const email = (papel) => `${papel}.${tag}@teste.sea`;
  const ids = {
    admin: await criarUsuario(email('admin'), 'Admin Teste', 'admin'),
    professor: await criarUsuario(email('prof'), 'Professor Teste', 'professor'),
    aluno: await criarUsuario(email('aluno'), 'Aluno Turma A', 'aluno', turmaA),
    colega: await criarUsuario(email('colega'), 'Colega Turma A', 'aluno', turmaA),
    outro: await criarUsuario(email('outro'), 'Aluno Turma B', 'aluno', turmaB),
  };
  const v = await api.servico('POST', '/rest/v1/professor_turmas', { professor_id: ids.professor, turma: turmaA });
  if (v.status >= 300) throw new Error(`Falha ao vincular professor: ${v.status} ${JSON.stringify(v.body)}`);

  const entrar = async (papel, chave) => ({ ...(await login(email(papel))), id: ids[chave] });
  return {
    tag, turmaA, turmaB, email,
    admin: await entrar('admin', 'admin'),
    professor: await entrar('prof', 'professor'),
    aluno: await entrar('aluno', 'aluno'),
    colega: await entrar('colega', 'colega'),
    outro: await entrar('outro', 'outro'),
  };
}

export const questoesPadrao = () => [
  { id: 'q1', tipo: 'multipla_escolha', enunciado: 'Planeta mais próximo do Sol?', alternativas: ['Vênus', 'Mercúrio', 'Marte', 'Terra'], gabarito: 'Mercúrio', pontos: 10 },
  { id: 'q2', tipo: 'verdadeiro_falso', enunciado: 'A água ferve a 100 °C ao nível do mar.', alternativas: ['Verdadeiro', 'Falso'], gabarito: 'Verdadeiro', pontos: 10 },
  { id: 'q3', tipo: 'dissertativa', enunciado: 'O que é fotossíntese?', gabarito: 'Processo em que plantas usam luz solar para produzir glicose e oxigênio', pontos: 20 },
];

export const respostasPadrao = {
  q1: 'mercurio', q2: 'Verdadeiro', q3: 'É quando as plantas usam a luz solar para produzir glicose',
};

export async function criarAtividade(c, extra = {}) {
  const r = await api.post('atividades?select=id', c.professor, {
    titulo: `Atividade ${c.tag}`, descricao: 'teste', professor_id: c.professor.id, professor_nome: 'Professor Teste',
    materia: 'Ciências', turmas: [c.turmaA], publicada: true, questoes: questoesPadrao(), ...extra,
  }, { Prefer: 'return=representation' });
  return { status: r.status, id: r.body?.[0]?.id, body: r.body };
}
