import assert from 'node:assert/strict';
import { before, describe, test } from 'node:test';
import { api, login, prepararCenario, SENHA } from './_ambiente.mjs';

let c;
before(async () => { c = await prepararCenario('sa'); });

const sa = (u, corpo) => api.funcao('smart-action', u, corpo);
const novoEmail = (nome) => `${nome}.${c.tag}@teste.sea`;

describe('smart-action: criação de contas', () => {
  test('sem action cria professor (compatível com versões antigas do site)', async () => {
    const r = await sa(c.admin, { email: novoEmail('prof2'), name: 'Prof Dois', password: SENHA });
    assert.equal(r.status, 200);
    const u = await login(novoEmail('prof2'));
    const p = await api.get(`profiles?id=eq.${u.id}&select=role`, u);
    assert.equal(p.body[0].role, 'professor');
  });

  test('cria aluno já na turma certa; recusa turma inexistente ou ausente', async () => {
    const r = await sa(c.admin, { action: 'criar_aluno', email: novoEmail('novo'), name: 'Aluno Novo', password: SENHA, turma: c.turmaA });
    assert.equal(r.status, 200);
    const u = await login(novoEmail('novo'));
    const p = await api.get(`profiles?id=eq.${u.id}&select=role,turma,name`, u);
    assert.deepEqual(p.body[0], { role: 'aluno', turma: c.turmaA, name: 'Aluno Novo' });
    assert.equal((await sa(c.admin, { action: 'criar_aluno', email: novoEmail('x'), name: 'X', password: SENHA, turma: 'Fantasma' })).status, 400);
    assert.equal((await sa(c.admin, { action: 'criar_aluno', email: novoEmail('x'), name: 'X', password: SENHA })).status, 400);
  });

  test('e-mail repetido é recusado', async () => {
    assert.equal((await sa(c.admin, { action: 'criar_aluno', email: c.email('aluno'), name: 'Dup', password: SENHA, turma: c.turmaA })).status, 409);
  });

  test('lote: cria os válidos e explica cada linha recusada', async () => {
    const r = await sa(c.admin, { action: 'criar_alunos_lote', alunos: [
      { email: novoEmail('l1'), name: 'Lote Um', password: SENHA, turma: c.turmaA },
      { email: novoEmail('l2'), name: 'Lote Dois', password: SENHA, turma: c.turmaB },
      { email: novoEmail('l1'), name: 'Repetido', password: SENHA, turma: c.turmaA },
      { email: 'invalido', name: 'Ruim', password: SENHA, turma: c.turmaA },
      { email: novoEmail('l3'), name: 'Turma ruim', password: SENHA, turma: 'Nao Existe' },
      { email: novoEmail('l4'), name: 'Senha curta', password: '123', turma: c.turmaA },
    ] });
    assert.equal(r.status, 200);
    assert.equal(r.body.criados, 2);
    assert.equal(r.body.falhas, 4);
    assert.ok(r.body.resultados.filter((x) => !x.ok).every((x) => x.erro));
    assert.equal((await sa(c.admin, { action: 'criar_alunos_lote', alunos: [] })).status, 400);
  });
});

describe('smart-action: acesso das contas', () => {
  test('desativar bloqueia o login e a sessão aberta; reativar devolve o acesso', async () => {
    const sessao = await login(c.email('colega'));
    assert.equal((await sa(c.admin, { action: 'definir_ativo', userId: c.colega.id, ativo: false })).status, 200);
    assert.equal((await login(c.email('colega'))).status, 400);
    assert.equal((await api.rpc('listar_atividades', sessao)).status, 403);
    assert.equal((await sa(c.admin, { action: 'definir_ativo', userId: c.colega.id, ativo: true })).status, 200);
    assert.equal((await login(c.email('colega'))).status, 200);
  });

  test('redefinir senha troca a senha e invalida a antiga', async () => {
    assert.equal((await sa(c.admin, { action: 'redefinir_senha', userId: c.outro.id, password: 'NovaSenha1' })).status, 200);
    assert.equal((await login(c.email('outro'), 'NovaSenha1')).status, 200);
    assert.equal((await login(c.email('outro'))).status, 400);
    assert.equal((await sa(c.admin, { action: 'redefinir_senha', userId: c.outro.id, password: '12' })).status, 400);
  });

  test('proteções: só admin, nunca a própria conta', async () => {
    assert.equal((await sa(c.professor, { action: 'criar_aluno', email: novoEmail('y'), name: 'Y', password: SENHA, turma: c.turmaA })).status, 403);
    assert.equal((await sa(c.professor, { action: 'definir_ativo', userId: c.aluno.id, ativo: false })).status, 403);
    assert.equal((await sa(c.aluno, { action: 'redefinir_senha', userId: c.aluno.id, password: 'abcdef' })).status, 403);
    assert.equal((await sa(c.admin, { action: 'definir_ativo', userId: c.admin.id, ativo: false })).status, 400);
    assert.equal((await sa(c.admin, { action: 'definir_ativo', userId: 'abc', ativo: false })).status, 400);
    assert.equal((await sa(c.admin, { action: 'xyz' })).status, 400);
  });
});

describe('smart-action: exclusão de aluno (LGPD)', () => {
  test('exige o e-mail, só vale para aluno e apaga conta, perfil e respostas', async () => {
    const email = novoEmail('lgpd');
    const criado = await sa(c.admin, { action: 'criar_aluno', email, name: 'Aluno LGPD', password: SENHA, turma: c.turmaA });
    const id = criado.body.user.id;
    const u = await login(email);
    const atividade = await api.post('atividades?select=id', c.professor, {
      titulo: `LGPD ${c.tag}`, descricao: 'x', professor_id: c.professor.id, professor_nome: 'Prof', materia: 'Ciências',
      turmas: [c.turmaA], publicada: true,
      questoes: [{ id: 'q1', tipo: 'verdadeiro_falso', enunciado: 'Teste', alternativas: ['Verdadeiro', 'Falso'], gabarito: 'Verdadeiro', pontos: 10 }],
    }, { Prefer: 'return=representation' });
    assert.equal((await api.rpc('enviar_resposta', u, { p_atividade_id: atividade.body[0].id, p_respostas: { q1: 'Verdadeiro' } })).status, 200);

    assert.equal((await sa(c.admin, { action: 'excluir_aluno', userId: id, confirmarEmail: 'errado@x.com' })).status, 400);
    assert.equal((await sa(c.professor, { action: 'excluir_aluno', userId: id, confirmarEmail: email })).status, 403);
    assert.equal((await sa(c.admin, { action: 'excluir_aluno', userId: c.professor.id, confirmarEmail: c.email('prof') })).status, 403);

    assert.equal((await sa(c.admin, { action: 'excluir_aluno', userId: id, confirmarEmail: email.toUpperCase() })).status, 200);
    assert.equal((await login(email)).status, 400);
    assert.deepEqual((await api.get(`profiles?id=eq.${id}&select=id`, c.admin)).body, []);
    assert.deepEqual((await api.get(`respostas?aluno_id=eq.${id}&select=id`, c.admin)).body, []);
  });
});
