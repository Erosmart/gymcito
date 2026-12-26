import { useEffect, useState } from 'react';
import { Eye, EyeOff, KeyRound, Loader2, LogIn, Mail, UserPlus, type LucideIcon } from 'lucide-react';
import { useBackToClose } from '../hooks/useBackToClose';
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
  /** Formulario que se muestra primero (por defecto, iniciar sesión). */
  initialMode?: 'signIn' | 'signUp';
}

/** 'forgot' pide el enlace por correo; 'reset' elige la contraseña nueva al volver con él. */
type AuthMode = 'signIn' | 'signUp' | 'forgot' | 'reset';

const MODE_ICONS: Record<AuthMode, LucideIcon> = {
  signIn: LogIn,
  signUp: UserPlus,
  forgot: Mail,
  reset: KeyRound,
};

const MIN_PASSWORD = 8;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** El enlace del correo vuelve a la raíz con `?token=` o, si ya venció, con `?error=INVALID_TOKEN`. */
function readResetLink(): { token: string | null; expired: boolean } {
  const params = new URLSearchParams(window.location.search);
  return { token: params.get('token') || null, expired: params.get('error') === 'INVALID_TOKEN' };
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
    badEmail: 'Escribí un correo válido, por ejemplo nombre@correo.com.',
    shortPassword: 'La contraseña tiene que tener al menos 8 caracteres.',
    longPassword: 'La contraseña es demasiado larga (máximo 128 caracteres).',
    tooMany: 'Hubo demasiados intentos seguidos. Esperá un minuto y probá de nuevo.',
    noSession: 'No pudimos abrir tu sesión. Revisá tu conexión y probá de nuevo.',
    showPassword: 'Mostrar la contraseña',
    toForgot: '¿Olvidaste tu contraseña?',
    forgotTitle: 'Recuperá tu cuenta',
    forgotSubtitle: 'Escribí tu correo y te mandamos un enlace para elegir otra contraseña.',
    forgot: 'Mandarme el enlace',
    forgotSent:
      'Si hay una cuenta con ese correo, en unos minutos te llega un enlace que vale por 1 hora. Revisá también el correo no deseado.',
    resetTitle: 'Elegí otra contraseña',
    resetSubtitle: 'Después entrás con tu correo y la contraseña nueva.',
    newPassword: 'Contraseña nueva',
    reset: 'Guardar contraseña',
    resetDone: 'Listo, cambiaste la contraseña. Iniciá sesión con la nueva.',
    linkExpired: 'Ese enlace ya se usó o venció. Pedí uno nuevo.',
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
    badEmail: 'Enter a valid email, like name@email.com.',
    shortPassword: 'Password must be at least 8 characters.',
    longPassword: 'That password is too long (128 characters at most).',
    tooMany: 'Too many attempts in a row. Wait a minute and try again.',
    noSession: "We couldn't open your session. Check your connection and try again.",
    showPassword: 'Show password',
    toForgot: 'Forgot your password?',
    forgotTitle: 'Recover your account',
    forgotSubtitle: "Enter your email and we'll send you a link to choose a new password.",
    forgot: 'Send me the link',
    forgotSent:
      'If there is an account with that email, a link will arrive in a few minutes. It works for 1 hour. Check your spam folder too.',
    resetTitle: 'Choose a new password',
    resetSubtitle: 'Then sign in with your email and the new password.',
    newPassword: 'New password',
    reset: 'Save password',
    resetDone: 'Done, your password was changed. Sign in with the new one.',
    linkExpired: 'That link was already used or has expired. Request a new one.',
  },
} as const;

export function AuthScreen({
  language,
  onBack,
  onSignedIn,
  onGuest,
  initialMode = 'signIn',
}: AuthScreenProps) {
  const t = TEXT[language];
  const [resetLink] = useState(readResetLink);
  const [mode, setMode] = useState<AuthMode>(
    resetLink.token ? 'reset' : resetLink.expired ? 'forgot' : initialMode
  );
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(resetLink.expired ? t.linkExpired : null);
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

  useEffect(() => {
    // Se llega desde el final de la landing: el formulario se ve desde arriba.
    window.scrollTo?.({ top: 0 });
    // El enlace de recuperación ya se leyó: no queda en la barra de direcciones.
    const url = new URL(window.location.href);
    if (!url.searchParams.has('token') && url.searchParams.get('error') !== 'INVALID_TOKEN') return;
    url.searchParams.delete('token');
    url.searchParams.delete('error');
    window.history.replaceState(window.history.state, '', url.toString());
  }, []);

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setError(null);
    setNotice(null);
  };

  const goBack = () => {
    if (mode === 'forgot' || mode === 'reset') switchMode('signIn');
    else onBack();
  };
  // El "atrás" del teléfono vuelve a la landing en vez de salir del sitio.
  useBackToClose(true, goBack);

  const describeError = (err: { code?: string; status?: number } | null): string => {
    if (err?.status === 429) return t.tooMany;
    if (err?.code === 'PASSWORD_TOO_LONG') return t.longPassword;
    if (err?.code === 'INVALID_TOKEN') return t.linkExpired;
    return authErrorMessage(err ?? {}, language);
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setError(null);
    setNotice(null);
    const mail = email.trim();
    if ((mode === 'signIn' || mode === 'signUp') && (!mail || !password)) {
      setError(t.missing);
      return;
    }
    if (mode !== 'reset' && !EMAIL_PATTERN.test(mail)) {
      setError(t.badEmail);
      return;
    }
    if ((mode === 'signUp' || mode === 'reset') && password.length < MIN_PASSWORD) {
      setError(t.shortPassword);
      return;
    }
    setBusy(true);
    try {
      const auth = backend().auth;
      if (mode === 'forgot') {
        const { error: err } = await auth.requestPasswordReset({
          email: mail,
          redirectTo: `${window.location.origin}/`,
        });
        if (err) setError(describeError(err));
        else setNotice(t.forgotSent);
        return;
      }
      if (mode === 'reset') {
        const { error: err } = await auth.resetPassword({
          token: resetLink.token ?? '',
          newPassword: password,
        });
        if (err) {
          if (err.code === 'INVALID_TOKEN') setMode('forgot');
          setError(describeError(err));
          return;
        }
        setPassword('');
        setMode('signIn');
        setNotice(t.resetDone);
        return;
      }
      if (mode === 'signUp') {
        const { data, error: err } = await auth.signUp.email({
          email: mail,
          password,
          name: name.trim() || mail.split('@')[0],
          callbackURL: window.location.origin,
        });
        if (err) {
          setError(describeError(err));
          return;
        }
        if (!data?.session) {
          setNotice(t.checkEmail);
          setMode('signIn');
          return;
        }
      } else {
        const { error: err } = await auth.signIn.email({ email: mail, password });
        if (err) {
          setError(describeError(err));
          return;
        }
      }
      // null = el servidor no confirmó la sesión (por ejemplo, se cortó la red justo ahí).
      if ((await onSignedIn()) === null) setError(t.noSession);
    } catch {
      setError(describeError(null));
    } finally {
      setBusy(false);
    }
  };

  const handleSocial = async (provider: string) => {
    setError(null);
    setBusy(true);
    try {
      const { data, error: err } = await backend().auth.signIn.social({
        provider,
        callbackURL: window.location.origin,
      });
      const url = (data as { url?: string | null } | null)?.url;
      if (!err && url) {
        window.location.assign(url);
        return;
      }
      setError(describeError(err));
    } catch {
      setError(describeError(null));
    }
    setBusy(false);
  };

  const withAccount = mode === 'signIn' || mode === 'signUp';
  const titles: Record<AuthMode, string> = {
    signIn: t.signInTitle,
    signUp: t.signUpTitle,
    forgot: t.forgotTitle,
    reset: t.resetTitle,
  };
  const SubmitIcon = MODE_ICONS[mode];

  return (
    <main className="landing onboarding">
      <form className="glass-card onboarding-card" onSubmit={handleSubmit} noValidate>
        <div>
          <h1>{titles[mode]}</h1>
          <p className="landing-lead">
            {mode === 'forgot' ? t.forgotSubtitle : mode === 'reset' ? t.resetSubtitle : t.subtitle}
          </p>
        </div>

        {withAccount && socialProviders.map((p) => (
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
        {withAccount && socialProviders.length > 0 && (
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
              name="name"
              autoComplete="given-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
        )}
        {mode !== 'reset' && (
          <label className="onboarding-field">
            <span>{t.email}</span>
            <input
              className="input"
              type="email"
              name="email"
              autoComplete="username"
              inputMode="email"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>
        )}
        {mode !== 'forgot' && (
          <div className="onboarding-field">
            <label htmlFor="auth-password">
              {mode === 'reset' ? t.newPassword : t.password}{' '}
              {mode !== 'signIn' && <em>· {t.passwordHint}</em>}
            </label>
            <div className="auth-password">
              <input
                id="auth-password"
                className="input"
                type={passwordVisible ? 'text' : 'password'}
                name="password"
                autoComplete={mode === 'signIn' ? 'current-password' : 'new-password'}
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              <button
                type="button"
                className="auth-password-toggle"
                aria-label={t.showPassword}
                aria-pressed={passwordVisible}
                onClick={() => setPasswordVisible((v) => !v)}
              >
                {passwordVisible ? <EyeOff size={20} /> : <Eye size={20} />}
              </button>
            </div>
          </div>
        )}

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
          {busy ? <Loader2 size={18} className="auth-spin" /> : <SubmitIcon size={18} />}
          {t[mode]}
        </button>
        {withAccount && (
          <button
            type="button"
            className="btn btn-glass"
            onClick={() => switchMode(mode === 'signIn' ? 'signUp' : 'signIn')}
          >
            {mode === 'signIn' ? t.toSignUp : t.toSignIn}
          </button>
        )}
        {mode === 'signIn' && (
          <button type="button" className="auth-link" onClick={() => switchMode('forgot')}>
            {t.toForgot}
          </button>
        )}

        <div className="divider" />
        <div className="row-between">
          <button type="button" className="btn btn-sm btn-glass" onClick={goBack}>
            {t.back}
          </button>
          {withAccount && (
            <button type="button" className="btn btn-sm btn-glass" onClick={onGuest}>
              {t.guest}
            </button>
          )}
        </div>
        {withAccount && <p className="text-xs text-muted">{t.guestHint}</p>}
      </form>
    </main>
  );
}
