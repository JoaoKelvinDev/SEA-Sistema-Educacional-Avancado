import assert from 'node:assert/strict';
import { before, describe, test } from 'node:test';
import { api, criarAtividade, prepararCenario, respostasPadrao } from './_ambiente.mjs';

let c;
before(async () => { c = await prepararCenario('perm'); });

const pontosDe = async (usuario) => (await api.get(`profiles?id=eq.${usuario.id}&select=pontos`, usuario)).body?.[0]?.pontos;

describe('papéis e perfis', () => {
  test('usuários nascem com o papel do app_metadata', async () => {
    for (const [u, papel] of [[c.admin, 'admin'], [c.professor, 'professor'], [c.aluno, 'aluno']]) {
      const r = await api.get(`profiles?id=eq.${u.id}&select=role`, u);
      assert.equal(r.body?.[0]?.role, papel);
    }
  });

  test('aluno vê só o próprio perfil', async () => {
    const r = await api.get('profiles?select=id', c.aluno);
    assert.deepEqual(r.body.map((p) => p.id), [c.aluno.id]);
  });

  test('professor vê os alunos da própria turma, não os de outra', async () => {
    const r = await api.get('profiles?select=id&role=eq.aluno', c.professor);
    const ids = r.body.map((p) => p.id);
    assert.ok(ids.includes(c.aluno.id) && ids.includes(c.colega.id));
    assert.ok(!ids.includes(c.outro.id));
  });

  test('ninguém troca o próprio papel nem os próprios pontos', async () => {
    assert.equal((await api.patch(`profiles?id=eq.${c.aluno.id}`, c.aluno, { role: 'admin' })).status, 403);
    assert.equal((await api.patch(`profiles?id=eq.${c.aluno.id}`, c.aluno, { pontos: 999 })).status, 403);
  });
});

describe('turmas', () => {
  test('admin cria, renomeia e exclui turma vazia', async () => {
    const nome = `Extra ${c.tag}`;
    assert.equal((await api.rpc('criar_turma', c.admin, { p_nome: nome })).status, 200);
    assert.equal((await api.rpc('criar_turma', c.admin, { p_nome: nome })).status, 409);
    const r = await api.rpc('renomear_turma', c.admin, { p_nome_atual: nome, p_nome_novo: `${nome} 2` });
    assert.equal(r.body, `${nome} 2`);
    assert.ok([200, 204].includes((await api.rpc('excluir_turma', c.admin, { p_nome: `${nome} 2` })).status));
  });

  test('não exclui turma em uso e professor não gerencia turmas', async () => {
    assert.equal((await api.rpc('excluir_turma', c.admin, { p_nome: c.turmaA })).status, 409);
    assert.equal((await api.rpc('criar_turma', c.professor, { p_nome: 'X' })).status, 403);
    assert.ok((await api.post('turmas', c.admin, { nome: 'Direto' })).status >= 401);
  });
});

describe('atividades e respostas', () => {
  test('atividade não pode citar turma inexistente nem de outro professor', async () => {
    assert.ok((await criarAtividade(c, { turmas: ['Turma Fantasma'] })).status >= 400);
    assert.ok((await criarAtividade(c, { turmas: [c.turmaB] })).status >= 400);
  });

  test('aluno lista sem gabarito; aluno de outra turma não vê', async () => {
    const { id } = await criarAtividade(c);
    const lista = await api.rpc('listar_atividades', c.aluno);
    const vista = lista.body.find((a) => a.id === id);
    assert.ok(vista, 'aluno da turma deveria ver');
    assert.ok(!JSON.stringify(vista.questoes).includes('gabarito'));
    assert.equal((await api.get(`atividades?id=eq.${id}&select=questoes`, c.aluno)).status, 403);
    const outra = await api.rpc('listar_atividades', c.outro);
    assert.ok(!outra.body.some((a) => a.id === id));
  });

  test('correção no servidor, pontos creditados e sem reenvio nem fraude', async () => {
    const { id } = await criarAtividade(c);
    const antes = await pontosDe(c.colega);
    const r = await api.rpc('enviar_resposta', c.colega, { p_atividade_id: id, p_respostas: respostasPadrao });
    assert.equal(r.status, 200);
    assert.equal(r.body.pontuacao, 35);
    assert.equal(await pontosDe(c.colega), antes + 35);
    assert.equal((await api.rpc('enviar_resposta', c.colega, { p_atividade_id: id, p_respostas: respostasPadrao })).status, 409);
    const fraude = await api.post('respostas', c.colega, { atividade_id: id, aluno_id: c.colega.id, respostas: {}, pontuacao: 999 });
    assert.equal(fraude.status, 403);
    assert.equal((await api.rpc('enviar_resposta', c.outro, { p_atividade_id: id, p_respostas: respostasPadrao })).status, 403);
  });

  test('envio depois do prazo é recusado', async () => {
    const { id } = await criarAtividade(c, { prazo: new Date(Date.now() - 86_400_000).toISOString() });
    const r = await api.rpc('enviar_resposta', c.aluno, { p_atividade_id: id, p_respostas: respostasPadrao });
    assert.equal(r.status, 403);
    assert.match(r.body.message, /prazo/i);
  });
});

describe('revisão, ajuste de nota, ranking e indicadores', () => {
  let atividadeId; let respostaId;
  before(async () => {
    atividadeId = (await criarAtividade(c)).id;
    const r = await api.rpc('enviar_resposta', c.aluno, { p_atividade_id: atividadeId, p_respostas: respostasPadrao });
    respostaId = r.body.id;
  });

  test('revisão só depois de enviar, com gabarito e pontos por questão', async () => {
    const outra = (await criarAtividade(c)).id;
    assert.equal((await api.rpc('revisar_resposta', c.aluno, { p_atividade_id: outra })).status, 404);
    const r = await api.rpc('revisar_resposta', c.aluno, { p_atividade_id: atividadeId });
    assert.equal(r.status, 200);
    assert.equal(r.body.pontosMaximos, 40);
    assert.deepEqual(r.body.questoes.map((q) => q.pontosObtidos), [10, 10, 15]);
    assert.ok(r.body.questoes[2].gabarito);
    assert.equal((await api.rpc('revisar_resposta', c.professor, { p_atividade_id: atividadeId })).status, 403);
  });

  test('professor ajusta só a dissertativa, dentro do limite, e os pontos acompanham', async () => {
    const ajuste = (u, q, p) => api.rpc('ajustar_pontuacao', u, { p_resposta_id: respostaId, p_questao_id: q, p_pontos: p });
    assert.equal((await ajuste(c.aluno, 'q3', 20)).status, 403);
    assert.equal((await ajuste(c.professor, 'q1', 0)).status, 400);
    assert.equal((await ajuste(c.professor, 'q3', 21)).status, 400);
    const antes = await pontosDe(c.aluno);
    const r = await ajuste(c.professor, 'q3', 20);
    assert.equal(r.body.pontuacao, 40);
    assert.equal(r.body.diferenca, 5);
    assert.equal(await pontosDe(c.aluno), antes + 5);
  });

  test('ranking: aluno vê só a própria turma, sem e-mail', async () => {
    const r = await api.rpc('ranking_turma', c.aluno, { p_turma: c.turmaB });
    assert.equal(r.status, 200);
    assert.ok(r.body.length >= 2 && r.body.some((x) => x.eu));
    assert.ok(r.body.every((x) => !('email' in x)));
    assert.equal((await api.rpc('ranking_turma', c.professor, { p_turma: c.turmaB })).status, 403);
  });

  test('indicadores só para admin', async () => {
    const r = await api.rpc('indicadores_admin', c.admin);
    assert.equal(r.status, 200);
    assert.ok(r.body.porTurma.some((t) => t.turma === c.turmaA));
    assert.equal((await api.rpc('indicadores_admin', c.professor)).status, 403);
  });
});
