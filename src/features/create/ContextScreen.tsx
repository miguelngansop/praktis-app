import { useRouter } from 'expo-router';
import { Check, Keyboard, PencilSimple, Sparkle, Timer } from 'phosphor-react-native';
import React, { useEffect, useState } from 'react';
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

const UI_LOCALE = 'fr-FR';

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

  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(flow.contextText);
  const [polishing, setPolishing] = useState(false);
  const [elapsed, setElapsed] = useState(0);

  // Texte affiché : transcription en direct pendant l'écoute, sinon le brouillon du flux.
  const liveText = stt.isListening ? stt.transcript : flow.contextText;
  const hasText = liveText.trim().length > 0;

  useEffect(() => {
    if (!stt.isListening) return;
    const started = Date.now();
    const id = setInterval(() => setElapsed(Date.now() - started), 100);
    return () => clearInterval(id);
  }, [stt.isListening]);

  // À l'arrêt de la dictée, la transcription devient le contexte.
  useEffect(() => {
    if (!stt.isListening && stt.transcript.trim()) flow.setContext(stt.transcript.trim());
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
    if (!stt.available) {
      flash(t('create.sttUnavailable'));
      setEditing(true);
      return;
    }
    setEditing(false);
    setElapsed(0);
    const ok = await stt.start();
    if (!ok) flash(t('create.micDenied'));
  };

  const toggleEdit = () => {
    if (editing) {
      flow.setContext(draft.trim());
      setEditing(false);
    } else {
      setDraft(flow.contextText);
      setEditing(true);
    }
  };

  const polish = async () => {
    setPolishing(true);
    setEditing(false);
    try {
      const out = await ai.polishContext({
        text: flow.contextText,
        uiLanguage: 'fr',
        targetLanguage: settings.targetLanguage,
      });
      if (out.context.trim()) {
        flow.setContext(out.context.trim());
        flow.setPolished(out.context.trim());
      }
    } catch (e) {
      (e instanceof AiError ? log.handled : log.error)(e, { where: 'polishContext' });
      flash(t('create.aiError_server'));
    } finally {
      setPolishing(false);
    }
  };

  const panelLabel = stt.isListening
    ? t('create.panelLive')
    : editing
      ? t('create.panelManual')
      : polishing
        ? t('create.panelPolishing')
        : hasText
          ? t('create.panelEditable')
          : t('create.panelContext');

  const canGenerate = !stt.isListening && !polishing && hasText;

  // Depuis la saisie manuelle : valide le brouillon et passe au modèle en un geste.
  const generateFromDraft = () => {
    const text = draft.trim();
    if (!text) return;
    flow.setContext(text);
    setEditing(false);
    router.push('/create/model');
  };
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
          <View style={styles.panelHead}>
            <Text
              variant="caption13"
              color="neutral500"
              numberOfLines={1}
              style={{ flexShrink: 1 }}
            >
              {panelLabel}
            </Text>
            {!stt.isListening && (hasText || editing) ? (
              <View style={styles.actions}>
                <PillButton
                  label={editing ? t('common.done') : t('common.edit')}
                  variant="secondary"
                  height={30}
                  block={false}
                  onPress={toggleEdit}
                  icon={
                    editing ? (
                      <Check size={13} color={palette.neutral[300]} />
                    ) : (
                      <PencilSimple size={13} color={palette.neutral[300]} />
                    )
                  }
                />
                {hasText ? (
                  <PillButton
                    label={t('create.polish')}
                    variant="accentOutline"
                    height={30}
                    block={false}
                    onPress={polish}
                    disabled={polishing}
                    icon={<Sparkle size={13} color={palette.accentRamp[200]} />}
                  />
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
              style={[styles.input, { color: palette.text }]}
            />
          ) : hasText || stt.isListening || polishing ? (
            <Text
              variant="body17"
              color="neutral200"
              style={{ lineHeight: 26, opacity: polishing ? 0.5 : 1 }}
            >
              {polishing ? t('create.polishing') : liveText}
              {stt.isListening ? <Text color="accent400">▍</Text> : null}
            </Text>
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
                accessibilityLabel={`${t('create.maxDuration')} : ${flow.maxSeconds} secondes`}
                onPress={() => setDurationOpen(true)}
                style={styles.footLink}
                testID="max-duration"
              >
                <Timer size={14} color={palette.neutral[400]} />
                <Text variant="caption12" color="neutral400" tabular>
                  {t('create.maxDurationChip', { seconds: flow.maxSeconds })}
                </Text>
              </Pressable>
              {hasText ? null : (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('create.typeContext')}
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
            dimmed={!draft.trim()}
            disabled={!draft.trim()}
            icon={<Sparkle size={16} color={palette.accentRamp[100]} />}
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
              <MicButton recording={stt.isListening} onPress={toggleMic} />
              <Text variant="caption12" color="neutral600">
                {micHint}
              </Text>
              {canGenerate ? (
                <PillButton
                  label={t('create.generate')}
                  onPress={() => router.push('/create/model')}
                  icon={<Sparkle size={16} color={palette.accentRamp[100]} />}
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
          flow.setMaxSeconds((Number(key) as MaxSeconds) ?? 30);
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
  panelFoot: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderTopWidth: 1,
    paddingTop: 10,
    marginTop: 'auto',
  },
  footLink: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 4 },
  panelHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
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
