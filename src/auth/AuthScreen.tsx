import { useEffect, useState } from 'react';
import { Loader2, LogIn, UserPlus } from 'lucide-react';
import type { AppLanguage } from '../types/gym';
import { authErrorMessage, backend } from './backend';
import '../landing/landing.css';
import './auth.css';

interface AuthScreenProps {
  language: AppLanguage;
  onBack: () => void;
  /** Se llama después de iniciar sesión o crear la cuenta. */
  onSignedIn: () => void | Promise<unknown>;
  /** Entrar sin cuenta: los datos quedan solo en este navegador. */
  onGuest: () => void;
}

const TEXT = {
  es: {
    signInTitle: 'Entrá a tu cuenta',
    signUpTitle: 'Creá tu cuenta',
    subtitle: 'Tus sesiones, medidas y progreso quedan guardados en tu cuenta y solo los ves vos.',
    email: 'Correo electrónico',
    password: 'Contraseña',
    name: 'Nombre',
    signIn: 'Iniciar sesión',
    signUp: 'Crear cuenta',
    toSignUp: '¿No tenés cuenta? Creá una',
    toSignIn: '¿Ya tenés cuenta? Iniciá sesión',
    google: 'Continuar con Google',
    or: 'o',
    guest: 'Probar sin cuenta',
    guestHint: 'Sin cuenta, lo que cargues no se sincroniza con otros dispositivos.',
    back: 'Volver',
    checkEmail: 'Te mandamos un correo para confirmar la cuenta. Abrí el enlace y volvé a entrar.',
    passwordHint: 'Mínimo 8 caracteres.',
    missing: 'Completá el correo y la contraseña.',
  },
  en: {
    signInTitle: 'Sign in',
    signUpTitle: 'Create your account',
    subtitle: 'Your sessions, measurements and progress are saved to your account, visible only to you.',
    email: 'Email',
    password: 'Password',
    name: 'Name',
    signIn: 'Sign in',
    signUp: 'Create account',
    toSignUp: "Don't have an account? Create one",
    toSignIn: 'Already have an account? Sign in',
    google: 'Continue with Google',
    or: 'or',
    guest: 'Try without an account',
    guestHint: "Without an account, what you log doesn't sync to your other devices.",
    back: 'Back',
    checkEmail: 'We sent you an email to confirm your account. Open the link, then sign in.',
    passwordHint: 'At least 8 characters.',
    missing: 'Enter your email and password.',
  },
} as const;

export function AuthScreen({ language, onBack, onSignedIn, onGuest }: AuthScreenProps) {
  const t = TEXT[language];
  const [mode, setMode] = useState<'signIn' | 'signUp'>('signIn');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [socialProviders, setSocialProviders] = useState<{ id: string; name: string }[]>([]);

  // Muestra "Continuar con Google" solo si el backend lo tiene configurado.
  useEffect(() => {
    let cancelled = false;
    backend()
      .auth.getMethods()
      .then(({ data }) => {
        if (!cancelled && data) setSocialProviders([...data.social, ...data.oauth]);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setNotice(null);
    if (!email.trim() || !password) {
      setError(t.missing);
      return;
    }
    setBusy(true);
    try {
      const auth = backend().auth;
      if (mode === 'signUp') {
        const { data, error: err } = await auth.signUp.email({
          email: email.trim(),
          password,
          name: name.trim() || email.trim().split('@')[0],
          callbackURL: window.location.origin,
        });
        if (err) {
          setError(authErrorMessage(err, language));
          return;
        }
        if (!data?.session) {
          setNotice(t.checkEmail);
          setMode('signIn');
          return;
        }
      } else {
        const { error: err } = await auth.signIn.email({ email: email.trim(), password });
        if (err) {
          setError(authErrorMessage(err, language));
          return;
        }
      }
      await onSignedIn();
    } finally {
      setBusy(false);
    }
  };

  const handleSocial = async (provider: string) => {
    setError(null);
    setBusy(true);
    const { data, error: err } = await backend().auth.signIn.social({
      provider,
      callbackURL: window.location.origin,
    });
    const url = (data as { url?: string | null } | null)?.url;
    if (err || !url) {
      setBusy(false);
      setError(authErrorMessage(err, language));
      return;
    }
    window.location.assign(url);
  };

  return (
    <div className="landing onboarding">
      <form className="glass-card onboarding-card" onSubmit={handleSubmit} noValidate>
        <div>
          <h1>{mode === 'signIn' ? t.signInTitle : t.signUpTitle}</h1>
          <p className="landing-lead">{t.subtitle}</p>
        </div>

        {socialProviders.map((p) => (
          <button
            key={p.id}
            type="button"
            className="btn btn-lg btn-full btn-glass auth-social"
            disabled={busy}
            onClick={() => handleSocial(p.id)}
          >
            {p.id === 'google' ? t.google : `${language === 'es' ? 'Continuar con' : 'Continue with'} ${p.name}`}
          </button>
        ))}
        {socialProviders.length > 0 && (
          <div className="auth-divider">
            <span>{t.or}</span>
          </div>
        )}

        {mode === 'signUp' && (
          <label className="onboarding-field">
            <span>{t.name}</span>
            <input
              className="input"
              type="text"
              autoComplete="given-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
        )}
        <label className="onboarding-field">
          <span>{t.email}</span>
          <input
            className="input"
            type="email"
            autoComplete="email"
            inputMode="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
        <label className="onboarding-field">
          <span>
            {t.password} {mode === 'signUp' && <em>· {t.passwordHint}</em>}
          </span>
          <input
            className="input"
            type="password"
            autoComplete={mode === 'signUp' ? 'new-password' : 'current-password'}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>

        {error && (
          <div className="onboarding-error" role="alert">
            {error}
          </div>
        )}
        {notice && (
          <div className="auth-notice" role="status">
            {notice}
          </div>
        )}

        <button type="submit" className="btn btn-lg btn-full btn-primary" disabled={busy}>
          {busy ? (
            <Loader2 size={18} className="auth-spin" />
          ) : mode === 'signIn' ? (
            <LogIn size={18} />
          ) : (
            <UserPlus size={18} />
          )}
          {mode === 'signIn' ? t.signIn : t.signUp}
        </button>
        <button
          type="button"
          className="btn btn-sm btn-glass"
          onClick={() => {
            setMode(mode === 'signIn' ? 'signUp' : 'signIn');
            setError(null);
          }}
        >
          {mode === 'signIn' ? t.toSignUp : t.toSignIn}
        </button>

        <div className="divider" />
        <div className="row-between">
          <button type="button" className="btn btn-sm btn-glass" onClick={onBack}>
            {t.back}
          </button>
          <button type="button" className="btn btn-sm btn-glass" onClick={onGuest}>
            {t.guest}
          </button>
        </div>
        <p className="text-xs text-muted">{t.guestHint}</p>
      </form>
    </div>
  );
}
