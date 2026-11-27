import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  BookOpen,
  Calculator,
  Eye,
  EyeOff,
  GraduationCap,
  Lightbulb,
  LoaderCircle,
  Lock,
  Mail,
  Pencil,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import './Login.css';

const studyIcons = [BookOpen, Pencil, Calculator, Lightbulb];
const turmas = [
  '1º Ano A', '1º Ano B',
  '2º Ano A', '2º Ano B',
  '3º Ano A', '3º Ano B',
];

const Login = () => {
  const [isSignupMode, setIsSignupMode] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [turma, setTurma] = useState('');
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const { login, signup } = useAuth();
  const navigate = useNavigate();

  const handleLogin = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!email || !password) {
      toast.error('Preencha todos os campos.');
      return;
    }

    setIsLoggingIn(true);
    const success = await login(email, password);

    if (success) {
      toast.success('Login realizado com sucesso!');
      navigate('/dashboard');
    } else {
      toast.error('Não foi possível entrar. Verifique suas credenciais e se sua conta está ativa.');
    }
    setIsLoggingIn(false);
  };

  const handleSignup = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!email || !password || !name || !turma) {
      toast.error('Preencha todos os campos.');
      return;
    }

    setIsLoggingIn(true);
    const success = await signup(email, password, name, 'aluno', turma);

    if (success) {
      toast.success('Cadastro realizado! Verifique seu email para confirmar a conta.');
      setIsSignupMode(false);
    } else {
      toast.error('Erro ao cadastrar. Tente novamente.');
    }
    setIsLoggingIn(false);
  };

  const handleModeChange = () => {
    setIsSignupMode((current) => !current);
    setName('');
    setTurma('');
  };

  return (
    <main className="login-page">
      <section className="login-story" aria-label="Estudo e aprendizagem">
        <img
          className="login-story__image"
          src="https://images.unsplash.com/photo-1784359065403-93da31c36115?auto=format&fit=crop&w=1800&q=85"
          alt="Sala de leitura iluminada com estudantes estudando"
        />
        <div className="login-story__wash" />
        <div className="login-story__icons" aria-hidden="true">
          {studyIcons.map((Icon, index) => (
            <Icon key={Icon.displayName || index} className={`login-story__icon login-story__icon--${index + 1}`} />
          ))}
        </div>

        <div className="login-story__content">
          <div className="login-story__eyebrow">
            <span className="login-story__eyebrow-line" />
            CONHECIMENTO EM MOVIMENTO
          </div>
          <h2>Aprender abre novos caminhos.</h2>
          <p>Um espaço para acompanhar seu progresso e seguir em frente, uma atividade por vez.</p>
        </div>
        <a
          className="login-story__credit"
          href="https://unsplash.com/photos/busy-library-reading-room-with-people-studying-PjpRF0LhBB8"
          target="_blank"
          rel="noreferrer"
        >
          Foto: Unsplash
        </a>
      </section>

      <section className="login-panel" aria-labelledby="login-title">
        <div className="login-panel__glow login-panel__glow--top" aria-hidden="true" />
        <div className="login-panel__glow login-panel__glow--bottom" aria-hidden="true" />

        <div className="login-form-wrap" data-mode={isSignupMode ? 'signup' : 'login'}>
          <div className="login-brand" aria-label="SEA — Sistema Educacional Avançado">
            <div className="login-brand__mark">
              <GraduationCap aria-hidden="true" />
            </div>
            <span>SEA</span>
          </div>

          <header className="login-heading" data-mode={isSignupMode ? 'signup' : 'login'}>
            <p className="login-heading__overline">SISTEMA EDUCACIONAL AVANÇADO</p>
            <h1 id="login-title" aria-live="polite">
              <span aria-hidden={isSignupMode}>Bem-vindo de volta</span>
              <span aria-hidden={!isSignupMode}>Crie sua conta</span>
            </h1>
            <p className="login-heading__description">
              <span aria-hidden={isSignupMode}>Acesse seu espaço de aprendizagem.</span>
              <span aria-hidden={!isSignupMode}>Preencha seus dados para começar sua jornada.</span>
            </p>
          </header>

          <form
            onSubmit={isSignupMode ? handleSignup : handleLogin}
            className="login-form"
            data-mode={isSignupMode ? 'signup' : 'login'}
          >
            <div
              className="login-optional-fields"
              data-expanded={isSignupMode}
              aria-hidden={!isSignupMode}
            >
              <div className="login-optional-fields__inner">
                <div className="login-field">
                  <Label htmlFor="name">Nome completo</Label>
                  <Input
                    id="name"
                    name="name"
                    type="text"
                    autoComplete="name"
                    placeholder="Seu nome completo"
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    required={isSignupMode}
                    disabled={!isSignupMode}
                  />
                </div>
                <div className="login-field">
                  <Label htmlFor="turma">Turma</Label>
                  <select
                    id="turma"
                    name="turma"
                    value={turma}
                    onChange={(event) => setTurma(event.target.value)}
                    required={isSignupMode}
                    disabled={!isSignupMode}
                  >
                    <option value="">Selecione sua turma</option>
                    {turmas.map((option) => <option key={option} value={option}>{option}</option>)}
                  </select>
                </div>
              </div>
            </div>

            <div className="login-field">
              <Label htmlFor="email">Email</Label>
              <div className="login-input-wrap">
                <Mail className="login-input-icon" aria-hidden="true" />
                <Input
                  id="email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  placeholder="seu@email.com"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  required
                />
              </div>
            </div>

            <div className="login-field">
              <Label htmlFor="password">Senha</Label>
              <div className="login-input-wrap">
                <Lock className="login-input-icon" aria-hidden="true" />
                <Input
                  id="password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete={isSignupMode ? 'new-password' : 'current-password'}
                  placeholder="Digite sua senha"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  required
                  className="login-password-input"
                />
                <button
                  type="button"
                  className="login-password-toggle"
                  aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                  aria-pressed={showPassword}
                  onClick={() => setShowPassword((current) => !current)}
                >
                  <span className="login-password-toggle__icons" aria-hidden="true">
                    <Eye className={!showPassword ? 'is-visible' : ''} />
                    <EyeOff className={showPassword ? 'is-visible' : ''} />
                  </span>
                </button>
              </div>
            </div>

            <Button
              type="submit"
              className="login-submit"
              disabled={isLoggingIn}
              aria-busy={isLoggingIn}
              data-busy={isLoggingIn}
            >
              {isLoggingIn && <LoaderCircle className="login-submit__spinner" aria-hidden="true" />}
              <span className="login-submit__label">
                {isLoggingIn
                ? (isSignupMode ? 'Cadastrando…' : 'Entrando…')
                : (isSignupMode ? 'Criar conta' : 'Entrar')}
              </span>
            </Button>

            <p className="login-switch">
              {isSignupMode ? 'Já tem uma conta?' : 'Aluno novo?'}{' '}
              <button type="button" onClick={handleModeChange}>
                {isSignupMode ? 'Entrar' : 'Cadastre-se'}
              </button>
            </p>
          </form>

          <div
            className="login-note-reveal"
            data-expanded={!isSignupMode}
            aria-hidden={isSignupMode}
          >
            <div className="login-note-reveal__inner">
              <aside className="login-note">
                <AlertCircle aria-hidden="true" />
                <div>
                  <p>Acesse com suas credenciais cadastradas.</p>
                  <span>Se precisar de acesso ou redefinir sua senha, fale com a administração da instituição.</span>
                </div>
              </aside>
            </div>
          </div>
          <p className="login-footer">Um bom começo muda o jeito de aprender.</p>
        </div>
      </section>
    </main>
  );
};

export default Login;
