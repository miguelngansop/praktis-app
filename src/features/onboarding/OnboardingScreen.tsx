import {
  ArrowRight,
  Bell,
  Check,
  Headphones,
  Microphone,
  PencilSimple,
} from 'phosphor-react-native';
import React, { useRef, useState } from 'react';
import {
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import Animated, { useAnimatedStyle, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { LibraryLevel } from '@/db';
import { LEVEL_GROUPS, groupOf, type LevelGroupKey } from '@/features/library/useLibrary';
import { useSettings } from '@/features/settings/useSettings';
import { t } from '@/i18n';
import { languageByCode } from '@/lib/languages';
import {
  Aurora,
  BrandMark,
  ListCard,
  ListRow,
  motion,
  PillButton,
  Tappable,
  Text,
  alpha,
  useTheme,
} from '@/ui';

const PAGES = 3;
const STEPS = [
  [PencilSimple, 'onboarding.stepWrite'],
  [Headphones, 'onboarding.stepListen'],
  [Microphone, 'onboarding.stepRepeat'],
  [Bell, 'onboarding.stepRemind'],
] as const;

/**
 * Bienvenue, au premier lancement (PRD §4.2) : trois pages — la promesse, le déroulé, le niveau —
 * puis la connexion ou l'app. « Passer » à tout moment ; le niveau se rejoue dans la bibliothèque.
 */
export function OnboardingScreen() {
  const { palette } = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { settings, update } = useSettings();
  const scroll = useRef<ScrollView>(null);
  const [page, setPage] = useState(0);
  const [group, setGroup] = useState<LevelGroupKey>(groupOf(settings.libraryLevel).key);
  const last = page === PAGES - 1;

  const goTo = (i: number) => {
    scroll.current?.scrollTo({ x: i * width, animated: true });
    setPage(i);
  };
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const i = Math.round(e.nativeEvent.contentOffset.x / width);
    if (i !== page) setPage(Math.max(0, Math.min(PAGES - 1, i)));
  };
  const finish = () => {
    const level = LEVEL_GROUPS.find((g) => g.key === group)!.setting as LibraryLevel;
    update({ onboardingDone: true, libraryLevel: level });
  };
  const skip = () => update({ onboardingDone: true });

  return (
    <View style={[styles.flex, { backgroundColor: palette.bg }]} testID="onboarding">
      <Aurora />
      <View style={[styles.topRow, { paddingTop: insets.top + 8 }]}>
        {!last ? (
          <PillButton
            label={t('onboarding.skip')}
            variant="ghost"
            height={36}
            block={false}
            onPress={skip}
            style={{ marginRight: -10 }}
          />
        ) : null}
      </View>

      <ScrollView
        ref={scroll}
        horizontal
        pagingEnabled
        bounces={false}
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={onScroll}
        style={styles.flex}
        testID="onboarding-pager"
      >
        <Page width={width}>
          <View style={styles.hero}>
            <BrandMark animated width={190} color={palette.accentRamp[300]} />
          </View>
          <View style={styles.copy}>
            <Text variant="title34" accessibilityRole="header" style={styles.title}>
              {t('onboarding.promiseTitle')}
            </Text>
            <Text variant="body17" color="neutral400" style={styles.body}>
              {t('onboarding.promiseBody')}
            </Text>
          </View>
        </Page>

        <Page width={width}>
          <View style={[styles.hero, { justifyContent: 'flex-end' }]}>
            <ListCard tone="bg" style={{ width: '100%' }}>
              {STEPS.map(([Icon, key], i) => (
                <ListRow
                  key={key}
                  first={i === 0}
                  minHeight={58}
                  title={t(key)}
                  chevron={false}
                  left={
                    <View
                      style={[styles.stepIcon, { backgroundColor: alpha(palette.accent, 0.14) }]}
                    >
                      <Icon size={18} weight="duotone" color={palette.accentRamp[300]} />
                    </View>
                  }
                />
              ))}
            </ListCard>
          </View>
          <View style={styles.copy}>
            <Text variant="title34" accessibilityRole="header" style={styles.title}>
              {t('onboarding.howTitle')}
            </Text>
            <Text variant="body17" color="neutral400" style={styles.body}>
              {t('onboarding.howBody')}
            </Text>
          </View>
        </Page>

        <Page width={width}>
          <View style={[styles.hero, { justifyContent: 'flex-end', gap: 10 }]}>
            {LEVEL_GROUPS.map((g) => {
              const selected = group === g.key;
              return (
                <Tappable
                  key={g.key}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: selected }}
                  accessibilityLabel={`${t(`library.levels.${g.key}`)} · ${t(`library.levelCodes.${g.key}`)}`}
                  onPress={() => setGroup(g.key)}
                  pressScale={0.985}
                  style={[
                    styles.level,
                    {
                      backgroundColor: selected ? palette.primaryFill : palette.glass,
                      borderColor: selected ? alpha(palette.accent, 0.5) : palette.glassBorder,
                    },
                  ]}
                >
                  <View style={{ flex: 1, gap: 3 }}>
                    <View style={styles.levelHead}>
                      <Text variant="body17" weight="semibold">
                        {t(`library.levels.${g.key}`)}
                      </Text>
                      <Text variant="caption12" color={selected ? 'accent300' : 'neutral500'}>
                        {t(`library.levelCodes.${g.key}`)}
                      </Text>
                    </View>
                    <Text variant="caption13" color="neutral400">
                      {t(`onboarding.levelHints.${g.key}`)}
                    </Text>
                  </View>
                  {selected ? (
                    <View style={[styles.check, { backgroundColor: palette.accent }]}>
                      <Check size={12} weight="bold" color={palette.onPrimary} />
                    </View>
                  ) : null}
                </Tappable>
              );
            })}
          </View>
          <View style={styles.copy}>
            <Text variant="title34" accessibilityRole="header" style={styles.title}>
              {t('onboarding.levelTitle', {
                language: languageByCode(settings.targetLanguage).label.toLowerCase(),
              })}
            </Text>
            <Text variant="body17" color="neutral400" style={styles.body}>
              {t('onboarding.levelBody')}
            </Text>
          </View>
        </Page>
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 16) + 8 }]}>
        <View
          style={styles.dots}
          accessibilityRole="progressbar"
          accessibilityValue={{ now: page + 1, min: 1, max: PAGES }}
        >
          {Array.from({ length: PAGES }).map((_, i) => (
            <Dot key={i} on={i === page} />
          ))}
        </View>
        <PillButton
          label={t(last ? 'onboarding.start' : 'onboarding.next')}
          onPress={last ? finish : () => goTo(page + 1)}
          icon={last ? <ArrowRight size={17} weight="bold" /> : undefined}
        />
      </View>
    </View>
  );
}

function Page({ width, children }: { width: number; children: React.ReactNode }) {
  return <View style={[styles.page, { width }]}>{children}</View>;
}

function Dot({ on }: { on: boolean }) {
  const { palette } = useTheme();
  const style = useAnimatedStyle(() => ({
    width: withSpring(on ? 22 : 7, motion.snap),
    opacity: withSpring(on ? 1 : 0.35, motion.snap),
  }));
  return (
    <Animated.View style={[styles.dot, { backgroundColor: palette.accentRamp[300] }, style]} />
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    paddingHorizontal: 24,
    minHeight: 44,
  },
  page: { flex: 1, paddingHorizontal: 24, paddingTop: 8, paddingBottom: 12, gap: 28 },
  hero: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  copy: { gap: 12, paddingBottom: 8 },
  title: { letterSpacing: -0.8 },
  body: { lineHeight: 25, maxWidth: 340 },
  stepIcon: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  level: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 18,
    borderWidth: 1,
  },
  levelHead: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  check: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  footer: { paddingHorizontal: 24, gap: 18 },
  dots: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 6 },
  dot: { height: 7, borderRadius: 999 },
});
