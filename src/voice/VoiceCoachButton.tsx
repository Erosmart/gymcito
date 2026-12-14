import { useEffect, useRef } from 'react';
import { Loader2, LogIn, Mic, MicOff, Square, TriangleAlert, X } from 'lucide-react';
import type { GymStore } from '../store/useGymStore';
import type { AppLanguage } from '../types/gym';
import { useVoiceCoach, type VoiceErrorCode, type VoiceStatus } from './useVoiceCoach';
import './voiceCoach.css';

export interface VoiceCoachButtonProps {
  /** El store de la app (lo que devuelve useGymStore()). Las herramientas de voz escriben acá. */
  store: GymStore;
  /** Idioma de la interfaz y de la conversación. */
  language: AppLanguage;
  /** Nombre para saludar; si no, usa store.state.profile.name. */
  userName?: string;
  /**
   * 'floating' (por defecto): botón redondo fijo abajo a la derecha, arriba de la barra de
   * navegación. 'inline': ocupa su lugar en el flujo de la pantalla.
   */
  variant?: 'floating' | 'inline';
  /** Se llama cuando el usuario toca "Iniciar sesión" estando sin sesión. */
  onRequestSignIn?: () => void;
  className?: string;
}

const COPY = {
  es: {
    start: 'Hablarle al coach',
    stop: 'Terminar conversación',
    status: {
      idle: 'Tocá y contame qué hiciste',
      connecting: 'Conectando…',
      listening: 'Te escucho',
      speaking: 'Hablando…',
    } satisfies Record<VoiceStatus, string>,
    hint: 'Ej.: "Hice press de pecho, 3 series de 10 con 40 kilos"',
    signedOut: 'Iniciá sesión para usar la voz',
    signIn: 'Iniciar sesión',
    noBackend: 'La voz necesita la app con cuenta (no anda en modo local).',
    unsupported: 'Este navegador no deja usar el micrófono acá. Probá con Chrome y https.',
    close: 'Cerrar',
    you: 'Vos',
    coach: 'Coach',
    errors: {
      mic_denied:
        'No tengo permiso para el micrófono. Habilitalo en el candado de la barra de direcciones y probá de nuevo.',
      no_mic: 'No encontré un micrófono en este dispositivo.',
      offline: 'Estás sin conexión. La voz necesita internet; podés seguir cargando con los botones.',
      signed_out: 'Iniciá sesión para usar la voz.',
      no_backend: 'La voz necesita la app con cuenta (no anda en modo local).',
      unsupported: 'Este navegador no deja usar el micrófono acá. Probá con Chrome y https.',
      rate_limited: 'Usaste mucho la voz en poco tiempo. Esperá un par de minutos.',
      token_failed: 'No pude conectar con el coach. Probá de nuevo en un momento.',
      connection_failed: 'No pude conectar con el coach. Revisá la conexión y probá de nuevo.',
      dropped: 'Se cortó la conversación. Tocá el micrófono para seguir.',
    } satisfies Record<VoiceErrorCode, string>,
  },
  en: {
    start: 'Talk to the coach',
    stop: 'End conversation',
    status: {
      idle: 'Tap and tell me what you did',
      connecting: 'Connecting…',
      listening: 'Listening',
      speaking: 'Speaking…',
    } satisfies Record<VoiceStatus, string>,
    hint: 'E.g. "I did chest press, 3 sets of 10 with 40 kilos"',
    signedOut: 'Sign in to use voice',
    signIn: 'Sign in',
    noBackend: 'Voice needs the app with an account (not available in local mode).',
    unsupported: "This browser won't allow the microphone here. Try Chrome over https.",
    close: 'Close',
    you: 'You',
    coach: 'Coach',
    errors: {
      mic_denied:
        'No microphone permission. Allow it from the lock icon in the address bar and try again.',
      no_mic: 'No microphone found on this device.',
      offline: "You're offline. Voice needs internet; you can keep logging with the buttons.",
      signed_out: 'Sign in to use voice.',
      no_backend: 'Voice needs the app with an account (not available in local mode).',
      unsupported: "This browser won't allow the microphone here. Try Chrome over https.",
      rate_limited: 'Too many voice sessions in a short time. Wait a couple of minutes.',
      token_failed: "Couldn't reach the coach. Try again in a moment.",
      connection_failed: "Couldn't connect to the coach. Check your connection and try again.",
      dropped: 'The conversation dropped. Tap the mic to continue.',
    } satisfies Record<VoiceErrorCode, string>,
  },
} as const;

/** Botón grande de micrófono para hablarle al coach mientras entrenás. */
export function VoiceCoachButton({
  store,
  language,
  userName,
  variant = 'floating',
  onRequestSignIn,
  className,
}: VoiceCoachButtonProps) {
  const t = COPY[language] ?? COPY.es;
  const voice = useVoiceCoach(store, language, userName);
  const { status, active, availability, error, lines } = voice;
  const transcriptRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = transcriptRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [lines]);

  const blocked =
    availability === 'signed_out' || availability === 'no_backend' || availability === 'unsupported';
  const blockedText =
    availability === 'signed_out'
      ? t.signedOut
      : availability === 'no_backend'
        ? t.noBackend
        : availability === 'unsupported'
          ? t.unsupported
          : null;

  const showPanel = active || Boolean(error) || lines.length > 0;
  const Icon =
    status === 'connecting' ? Loader2 : active ? Square : blocked ? MicOff : error ? TriangleAlert : Mic;

  return (
    <div
      className={['voice-coach', `voice-coach--${variant}`, `is-${status}`, className]
        .filter(Boolean)
        .join(' ')}
    >
      {showPanel && (
        <div className="voice-coach__panel" role="status" aria-live="polite">
          <div className="voice-coach__panel-head">
            <span className={`voice-coach__dot is-${status}`} aria-hidden="true" />
            <span className="voice-coach__status">{t.status[status]}</span>
            {!active && (
              <button
                type="button"
                className="voice-coach__close"
                onClick={() => {
                  voice.clearError();
                }}
                aria-label={t.close}
              >
                <X size={18} />
              </button>
            )}
          </div>

          {error && <p className="voice-coach__error">{t.errors[error]}</p>}

          {lines.length > 0 ? (
            <div className="voice-coach__transcript" ref={transcriptRef}>
              {lines.map((line) => (
                <p key={line.id} className={`voice-coach__line is-${line.role}`}>
                  <span className="voice-coach__who">{line.role === 'user' ? t.you : t.coach}</span>
                  {line.text}
                </p>
              ))}
            </div>
          ) : (
            active && <p className="voice-coach__hint">{t.hint}</p>
          )}
        </div>
      )}

      {blocked && !active ? (
        <div className="voice-coach__blocked">
          <span>{blockedText}</span>
          {availability === 'signed_out' && onRequestSignIn && (
            <button type="button" className="voice-coach__signin" onClick={onRequestSignIn}>
              <LogIn size={16} /> {t.signIn}
            </button>
          )}
        </div>
      ) : null}

      <button
        type="button"
        className="voice-coach__mic"
        onClick={() => {
          if (blocked && !active) {
            void voice.refreshAvailability();
            return;
          }
          voice.toggle();
        }}
        aria-pressed={active}
        aria-label={active ? t.stop : blocked && blockedText ? blockedText : t.start}
        title={active ? t.stop : t.start}
        disabled={availability === 'checking'}
      >
        <span className="voice-coach__ring" aria-hidden="true" />
        <Icon size={30} className={status === 'connecting' ? 'voice-coach__spin' : undefined} />
      </button>
    </div>
  );
}

export default VoiceCoachButton;
