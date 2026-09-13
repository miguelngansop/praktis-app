import { useRouter } from 'expo-router';
import { Check, PencilSimple, Sparkle } from 'phosphor-react-native';
import React, { useCallback, useEffect, useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { AiError } from '@/ai';
import { estimateDurationSec } from '@/audio';
import { useAi } from '@/features/ai';
import { AiErrorCard } from '@/features/model/AiErrorCard';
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
  Skeleton,
  StepTitle,
  Text,
  useTheme,
  useToast,
} from '@/ui';

import { ModifySheet } from './ModifySheet';

/** Étape 2 — Modèle proposé (F-20 → F-26). */
export function ModelScreen() {
  const router = useRouter();
  const { palette } = useTheme();
  const { flash } = useToast();
  const ai = useAi();
  const { settings } = useSettings();
  const flow = useCreateFlow();

  const [phase, setPhase] = useState<'idle' | 'generating' | 'modifying' | 'error'>(() =>
    useCreateFlow.getState().versions.length === 0 ? 'generating' : 'idle',
  );
  const [error, setError] = useState<AiError | Error | null>(null);
  const [showModify, setShowModify] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');

  const current = flow.versions[flow.currentVersion] ?? null;
  const pb = useModelPlayback(current?.text ?? '');

  const generate = useCallback(async () => {
    setPhase('generating');
    setError(null);
    try {
      const out = await ai.generateModel({
        context: flow.contextPolished ?? flow.contextText,
        targetLanguage: settings.targetLanguage,
        accent: settings.accent,
        voiceHint: settings.voice === 'custom' ? (settings.voiceCustom ?? undefined) : undefined,
      });
      flow.setGenerated(out);
      setPhase('idle');
    } catch (e) {
      (e instanceof AiError ? log.handled : log.error)(e, { where: 'generateModel' });
      setError(e as Error);
      setPhase('error');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ai, flow.contextPolished, flow.contextText, settings]);

  useEffect(() => {
    // Différé d'un tick : la génération démarre après le premier rendu.
    const id = setTimeout(() => {
      if (useCreateFlow.getState().versions.length === 0) void generate();
    }, 0);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const modify = async (instruction: string) => {
    if (!current) return;
    setShowModify(false);
    pb.stop();
    setPhase('modifying');
    setError(null);
    try {
      const out = await ai.modifyModel({
        text: current.text,
        instruction,
        targetLanguage: settings.targetLanguage,
        accent: settings.accent,
      });
      flow.addModified(out, instruction);
      setPhase('idle');
    } catch (e) {
      (e instanceof AiError ? log.handled : log.error)(e, { where: 'modifyModel' });
      setError(e as Error);
      setPhase('error');
    }
  };

  const toggleEdit = () => {
    if (!current) return;
    if (editing) {
      const text = draft.trim();
      if (text && text !== current.text) {
        flow.addManual(text, estimateDurationSec(text));
        flash(t('create.modelEdited'));
      }
      setEditing(false);
    } else {
      pb.stop();
      setDraft(current.text);
      setEditing(true);
    }
  };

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
    <Screen
      header={
        <BackRow
          label={t('create.contextCrumb')}
          onPress={() => {
            pb.stop();
            router.back();
          }}
          right={
            current ? (
              <View style={[styles.versionPill, { backgroundColor: `${palette.accent}2e` }]}>
                <Text variant="caption13" weight="medium" color="accent200">
                  {t('create.versionLabel', { n: flow.currentVersion + 1 })}
                </Text>
              </View>
            ) : null
          }
        />
      }
      testID="create-model"
    >
      <StepTitle
        title={t('create.modelTitle')}
        intro={
          current && flow.meta
            ? t('create.modelMeta', { kicker: flow.meta.kicker, seconds: current.estimatedSeconds })
            : undefined
        }
      />

      {busy ? (
        <Skeleton label={phase === 'generating' ? t('create.generating') : t('create.thinking')} />
      ) : null}
      {phase === 'error' && error ? (
        <AiErrorCard
          error={error}
          onRetry={flow.versions.length ? () => setPhase('idle') : generate}
        />
      ) : null}

      {flow.versions.length > 1 && !busy ? (
        <View style={[styles.versions, { borderColor: palette.hairline }]}>
          {flow.versions.map((_, i) => (
            <PillButton
              key={i}
              label={versionLabel(i)}
              variant="secondary"
              height={36}
              selected={flow.currentVersion === i}
              style={{ flex: 1 }}
              onPress={() => {
                pb.stop();
                flow.selectVersion(i);
              }}
            />
          ))}
        </View>
      ) : null}

      {current && !busy ? (
        <ListCard padded style={{ gap: 16 }}>
          <View style={styles.panelHead}>
            <Text variant="caption13" color="neutral500">
              {editing
                ? t('create.panelManual')
                : current.origin === 'manual'
                  ? t('create.panelModelManual')
                  : t('create.panelModel')}
            </Text>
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
              <PillButton
                label={t('create.ai')}
                variant="accentOutline"
                height={30}
                block={false}
                onPress={() => setShowModify(true)}
                icon={<Sparkle size={13} color={palette.accentRamp[200]} />}
              />
            </View>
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

      {current && !busy ? (
        <View style={styles.footer}>
          <PillButton
            label={t('create.askChange')}
            variant="secondary"
            height={46}
            onPress={() => setShowModify(true)}
            icon={<PencilSimple size={16} color={palette.neutral[200]} />}
          />
          <PillButton
            label={t('create.saveModel')}
            onPress={() => {
              pb.stop();
              router.push('/create/schedule');
            }}
            icon={<Check size={17} color={palette.accentRamp[100]} />}
          />
        </View>
      ) : null}

      <ModifySheet visible={showModify} onClose={() => setShowModify(false)} onSend={modify} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  versionPill: { paddingVertical: 5, paddingHorizontal: 11, borderRadius: 999 },
  versions: { flexDirection: 'row', gap: 6, padding: 5, borderRadius: 999, borderWidth: 1 },
  panelHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  actions: { marginLeft: 'auto', flexDirection: 'row', gap: 6 },
  input: {
    minHeight: 150,
    fontSize: 18,
    lineHeight: 29,
    fontFamily: 'Inter',
    textAlignVertical: 'top',
    padding: 0,
  },
  footer: { marginTop: 'auto', paddingTop: 22, gap: 10 },
});
