import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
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

const Login = () => {
  const [showPassword, setShowPassword] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const { login } = useAuth();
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
      navigate('/dashboard');
    } else {
      toast.error('Não foi possível entrar. Verifique suas credenciais e se sua conta está ativa.');
    }
    setIsLoggingIn(false);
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

        <div className="login-form-wrap" data-mode="login">
          <div className="login-brand" aria-label="SEA — Sistema Educacional Avançado">
            <div className="login-brand__mark">
              <GraduationCap aria-hidden="true" />
            </div>
            <span>SEA</span>
          </div>

          <header className="login-heading" data-mode="login">
            <p className="login-heading__overline">SISTEMA EDUCACIONAL AVANÇADO</p>
            <h1 id="login-title" aria-live="polite">
              <span aria-hidden="false">Bem-vindo de volta</span>
            </h1>
            <p className="login-heading__description">
              <span aria-hidden="false">Acesse seu espaço de aprendizagem.</span>
            </p>
          </header>

          <form
            onSubmit={handleLogin}
            className="login-form"
            data-mode="login"
          >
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
                  autoComplete="current-password"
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
                {isLoggingIn ? 'Entrando…' : 'Entrar'}
              </span>
            </Button>

          </form>

          <div
            className="login-note-reveal"
            data-expanded="true"
          >
            <div className="login-note-reveal__inner">
              <aside className="login-note">
                <AlertCircle aria-hidden="true" />
                <div>
                  <p>As contas são criadas pela escola.</p>
                  <span>Ainda não tem acesso ou esqueceu a senha? Fale com a administração da instituição.</span>
                </div>
              </aside>
            </div>
          </div>
          <p className="login-footer">
            Um bom começo muda o jeito de aprender. · <Link to="/privacidade" className="underline underline-offset-2 hover:text-[#1655d8]">Privacidade e termos</Link>
          </p>
        </div>
      </section>
    </main>
  );
};

export default Login;
