import { useRouter } from 'expo-router';
import { Check, PencilSimple, Sparkle } from 'phosphor-react-native';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';

import { AiError } from '@/ai';
import { estimateDurationSec } from '@/audio';
import { useAi } from '@/features/ai';
import { AiErrorCard } from '@/features/model/AiErrorCard';
import { HitArea } from '@/features/model/HitArea';
import { PlayerControls, ProgressLine } from '@/features/model/PlayerControls';
import { WordText } from '@/features/model/WordText';
import { useModelPlayback } from '@/features/model/useModelPlayback';
import { useSettings } from '@/features/settings/useSettings';
import { t } from '@/i18n';
import { log } from '@/lib/log';
import { useCreateFlow } from '@/store/createFlow';
import {
  BackRow,
  ListCard,
  PillButton,
  Screen,
  SegmentedControl,
  Skeleton,
  StepTitle,
  Text,
  useTheme,
  useToast,
  font,
} from '@/ui';

import { useNavigationLock } from './flowActions';
import { ModifySheet } from './ModifySheet';

/** Les mini-pilules (30 pt) reçoivent 7 pt de zone tactile de chaque côté : 44 pt au total. */
const PILL_SLOP = 7;
/** Hauteur minimale du champ d'édition quand le clavier est ouvert. */
const EDIT_MIN_HEIGHT = 96;
/** Respiration entre le bas du champ et le haut du clavier. */
const EDIT_KEYBOARD_GAP = 16;

/** Hauteur du clavier affiché (0 quand il est fermé). */
function useKeyboardHeight(): number {
  const [height, setHeight] = useState(0);
  useEffect(() => {
    const ios = Platform.OS === 'ios';
    const show = Keyboard.addListener(ios ? 'keyboardWillShow' : 'keyboardDidShow', (e) =>
      setHeight(e.endCoordinates.height),
    );
    const hide = Keyboard.addListener(ios ? 'keyboardWillHide' : 'keyboardDidHide', () =>
      setHeight(0),
    );
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return height;
}

/** Étape 2 — Modèle proposé (F-20 → F-26). */
export function ModelScreen() {
  const router = useRouter();
  const { palette } = useTheme();
  const { flash } = useToast();
  const ai = useAi();
  const { settings } = useSettings();
  const flow = useCreateFlow();
  const navigate = useNavigationLock();

  const [phase, setPhase] = useState<'idle' | 'generating' | 'modifying' | 'error'>(() =>
    useCreateFlow.getState().versions.length === 0 ? 'generating' : 'idle',
  );
  const [error, setError] = useState<AiError | Error | null>(null);
  /** Demande de modification qui a échoué : « Réessayer » la renvoie telle quelle. */
  const [failedInstruction, setFailedInstruction] = useState<string | null>(null);
  const [showModify, setShowModify] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');

  const setGenerated = useCreateFlow((s) => s.setGenerated);
  const current = flow.versions[flow.currentVersion] ?? null;
  const pb = useModelPlayback(current?.text ?? '');

  // Édition au clavier : le champ s'arrête au-dessus du clavier et défile en lui-même, pour
  // que le curseur et le bouton « Terminer » (juste au-dessus) restent visibles.
  const inputRef = useRef<TextInput>(null);
  const keyboardHeight = useKeyboardHeight();
  const { height: windowHeight } = useWindowDimensions();
  const [inputTop, setInputTop] = useState<number | null>(null);
  useEffect(() => {
    if (!editing || !keyboardHeight) return;
    inputRef.current?.measureInWindow((_x, y) => setInputTop(y));
  }, [editing, keyboardHeight]);
  const inputMaxHeight =
    editing && keyboardHeight && inputTop !== null
      ? Math.max(EDIT_MIN_HEIGHT, windowHeight - keyboardHeight - inputTop - EDIT_KEYBOARD_GAP)
      : undefined;

  const generate = useCallback(async () => {
    const start = useCreateFlow.getState();
    const context = start.contextPolished ?? start.contextText;
    const targetSeconds = start.maxSeconds;
    setPhase('generating');
    setError(null);
    setFailedInstruction(null);
    try {
      const out = await ai.generateModel({
        context,
        targetLanguage: settings.targetLanguage,
        accent: settings.accent,
        targetSeconds,
        voiceHint: settings.voice === 'custom' ? (settings.voiceCustom ?? undefined) : undefined,
      });
      // Contexte ou durée changés pendant l'appel (retour à l'étape 1) : texte périmé.
      const now = useCreateFlow.getState();
      if ((now.contextPolished ?? now.contextText) !== context || now.maxSeconds !== targetSeconds)
        return;
      setGenerated(out);
      setPhase('idle');
    } catch (e) {
      (e instanceof AiError ? log.handled : log.error)(e, { where: 'generateModel' });
      setError(e as Error);
      setPhase('error');
    }
  }, [ai, setGenerated, settings]);

  useEffect(() => {
    // Différé d'un tick : la génération démarre après le premier rendu.
    const id = setTimeout(() => {
      if (useCreateFlow.getState().versions.length === 0) void generate();
    }, 0);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /**
   * Valide le texte en cours d'édition (nouvelle version manuelle s'il a changé). Appelé avant
   * toute action qui lit le texte courant : sinon « Garder ce texte » ou « Demander une
   * modification » partaient avec l'ancien texte et la retouche était perdue.
   */
  const commitDraft = () => {
    if (!editing) return;
    setEditing(false);
    if (!current) return;
    const text = draft.trim();
    if (text && text !== current.text) {
      useCreateFlow.getState().addManual(text, estimateDurationSec(text));
      flash(t('create.modelEdited'));
    }
  };

  const modify = async (instruction: string) => {
    const base = useCreateFlow.getState();
    const source = base.versions[base.currentVersion];
    if (!source) return;
    setShowModify(false);
    pb.stop();
    setPhase('modifying');
    setError(null);
    setFailedInstruction(null);
    try {
      const out = await ai.modifyModel({
        text: source.text,
        instruction,
        targetLanguage: settings.targetLanguage,
        accent: settings.accent,
        targetSeconds: base.maxSeconds,
      });
      // Le flux a été vidé ou le modèle jeté entre-temps : on n'ajoute pas une version orpheline.
      if (!useCreateFlow.getState().versions.includes(source)) return;
      useCreateFlow.getState().addModified(out, instruction);
      setPhase('idle');
    } catch (e) {
      (e instanceof AiError ? log.handled : log.error)(e, { where: 'modifyModel' });
      setError(e as Error);
      setFailedInstruction(instruction);
      setPhase('error');
    }
  };

  const toggleEdit = () => {
    if (!current) return;
    if (editing) commitDraft();
    else {
      pb.stop();
      setDraft(current.text);
      setInputTop(null);
      setEditing(true);
    }
  };

  const openModify = () => {
    commitDraft();
    setShowModify(true);
  };

  const keep = () =>
    navigate(() => {
      commitDraft();
      pb.stop();
      router.push('/create/schedule');
    });

  const versionLabel = (i: number) => {
    const v = flow.versions[i]!;
    const key =
      v.origin === 'ai_initial'
        ? 'create.versionInitial'
        : v.origin === 'manual'
          ? 'create.versionManual'
          : 'create.versionModified';
    return t(key, { n: i + 1 });
  };

  const busy = phase === 'generating' || phase === 'modifying';

  return (
    // Le clavier réduit l'écran au lieu de le recouvrir : le texte en cours d'édition et les
    // actions restent atteignables en faisant défiler.
    <KeyboardAvoidingView
      style={[styles.flex, { backgroundColor: palette.bg }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <Screen
        header={
          <BackRow
            label={t('create.contextCrumb')}
            onPress={() => {
              commitDraft();
              pb.stop();
              router.back();
            }}
          />
        }
        // Pied collant : « Garder ce texte » reste visible même quand un long texte remplit
        // l'écran (il fallait défiler pour le trouver). Masqué pendant l'édition au clavier,
        // où « Terminer » valide la retouche.
        footer={
          current && !busy && !editing ? (
            <>
              <PillButton
                label={t('create.askChange')}
                variant="secondary"
                height={46}
                onPress={openModify}
                icon={<PencilSimple size={16} />}
                testID="model-ask-change"
              />
              <PillButton
                label={t('create.saveModel')}
                onPress={keep}
                icon={<Check size={17} />}
                testID="model-save"
              />
            </>
          ) : undefined
        }
        testID="create-model"
      >
        <StepTitle
          title={t('create.modelTitle')}
          intro={
            current && flow.meta
              ? t('create.modelMeta', {
                  kicker: flow.meta.kicker,
                  seconds: current.estimatedSeconds,
                })
              : undefined
          }
        />

        {busy ? (
          <Skeleton
            label={phase === 'generating' ? t('create.generating') : t('create.thinking')}
          />
        ) : null}
        {phase === 'error' && error ? (
          <AiErrorCard
            error={error}
            onRetry={
              failedInstruction !== null
                ? () => void modify(failedInstruction)
                : () => void generate()
            }
          />
        ) : null}

        {flow.versions.length > 1 && !busy ? (
          <SegmentedControl
            testID="versions"
            options={flow.versions.map((_, i) => ({ label: versionLabel(i) }))}
            selected={flow.currentVersion}
            onChange={(i) => {
              commitDraft();
              pb.stop();
              useCreateFlow.getState().selectVersion(i);
            }}
          />
        ) : null}

        {current && !busy ? (
          <ListCard padded style={{ gap: 16 }}>
            {/* La rangée réserve 44 pt de zone tactile pour les pilules, compensés par une
                marge négative : le dessin ne bouge pas. */}
            <View style={styles.panelHead}>
              <Text variant="caption13" color="neutral500">
                {editing
                  ? t('create.panelManual')
                  : current.origin === 'manual'
                    ? t('create.panelModelManual')
                    : t('create.panelModel')}
              </Text>
              <View style={styles.actions}>
                <HitArea slop={PILL_SLOP} onPress={toggleEdit}>
                  <PillButton
                    label={editing ? t('common.done') : t('common.edit')}
                    variant="secondary"
                    height={30}
                    block={false}
                    onPress={toggleEdit}
                    icon={editing ? <Check size={13} /> : <PencilSimple size={13} />}
                  />
                </HitArea>
                <HitArea slop={PILL_SLOP} onPress={openModify}>
                  <PillButton
                    label={t('create.ai')}
                    variant="accentOutline"
                    height={30}
                    block={false}
                    onPress={openModify}
                    icon={<Sparkle size={13} />}
                  />
                </HitArea>
              </View>
            </View>
            {editing ? (
              <TextInput
                ref={inputRef}
                value={draft}
                onChangeText={setDraft}
                multiline
                autoFocus
                scrollEnabled
                accessibilityLabel={t('create.panelManual')}
                style={[
                  styles.input,
                  { color: palette.text },
                  // minHeight l'emporte sur maxHeight : on l'abaisse quand la place manque.
                  inputMaxHeight !== undefined
                    ? { maxHeight: inputMaxHeight, minHeight: Math.min(150, inputMaxHeight) }
                    : null,
                ]}
              />
            ) : (
              <WordText text={current.text} current={pb.wordIndex} />
            )}
            <ProgressLine
              progress={pb.progress}
              positionSec={pb.positionSec}
              durationSec={pb.durationSec}
            />
            <PlayerControls pb={pb} />
          </ListCard>
        ) : null}

        <ModifySheet visible={showModify} onClose={() => setShowModify(false)} onSend={modify} />
      </Screen>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  panelHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 30 + 2 * PILL_SLOP,
    marginVertical: -PILL_SLOP,
  },
  actions: { marginLeft: 'auto', flexDirection: 'row', gap: 6 },
  input: {
    minHeight: 150,
    fontSize: 18,
    lineHeight: 29,
    fontFamily: font.family.regular,
    textAlignVertical: 'top',
    padding: 0,
  },
});
