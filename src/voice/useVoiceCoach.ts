import { useCallback, useEffect, useRef, useState } from 'react';
import type { Conversation as ActiveConversation } from '@elevenlabs/client';
import { BACKEND_ENABLED } from '../auth/backend';
import type { GymStore } from '../store/useGymStore';
import type { AppLanguage } from '../types/gym';
import { createClientTools, createVoiceToolMemory } from './clientTools';
import { buildCoachContext } from './coachContext';
import { createVoiceTimer, voiceDebug } from './voiceDebug';
import { loadVoiceSdk } from './voiceSdk';
import { clearVoiceCredentials, readAccessToken, takeVoiceCredential } from './voiceToken';

export type VoiceStatus = 'idle' | 'connecting' | 'listening' | 'speaking';

/** Voz (micrófono + audio) o solo texto (sin micrófono). */
export type CoachMode = 'voice' | 'text';

/** Si se puede usar el coach antes de tocar el botón. 'unsupported' = sin micrófono (texto sí anda). */
export type VoiceAvailability = 'checking' | 'ready' | 'signed_out' | 'no_backend' | 'unsupported';

export type VoiceErrorCode =
  | 'mic_denied'
  | 'no_mic'
  | 'mic_busy'
  | 'offline'
  | 'signed_out'
  | 'no_backend'
  | 'unsupported'
  | 'rate_limited'
  | 'token_failed'
  | 'connection_failed'
  | 'dropped'
  | 'ended'
  | 'send_failed';

export interface TranscriptLine {
  id: string;
  role: 'user' | 'agent';
  text: string;
  /** Lo escribió (no lo dijo). */
  typed?: boolean;
}

const MAX_LINES = 12;

/**
 * Android: el SDK espera 3 s antes de conectar para que el sistema pase el audio a "modo
 * llamada". Ese cambio arranca cuando abrimos el micrófono, que ahora corre en paralelo con el
 * token; esperamos solo lo que falte para completar este margen desde que se abrió el micrófono.
 */
const ANDROID_AUDIO_SETTLE_MS = 1000;

function micSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    window.isSecureContext &&
    typeof navigator !== 'undefined' &&
    Boolean(navigator.mediaDevices?.getUserMedia)
  );
}

function isAndroid(): boolean {
  return typeof navigator !== 'undefined' && /android/i.test(navigator.userAgent);
}

type MicResult = { ok: true; stream: MediaStream; at: number } | { ok: false; error: VoiceErrorCode };

async function openMic(): Promise<MicResult> {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    return { ok: true, stream, at: performance.now() };
  } catch (err) {
    return { ok: false, error: micErrorCode(err) ?? 'mic_denied' };
  }
}

/** Qué pasó con el micrófono, o null si el error no es del micrófono. */
function micErrorCode(err: unknown): VoiceErrorCode | null {
  const name = err instanceof DOMException ? err.name : '';
  if (name === 'NotAllowedError') return 'mic_denied';
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return 'no_mic';
  // Lo tiene otra app (una llamada, por ejemplo): no es un problema de permisos.
  if (name === 'NotReadableError') return 'mic_busy';
  return null;
}

const stopStream = (stream: MediaStream | null | undefined) => stream?.getTracks().forEach((t) => t.stop());

/**
 * Coach: abre una conversación con el agente de ElevenLabs (token pedido a /api/voice/token con el
 * JWT del usuario) y le da las herramientas que escriben en el store. Puede ser por voz o solo
 * texto (botón "Escribir"); en la de voz también se puede escribir.
 */
export function useVoiceCoach(store: GymStore, language: AppLanguage, userName?: string) {
  const [status, setStatus] = useState<VoiceStatus>('idle');
  const [mode, setMode] = useState<CoachMode | null>(null);
  const [availability, setAvailability] = useState<VoiceAvailability>('checking');
  const [error, setError] = useState<VoiceErrorCode | null>(null);
  const [lines, setLines] = useState<TranscriptLine[]>([]);
  const [micMuted, setMicMutedState] = useState(false);

  const storeRef = useRef(store);
  storeRef.current = store;
  const conversationRef = useRef<ActiveConversation | null>(null);
  const startingRef = useRef(false);
  /**
   * Número de intento. Parar, desmontar o volver a empezar lo cambia: lo que llegue tarde de un
   * intento viejo no toca la pantalla ni deja el micrófono abierto.
   */
  const attemptRef = useRef(0);
  const memoryRef = useRef(createVoiceToolMemory());
  /** Textos escritos que el servidor puede devolver como transcripción: no duplicarlos. */
  const typedEchoRef = useRef<string[]>([]);

  const checkAvailability = useCallback(async (): Promise<VoiceAvailability> => {
    let next: VoiceAvailability;
    if (!BACKEND_ENABLED) next = 'no_backend';
    else {
      const { jwt, failed } = await readAccessToken();
      // Sin señal no se sabe: queda disponible y al tocar avisa que falta conexión.
      if (!jwt && !failed) next = 'signed_out';
      else next = micSupported() ? 'ready' : 'unsupported';
    }
    if (next === 'signed_out') clearVoiceCredentials();
    setAvailability(next);
    return next;
  }, []);

  useEffect(() => {
    void checkAvailability();
    const onFocus = () => void checkAvailability();
    window.addEventListener('focus', onFocus);
    window.addEventListener('online', onFocus);
    return () => {
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('online', onFocus);
    };
  }, [checkAvailability]);

  const pushLine = useCallback((role: TranscriptLine['role'], text: string, typed = false) => {
    const clean = text.trim();
    if (!clean) return;
    setLines((prev) =>
      [...prev, { id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, role, text: clean, typed }].slice(
        -MAX_LINES
      )
    );
  }, []);

  const stop = useCallback(async () => {
    attemptRef.current += 1;
    startingRef.current = false;
    const conv = conversationRef.current;
    conversationRef.current = null;
    setStatus('idle');
    setMode(null);
    setMicMutedState(false);
    if (conv) {
      try {
        await conv.endSession();
      } catch {
        // ya estaba cerrada
      }
    }
  }, []);

  const start = useCallback(
    async (requested: CoachMode = 'voice') => {
      if (startingRef.current || conversationRef.current) return;
      startingRef.current = true;
      attemptRef.current += 1;
      const attempt = attemptRef.current;
      const cancelled = () => attemptRef.current !== attempt;
      typedEchoRef.current = [];
      // Respuesta inmediata: el botón pasa a "Conectando…" y el panel se abre en este mismo render.
      setError(null);
      setMode(requested);
      setMicMutedState(false);
      setStatus('connecting');
      const textOnly = requested === 'text';
      const timer = createVoiceTimer(textOnly ? 'arranque texto' : 'arranque voz');

      let micStream: MediaStream | null = null;
      let micReleased = false;
      const releaseMic = () => {
        micReleased = true;
        stopStream(micStream);
        micStream = null;
      };
      // Si el permiso llega después de que otra cosa falló, se suelta en el momento.
      const openOwnMic = async () => {
        const mic = await openMic();
        if (mic.ok) {
          if (micReleased) stopStream(mic.stream);
          else micStream = mic.stream;
        }
        return mic;
      };
      const failWith = (code: VoiceErrorCode) => {
        releaseMic();
        if (cancelled()) return;
        setError(code);
        setStatus('idle');
        setMode(null);
        timer.done('falló');
      };

      try {
        if (!textOnly && !micSupported()) return failWith('unsupported');
        if (!BACKEND_ENABLED) return failWith('no_backend');
        if (typeof navigator !== 'undefined' && navigator.onLine === false) return failWith('offline');

        // Micrófono, token y SDK a la vez. El token suele estar ya pedido (prefetch) y el SDK
        // precargado; el micrófono no se pide en modo texto.
        let tokenCached = false;
        const [mic, token, sdk] = await Promise.all([
          textOnly ? Promise.resolve(null) : timer.time('mic', openOwnMic()),
          timer.time(
            'token',
            takeVoiceCredential(requested).then((r) => {
              if (r.ok) tokenCached = r.cached;
              return r;
            }),
            () => (tokenCached ? 'cache' : 'red')
          ),
          timer.time('sdk', loadVoiceSdk()),
        ]);

        // Tocó "parar" o cambió de pantalla mientras conectaba.
        if (cancelled()) return releaseMic();
        if (mic && !mic.ok) return failWith(mic.error); // el token queda sin usar: no se pierde nada
        if (!token.ok) {
          if (token.error === 'signed_out') {
            clearVoiceCredentials();
            setAvailability('signed_out');
          }
          return failWith(token.error);
        }

        const tools = createClientTools(() => storeRef.current, memoryRef.current, language);
        const name = userName?.trim() || storeRef.current.state.profile.name?.trim() || '';
        // El coach habla (o escribe) primero y propone el paso siguiente según el estado de hoy.
        const coach = buildCoachContext(
          { ...storeRef.current.state, profile: { ...storeRef.current.state.profile, name } },
          language
        );

        const androidDelay =
          mic && mic.ok && isAndroid()
            ? Math.max(0, Math.round(ANDROID_AUDIO_SETTLE_MS - (performance.now() - mic.at)))
            : 0;

        const connectStart = performance.now();
        // Voz: WebRTC con token. Texto: WebSocket con URL firmada (sin micrófono ni audio).
        const transport =
          token.credential.kind === 'signedUrl'
            ? { signedUrl: token.credential.signedUrl, connectionType: 'websocket' as const }
            : { conversationToken: token.credential.token, connectionType: 'webrtc' as const };
        const conversation = await sdk.Conversation.startSession({
          ...transport,
          textOnly,
          connectionDelay: { default: 0, android: androidDelay, ios: 0 },
          clientTools: tools,
          dynamicVariables: {
            user_name: name || (language === 'es' ? 'crack' : 'champ'),
            app_language: language,
            ...coach.dynamicVariables,
          },
          overrides: {
            agent: {
              language,
              firstMessage: coach.firstMessage,
            },
            ...(textOnly ? { conversation: { textOnly: true } } : {}),
          },
          onConversationCreated: (conv) => {
            if (!cancelled()) conversationRef.current = conv;
          },
          onConnect: () => {
            if (!cancelled()) setStatus('listening');
          },
          onModeChange: ({ mode: m }) => {
            if (!cancelled() && conversationRef.current) setStatus(m === 'speaking' ? 'speaking' : 'listening');
          },
          onMessage: ({ message, role }) => {
            if (cancelled()) return;
            if (role === 'user') {
              // Si el servidor devuelve lo que escribimos como transcripción, ya está en pantalla.
              const idx = typedEchoRef.current.indexOf(message.trim());
              if (idx >= 0) {
                typedEchoRef.current.splice(idx, 1);
                return;
              }
              memoryRef.current.userTurns += 1;
            } else if (textOnly) {
              setStatus('listening'); // ya contestó (ver sendText)
            }
            pushLine(role === 'user' ? 'user' : 'agent', message);
          },
          onError: (message) => {
            console.warn('[voz]', message);
          },
          onDisconnect: (details) => {
            voiceDebug(`desconectado: ${JSON.stringify(details).slice(0, 300)}`);
            if (cancelled()) return; // la cerró el usuario: stop() ya dejó todo en su lugar
            conversationRef.current = null;
            setStatus('idle');
            setMode(null);
            setMicMutedState(false);
            // 'agent': la cerró el servidor (por tiempo o por silencio). Se avisa para que no le
            // siga hablando a nadie.
            if (details.reason === 'error') setError(navigator.onLine === false ? 'offline' : 'dropped');
            else if (details.reason === 'agent') setError('ended');
          },
        });
        timer.mark('connect', connectStart, androidDelay ? `incluye ${androidDelay} ms de espera Android` : undefined);
        // El SDK ya abrió su propio micrófono: soltamos el nuestro (solo sirvió para el permiso y
        // para que Android pase a modo llamada mientras llegaba el token).
        releaseMic();
        if (cancelled()) await conversation.endSession();
        timer.done();
      } catch (err) {
        console.warn('[voz] no se pudo conectar', err);
        failWith(micErrorCode(err) ?? (navigator.onLine === false ? 'offline' : 'connection_failed'));
      } finally {
        if (!cancelled()) startingRef.current = false;
      }
    },
    [language, pushLine, userName]
  );

  /** Manda un mensaje escrito (en modo texto o en plena charla de voz). */
  const sendText = useCallback(
    (raw: string): boolean => {
      const text = raw.trim();
      const conv = conversationRef.current;
      if (!text || !conv) return false;
      try {
        conv.sendUserMessage(text);
      } catch (err) {
        console.warn('[voz] no se pudo enviar el texto', err);
        setError('send_failed');
        return false;
      }
      memoryRef.current.userTurns += 1;
      // En modo texto el SDK no avisa que el coach está pensando: se muestra hasta que contesta.
      if (conv.type === 'text') setStatus('speaking');
      typedEchoRef.current.push(text);
      if (typedEchoRef.current.length > 5) typedEchoRef.current.shift();
      pushLine('user', text, true);
      return true;
    },
    [pushLine]
  );

  /** Avisa que está escribiendo, para que el agente no lo interrumpa. */
  const notifyTyping = useCallback(() => {
    try {
      conversationRef.current?.sendUserActivity();
    } catch {
      // nada: es solo una pista para el agente
    }
  }, []);

  const toggleMic = useCallback(() => {
    const conv = conversationRef.current;
    if (!conv || conv.type !== 'voice') return;
    setMicMutedState((prev) => {
      const next = !prev;
      try {
        conv.setMicMuted(next);
      } catch {
        return prev;
      }
      return next;
    });
  }, []);

  const toggle = useCallback(
    (requested: CoachMode = 'voice') => {
      if (conversationRef.current || startingRef.current) {
        void stop();
      } else {
        void start(requested);
      }
    },
    [start, stop]
  );

  // Si se va la conexión en plena charla, cortamos y avisamos.
  useEffect(() => {
    const onOffline = () => {
      if (conversationRef.current) {
        setError('offline');
        void stop();
      }
    };
    window.addEventListener('offline', onOffline);
    return () => window.removeEventListener('offline', onOffline);
  }, [stop]);

  // Al desmontar, cerrar la conversación (libera el micrófono), también si todavía conectaba.
  useEffect(
    () => () => {
      attemptRef.current += 1;
      startingRef.current = false;
      const conv = conversationRef.current;
      conversationRef.current = null;
      if (conv) void conv.endSession().catch(() => undefined);
    },
    []
  );

  const clearError = useCallback(() => setError(null), []);
  const clearTranscript = useCallback(() => setLines([]), []);

  return {
    status,
    mode,
    active: status !== 'idle',
    connected: status === 'listening' || status === 'speaking',
    availability,
    error,
    lines,
    micMuted,
    start,
    stop,
    toggle,
    sendText,
    notifyTyping,
    toggleMic,
    clearError,
    clearTranscript,
    refreshAvailability: checkAvailability,
  };
}

export type VoiceCoach = ReturnType<typeof useVoiceCoach>;
