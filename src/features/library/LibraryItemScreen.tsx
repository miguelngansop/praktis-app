import { useLocalSearchParams, useRouter } from 'expo-router';
import { ArrowRight, CaretDown, CaretUp, Plus } from 'phosphor-react-native';
import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { repos } from '@/db';
import { PlayerControls, ProgressLine } from '@/features/model/PlayerControls';
import { WordText } from '@/features/model/WordText';
import { useModelPlayback } from '@/features/model/useModelPlayback';
import { t } from '@/i18n';
import { useCreateFlow } from '@/store/createFlow';
import { BackRow, ListCard, PillButton, Screen, Tappable, Text, useTheme } from '@/ui';

import { groupOf, useLibraryItem } from './useLibrary';

/**
 * Fiche d'un texte de la bibliothèque (L-07, L-08, L-12) : situation, texte mot à mot avec
 * l'expression clé, lecteur (sans crédit), traduction, puis « Ajouter à mes entraînements ».
 */
export function LibraryItemScreen() {
  const router = useRouter();
  const { palette } = useTheme();
  const { itemId } = useLocalSearchParams<{ itemId: string }>();
  const item = useLibraryItem(itemId ?? '');
  const pb = useModelPlayback(item?.text ?? '', item?.accent, item?.language);
  // Débutant : traduction visible d'emblée ; au-delà, un appui pour l'ouvrir.
  const [showTranslation, setShowTranslation] = useState<boolean | null>(null);
  const translationOpen =
    showTranslation ?? (item ? groupOf(item.level).key === 'beginner' : false);

  const leave = () => {
    pb.stop();
    router.back();
  };

  const add = () => {
    if (!item) return;
    pb.stop();
    useCreateFlow.getState().startFromLibrary(item);
    router.push('/create/schedule');
  };

  const open = () => {
    if (!item?.exerciseId) return;
    pb.stop();
    router.push({ pathname: '/exercise/[exerciseId]', params: { exerciseId: item.exerciseId } });
  };

  if (!item) {
    return (
      <Screen header={<BackRow label={t('library.crumb')} onPress={leave} />} testID="library-item">
        <Text variant="body15" color="neutral500" style={{ paddingVertical: 20 }}>
          {t('library.notFound')}
        </Text>
      </Screen>
    );
  }

  const meta = [
    t(`library.themes.${item.theme}`),
    `${t(`library.levels.${groupOf(item.level).key}`)} ${item.level}`,
    t('library.seconds', { seconds: item.seconds }),
  ].join(' · ');

  return (
    <Screen
      header={<BackRow label={t('library.crumb')} onPress={leave} />}
      gap={18}
      footer={
        item.exerciseId ? (
          <PillButton
            label={t('library.open')}
            variant="secondary"
            onPress={open}
            icon={<ArrowRight size={17} weight="bold" />}
          />
        ) : (
          <PillButton
            label={t('library.add')}
            onPress={add}
            icon={<Plus size={17} weight="bold" />}
          />
        )
      }
      testID="library-item"
    >
      <View style={{ gap: 6 }}>
        <Text variant="caption12" color="accent300" weight="medium">
          {meta}
        </Text>
        <Text variant="title28" accessibilityRole="header">
          {item.title}
        </Text>
        <Text variant="body15" color="neutral500">
          {item.situation}
        </Text>
      </View>

      <ListCard padded style={{ gap: 16 }}>
        <View style={styles.panelHead}>
          <Text variant="caption13" color="neutral500">
            {t('library.text')}
          </Text>
          {repos.settings.get().voice !== 'custom' ? (
            <Text variant="caption11" color="accent300" style={{ marginLeft: 'auto' }}>
              {t('library.free')}
            </Text>
          ) : null}
        </View>
        <WordText text={item.text} current={pb.wordIndex} emphasis={item.keyPhrase} />
        {item.keyPhrase ? (
          <Text variant="caption12" color="neutral500">
            {t('library.keyPhrase')} ·{' '}
            <Text variant="caption12" weight="semibold">
              {item.keyPhrase}
            </Text>
          </Text>
        ) : null}
        <ProgressLine
          progress={pb.progress}
          positionSec={pb.positionSec}
          durationSec={pb.durationSec}
        />
        <PlayerControls pb={pb} />
      </ListCard>

      <View style={[styles.translation, { borderTopColor: palette.divider }]}>
        <Tappable
          accessibilityRole="button"
          accessibilityLabel={
            translationOpen ? t('library.hideTranslation') : t('library.showTranslation')
          }
          accessibilityState={{ expanded: translationOpen }}
          onPress={() => setShowTranslation(!translationOpen)}
          pressScale={0.98}
          style={styles.translationHead}
        >
          <Text variant="caption13" color="neutral500">
            {t('library.translation')}
          </Text>
          {translationOpen ? (
            <CaretUp size={14} color={palette.neutral[500]} />
          ) : (
            <CaretDown size={14} color={palette.neutral[500]} />
          )}
        </Tappable>
        {translationOpen ? (
          <Text variant="body15" color="neutral300" testID="library-translation">
            {item.translation}
          </Text>
        ) : null}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  panelHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  translation: { borderTopWidth: 1, paddingTop: 14, gap: 10 },
  translationHead: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 32 },
});
