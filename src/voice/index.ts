import { lazy } from 'react';

export type { VoiceCoachButtonProps } from './VoiceCoachButton';

/**
 * Versión diferida del botón: el SDK de ElevenLabs (WebRTC) pesa unos cientos de kB y así no
 * entra en la carga inicial. Usarlo dentro de <Suspense fallback={null}>.
 */
export const LazyVoiceCoachButton = lazy(() => import('./VoiceCoachButton'));
