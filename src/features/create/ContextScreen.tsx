import { useRouter } from 'expo-router';
import {
  ArrowCounterClockwise,
  Check,
  Keyboard,
  PencilSimple,
  Sparkle,
  Timer,
} from 'phosphor-react-native';
import React, { useEffect, useLayoutEffect, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';

import { AiError } from '@/ai';
import { useStt } from '@/audio';
import { durationLabel } from '@/db';
import { useAi } from '@/features/ai';
import { HitArea } from '@/features/model/HitArea';
import { useSettings } from '@/features/settings/useSettings';
import { t } from '@/i18n';
import { log } from '@/lib/log';
import {
  BackRow,
  ListCard,
  MicButton,
  PillButton,
  PickerSheet,
  Screen,
  StepTitle,
  Text,
  Waveform,
  useTheme,
  useToast,
  font,
} from '@/ui';
import { MAX_SECONDS_OPTIONS, useCreateFlow, type MaxSeconds } from '@/store/createFlow';

import { changeContext, changeMaxSeconds, useNavigationLock } from './flowActions';

const UI_LOCALE = 'fr-FR';
/** Les mini-pilules (30 pt) reçoivent 7 pt de zone tactile de chaque côté : 44 pt au total. */
const PILL_SLOP = 7;

/** Étape 1 — Décrire le contexte (F-10 → F-14). */
export function ContextScreen() {
  const router = useRouter();
  const { palette } = useTheme();
  const { flash } = useToast();
  const ai = useAi();
  const { settings } = useSettings();
  const flow = useCreateFlow();
  const [durationOpen, setDurationOpen] = useState(false);
  const stt = useStt(UI_LOCALE);
  const navigate = useNavigationLock();

  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const [polishing, setPolishing] = useState(false);
  /** Texte d'avant « Reformuler » : l'IA peut ajouter ou déplacer des idées, on peut revenir. */
  const [beforePolish, setBeforePolish] = useState<string | null>(null);
  const [elapsed, setElapsed] = useState(0);

  // L'écran Contexte ouvre toujours un flux vierge, et le vide en partant (Annuler, glissé
  // retour, fin du flux) : sinon un ajout depuis la bibliothèque abandonné ou un contexte
  // quitté d'un geste ressortait pré-rempli au « + » suivant, et le nouvel entraînement
  // restait lié au texte de la bibliothèque. Avant peinture : aucun ancien texte n'apparaît.
  useLayoutEffect(() => {
    useCreateFlow.getState().reset();
    return () => useCreateFlow.getState().reset();
  }, []);

  // Texte affiché : transcription en direct pendant l'écoute, sinon le brouillon du flux.
  const liveText = stt.isListening ? stt.transcript : flow.contextText;
  const hasText = liveText.trim().length > 0;

  useEffect(() => {
    if (!stt.isListening) return;
    const started = Date.now();
    const id = setInterval(() => setElapsed(Date.now() - started), 100);
    return () => clearInterval(id);
  }, [stt.isListening]);

  // À l'arrêt de la dictée, la transcription (texte de départ + dictée) devient le contexte.
  useEffect(() => {
    if (!stt.isListening && stt.transcript.trim()) changeContext(stt.transcript.trim());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stt.isListening]);

  const cancel = () => {
    if (stt.isListening) stt.stop();
    flow.reset();
    router.back();
  };

  const toggleMic = async () => {
    if (stt.isListening) {
      stt.stop();
      return;
    }
    if (polishing) return;
    if (!stt.available) {
      flash(t('create.sttUnavailable'));
      setDraft(flow.contextText);
      setEditing(true);
      return;
    }
    setEditing(false);
    setElapsed(0);
    setBeforePolish(null);
    // « Dicter la suite » complète le texte déjà là (tapé ou reformulé) au lieu de l'écraser.
    const ok = await stt.start(useCreateFlow.getState().contextText);
    if (!ok) flash(t('create.micDenied'));
  };

  const toggleEdit = () => {
    if (editing) {
      const next = draft.trim();
      if (next !== flow.contextText) setBeforePolish(null);
      changeContext(next);
      setEditing(false);
    } else {
      setDraft(flow.contextText);
      setEditing(true);
    }
  };

  const polish = async () => {
    const source = flow.contextText;
    setPolishing(true);
    setEditing(false);
    try {
      const out = await ai.polishContext({
        text: source,
        uiLanguage: 'fr',
        targetLanguage: settings.targetLanguage,
      });
      const polished = out.context.trim();
      // Le contexte a changé (ou le flux a été vidé) pendant l'appel : réponse périmée.
      if (polished && useCreateFlow.getState().contextText === source) {
        changeContext(polished, polished);
        setBeforePolish(source);
      }
    } catch (e) {
      (e instanceof AiError ? log.handled : log.error)(e, { where: 'polishContext' });
      flash(t('create.aiError_server'));
    } finally {
      setPolishing(false);
    }
  };

  const isPolished = !!flow.contextPolished && flow.contextPolished === flow.contextText;
  // L'étiquette dit d'où vient le texte affiché : « Transcription » trompait quand il avait été
  // tapé au clavier.
  const panelLabel = stt.isListening
    ? t('create.panelLive')
    : editing
      ? t('create.panelManual')
      : polishing
        ? t('create.panelPolishing')
        : isPolished
          ? t('create.panelPolished')
          : hasText
            ? t('create.panelEditable')
            : t('create.panelContext');

  const revertPolish = () => {
    if (beforePolish === null) return;
    changeContext(beforePolish);
    setBeforePolish(null);
  };

  const canGenerate = !stt.isListening && !polishing && hasText;

  // Depuis la saisie manuelle : valide le brouillon et passe au modèle en un geste.
  const generateFromDraft = () => {
    const text = draft.trim();
    if (!text) return;
    changeContext(text);
    setEditing(false);
    navigate(() => router.push('/create/model'));
  };
  const actionsShown = !stt.isListening && (hasText || editing);
  const micHint = stt.isListening
    ? t('create.micStop')
    : hasText
      ? t('create.micResume')
      : t('create.micTap');

  return (
    <Screen
      scroll={false}
      energy={stt.isListening ? 0.45 : 0}
      header={<BackRow label={t('common.cancel')} onPress={cancel} />}
      testID="create-context"
    >
      {/* Le clavier (saisie manuelle) réduit le panneau au lieu de masquer le micro et « Générer ». */}
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <StepTitle title={t('create.contextTitle')} intro={t('create.contextIntro')} />

        <ListCard padded style={styles.panel}>
          {/* Avec les pilules, la rangée réserve 44 pt de zone tactile, compensés par une
              marge négative : le dessin ne bouge pas. */}
          <View style={[styles.panelHead, actionsShown ? styles.panelHeadTall : null]}>
            <Text
              variant="caption13"
              color="neutral500"
              numberOfLines={1}
              style={{ flexShrink: 1 }}
            >
              {panelLabel}
            </Text>
            {actionsShown ? (
              <View style={styles.actions}>
                <HitArea slop={PILL_SLOP} onPress={toggleEdit} disabled={polishing}>
                  <PillButton
                    label={editing ? t('common.done') : t('common.edit')}
                    variant="secondary"
                    height={30}
                    block={false}
                    onPress={toggleEdit}
                    disabled={polishing}
                    icon={editing ? <Check size={13} /> : <PencilSimple size={13} />}
                  />
                </HitArea>
                {hasText ? (
                  <HitArea slop={PILL_SLOP} onPress={polish} disabled={polishing}>
                    <PillButton
                      label={t('create.polish')}
                      variant="accentOutline"
                      height={30}
                      block={false}
                      onPress={polish}
                      disabled={polishing}
                      icon={<Sparkle size={13} />}
                    />
                  </HitArea>
                ) : null}
              </View>
            ) : null}
          </View>

          {editing ? (
            <TextInput
              value={draft}
              onChangeText={setDraft}
              multiline
              autoFocus
              accessibilityLabel={t('create.panelManual')}
              testID="context-input"
              style={[styles.input, { color: palette.text }]}
            />
          ) : stt.isListening || polishing ? (
            // Pendant la reformulation, ton texte reste en place (atténué) : il ne disparaît
            // plus derrière un message, et la carte ne change pas de taille.
            <Text
              variant="body17"
              color="neutral200"
              style={{ lineHeight: 26, opacity: polishing ? 0.45 : 1 }}
            >
              {liveText}
              {stt.isListening ? <Text color="accent400">▍</Text> : null}
            </Text>
          ) : hasText ? (
            // Toucher le texte l'ouvre en saisie : plus besoin de viser « Modifier ».
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={liveText}
              accessibilityHint={t('create.tapToEdit')}
              onPress={toggleEdit}
              testID="context-text"
            >
              <Text variant="body17" color="neutral200" style={{ lineHeight: 26 }}>
                {liveText}
              </Text>
            </Pressable>
          ) : (
            <View style={styles.emptyPanel}>
              <Text variant="body15" color="neutral500">
                {t('create.emptyHint')}
              </Text>
            </View>
          )}

          {/* Pied de carte : les réglages discrets du contexte — durée maximale à gauche, le
              clavier à droite, sous le pouce. Ni l'un ni l'autre ne concurrence le texte. */}
          {editing || stt.isListening ? null : (
            <View style={[styles.panelFoot, { borderTopColor: palette.hairline }]}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('create.maxDurationA11y', { seconds: flow.maxSeconds })}
                onPress={() => setDurationOpen(true)}
                style={styles.footLink}
                testID="max-duration"
              >
                <Timer size={14} color={palette.neutral[400]} />
                <Text variant="caption12" color="neutral400" tabular>
                  {t('create.maxDurationChip', { seconds: flow.maxSeconds })}
                </Text>
              </Pressable>
              {isPolished && beforePolish !== null && !polishing ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('create.revertPolish')}
                  onPress={revertPolish}
                  style={[styles.footLink, { marginLeft: 'auto' }]}
                  testID="context-revert"
                >
                  <ArrowCounterClockwise size={14} color={palette.neutral[400]} />
                  <Text variant="caption12" color="neutral400">
                    {t('create.revertPolish')}
                  </Text>
                </Pressable>
              ) : null}
              {hasText ? null : (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('create.typeContext')}
                  testID="context-type"
                  onPress={() => {
                    setDraft('');
                    setEditing(true);
                  }}
                  style={[styles.footLink, { marginLeft: 'auto' }]}
                >
                  <Keyboard size={14} color={palette.neutral[400]} />
                  <Text variant="caption12" color="neutral400">
                    {t('create.typeContext')}
                  </Text>
                </Pressable>
              )}
            </View>
          )}
        </ListCard>

        {/* En saisie manuelle, ni onde ni micro : le panneau prend la place, Générer suit. */}
        {editing ? (
          <PillButton
            label={t('create.generate')}
            onPress={generateFromDraft}
            testID="context-generate"
            dimmed={!draft.trim()}
            disabled={!draft.trim()}
            icon={<Sparkle size={16} />}
            style={{ marginTop: 16 }}
          />
        ) : (
          <>
            <View style={styles.wave}>
              <Waveform active={stt.isListening} />
            </View>

            <View style={styles.micArea}>
              <Text variant="caption13" color="neutral500" tabular>
                {durationLabel(stt.isListening ? elapsed : 0)}
              </Text>
              <MicButton recording={stt.isListening} onPress={toggleMic} testID="context-mic" />
              <Text variant="caption12" color="neutral600">
                {micHint}
              </Text>
              {/* Visible (désactivé) pendant la reformulation : sinon la carte s'étirait le
                  temps de l'appel, puis se rétractait. */}
              {hasText && !stt.isListening ? (
                <PillButton
                  label={t('create.generate')}
                  onPress={() => navigate(() => router.push('/create/model'))}
                  testID="context-generate"
                  dimmed={!canGenerate}
                  disabled={!canGenerate}
                  icon={<Sparkle size={16} />}
                  style={{ marginTop: 4 }}
                />
              ) : null}
            </View>
          </>
        )}
      </KeyboardAvoidingView>

      <PickerSheet
        visible={durationOpen}
        title={t('create.maxDuration')}
        options={MAX_SECONDS_OPTIONS.map((sec) => ({
          key: String(sec),
          label: t('create.maxDurationValue', { seconds: sec }),
          subtitle: t(`create.maxDurationHints.${sec}`),
        }))}
        selected={String(flow.maxSeconds)}
        onPick={(key) => {
          changeMaxSeconds((Number(key) as MaxSeconds) ?? 30);
          setDurationOpen(false);
        }}
        onClose={() => setDurationOpen(false)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  panel: { flex: 1, minHeight: 120, marginTop: 26, gap: 12 },
  // Liens du pied à 44 pt de haut (texte centré au même endroit qu'avec 10 + 4 pt de marge) ;
  // les 10 pt de trop débordent dans la marge basse de la carte, d'où la marge négative.
  panelFoot: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderTopWidth: 1,
    marginTop: 'auto',
    marginBottom: -10,
  },
  footLink: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44 },
  panelHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  panelHeadTall: { minHeight: 30 + 2 * PILL_SLOP, marginVertical: -PILL_SLOP },
  actions: { marginLeft: 'auto', flexDirection: 'row', gap: 6 },
  input: {
    flex: 1,
    fontSize: 17,
    lineHeight: 26,
    fontFamily: font.family.regular,
    textAlignVertical: 'top',
    padding: 0,
  },
  emptyPanel: { flex: 1, justifyContent: 'center', alignItems: 'flex-start', gap: 12 },
  wave: { height: 54, marginTop: 20, marginBottom: 6 },
  micArea: { alignItems: 'center', gap: 12 },
});
