import {
  ArrowRight,
  BellRinging,
  Check,
  Headphones,
  Microphone,
  PencilSimple,
  Sparkle,
} from 'phosphor-react-native';
import MaskedView from '@react-native-masked-view/masked-view';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import React, { useRef, useState } from 'react';
import {
  Image,
  type ImageSourcePropType,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { LibraryLevel } from '@/db';
import { LEVEL_GROUPS, groupOf, type LevelGroupKey } from '@/features/library/useLibrary';
import { useSettings } from '@/features/settings/useSettings';
import { t, tList } from '@/i18n';
import { languageByCode } from '@/lib/languages';
import { Aurora, motion, PillButton, Tappable, Text, alpha, useTheme } from '@/ui';

import { takeOnboardingReturn } from './replay';

const PAGES = 4;
/** Illustrations vectorielles (fond détouré, WebP) : scripts/onboarding/prepare.py. */
const ART = {
  promise: require('../../../assets/onboarding/promise.webp') as ImageSourcePropType,
  problem: require('../../../assets/onboarding/problem.webp') as ImageSourcePropType,
  how: require('../../../assets/onboarding/how.webp') as ImageSourcePropType,
  level: require('../../../assets/onboarding/level.webp') as ImageSourcePropType,
};
const STEPS = [
  [PencilSimple, 'describe'],
  [Sparkle, 'formulate'],
  [Headphones, 'listen'],
  [Microphone, 'repeat'],
  [BellRinging, 'return'],
] as const;

/**
 * Bienvenue, au premier lancement (PRD §4.2), avec le discours de la page d'attente : la promesse,
 * le problème, comment ça marche, puis le niveau et le consentement IA. « Passer » mène directement
 * à cette dernière page ; le niveau se rejoue dans la bibliothèque.
 *
 * Consentement (App Store 5.1.2(i)) : la dernière page dit en clair ce qui part chez OpenAI, et le
 * bouton « J'accepte et je commence » est le seul moyen de finir le parcours. `onboardingDone`
 * vaut donc consentement enregistré : aucune requête IA n'est possible avant (l'app reste sur
 * cet écran), et « Revoir la présentation » repasse par la même acceptation.
 */
export function OnboardingScreen() {
  const { palette } = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { settings, update } = useSettings();
  const scroll = useRef<ScrollView>(null);
  const [page, setPage] = useState(0);
  const [initialGroup] = useState<LevelGroupKey>(() => groupOf(settings.libraryLevel).key);
  const [group, setGroup] = useState<LevelGroupKey>(initialGroup);
  const last = page === PAGES - 1;
  // La langue choisie, pas « l'anglais » d'office : « en espagnol », « en allemand »…
  const language = languageByCode(settings.targetLanguage).label.toLowerCase();

  const goTo = (i: number) => {
    scroll.current?.scrollTo({ x: i * width, animated: true });
    setPage(i);
  };
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const i = Math.round(e.nativeEvent.contentOffset.x / width);
    if (i !== page) setPage(Math.max(0, Math.min(PAGES - 1, i)));
  };
  const finish = () => {
    const back = takeOnboardingReturn();
    // Niveau inchangé (parcours passé) : on garde le réglage exact (A2 reste A2).
    if (group === initialGroup) update({ onboardingDone: true });
    else {
      const level = LEVEL_GROUPS.find((g) => g.key === group)!.setting as LibraryLevel;
      update({ onboardingDone: true, libraryLevel: level });
    }
    // Rejouée depuis les Réglages : on y revient une fois les onglets remontés par le garde.
    if (back) setTimeout(() => router.navigate(back as never), 0);
  };
  // Passer ne saute pas le consentement : il mène à la dernière page.
  const skip = () => goTo(PAGES - 1);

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
        {/* 1 — la promesse */}
        <Page width={width}>
          <Art source={ART.promise} label={t('onboarding.art.promise')} />
          <View style={styles.copy}>
            <Text variant="title34" accessibilityRole="header" style={styles.title}>
              {t('onboarding.promiseTitle')}
            </Text>
            <Text variant="body17" weight="medium" style={styles.body}>
              {tList('onboarding.promiseSituations').join('  ')}
            </Text>
            <Text variant="body15" color="neutral400" style={styles.body}>
              {t('onboarding.promiseBody', { language })}
            </Text>
          </View>
        </Page>

        {/* 2 — le problème */}
        <Page width={width}>
          <Art source={ART.problem} label={t('onboarding.art.problem')} />
          <View style={styles.copy}>
            <Text variant="title34" accessibilityRole="header" style={styles.title}>
              {t('onboarding.problemTitle')}
            </Text>
            <Text variant="body17" weight="medium" style={styles.body}>
              {t('onboarding.problemSubtitle')}
            </Text>
            <Text variant="body15" color="neutral400" style={styles.body}>
              {tList('onboarding.problemSymptoms').join(' ')} {t('onboarding.problemClosing')}
            </Text>
          </View>
        </Page>

        {/* 3 — comment ça marche */}
        <Page width={width}>
          <View style={[styles.hero, { justifyContent: 'flex-end' }]}>
            <Art source={ART.how} label={t('onboarding.art.how')} size={200} flex={false} />
            <View style={styles.steps}>
              {STEPS.map(([Icon, key], i) => (
                <View key={key} style={styles.step}>
                  <View style={[styles.stepIcon, { backgroundColor: alpha(palette.accent, 0.14) }]}>
                    <Icon size={15} weight="duotone" color={palette.accentRamp[300]} />
                  </View>
                  <Text variant="body14" style={{ flex: 1 }}>
                    <Text variant="body14" color="neutral500">
                      {i + 1}.{' '}
                    </Text>
                    {t(`onboarding.howSteps.${key}`)}
                  </Text>
                </View>
              ))}
            </View>
          </View>
          <View style={styles.copy}>
            <Text variant="title28" accessibilityRole="header" style={styles.title}>
              {t('onboarding.howTitle')}
            </Text>
            <Text variant="body15" color="neutral400" style={styles.body}>
              {t('onboarding.howGoal')}
            </Text>
          </View>
        </Page>

        {/* 4 — le niveau */}
        <Page width={width}>
          <View style={[styles.hero, { justifyContent: 'flex-end', gap: 10 }]}>
            <Art source={ART.level} label={t('onboarding.art.level')} size={112} flex={false} />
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
              {t('onboarding.levelTitle', { language })}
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
        {/* Toujours visible au-dessus du bouton, même si la page défile : on accepte en sachant. */}
        {last ? (
          <View
            style={[
              styles.consent,
              { backgroundColor: palette.glass, borderColor: palette.glassBorder },
            ]}
            testID="onboarding-consent"
          >
            <Text variant="caption13" weight="semibold" accessibilityRole="header">
              {t('onboarding.consentTitle')}
            </Text>
            <Text variant="caption12" color="neutral400">
              {t('onboarding.consentBody')}
            </Text>
            <Tappable
              accessibilityRole="link"
              accessibilityLabel={t('onboarding.consentPrivacy')}
              onPress={() => router.push('/privacy')}
              hitSlop={{ top: 14, bottom: 14 }}
              pressScale={0.97}
              style={styles.consentLink}
              testID="onboarding-privacy"
            >
              <Text variant="caption12" color="accent300" weight="medium">
                {t('onboarding.consentPrivacy')}
              </Text>
            </Tappable>
          </View>
        ) : null}
        <PillButton
          label={t(last ? 'onboarding.accept' : 'onboarding.next')}
          onPress={last ? finish : () => goTo(page + 1)}
          icon={last ? <ArrowRight size={17} weight="bold" /> : undefined}
          testID={last ? 'onboarding-start' : 'onboarding-next'}
        />
      </View>
    </View>
  );
}

/**
 * Une page du carrousel. Elle défile verticalement quand son contenu dépasse (iPhone SE, grande
 * taille de texte) ; sinon `flexGrow` la tend sur toute la hauteur, comme une page fixe.
 */
function Page({ width, children }: { width: number; children: React.ReactNode }) {
  // Le bas s'estompe : quand la page défile (dernière page avec le consentement, petit écran),
  // la ligne qui dépasse se fond au lieu d'être tranchée net au-dessus des points.
  return (
    <MaskedView
      style={{ width }}
      maskElement={
        <View style={styles.flex}>
          <View style={[styles.flex, { backgroundColor: '#000' }]} />
          <LinearGradient colors={['#000', 'transparent']} style={styles.pageFade} />
        </View>
      }
    >
      <ScrollView
        style={styles.flex}
        contentContainerStyle={styles.page}
        alwaysBounceVertical={false}
        showsVerticalScrollIndicator={false}
      >
        {children}
      </ScrollView>
    </MaskedView>
  );
}

/**
 * Illustration en haut de page. Les pages défilent (petits écrans, grand texte) : une image
 * « flexible » y prendrait sa hauteur naturelle et repousserait le texte sous les points de
 * pagination. Sa hauteur suit donc l'écran (30 %, entre 160 et 300 pt).
 */
function Art({
  source,
  label,
  size,
  flex = true,
}: {
  source: ImageSourcePropType;
  label: string;
  size?: number;
  flex?: boolean;
}) {
  const { height } = useWindowDimensions();
  const heroHeight = Math.min(300, Math.max(160, Math.round(height * 0.3)));
  return (
    <View style={flex ? styles.heroArt : styles.artFixed}>
      <Image
        source={source}
        accessibilityLabel={label}
        accessibilityRole="image"
        resizeMode="contain"
        style={flex ? { width: '100%', height: heroHeight } : { width: size, height: size }}
      />
    </View>
  );
}

function Dot({ on }: { on: boolean }) {
  const { palette } = useTheme();
  const reduced = useReducedMotion();
  // Mouvement réduit : le point actif change de taille sans ressort.
  const style = useAnimatedStyle(() => ({
    width: reduced ? (on ? 22 : 7) : withSpring(on ? 22 : 7, motion.snap),
    opacity: reduced ? (on ? 1 : 0.35) : withSpring(on ? 1 : 0.35, motion.snap),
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
  page: { flexGrow: 1, paddingHorizontal: 24, paddingTop: 8, paddingBottom: 20, gap: 24 },
  pageFade: { height: 18 },
  // `flexGrow` (base = contenu) plutôt que `flex: 1` (base 0) : dans une page qui défile, le
  // bloc garde au moins la hauteur de son contenu au lieu de s'écraser.
  hero: { flexGrow: 1, alignItems: 'center', justifyContent: 'center' },
  // Le bloc de l'illustration absorbe l'espace libre (texte calé en bas sur grand écran).
  heroArt: { flexGrow: 1, alignItems: 'center', justifyContent: 'center' },
  artFixed: { alignItems: 'center', marginBottom: 14 },
  copy: { gap: 10, paddingBottom: 8 },
  title: { letterSpacing: -0.8 },
  body: { lineHeight: 24, maxWidth: 340 },
  steps: { width: '100%', gap: 10 },
  step: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  stepIcon: {
    width: 30,
    height: 30,
    borderRadius: 10,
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
  consent: { borderRadius: 16, borderWidth: 1, paddingVertical: 12, paddingHorizontal: 14, gap: 4 },
  consentLink: { alignSelf: 'flex-start', paddingTop: 2 },
  dots: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 6 },
  dot: { height: 7, borderRadius: 999 },
});
