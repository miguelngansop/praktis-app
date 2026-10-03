import { useFocusEffect, useRouter } from 'expo-router';
import { Check, Pause, Play } from 'phosphor-react-native';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { isAiMocked } from '@/ai';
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
  PickerSheet,
  PillButton,
  Screen,
  SectionLabel,
  Text,
  TitleRow,
  Toggle,
  font,
  useScreenActive,
  useTheme,
} from '@/ui';
import { markOnboardingReplay } from '@/features/onboarding/replay';

import { AccountActions, AccountSection } from './AccountSection';
import { useSettings } from './useSettings';

type Sheet = 'lang' | 'accent' | 'voice' | 'theme' | null;

/** Réglages (F-70 → F-74). */
export function SettingsScreen() {
  const router = useRouter();
  const { palette, setPreference, preference } = useTheme();
  const { settings, update } = useSettings();
  const sample = useModelPlayback(t('settings.sampleText'));
  const [sheet, setSheet] = useState<Sheet>(null);
  const [storageBytes, setStorageBytes] = useState<number | null>(null);
  const active = useScreenActive();

  // L'extrait s'arrête dès que l'écran n'est plus visible (autre onglet, écran poussé, app en
  // arrière-plan) : les onglets restent montés, la voix continuerait sinon sous un autre écran.
  // Ça couvre aussi une synthèse lancée juste avant de partir, qui démarrerait en retard. (Au
  // démontage, expo-audio libère le lecteur de lui-même.)
  const stopSample = useRef(sample.stop);
  useEffect(() => {
    stopSample.current = sample.stop;
  });
  useEffect(() => {
    if (!active && (sample.playing || sample.loading)) stopSample.current();
  }, [active, sample.playing, sample.loading]);

  // Parcourir les dossiers audio est synchrone : une fois à chaque retour sur l'écran, pas à
  // chaque rendu (chaque écriture en base relance le rendu des réglages).
  useFocusEffect(
    useCallback(() => {
      setStorageBytes(recordingsSize());
    }, []),
  );
  const proxyUrl = process.env.EXPO_PUBLIC_AI_PROXY_URL?.trim();

  const lang = languageByCode(settings.targetLanguage);
  const voiceName =
    settings.voice === 'custom'
      ? settings.voiceCustom?.trim() || t('settings.voices.custom')
      : t(`settings.voices.${settings.voice}`);
  const voiceSummary = t('settings.voiceSummary', {
    voice:
      settings.voice === 'custom'
        ? settings.voiceCustom?.trim() || t('settings.voiceCustomDefault')
        : t('settings.voiceNamed', { name: voiceName.toLowerCase() }),
    language: lang.label,
    accent: accentLabel(settings.targetLanguage, settings.accent),
  });

  const storage = storageBytes === null ? undefined : storageLabel(storageBytes);

  return (
    <Screen header={<TitleRow title={t('settings.title')} />} withTabBar testID="settings">
      <AccountSection proxyUrl={proxyUrl} deviceId={settings.deviceId} />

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
            accessibilityLabel={
              sample.playing ? t('settings.stopSample') : t('settings.listenSample')
            }
            onPress={sample.toggle}
            icon={
              sample.playing ? (
                <Pause size={15} weight="fill" color={palette.onPrimary} />
              ) : (
                <Play size={15} weight="fill" color={palette.onPrimary} />
              )
            }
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
          {/* Rejoue Bienvenue : le garde du RootLayout bascule sur l'écran dès que le réglage change. */}
          <ListRow
            title={t('settings.replayOnboarding')}
            onPress={() => {
              markOnboardingReplay('/settings');
              update({ onboardingDone: false });
            }}
          />
          <ListRow title={t('settings.storage')} value={storage} chevron={false} />
          <ListRow
            title={t('settings.version', { version: appVersion() })}
            subtitle={isAiMocked() ? t('settings.aiMode') : undefined}
            chevron={false}
          />
        </ListCard>
      </View>

      <AccountActions />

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

/** « 12,4 Mo », virgule décimale française. */
function storageLabel(bytes: number): string {
  const mb = bytes / 1_000_000;
  if (mb < 0.1) return t('settings.storageTiny');
  return t('settings.storageSize', { size: mb.toFixed(1).replace('.', ',') });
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
  sampleCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 16,
  },
  input: { fontSize: 17, fontFamily: font.family.regular, padding: 0 },
});
