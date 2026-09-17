import { useCallback, useEffect, useReducer, useRef, useState } from 'react';

import { AiError, getTalkClient, type TalkSessionInput } from '@/ai';
import type { ExerciseWithModel } from '@/db';
import { useSettings } from '@/features/settings/useSettings';
import { t } from '@/i18n';
import { appVersion } from '@/lib/version';
import { log } from '@/lib/log';

import { initialTalk, reduceTalk, type TalkState } from './talkMachine';
import { pickTransport, type Transport } from './transport';

const DEFAULT_MAX_SECONDS = 240;
/** Après « Terminer », temps laissé au partenaire pour dire son retour avant de couper net. */
const FEEDBACK_TIMEOUT_MS = 45_000;

const FEEDBACK_INSTRUCTIONS =
  "L'utilisateur termine la conversation. Sors de ton rôle. En français, en trois phrases courtes, donne-lui un retour concret sur sa prestation orale : ce qui était fluide, ce qui accrochait (prononciation, vocabulaire ou structure), une chose précise à travailler. Termine par un mot d'encouragement, puis tais-toi.";

const VOICES = ['female', 'male', 'custom'] as const;
type VoiceGender = (typeof VOICES)[number];
const asVoice = (v: string): VoiceGender =>
  (VOICES as readonly string[]).includes(v) ? (v as VoiceGender) : 'female';

export interface Talk {
  state: TalkState;
  elapsedMs: number;
  /** Secondes restantes avant la coupure automatique. */
  secondsLeft: number;
  muted: boolean;
  toggleMute: () => void;
  /** Coupe la parole du partenaire (sa réponse en cours est annulée). */
  interrupt: () => void;
  /** Termine : avec un retour dit à voix haute, ou net. */
  end: (withFeedback: boolean) => void;
}

/**
 * Conversation en direct avec le partenaire (OpenAI Realtime) : clé éphémère via le proxy, puis
 * connexion directe — WebRTC quand la build l'embarque, WebSocket + expo-audio sinon (Expo Go).
 * Le transport émet les événements que `reduceTalk` traduit en état d'écran.
 */
export function useTalk(exercise: ExerciseWithModel | null): Talk {
  const { settings } = useSettings();
  const [state, dispatch] = useReducer(reduceTalk, initialTalk);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [maxSeconds, setMaxSeconds] = useState(DEFAULT_MAX_SECONDS);
  const [muted, setMuted] = useState(false);

  const transport = useRef<Transport | null>(null);
  const startedAt = useRef<number | null>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const teardown = useCallback(() => {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    transport.current?.close();
    transport.current = null;
  }, []);

  // Connexion au montage ; une seule conversation par montage de l'écran.
  useEffect(() => {
    if (!exercise) return;
    let cancelled = false;
    const talk = getTalkClient({ deviceId: settings.deviceId, appVersion: appVersion() });
    const input: TalkSessionInput = {
      title: exercise.title,
      kind: exercise.kind,
      context: exercise.contextRaw,
      modelText: exercise.currentVersion?.text,
      targetLanguage: exercise.language,
      accent: exercise.accent,
      voice: asVoice(exercise.voice),
      voiceHint: settings.voice === 'custom' ? (settings.voiceCustom ?? undefined) : undefined,
    };
    const onEvent: Parameters<typeof pickTransport>[0] = (e) => {
      if (cancelled) return;
      if (e.type === 'local.connected') startedAt.current = Date.now();
      dispatch(e);
    };

    (async () => {
      try {
        const session = await talk.mint(input);
        if (cancelled) return;
        setMaxSeconds(session.maxSeconds || DEFAULT_MAX_SECONDS);
        const tr = pickTransport(onEvent);
        transport.current = tr;
        await tr.connect(session);
      } catch (e) {
        if (cancelled) return;
        (e instanceof AiError ? log.handled : log.error)(e, { where: 'talk.start' });
        const message =
          e instanceof AiError
            ? e.code === 'invalid' && e.message
              ? e.message
              : t(`create.aiError_${e.code}`)
            : /permission|denied|NotAllowed/i.test(String((e as Error).message))
              ? t('create.micDenied')
              : t('talk.errorGeneric');
        dispatch({ type: 'local.failed', message });
      }
    })();

    return () => {
      cancelled = true;
      teardown();
    };
    // Une conversation par entraînement ouvert ; les réglages sont lus au démarrage.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [exercise?.id]);

  // Chronomètre et coupure automatique.
  useEffect(() => {
    if (state.status !== 'live' && state.status !== 'closing') return;
    const id = setInterval(() => {
      if (startedAt.current) setElapsedMs(Date.now() - startedAt.current);
    }, 250);
    return () => clearInterval(id);
  }, [state.status]);

  const end = useCallback(
    (withFeedback: boolean) => {
      if (state.status !== 'live') return;
      if (withFeedback && transport.current) {
        transport.current.requestFeedback(FEEDBACK_INSTRUCTIONS);
        dispatch({ type: 'local.closing', withFeedback: true });
        closeTimer.current = setTimeout(
          () => dispatch({ type: 'local.ended' }),
          FEEDBACK_TIMEOUT_MS,
        );
      } else {
        dispatch({ type: 'local.closing', withFeedback: false });
      }
    },
    [state.status],
  );

  useEffect(() => {
    if (state.status === 'live' && elapsedMs >= maxSeconds * 1000) end(true);
  }, [elapsedMs, end, maxSeconds, state.status]);

  // Fin ou erreur : on libère le micro et la connexion.
  useEffect(() => {
    if (state.status === 'ended' || state.status === 'error') teardown();
  }, [state.status, teardown]);

  const toggleMute = useCallback(() => {
    setMuted((m) => {
      transport.current?.setMuted(!m);
      return !m;
    });
  }, []);

  const interrupt = useCallback(() => transport.current?.interrupt(), []);

  return {
    state,
    elapsedMs,
    secondsLeft: Math.max(0, Math.ceil(maxSeconds - elapsedMs / 1000)),
    muted,
    toggleMute,
    interrupt,
    end,
  };
}
