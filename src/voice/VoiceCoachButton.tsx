import { useEffect, useRef, useState, type FormEvent } from 'react';
import { flushSync } from 'react-dom';
import { Keyboard, Loader2, LogIn, Mic, MicOff, SendHorizontal, Square, TriangleAlert, X } from 'lucide-react';
import type { GymStore } from '../store/useGymStore';
import type { AppLanguage } from '../types/gym';
import { useVoiceCoach, type CoachMode, type VoiceErrorCode, type VoiceStatus } from './useVoiceCoach';
import { preloadVoiceSdkWhenIdle } from './voiceSdk';
import { hasFreshVoiceCredential, prefetchVoiceCredential, type CredentialMode } from './voiceToken';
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
    write: 'Escribir',
    writeLabel: 'Escribirle al coach (sin micrófono)',
    status: {
      idle: 'Tocá y contame qué hiciste',
      connecting: 'Conectando…',
      listening: 'Te escucho',
      speaking: 'Hablando…',
    } satisfies Record<VoiceStatus, string>,
    textStatus: {
      idle: 'Escribile al coach',
      connecting: 'Conectando…',
      listening: 'Escribí tu mensaje',
      speaking: 'El coach está respondiendo…',
    } satisfies Record<VoiceStatus, string>,
    textBadge: 'Texto',
    hint: 'Ej.: "Hice press de pecho, 3 series de 10 con 40 kilos"',
    textHint: 'Ej.: "3 de 10 con 40 en press de pecho" o "¿con cuánto hice remo la última vez?"',
    placeholder: 'Escribile al coach…',
    placeholderVoice: 'O escribí acá…',
    send: 'Enviar',
    mute: 'Silenciar micrófono',
    unmute: 'Activar micrófono',
    muted: 'Micrófono silenciado',
    signedOut: 'Iniciá sesión para usar el coach',
    signIn: 'Iniciar sesión',
    noBackend: 'El coach necesita la app con cuenta (no anda en modo local).',
    unsupported: 'Este navegador no deja usar el micrófono acá. Podés escribirle al coach.',
    close: 'Cerrar',
    you: 'Vos',
    coach: 'Coach',
    typed: 'escrito',
    errors: {
      mic_denied:
        'No tengo permiso para el micrófono. Habilitalo en los permisos del sitio, en el navegador, o tocá "Escribir".',
      no_mic: 'No encontré un micrófono en este dispositivo. Podés tocar "Escribir".',
      mic_busy: 'Otra app está usando el micrófono (¿una llamada?). Cerrala y probá de nuevo, o tocá "Escribir".',
      offline: 'Estás sin conexión. El coach necesita internet; podés seguir cargando con los botones.',
      signed_out: 'Iniciá sesión para usar el coach.',
      no_backend: 'El coach necesita la app con cuenta (no anda en modo local).',
      unsupported: 'Este navegador no deja usar el micrófono acá. Podés tocar "Escribir".',
      rate_limited: 'Usaste mucho el coach en poco tiempo. Esperá unos minutos.',
      token_failed: 'No pude conectar con el coach. Probá de nuevo en un momento.',
      connection_failed: 'No pude conectar con el coach. Revisá la conexión y probá de nuevo.',
      dropped: 'Se cortó la conversación. Tocá el micrófono o "Escribir" para seguir.',
      ended: 'La conversación terminó. Lo que cargaste quedó guardado; tocá el micrófono o "Escribir" para seguir.',
      send_failed: 'No pude mandar el mensaje. Probá de nuevo.',
    } satisfies Record<VoiceErrorCode, string>,
  },
  en: {
    start: 'Talk to the coach',
    stop: 'End conversation',
    write: 'Type',
    writeLabel: 'Type to the coach (no microphone)',
    status: {
      idle: 'Tap and tell me what you did',
      connecting: 'Connecting…',
      listening: 'Listening',
      speaking: 'Speaking…',
    } satisfies Record<VoiceStatus, string>,
    textStatus: {
      idle: 'Type to the coach',
      connecting: 'Connecting…',
      listening: 'Type your message',
      speaking: 'The coach is replying…',
    } satisfies Record<VoiceStatus, string>,
    textBadge: 'Text',
    hint: 'E.g. "I did chest press, 3 sets of 10 with 40 kilos"',
    textHint: 'E.g. "3 of 10 with 40 on chest press" or "what did I lift on rows last time?"',
    placeholder: 'Message the coach…',
    placeholderVoice: 'Or type here…',
    send: 'Send',
    mute: 'Mute microphone',
    unmute: 'Unmute microphone',
    muted: 'Microphone muted',
    signedOut: 'Sign in to use the coach',
    signIn: 'Sign in',
    noBackend: 'The coach needs the app with an account (not available in local mode).',
    unsupported: "This browser won't allow the microphone here. You can type to the coach.",
    close: 'Close',
    you: 'You',
    coach: 'Coach',
    typed: 'typed',
    errors: {
      mic_denied: 'No microphone permission. Allow it in your browser\'s site permissions, or tap "Type".',
      no_mic: 'No microphone found on this device. You can tap "Type".',
      mic_busy: 'Another app is using the microphone (a call?). Close it and try again, or tap "Type".',
      offline: "You're offline. The coach needs internet; you can keep logging with the buttons.",
      signed_out: 'Sign in to use the coach.',
      no_backend: 'The coach needs the app with an account (not available in local mode).',
      unsupported: "This browser won't allow the microphone here. You can tap \"Type\".",
      rate_limited: 'Too many coach sessions in a short time. Wait a few minutes.',
      token_failed: "Couldn't reach the coach. Try again in a moment.",
      connection_failed: "Couldn't connect to the coach. Check your connection and try again.",
      dropped: 'The conversation dropped. Tap the mic or "Type" to continue.',
      ended: 'The conversation ended. What you logged is saved; tap the mic or "Type" to continue.',
      send_failed: "Couldn't send the message. Try again.",
    } satisfies Record<VoiceErrorCode, string>,
  },
} as const;

/** Botón grande de micrófono (y "Escribir") para hablarle o escribirle al coach mientras entrenás. */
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
  const { status, active, connected, availability, error, lines, mode, micMuted } = voice;
  const transcriptRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState('');
  /** Lo que escribió mientras conectaba: se manda apenas conecta. */
  const queuedRef = useRef<string | null>(null);

  useEffect(() => {
    const el = transcriptRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [lines]);

  // Precarga: SDK en un momento libre y un token listo para el primer toque.
  const canUse = availability === 'ready' || availability === 'unsupported';
  useEffect(() => {
    if (!canUse) return;
    const cancelSdk = preloadVoiceSdkWhenIdle();
    // Voz y texto usan credenciales distintas (WebRTC / WebSocket): se piden las dos.
    const id = window.setTimeout(() => {
      void prefetchVoiceCredential('voice', 'montaje');
      void prefetchVoiceCredential('text', 'montaje');
    }, 300);
    return () => {
      cancelSdk();
      window.clearTimeout(id);
    };
  }, [canUse]);

  const warmUp = (m: CredentialMode) => {
    if (canUse && !active && !hasFreshVoiceCredential(m)) void prefetchVoiceCredential(m, 'pointerdown');
  };

  // Mensaje escrito mientras conectaba: se manda al conectar.
  useEffect(() => {
    const pending = queuedRef.current;
    if (!pending || (active && !connected)) return;
    queuedRef.current = null;
    // Si no conectó o no salió, vuelve al campo: lo escrito no se pierde.
    if (!connected || !voice.sendText(pending)) setDraft((d) => (d ? `${pending} ${d}` : pending));
  }, [active, connected, voice]);

  const signedOutOrLocal = availability === 'signed_out' || availability === 'no_backend';
  const micBlocked = signedOutOrLocal || availability === 'unsupported';
  const blockedText =
    availability === 'signed_out'
      ? t.signedOut
      : availability === 'no_backend'
        ? t.noBackend
        : availability === 'unsupported'
          ? t.unsupported
          : null;

  const textMode = mode === 'text';
  const statusText = (textMode ? t.textStatus : t.status)[status];
  const showComposer = active && (textMode || connected);
  const showPanel = active || Boolean(error) || lines.length > 0;
  const Icon =
    status === 'connecting' && !textMode
      ? Loader2
      : active
        ? Square
        : micBlocked
          ? MicOff
          : error && error !== 'ended'
            ? TriangleAlert
            : Mic;

  const startText = () => {
    if (signedOutOrLocal) {
      void voice.refreshAvailability();
      return;
    }
    // flushSync: el campo aparece en este mismo toque y se le puede dar foco (en iOS el teclado
    // solo se abre si el foco llega dentro del gesto del usuario).
    flushSync(() => {
      void voice.start('text');
    });
    inputRef.current?.focus();
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text) return;
    if (!connected) {
      queuedRef.current = queuedRef.current ? `${queuedRef.current}. ${text}` : text;
      setDraft('');
      return;
    }
    if (voice.sendText(text)) setDraft('');
  };

  const startOrStop = (requested: CoachMode) => {
    if (requested === 'voice' && micBlocked && !active) {
      void voice.refreshAvailability();
      return;
    }
    voice.toggle(requested);
  };

  return (
    <div
      className={['voice-coach', `voice-coach--${variant}`, `is-${status}`, textMode ? 'is-text' : '', className]
        .filter(Boolean)
        .join(' ')}
    >
      {showPanel && (
        <div className="voice-coach__panel">
          <div className="voice-coach__panel-head">
            <span className={`voice-coach__dot is-${status}`} aria-hidden="true" />
            <span className="voice-coach__status" role="status">
              {micMuted && !textMode && connected ? t.muted : statusText}
            </span>
            {textMode && active && <span className="voice-coach__badge">{t.textBadge}</span>}
            {active && !textMode && connected && (
              <button
                type="button"
                className={`voice-coach__iconbtn ${micMuted ? 'is-on' : ''}`}
                onClick={voice.toggleMic}
                aria-label={micMuted ? t.unmute : t.mute}
                title={micMuted ? t.unmute : t.mute}
              >
                {micMuted ? <MicOff size={18} /> : <Mic size={18} />}
              </button>
            )}
            {!active && (
              <button
                type="button"
                className="voice-coach__iconbtn"
                onClick={() => {
                  voice.clearError();
                  voice.clearTranscript();
                }}
                aria-label={t.close}
              >
                <X size={18} />
              </button>
            )}
          </div>

          {error && <p className="voice-coach__error" role="alert">{t.errors[error]}</p>}

          {lines.length > 0 ? (
            <div className="voice-coach__transcript" ref={transcriptRef} aria-live="polite">
              {lines.map((line) => (
                <p key={line.id} className={`voice-coach__line is-${line.role}`}>
                  <span className="voice-coach__who">
                    {line.role === 'user' ? t.you : t.coach}
                    {line.typed ? <span className="voice-coach__typed"> · {t.typed}</span> : null}
                  </span>
                  {line.text}
                </p>
              ))}
            </div>
          ) : (
            active && <p className="voice-coach__hint">{textMode ? t.textHint : t.hint}</p>
          )}

          {showComposer && (
            <form className="voice-coach__composer" onSubmit={submit}>
              <input
                ref={inputRef}
                className="voice-coach__input"
                type="text"
                inputMode="text"
                enterKeyHint="send"
                autoComplete="off"
                autoCorrect="on"
                value={draft}
                onChange={(e) => {
                  setDraft(e.target.value);
                  voice.notifyTyping();
                }}
                placeholder={textMode ? t.placeholder : t.placeholderVoice}
                aria-label={textMode ? t.placeholder : t.placeholderVoice}
                maxLength={500}
              />
              <button
                type="submit"
                className="btn btn-primary voice-coach__send"
                disabled={!draft.trim()}
                aria-label={t.send}
                title={t.send}
              >
                {status === 'connecting' && draft.trim() ? (
                  <Loader2 size={20} className="voice-coach__spin" />
                ) : (
                  <SendHorizontal size={20} />
                )}
              </button>
            </form>
          )}
        </div>
      )}

      {blockedText && !active ? (
        <div className="voice-coach__blocked">
          <span>{blockedText}</span>
          {availability === 'signed_out' && onRequestSignIn && (
            <button type="button" className="voice-coach__signin" onClick={onRequestSignIn}>
              <LogIn size={16} /> {t.signIn}
            </button>
          )}
        </div>
      ) : null}

      <div className="voice-coach__controls">
        {!active && (
          <button
            type="button"
            className="voice-coach__write"
            onPointerDown={() => warmUp('text')}
            onClick={startText}
            aria-label={signedOutOrLocal && blockedText ? blockedText : t.writeLabel}
            title={t.writeLabel}
            disabled={availability === 'checking'}
          >
            <Keyboard size={20} aria-hidden="true" />
            <span>{t.write}</span>
          </button>
        )}
        <button
          type="button"
          className="voice-coach__mic"
          onPointerDown={() => warmUp('voice')}
          onClick={() => startOrStop('voice')}
          aria-label={active ? t.stop : micBlocked && blockedText ? blockedText : t.start}
          title={active ? t.stop : t.start}
          disabled={availability === 'checking'}
        >
          <span className="voice-coach__ring" aria-hidden="true" />
          <Icon size={30} className={status === 'connecting' && !textMode ? 'voice-coach__spin' : undefined} />
        </button>
      </div>
    </div>
  );
}

export default VoiceCoachButton;
