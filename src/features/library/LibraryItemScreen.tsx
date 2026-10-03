import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import {
  ArrowRight,
  CaretDown,
  CaretUp,
  CheckCircle,
  Clock,
  Play,
  Plus,
  Quotes,
  Translate,
} from 'phosphor-react-native';
import React, { useCallback, useRef, useState } from 'react';
import type Animated from 'react-native-reanimated';
import { StyleSheet, View } from 'react-native';

import { repos, useLive } from '@/db';
import { useNavigationLock } from '@/features/create/flowActions';
import { AiErrorCard } from '@/features/model/AiErrorCard';
import { PlayerControls, ProgressLine } from '@/features/model/PlayerControls';
import { WordText } from '@/features/model/WordText';
import { useModelPlayback } from '@/features/model/useModelPlayback';
import { useSettings } from '@/features/settings/useSettings';
import { feelingLabel, t } from '@/i18n';
import { languageByCode } from '@/lib/languages';
import { useCreateFlow } from '@/store/createFlow';
import { BackRow, ListCard, PillButton, Screen, Tappable, Text, useTheme } from '@/ui';

import { ThemeIcon } from './LibraryCards';
import { groupOf, useLibraryItem } from './useLibrary';

/** Le texte défile ; le lecteur et l'action suivante restent à portée de pouce dans le pied. */
export function LibraryItemScreen() {
  const router = useRouter();
  const { palette } = useTheme();
  const { settings } = useSettings();
  const { itemId } = useLocalSearchParams<{ itemId: string }>();
  const item = useLibraryItem(itemId ?? '');
  const pb = useModelPlayback(item?.text ?? '', item?.accent, item?.language);
  const lastSession = useLive(
    () => (item?.exerciseId ? repos.sessions.statsByExercise(item.exerciseId).lastSession : null),
    [item?.exerciseId],
  );
  const [translation, setTranslation] = useState<{ id: string; open: boolean } | null>(null);
  const scrollRef = useRef<Animated.ScrollView | null>(null);
  // Référence-fonction : un objet ref passé en prop se retrouvait sérialisé (circulaire) par
  // les instantanés de test.
  const setScrollRef = useCallback((view: Animated.ScrollView | null) => {
    scrollRef.current = view;
  }, []);
  const navigate = useNavigationLock();

  // Retour sur la fiche sans avoir fini l'ajout (retour depuis le planning) : le flux lancé
  // par `startFromLibrary` est abandonné. Le garder pré-remplissait le « + » suivant et liait
  // le prochain entraînement créé à ce texte de la bibliothèque.
  useFocusEffect(
    useCallback(() => {
      const flow = useCreateFlow.getState();
      if (flow.library && !flow.createdId) flow.reset();
    }, []),
  );
  const translationOpen =
    translation?.id === item?.id
      ? translation?.open
      : item
        ? groupOf(item.level).key === 'beginner'
        : false;

  const leave = () => {
    pb.stop();
    router.back();
  };
  const add = () => {
    if (!item) return;
    navigate(() => {
      pb.stop();
      useCreateFlow.getState().startFromLibrary(item);
      router.push('/create/schedule');
    });
  };
  // Un entraînement actif s'ouvre directement en session, comme depuis l'accueil ; archivé,
  // on passe par sa fiche pour le restaurer.
  const open = () => {
    if (!item?.exerciseId) return;
    const exerciseId = item.exerciseId;
    const archived = item.exerciseArchived;
    navigate(() => {
      pb.stop();
      router.push({
        pathname: archived ? '/exercise/[exerciseId]' : '/practice/[exerciseId]',
        params: { exerciseId },
      });
    });
  };

  if (!item)
    return (
      <Screen header={<BackRow label={t('library.crumb')} onPress={leave} />} testID="library-item">
        <ListCard padded style={{ gap: 16 }}>
          <Text variant="body15" color="neutral400">
            {t('library.notFound')}
          </Text>
          <PillButton label={t('library.backToLibrary')} variant="secondary" onPress={leave} />
        </ListCard>
      </Screen>
    );

  return (
    <Screen
      header={<BackRow label={t('library.crumb')} onPress={leave} />}
      gap={16}
      scrollRef={setScrollRef}
      footer={
        <View style={{ gap: 12 }}>
          <ProgressLine
            progress={pb.progress}
            positionSec={pb.positionSec}
            durationSec={pb.durationSec}
          />
          <PlayerControls pb={pb} />
          <Text variant="caption12" color="neutral400" align="center">
            {t(
              item.exerciseArchived
                ? 'library.archivedHint'
                : item.exerciseId
                  ? 'library.readyToPractice'
                  : settings.voice === 'custom'
                    ? 'library.customVoiceHint'
                    : 'library.free',
            )}
          </Text>
          {item.exerciseArchived ? (
            <PillButton
              label={t('library.open')}
              onPress={open}
              icon={<ArrowRight size={17} weight="bold" />}
              testID="library-open"
            />
          ) : item.exerciseId ? (
            <PillButton
              label={t('home.startSession')}
              onPress={open}
              icon={<Play size={15} weight="fill" />}
              testID="library-start"
            />
          ) : (
            <PillButton
              label={t('library.add')}
              onPress={add}
              icon={<Plus size={17} weight="bold" />}
              testID="library-add"
            />
          )}
        </View>
      }
      testID="library-item"
    >
      <View style={{ gap: 10 }}>
        <View style={styles.row}>
          <ThemeIcon theme={item.theme} size={30} />
          <Text variant="caption13" color="accent300" weight="semibold">
            {t(`library.themes.${item.theme}`)}
          </Text>
          <Text variant="caption12" color="neutral400" style={{ flex: 1 }}>
            · {languageByCode(item.language).label} · {item.level}
          </Text>
          <Clock size={14} color={palette.neutral[400]} />
          <Text variant="caption12" color="neutral400">
            {t('library.seconds', { seconds: item.seconds })}
          </Text>
        </View>
        <Text variant="title26" accessibilityRole="header">
          {item.title}
        </Text>
        <Text variant="body14" color="neutral400" style={{ lineHeight: 21 }}>
          {item.situation}
        </Text>
      </View>

      <ListCard style={{ borderRadius: 24 }}>
        <View style={styles.reading}>
          <WordText
            text={item.text}
            current={pb.wordIndex}
            allActive={!pb.playing}
            emphasis={item.keyPhrase}
            fontSize={17}
            lineHeight={1.5}
          />
        </View>
        {item.keyPhrase ? (
          <View style={[styles.phrase, { borderTopColor: palette.hairline }]}>
            <Quotes size={16} weight="fill" color={palette.accentRamp[400]} />
            <Text variant="caption12" color="neutral400" style={{ flex: 1 }}>
              {t('library.keyPhrase')} ·{' '}
              <Text variant="caption12" weight="semibold" color="accent300">
                {item.keyPhrase}
              </Text>
            </Text>
          </View>
        ) : null}
      </ListCard>
      {pb.error ? <AiErrorCard error={pb.error} onRetry={pb.retry} /> : null}

      <ListCard>
        <Tappable
          accessibilityRole="button"
          accessibilityLabel={
            translationOpen ? t('library.hideTranslation') : t('library.showTranslation')
          }
          accessibilityState={{ expanded: !!translationOpen }}
          onPress={() => {
            const opening = !translationOpen;
            setTranslation({ id: item.id, open: opening });
            // Le pied collant (lecteur + bouton) est haut : la traduction dépliée tombait
            // dessous. On fait défiler jusqu'à elle une fois qu'elle est posée.
            if (opening) setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 80);
          }}
          pressScale={0.99}
          style={styles.translationHead}
        >
          <Translate size={20} color={palette.neutral[400]} />
          <Text variant="body14" weight="medium" style={{ flex: 1 }}>
            {t('library.translation')}
          </Text>
          <Text variant="caption12" color="neutral500">
            FR
          </Text>
          {translationOpen ? (
            <CaretUp size={16} color={palette.neutral[400]} />
          ) : (
            <CaretDown size={16} color={palette.neutral[400]} />
          )}
        </Tappable>
        {translationOpen ? (
          <View style={[styles.translationBody, { borderTopColor: palette.hairline }]}>
            <Text
              variant="body15"
              color="neutral300"
              style={{ lineHeight: 25 }}
              testID="library-translation"
            >
              {item.translation}
            </Text>
          </View>
        ) : null}
      </ListCard>

      {item.exerciseId ? (
        <View style={styles.saved}>
          <CheckCircle size={20} weight="fill" color={palette.accentRamp[300]} />
          <View style={{ flex: 1, gap: 4 }}>
            <Text variant="body14" weight="medium">
              {t('library.alreadySaved')}
            </Text>
            <Text variant="caption12" color="neutral400">
              {lastSession
                ? t('library.lastPractice', {
                    date: new Date(lastSession.startedAt).toLocaleDateString('fr-FR', {
                      day: 'numeric',
                      month: 'short',
                    }),
                    feeling: feelingLabel(lastSession.feeling),
                  })
                : t('library.readyToPractice')}
            </Text>
          </View>
        </View>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, flexShrink: 1 },
  reading: { paddingHorizontal: 14, paddingVertical: 16 },
  phrase: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderTopWidth: 1,
  },
  translationHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 52,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  translationBody: { padding: 16, paddingTop: 14, borderTopWidth: 1 },
  saved: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingHorizontal: 4 },
});
