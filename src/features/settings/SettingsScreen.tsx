import { useRouter } from 'expo-router';
import { Check, Pause, Play } from 'phosphor-react-native';
import React, { useEffect, useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { isAiMocked, refreshCredits, resetTimeLabel, useCredits } from '@/ai';
import { recordingsSize } from '@/audio';
import { useModelPlayback } from '@/features/model/useModelPlayback';
import { VOICES, type Voice } from '@/db/schema';
import { resyncNotifications } from '@/features/notifications';
import { t } from '@/i18n';
import { LANGUAGES, accentLabel, defaultAccent, languageByCode } from '@/lib/languages';
import { appVersion } from '@/lib/version';
import type { ThemePreference } from '@/ui';
import {
  BottomSheet,
  IconButton,
  ListCard,
  ListRow,
  PillButton,
  Screen,
  SectionLabel,
  Text,
  TitleRow,
  Toggle,
  useTheme,
} from '@/ui';

import { useSettings } from './useSettings';

type Sheet = 'lang' | 'accent' | 'voice' | 'theme' | null;

/** Réglages (F-70 → F-74). */
export function SettingsScreen() {
  const router = useRouter();
  const { palette, setPreference, preference } = useTheme();
  const { settings, update } = useSettings();
  const sample = useModelPlayback(t('settings.sampleText'));
  const [sheet, setSheet] = useState<Sheet>(null);
  const credits = useCredits((s) => s.credits);
  const proxyUrl = process.env.EXPO_PUBLIC_AI_PROXY_URL?.trim();

  // Solde à jour à l'ouverture de l'écran (les réponses IA le tiennent à jour entre-temps).
  useEffect(() => {
    if (proxyUrl) void refreshCredits({ baseUrl: proxyUrl, deviceId: settings.deviceId });
  }, [proxyUrl, settings.deviceId]);

  const lang = languageByCode(settings.targetLanguage);
  const voiceName =
    settings.voice === 'custom'
      ? settings.voiceCustom?.trim() || t('settings.voices.custom')
      : t(`settings.voices.${settings.voice}`);
  const voiceSummary = t('settings.voiceSummary', {
    voice:
      settings.voice === 'custom'
        ? settings.voiceCustom?.trim() || t('settings.voiceCustomDefault')
        : `Voix ${voiceName.toLowerCase()}`,
    language: lang.label,
    accent: accentLabel(settings.targetLanguage, settings.accent),
  });

  const sizeMb = recordingsSize() / 1_000_000;

  return (
    <Screen header={<TitleRow title={t('settings.title')} />} withTabBar testID="settings">
      <View style={styles.section}>
        <SectionLabel>{t('settings.targetLanguage')}</SectionLabel>
        <ListCard>
          <ListRow
            first
            title={t('settings.language')}
            value={lang.label}
            onPress={() => setSheet('lang')}
          />
        </ListCard>
        <Text variant="caption12" color="neutral500" style={{ paddingHorizontal: 4 }}>
          {t('settings.languageHint')}
        </Text>
      </View>

      <View style={styles.section}>
        <SectionLabel>{t('settings.aiVoice')}</SectionLabel>
        <ListCard>
          <ListRow
            first
            title={t('settings.accent')}
            value={accentLabel(settings.targetLanguage, settings.accent)}
            onPress={() => setSheet('accent')}
          />
          <ListRow
            title={t('settings.voice')}
            value={voiceName}
            onPress={() => setSheet('voice')}
          />
        </ListCard>
        <ListCard style={styles.sampleCard}>
          <IconButton
            variant="filled"
            size={44}
            accessibilityLabel={t('settings.listenSample')}
            onPress={sample.toggle}
            icon={
              sample.playing ? (
                <Pause size={15} weight="fill" color={palette.accentRamp[100]} />
              ) : (
                <Play size={15} weight="fill" color={palette.accentRamp[100]} />
              )
            }
            style={{ backgroundColor: palette.primaryFill, shadowOpacity: 0, elevation: 0 }}
          />
          <View style={{ gap: 2, flex: 1 }}>
            <Text variant="body15">{t('settings.listenSample')}</Text>
            <Text variant="caption12" color="neutral500">
              {sample.loading ? t('settings.sampleLoading') : voiceSummary}
            </Text>
          </View>
        </ListCard>
      </View>

      <View style={styles.section}>
        <SectionLabel>{t('settings.notifications')}</SectionLabel>
        <ListCard>
          <ListRow
            first
            title={t('settings.notificationsOn')}
            chevron={false}
            right={
              <Toggle
                value={settings.notificationsOn}
                accessibilityLabel={t('settings.notificationsOn')}
                onChange={(v) => {
                  update({ notificationsOn: v });
                  void resyncNotifications();
                }}
              />
            }
          />
        </ListCard>
        <Text variant="caption12" color="neutral500" style={{ paddingHorizontal: 4 }}>
          {t('settings.notificationsHint')}
        </Text>
      </View>

      {!isAiMocked() ? (
        <View style={styles.section}>
          <SectionLabel>{t('settings.credits')}</SectionLabel>
          <ListCard padded style={{ gap: 10 }}>
            <Text variant="body15" weight="medium">
              {credits
                ? t('settings.creditsLine', { remaining: credits.remaining, total: credits.total })
                : t('settings.creditsUnknown')}
            </Text>
            {credits ? (
              <View
                style={[styles.creditsTrack, { backgroundColor: palette.neutral[800] }]}
                accessible
                accessibilityRole="progressbar"
                accessibilityValue={{ min: 0, max: credits.total, now: credits.remaining }}
              >
                <View
                  style={{
                    height: '100%',
                    width: `${Math.round((100 * credits.remaining) / credits.total)}%`,
                    backgroundColor: palette.accent,
                  }}
                />
              </View>
            ) : null}
            <Text variant="caption12" color="neutral500">
              {t('settings.creditsHint')}
              {credits && resetTimeLabel(credits.resetAt)
                ? ` ${t('settings.creditsReset', { time: resetTimeLabel(credits.resetAt) })}`
                : ''}
            </Text>
          </ListCard>
        </View>
      ) : null}

      <View style={styles.section}>
        <SectionLabel>{t('settings.theme')}</SectionLabel>
        <ListCard>
          <ListRow
            first
            title={t('settings.theme')}
            value={t(`settings.themes.${preference}`)}
            onPress={() => setSheet('theme')}
          />
        </ListCard>
      </View>

      <View style={styles.section}>
        <SectionLabel>{t('settings.about')}</SectionLabel>
        <ListCard>
          <ListRow first title={t('settings.privacy')} onPress={() => router.push('/privacy')} />
          <ListRow
            title={t('settings.storage')}
            value={`${sizeMb < 0.1 ? '< 0,1' : sizeMb.toFixed(1)} Mo`}
            chevron={false}
          />
          <ListRow
            title={t('settings.version', { version: appVersion() })}
            subtitle={isAiMocked() ? t('settings.aiMode') : undefined}
            chevron={false}
          />
        </ListCard>
      </View>

      <PickerSheet
        visible={sheet === 'lang'}
        title={t('settings.targetLanguage')}
        options={LANGUAGES.map((l) => ({ key: l.code, label: l.label }))}
        selected={settings.targetLanguage}
        onPick={(code) => {
          update({ targetLanguage: code, accent: defaultAccent(code) });
          setSheet(null);
        }}
        onClose={() => setSheet(null)}
        maxHeight={0.78}
      />
      <PickerSheet
        visible={sheet === 'accent'}
        title={t('settings.accentTitle', { language: lang.label })}
        options={lang.accents.map((a) => ({ key: a.locale, label: a.label }))}
        selected={settings.accent}
        onPick={(locale) => {
          update({ accent: locale });
          setSheet(null);
        }}
        onClose={() => setSheet(null)}
      />
      <PickerSheet
        visible={sheet === 'theme'}
        title={t('settings.theme')}
        options={(['dark', 'light', 'system'] as ThemePreference[]).map((k) => ({
          key: k,
          label: t(`settings.themes.${k}`),
        }))}
        selected={preference}
        onPick={(k) => {
          setPreference(k as ThemePreference);
          setSheet(null);
        }}
        onClose={() => setSheet(null)}
      />
      <VoiceSheet
        visible={sheet === 'voice'}
        voice={settings.voice}
        custom={settings.voiceCustom ?? ''}
        onChange={(voice, custom) => update({ voice, voiceCustom: custom })}
        onClose={() => setSheet(null)}
      />
    </Screen>
  );
}

function PickerSheet({
  visible,
  title,
  options,
  selected,
  onPick,
  onClose,
  maxHeight,
}: {
  visible: boolean;
  title: string;
  options: { key: string; label: string }[];
  selected: string;
  onPick: (key: string) => void;
  onClose: () => void;
  maxHeight?: number;
}) {
  const { palette } = useTheme();
  return (
    <BottomSheet visible={visible} onClose={onClose} title={title} maxHeight={maxHeight}>
      <ListCard tone="bg">
        {options.map((o, i) => {
          const on = o.key === selected;
          return (
            <ListRow
              key={o.key}
              first={i === 0}
              minHeight={50}
              title={o.label}
              titleColor={on ? palette.text : palette.neutral[300]}
              chevron={false}
              right={on ? <Check size={18} weight="bold" color={palette.accentRamp[300]} /> : null}
              onPress={() => onPick(o.key)}
            />
          );
        })}
      </ListCard>
    </BottomSheet>
  );
}

function VoiceSheet({
  visible,
  voice,
  custom,
  onChange,
  onClose,
}: {
  visible: boolean;
  voice: Voice;
  custom: string;
  onChange: (v: Voice, custom: string) => void;
  onClose: () => void;
}) {
  const { palette } = useTheme();
  return (
    <BottomSheet visible={visible} onClose={onClose} title={t('settings.aiVoice')}>
      <ListCard tone="bg">
        {VOICES.map((v, i) => {
          const on = v === voice;
          return (
            <ListRow
              key={v}
              first={i === 0}
              minHeight={50}
              title={t(`settings.voices.${v}`)}
              titleColor={on ? palette.text : palette.neutral[300]}
              chevron={false}
              right={on ? <Check size={18} weight="bold" color={palette.accentRamp[300]} /> : null}
              onPress={() => {
                onChange(v, custom);
                if (v !== 'custom') onClose();
              }}
            />
          );
        })}
      </ListCard>
      {voice === 'custom' ? (
        <ListCard tone="bg" padded style={{ gap: 6 }}>
          <Text variant="caption12" color="neutral500">
            {t('settings.voiceCustomPrompt')}
          </Text>
          <TextInput
            value={custom}
            onChangeText={(v) => onChange('custom', v)}
            placeholder={t('settings.voiceCustomPlaceholder')}
            placeholderTextColor={palette.neutral[600]}
            accessibilityLabel={t('settings.voiceCustomPrompt')}
            style={[styles.input, { color: palette.text }]}
          />
        </ListCard>
      ) : null}
      <PillButton label={t('common.done')} height={48} onPress={onClose} />
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  section: { gap: 8 },
  creditsTrack: { height: 4, borderRadius: 2, overflow: 'hidden' },
  sampleCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 16,
  },
  input: { fontSize: 17, fontFamily: 'Inter', padding: 0 },
});
