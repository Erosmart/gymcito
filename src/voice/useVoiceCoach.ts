import { useCallback, useEffect, useRef, useState } from 'react';
import { Conversation } from '@elevenlabs/client';
import { BACKEND_ENABLED, backend } from '../auth/backend';
import type { GymStore } from '../store/useGymStore';
import type { AppLanguage } from '../types/gym';
import { createClientTools, createVoiceToolMemory } from './clientTools';
import { buildCoachContext } from './coachContext';

export type VoiceStatus = 'idle' | 'connecting' | 'listening' | 'speaking';

/** Si se puede usar la voz antes de tocar el botón. */
export type VoiceAvailability = 'checking' | 'ready' | 'signed_out' | 'no_backend' | 'unsupported';

export type VoiceErrorCode =
  | 'mic_denied'
  | 'no_mic'
  | 'offline'
  | 'signed_out'
  | 'no_backend'
  | 'unsupported'
  | 'rate_limited'
  | 'token_failed'
  | 'connection_failed'
  | 'dropped';

export interface TranscriptLine {
  id: string;
  role: 'user' | 'agent';
  text: string;
}

type ActiveConversation = Awaited<ReturnType<typeof Conversation.startSession>>;

const MAX_LINES = 8;

function micSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    window.isSecureContext &&
    typeof navigator !== 'undefined' &&
    Boolean(navigator.mediaDevices?.getUserMedia)
  );
}

async function readAccessToken(): Promise<string | null> {
  if (!BACKEND_ENABLED) return null;
  try {
    const { data } = await backend().auth.getSession();
    return data?.session?.access_token ?? null;
  } catch {
    return null;
  }
}

/**
 * Coach de voz: abre una conversación con el agente de ElevenLabs (token pedido a /api/voice/token
 * con el JWT del usuario) y le da las herramientas que escriben en el store.
 */
export function useVoiceCoach(store: GymStore, language: AppLanguage, userName?: string) {
  const [status, setStatus] = useState<VoiceStatus>('idle');
  const [availability, setAvailability] = useState<VoiceAvailability>('checking');
  const [error, setError] = useState<VoiceErrorCode | null>(null);
  const [lines, setLines] = useState<TranscriptLine[]>([]);

  const storeRef = useRef(store);
  storeRef.current = store;
  const conversationRef = useRef<ActiveConversation | null>(null);
  const startingRef = useRef(false);
  const endedByUserRef = useRef(false);
  const memoryRef = useRef(createVoiceToolMemory());

  const checkAvailability = useCallback(async (): Promise<VoiceAvailability> => {
    let next: VoiceAvailability;
    if (!micSupported()) next = 'unsupported';
    else if (!BACKEND_ENABLED) next = 'no_backend';
    else next = (await readAccessToken()) ? 'ready' : 'signed_out';
    setAvailability(next);
    return next;
  }, []);

  useEffect(() => {
    void checkAvailability();
    const onFocus = () => void checkAvailability();
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [checkAvailability]);

  const pushLine = useCallback((role: TranscriptLine['role'], text: string) => {
    const clean = text.trim();
    if (!clean) return;
    setLines((prev) => [...prev, { id: `${Date.now()}-${prev.length}`, role, text: clean }].slice(-MAX_LINES));
  }, []);

  const stop = useCallback(async () => {
    endedByUserRef.current = true;
    const conv = conversationRef.current;
    conversationRef.current = null;
    setStatus('idle');
    if (conv) {
      try {
        await conv.endSession();
      } catch {
        // ya estaba cerrada
      }
    }
  }, []);

  const start = useCallback(async () => {
    if (startingRef.current || conversationRef.current) return;
    startingRef.current = true;
    endedByUserRef.current = false;
    setError(null);
    setStatus('connecting');

    const failWith = (code: VoiceErrorCode) => {
      setError(code);
      setStatus('idle');
    };

    try {
      if (!micSupported()) return failWith('unsupported');
      if (!BACKEND_ENABLED) return failWith('no_backend');
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return failWith('offline');

      const jwt = await readAccessToken();
      if (!jwt) {
        setAvailability('signed_out');
        return failWith('signed_out');
      }

      // Pedir el micrófono primero da un error claro si el usuario lo bloquea.
      try {
        const media = await navigator.mediaDevices.getUserMedia({ audio: true });
        media.getTracks().forEach((t) => t.stop());
      } catch (err) {
        const name = err instanceof DOMException ? err.name : '';
        return failWith(name === 'NotFoundError' || name === 'OverconstrainedError' ? 'no_mic' : 'mic_denied');
      }

      let token: string;
      try {
        const res = await fetch('/api/voice/token', {
          headers: { authorization: `Bearer ${jwt}` },
          cache: 'no-store',
        });
        if (res.status === 401) {
          setAvailability('signed_out');
          return failWith('signed_out');
        }
        if (res.status === 429) return failWith('rate_limited');
        if (!res.ok) return failWith('token_failed');
        const body = (await res.json()) as { token?: string };
        if (!body.token) return failWith('token_failed');
        token = body.token;
      } catch {
        return failWith(navigator.onLine === false ? 'offline' : 'token_failed');
      }

      const tools = createClientTools(() => storeRef.current, memoryRef.current, language);
      const name = userName?.trim() || storeRef.current.state.profile.name?.trim() || '';
      // El coach habla primero y propone el paso siguiente según el estado de hoy.
      const coach = buildCoachContext(
        { ...storeRef.current.state, profile: { ...storeRef.current.state.profile, name } },
        language
      );

      const conversation = await Conversation.startSession({
        conversationToken: token,
        connectionType: 'webrtc',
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
        },
        onConnect: () => setStatus('listening'),
        onModeChange: ({ mode }) => {
          if (conversationRef.current) setStatus(mode === 'speaking' ? 'speaking' : 'listening');
        },
        onMessage: ({ message, role }) => pushLine(role === 'user' ? 'user' : 'agent', message),
        onError: (message) => {
          console.warn('[voz]', message);
        },
        onDisconnect: (details) => {
          conversationRef.current = null;
          setStatus('idle');
          if (!endedByUserRef.current && details.reason === 'error') {
            setError(navigator.onLine === false ? 'offline' : 'dropped');
          }
        },
      });
      conversationRef.current = conversation;
      if (endedByUserRef.current) {
        // El usuario tocó "parar" mientras conectaba.
        conversationRef.current = null;
        await conversation.endSession();
        setStatus('idle');
      }
    } catch (err) {
      console.warn('[voz] no se pudo conectar', err);
      const name = err instanceof DOMException ? err.name : '';
      failWith(name === 'NotAllowedError' ? 'mic_denied' : navigator.onLine === false ? 'offline' : 'connection_failed');
    } finally {
      startingRef.current = false;
    }
  }, [language, pushLine, userName]);

  const toggle = useCallback(() => {
    if (conversationRef.current || startingRef.current) {
      void stop();
    } else {
      void start();
    }
  }, [start, stop]);

  // Si se va la conexión en plena charla, cortamos y avisamos.
  useEffect(() => {
    const onOffline = () => {
      if (conversationRef.current) {
        void stop().then(() => setError('offline'));
      }
    };
    window.addEventListener('offline', onOffline);
    return () => window.removeEventListener('offline', onOffline);
  }, [stop]);

  // Al desmontar, cerrar la conversación (libera el micrófono).
  useEffect(
    () => () => {
      const conv = conversationRef.current;
      conversationRef.current = null;
      if (conv) void conv.endSession().catch(() => undefined);
    },
    []
  );

  const clearError = useCallback(() => setError(null), []);

  return {
    status,
    active: status !== 'idle',
    availability,
    error,
    lines,
    start,
    stop,
    toggle,
    clearError,
    refreshAvailability: checkAvailability,
  };
}

export type VoiceCoach = ReturnType<typeof useVoiceCoach>;
