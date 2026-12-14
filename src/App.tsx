import { useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CalendarRange,
  Dumbbell,
  PlayCircle,
  TrendingUp,
} from 'lucide-react';
import { LandingPage } from './landing/LandingPage';
import { Onboarding } from './landing/Onboarding';
import { detectLanguage } from './landing/copy';
import { CuerpoScreen } from './screens/CuerpoScreen';
import { EjerciciosScreen } from './screens/EjerciciosScreen';
import { HoyScreen } from './screens/HoyScreen';
import { ProgresoScreen } from './screens/ProgresoScreen';
import { RutinaScreen } from './screens/RutinaScreen';
import { useGymStore } from './store/useGymStore';
import type { AppLanguage, TabId } from './types/gym';

const NAV_ITEMS: { id: TabId; label: string; Icon: typeof PlayCircle }[] = [
  { id: 'hoy', label: 'Hoy', Icon: PlayCircle },
  { id: 'rutina', label: 'Rutina', Icon: CalendarRange },
  { id: 'ejercicios', label: 'Ejercicios', Icon: Dumbbell },
  { id: 'progreso', label: 'Progreso', Icon: TrendingUp },
  { id: 'cuerpo', label: 'Cuerpo', Icon: Activity },
];

export function App() {
  const store = useGymStore();
  const [activeTab, setActiveTab] = useState<TabId>('hoy');
  const [preselectedDayId, setPreselectedDayId] = useState<string | null>(null);

  // Primer ingreso: landing -> onboarding -> app. Con el perfil ya creado se entra directo.
  // TODO(backend): reemplazar `onboardingDone` por la sesión de Amplify Auth (docs/03-BACKEND-AMPLIFY.md).
  const [showOnboarding, setShowOnboarding] = useState(false);
  const language: AppLanguage = detectLanguage(store.state.profile.language);

  const handleStartDayFromRoutine = (dayId: string) => {
    setPreselectedDayId(dayId);
    setActiveTab('hoy');
  };

  if (!store.state.profile.onboardingDone) {
    if (showOnboarding) {
      return (
        <Onboarding
          language={language}
          profile={store.state.profile}
          onBack={() => setShowOnboarding(false)}
          onDone={(patch) => store.updateProfile({ ...patch, onboardingDone: true })}
        />
      );
    }
    return (
      <LandingPage
        language={language}
        onToggleLanguage={() =>
          store.updateProfile({ language: language === 'es' ? 'en' : 'es' })
        }
        onStart={() => setShowOnboarding(true)}
      />
    );
  }

  return (
    <div className="app-shell">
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
            <span>{store.storageWarning}</span>
          </div>
        )}

        {activeTab === 'hoy' && (
          <HoyScreen
            store={store}
            preselectedDayId={preselectedDayId}
            onClearPreselectedDay={() => setPreselectedDayId(null)}
          />
        )}
        {activeTab === 'rutina' && (
          <RutinaScreen store={store} onStartDay={handleStartDayFromRoutine} />
        )}
        {activeTab === 'ejercicios' && <EjerciciosScreen store={store} />}
        {activeTab === 'progreso' && <ProgresoScreen store={store} />}
        {activeTab === 'cuerpo' && <CuerpoScreen store={store} />}
      </main>

      <nav className="bottom-nav" aria-label="Navegación principal">
        {NAV_ITEMS.map(({ id, label, Icon }) => {
          const isActive = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              className={`nav-item ${isActive ? 'active' : ''}`}
              onClick={() => setActiveTab(id)}
            >
              <Icon size={21} strokeWidth={isActive ? 2.4 : 1.9} />
              <span>{label}</span>
              {id === 'hoy' && store.activeSession && (
                <span className="nav-live-dot" aria-label="Sesión en curso" />
              )}
            </button>
          );
        })}
      </nav>
    </div>
  );
}

export default App;
