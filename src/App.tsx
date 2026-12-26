import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Cloud,
  CloudOff,
  Loader2,
  CalendarRange,
  Dumbbell,
  PlayCircle,
  TrendingUp,
  UserRound,
} from 'lucide-react';
import {
  forgetLocalOwner,
  keepGuestDataOnSignIn,
  useCloudSync,
  type SyncStatus,
} from './auth/cloudSync';
import { ErrorBoundary } from './components/ErrorBoundary';
import { useAuth } from './auth/useAuth';
import { detectLanguage } from './landing/copy';
import { APP_COPY } from './i18n/appCopy';
import { LazyVoiceCoachButton } from './voice';
import { useGymStore } from './store/useGymStore';
import { routineIdForSplit } from './onboarding/plan';
import { saveStudy } from './studies/saveStudy';
import { useStudyAvailability } from './studies/studyApi';
import type { AppLanguage, OnboardingStepId, SplitPreference, TabId } from './types/gym';

// Cada pantalla se baja por separado: la primera carga trae solo lo que se va a ver.
const screens = {
  hoy: () => import('./screens/HoyScreen'),
  rutina: () => import('./screens/RutinaScreen'),
  ejercicios: () => import('./screens/EjerciciosScreen'),
  progreso: () => import('./screens/ProgresoScreen'),
  cuerpo: () => import('./screens/CuerpoScreen'),
  perfil: () => import('./screens/PerfilScreen'),
};
const HoyScreen = lazy(() => screens.hoy().then((m) => ({ default: m.HoyScreen })));
const RutinaScreen = lazy(() => screens.rutina().then((m) => ({ default: m.RutinaScreen })));
const EjerciciosScreen = lazy(() =>
  screens.ejercicios().then((m) => ({ default: m.EjerciciosScreen }))
);
const ProgresoScreen = lazy(() => screens.progreso().then((m) => ({ default: m.ProgresoScreen })));
const CuerpoScreen = lazy(() => screens.cuerpo().then((m) => ({ default: m.CuerpoScreen })));
const PerfilScreen = lazy(() => screens.perfil().then((m) => ({ default: m.PerfilScreen })));
const LandingPage = lazy(() =>
  import('./landing/LandingPage').then((m) => ({ default: m.LandingPage }))
);
const Onboarding = lazy(() =>
  import('./landing/Onboarding').then((m) => ({ default: m.Onboarding }))
);
const AuthScreen = lazy(() => import('./auth/AuthScreen').then((m) => ({ default: m.AuthScreen })));

const NAV_ITEMS: { id: TabId; Icon: typeof PlayCircle }[] = [
  { id: 'hoy', Icon: PlayCircle },
  { id: 'rutina', Icon: CalendarRange },
  { id: 'ejercicios', Icon: Dumbbell },
  { id: 'progreso', Icon: TrendingUp },
  { id: 'cuerpo', Icon: Activity },
  { id: 'perfil', Icon: UserRound },
];

export function App() {
  return (
    <ErrorBoundary>
      <Suspense fallback={<div className="app-loading" aria-busy="true" />}>
        <AppContent />
      </Suspense>
    </ErrorBoundary>
  );
}

function AppContent() {
  const store = useGymStore();
  const [activeTab, setActiveTab] = useState<TabId>('hoy');
  const [preselectedDayId, setPreselectedDayId] = useState<string | null>(null);

  // Flujo: landing -> login (o "probar sin cuenta") -> onboarding si falta el perfil -> app.
  // Con sesión, el estado se sincroniza con la tabla `user_state` de Amplify (solo del usuario).
  const auth = useAuth();
  const [guest, setGuest] = useState(readGuestFlag);
  const [screen, setScreen] = useState<'landing' | 'auth' | 'onboarding'>('landing');
  /** Con qué formulario abre el login: "Empezar" crea cuenta, "Iniciar sesión" entra. */
  const [authMode, setAuthMode] = useState<'signIn' | 'signUp'>('signIn');
  /** Se abrió el enlace del correo para cambiar la contraseña (con o sin sesión iniciada). */
  const [resetLink, setResetLink] = useState(hasResetLink);
  // Desde Perfil se puede volver a ver la landing sin cerrar sesión.
  const [viewLanding, setViewLanding] = useState(false);
  // "Completá tu perfil" (Hoy o Perfil) reabre el onboarding en el primer paso sin responder.
  const [resumingOnboarding, setResumingOnboarding] = useState(false);
  const [onboardingStartAt, setOnboardingStartAt] = useState<OnboardingStepId | undefined>();
  const resumeOnboarding = (from?: OnboardingStepId) => {
    setOnboardingStartAt(from);
    setResumingOnboarding(true);
  };
  const language: AppLanguage = detectLanguage(store.state.profile.language);
  const signedIn = auth.status === 'signedIn';
  const nav = APP_COPY[language].nav;

  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);
  const studyAvailable = useStudyAvailability(signedIn);
  const sync = useCloudSync({
    userId: signedIn ? auth.user?.id ?? null : null,
    state: store.state,
    replaceState: store.replaceState,
    clearState: store.resetToSeed,
  });

  const enterAsGuest = useCallback(() => {
    writeGuestFlag(true);
    setGuest(true);
    setScreen('onboarding');
  }, []);

  const { resetToSeed } = store;
  const { flush } = sync;
  const handleSignOut = useCallback(async () => {
    const es = language === 'es';
    // Lo que no llegó a la nube se perdería al limpiar este navegador: se sube o se avisa.
    if (!(await flush())) {
      const leave = window.confirm(
        es
          ? 'Hay cambios que todavía no se subieron a tu cuenta. Si cerrás sesión ahora, se pierden. ¿Cerrar igual?'
          : "Some changes haven't been uploaded to your account yet. If you sign out now, they will be lost. Sign out anyway?"
      );
      if (!leave) return;
    }
    if (!(await auth.signOut())) {
      window.alert(
        es
          ? 'No se pudo cerrar la sesión. Revisá tu conexión y probá de nuevo.'
          : "Couldn't sign out. Check your connection and try again."
      );
      return;
    }
    // Los datos de la cuenta no quedan en este navegador al cerrar sesión.
    forgetLocalOwner();
    resetToSeed();
    writeGuestFlag(false);
    setGuest(false);
    setScreen('landing');
  }, [auth, flush, language, resetToSeed]);

  // Las demás pestañas se bajan cuando la app ya está quieta: después abren al instante.
  const inApp = signedIn || guest;
  useEffect(() => {
    if (!inApp) return;
    const id = window.setTimeout(() => {
      Object.values(screens).forEach((load) => void load().catch(() => undefined));
    }, 1200);
    return () => window.clearTimeout(id);
  }, [inApp]);

  // Al iniciar sesión deja de ser invitado.
  useEffect(() => {
    if (signedIn && guest) {
      writeGuestFlag(false);
      setGuest(false);
    }
  }, [signedIn, guest]);

  // Cada pestaña abre desde arriba, no a la altura donde había quedado la anterior.
  const openTab = (id: TabId) => {
    setActiveTab(id);
    window.scrollTo({ top: 0 });
  };

  const handleStartDayFromRoutine = (dayId: string) => {
    setPreselectedDayId(dayId);
    openTab('hoy');
  };

  const finishOnboarding = (split: SplitPreference) => {
    store.updateProfile({ splitPreference: split, onboardingDone: true, onboardingStatus: 'done' });
    const routineId = routineIdForSplit(split);
    if (routineId && store.state.routines.some((r) => r.id === routineId)) {
      store.setActiveRoutine(routineId);
    }
    setResumingOnboarding(false);
  };

  const toggleLanguage = () =>
    store.updateProfile({ language: language === 'es' ? 'en' : 'es' });

  if (auth.status === 'checking' || (signedIn && !sync.ready)) {
    return (
      <div className="app-loading" role="status">
        <Loader2 size={28} className="auth-spin" />
        <span>
          {signedIn
            ? language === 'es'
              ? 'Cargando tus datos…'
              : 'Loading your data…'
            : language === 'es'
              ? 'Verificando la sesión…'
              : 'Checking sign-in…'}
        </span>
      </div>
    );
  }

  if (resetLink && auth.status !== 'disabled') {
    return (
      <AuthScreen
        language={language}
        onBack={() => setResetLink(false)}
        onSignedIn={async () => {
          if (guest) keepGuestDataOnSignIn();
          const user = await auth.refresh();
          if (user) setResetLink(false);
          return user;
        }}
        onGuest={() => {
          setResetLink(false);
          if (!signedIn && !guest) enterAsGuest();
        }}
      />
    );
  }

  if (viewLanding) {
    return (
      <LandingPage
        language={language}
        onToggleLanguage={toggleLanguage}
        onStart={() => setViewLanding(false)}
      />
    );
  }

  // Sin backend (desarrollo local) o en modo invitado se usa solo el navegador.
  const canUseApp = signedIn || guest || auth.status === 'disabled';

  if (!canUseApp) {
    if (screen === 'auth') {
      return (
        <AuthScreen
          language={language}
          onBack={() => setScreen('landing')}
          onSignedIn={auth.refresh}
          onGuest={enterAsGuest}
          initialMode={authMode}
        />
      );
    }
    return (
      <LandingPage
        language={language}
        onToggleLanguage={toggleLanguage}
        onStart={(intent) => {
          setAuthMode(intent);
          setScreen('auth');
        }}
      />
    );
  }

  if (!store.state.profile.onboardingDone || resumingOnboarding) {
    if (!resumingOnboarding && auth.status === 'disabled' && screen === 'landing') {
      return (
        <LandingPage
          language={language}
          onToggleLanguage={toggleLanguage}
          onStart={() => setScreen('onboarding')}
        />
      );
    }
    return (
      <Onboarding
        language={language}
        profile={store.state.profile}
        mode={resumingOnboarding ? 'resume' : 'first'}
        startAt={resumingOnboarding ? onboardingStartAt : undefined}
        studyAvailable={studyAvailable}
        guest={!signedIn}
        routines={store.state.routines}
        onBack={() => {
          if (signedIn) void handleSignOut();
          else {
            writeGuestFlag(false);
            setGuest(false);
            setScreen('landing');
          }
        }}
        onPatch={(patch) => store.updateProfile(patch)}
        onLogWeight={(w) => store.logBodyWeight(w)}
        onSaveStudy={(study) => saveStudy(store, study, language)}
        onLater={() => {
          // Primera vez: entra a la app con el onboarding pendiente. Al retomar o volver a
          // responder desde Perfil, el estado queda como estaba (una cuenta que ya había
          // terminado no vuelve a "pendiente").
          if (!resumingOnboarding) {
            store.updateProfile({ onboardingDone: true, onboardingStatus: 'pending' });
          }
          setResumingOnboarding(false);
        }}
        onFinish={finishOnboarding}
      />
    );
  }

  // El coach necesita cuenta: sin sesión, en Hoy aparece "Iniciar sesión" arriba y nada flota.
  const showCoach = activeTab === 'hoy' && signedIn;
  // Un invitado pasa al login; lo cargado sin cuenta se sube al crearla.
  const requestSignIn = () => {
    // Con cuenta (sesión vencida) lo pendiente ya quedó anotado a su nombre.
    if (guest) keepGuestDataOnSignIn();
    writeGuestFlag(false);
    setGuest(false);
    setAuthMode('signIn');
    setScreen('auth');
    void auth.refresh();
  };

  return (
    <div
      className={`app-shell ${showCoach ? 'has-coach' : ''} ${
        activeTab === 'hoy' && store.activeSession ? 'in-session' : ''
      }`}
    >
      {signedIn && <SyncPill status={sync.status} language={language} />}
      <main className="app-main">
        {store.storageWarning && (
          <div
            className="glass-card-compact row-center text-xs"
            style={{
              borderColor: 'var(--warning-border)',
              background: 'var(--warning-bg)',
              color: 'var(--warning)',
            }}
          >
            <AlertTriangle size={16} />
            <span>{nav.storageWarning}</span>
          </div>
        )}

        <ErrorBoundary key={activeTab}>
        <Suspense fallback={<div className="screen-loading" aria-busy="true" />}>
        {activeTab === 'hoy' && (
          <HoyScreen
            store={store}
            language={language}
            preselectedDayId={preselectedDayId}
            onClearPreselectedDay={() => setPreselectedDayId(null)}
            onResumeOnboarding={resumeOnboarding}
            onRequestSignIn={guest && !signedIn ? requestSignIn : undefined}
          />
        )}
        {activeTab === 'rutina' && (
          <RutinaScreen store={store} language={language} onStartDay={handleStartDayFromRoutine} />
        )}
        {activeTab === 'ejercicios' && <EjerciciosScreen store={store} language={language} />}
        {activeTab === 'progreso' && <ProgresoScreen store={store} language={language} />}
        {activeTab === 'cuerpo' && (
          <CuerpoScreen
            store={store}
            language={language}
            studyAvailable={studyAvailable}
            guest={!signedIn}
          />
        )}
        {activeTab === 'perfil' && (
          <PerfilScreen
            store={store}
            language={language}
            accountEmail={signedIn ? auth.user?.email ?? null : null}
            onSignOut={signedIn ? () => void handleSignOut() : undefined}
            onShowLanding={() => setViewLanding(true)}
            onResumeOnboarding={resumeOnboarding}
          />
        )}
        </Suspense>
        </ErrorBoundary>
      </main>

      {showCoach && (
        <ErrorBoundary silent>
        <Suspense fallback={null}>
          <LazyVoiceCoachButton
            store={store}
            language={language}
            onRequestSignIn={requestSignIn}
          />
        </Suspense>
        </ErrorBoundary>
      )}

      <nav className="bottom-nav" aria-label={nav.aria}>
        {NAV_ITEMS.map(({ id, Icon }) => {
          const label = nav.tabs[id];
          const isActive = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              className={`nav-item ${isActive ? 'active' : ''}`}
              aria-current={isActive ? 'page' : undefined}
              onClick={() => openTab(id)}
            >
              <Icon size={18} strokeWidth={isActive ? 2.2 : 1.9} aria-hidden="true" />
              <span>{label}</span>
              {id === 'hoy' && store.activeSession && (
                <span className="nav-live-dot" aria-label={nav.liveSession} />
              )}
            </button>
          );
        })}
      </nav>
    </div>
  );
}

const GUEST_KEY = 'gymcito_guest_v1';

/** El enlace vuelve con `?token=` o, si venció, con `?error=INVALID_TOKEN`; lo lee AuthScreen. */
function hasResetLink(): boolean {
  const params = new URLSearchParams(window.location.search);
  return Boolean(params.get('token')) || params.get('error') === 'INVALID_TOKEN';
}

function readGuestFlag(): boolean {
  try {
    return localStorage.getItem(GUEST_KEY) === '1';
  } catch {
    return false;
  }
}

function writeGuestFlag(value: boolean) {
  try {
    if (value) localStorage.setItem(GUEST_KEY, '1');
    else localStorage.removeItem(GUEST_KEY);
  } catch {
    // ignore
  }
}

/** Estado de la sincronización con la nube, discreto arriba a la derecha. */
function SyncPill({ status, language }: { status: SyncStatus; language: AppLanguage }) {
  const es = language === 'es';
  if (status === 'idle' || status === 'loading') return null;
  const label =
    status === 'saving'
      ? es ? 'Guardando…' : 'Saving…'
      : status === 'saved'
        ? es ? 'Guardado en tu cuenta' : 'Saved to your account'
        : status === 'offline'
          ? es ? 'Sin conexión: se sube después' : 'Offline: will sync later'
          : es ? 'No se pudo guardar; reintento' : "Couldn't save; will retry";
  const Icon = status === 'offline' || status === 'error' ? CloudOff : Cloud;
  return (
    <div className="sync-pill" role="status" aria-live="polite">
      <Icon size={13} />
      <span>{label}</span>
    </div>
  );
}

export default App;
