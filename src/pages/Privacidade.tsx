import { Link } from 'react-router-dom';
import { ArrowLeft, ShieldCheck } from 'lucide-react';

// Modelo de Política de Privacidade e Termos de Uso.
// Os trechos entre [colchetes] precisam ser preenchidos e revisados pela escola
// (de preferência com apoio jurídico) antes do uso oficial.

const Preencher = ({ children }: { children: React.ReactNode }) => (
  <mark className="rounded bg-amber-100 px-1 text-amber-900">[{children}]</mark>
);

const Secao = ({ titulo, children }: { titulo: string; children: React.ReactNode }) => (
  <section className="space-y-2">
    <h2 className="text-lg font-bold text-[#122554]">{titulo}</h2>
    <div className="space-y-2 text-sm leading-relaxed text-[#21355e]">{children}</div>
  </section>
);

const Privacidade = () => (
  <div className="min-h-screen bg-[#f8faff]">
    <main className="container mx-auto max-w-3xl px-4 py-10">
      <Link to="/login" className="mb-6 inline-flex items-center gap-1.5 text-sm font-semibold text-[#1655d8] hover:underline">
        <ArrowLeft className="h-4 w-4" /> Voltar ao login
      </Link>

      <div className="mb-8 flex items-center gap-3">
        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-[#1655d8]"><ShieldCheck className="h-6 w-6" /></div>
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#122554]">Privacidade e Termos de Uso</h1>
          <p className="text-sm text-[#7185a9]">Última atualização: <Preencher>data</Preencher></p>
        </div>
      </div>

      <div className="space-y-8 rounded-xl border border-[#dce8fb] bg-white p-6 sm:p-8">
        <Secao titulo="1. Quem cuida dos seus dados">
          <p>
            O SEA (Sistema Educacional Avançado) é usado pela <Preencher>nome da escola</Preencher>, responsável pelo
            tratamento dos dados (controladora). Dúvidas e pedidos sobre dados pessoais: <Preencher>nome e e-mail do encarregado de dados</Preencher>.
          </p>
        </Secao>

        <Secao titulo="2. Quais dados o SEA guarda">
          <ul className="list-disc space-y-1 pl-5">
            <li><strong>Cadastro:</strong> nome, e-mail, turma e papel (aluno, professor ou administração).</li>
            <li><strong>Atividades escolares:</strong> respostas enviadas, notas, pontos, conquistas e ajustes de nota feitos pelo professor.</li>
            <li><strong>Professores:</strong> atividades criadas e, quando usado o recurso de áudio, a gravação enviada para transcrição.</li>
            <li><strong>No seu aparelho:</strong> o rascunho de uma atividade em andamento fica salvo só no navegador, até o envio.</li>
          </ul>
          <p>O SEA não coleta documentos, endereço, telefone, fotos nem dados de localização.</p>
        </Secao>

        <Secao titulo="3. Para que os dados são usados">
          <ul className="list-disc space-y-1 pl-5">
            <li>Permitir o acesso de cada pessoa ao que lhe cabe (aluno, professor, administração).</li>
            <li>Aplicar, corrigir e acompanhar atividades, notas e o desempenho das turmas.</li>
            <li>Gerar atividades com inteligência artificial a partir do que o professor escreve ou fala.</li>
          </ul>
          <p>
            Os dados não são vendidos nem usados para publicidade. Base legal: <Preencher>base legal definida pela escola, por exemplo execução do contrato educacional e cumprimento de obrigação legal</Preencher>.
          </p>
        </Secao>

        <Secao titulo="4. Crianças e adolescentes">
          <p>
            Por envolver estudantes menores de idade, o uso do SEA segue o melhor interesse do estudante (LGPD, art. 14).
            O consentimento dos pais ou responsáveis, quando necessário, é colhido pela escola: <Preencher>como a escola colhe esse consentimento</Preencher>.
          </p>
        </Secao>

        <Secao titulo="5. Com quem os dados são compartilhados">
          <p>Somente com os serviços que fazem o SEA funcionar, como operadores de dados:</p>
          <ul className="list-disc space-y-1 pl-5">
            <li><strong>Supabase:</strong> banco de dados e login.</li>
            <li><strong>Vercel:</strong> hospedagem do site.</li>
            <li><strong>Google (Gemini):</strong> geração de atividades por IA a partir do texto do professor.</li>
            <li><strong>Deepgram:</strong> transcrição do áudio gravado pelo professor.</li>
          </ul>
          <p>Esses serviços podem armazenar dados fora do Brasil, com as garantias previstas na LGPD.</p>
        </Secao>

        <Secao titulo="6. Por quanto tempo">
          <p>
            Os dados ficam guardados enquanto o estudante tiver vínculo com a escola e, depois, por <Preencher>prazo definido pela escola</Preencher>.
            Contas desativadas não conseguem entrar, mas os dados continuam guardados até o pedido de exclusão ou o fim desse prazo.
          </p>
        </Secao>

        <Secao titulo="7. Seus direitos">
          <p>
            O titular ou o responsável pode pedir a qualquer momento: confirmação e acesso aos dados, correção,
            cópia (portabilidade) e exclusão. Os pedidos são feitos à administração da escola, que consegue exportar
            ou excluir os dados de um estudante pelo próprio SEA.
          </p>
        </Secao>

        <Secao titulo="8. Segurança">
          <p>
            Cada perfil só vê o que lhe cabe: alunos veem só os próprios dados, professores só as suas turmas.
            Gabaritos não são enviados ao aluno antes da entrega, e notas só são calculadas no servidor.
            As contas são criadas pela escola; não há cadastro aberto.
          </p>
        </Secao>

        <Secao titulo="9. Regras de uso">
          <ul className="list-disc space-y-1 pl-5">
            <li>O acesso é pessoal: não compartilhe sua senha.</li>
            <li>Use o SEA apenas para fins escolares e com respeito aos colegas e professores.</li>
            <li>A escola pode desativar contas em caso de uso indevido.</li>
          </ul>
        </Secao>
      </div>
    </main>
  </div>
);

export default Privacidade;
