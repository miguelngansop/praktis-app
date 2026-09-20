import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect, useRouter } from 'expo-router';
import {
  ArrowRight,
  ArrowUpRight,
  Bell,
  BookOpen,
  Briefcase,
  ChartLineUp,
  ChatCircleDots,
  ChatsCircle,
  Check,
  Clock,
  Headphones,
  Microphone,
  Moon,
  Pause,
  Play,
  Plus,
  PresentationChart,
  Sparkle,
  Sun,
  Waveform as WaveformIcon,
  type Icon,
} from 'phosphor-react-native';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, { FadeInDown, useReducedMotion } from 'react-native-reanimated';
import Svg, { Circle, Defs, LinearGradient as SvgGradient, Path, Stop } from 'react-native-svg';

import { plural, type ExerciseKind } from '@/db';
import { DailyRow } from '@/features/library/DailyRow';
import { useModelPlayback } from '@/features/model/useModelPlayback';
import { feelingLabel, t } from '@/i18n';
import {
  IconButton,
  PillButton,
  Screen,
  Sparkline,
  Tappable,
  Text,
  Waveform,
  brand,
  motion,
  useScreenActive,
  useTheme,
} from '@/ui';

import { RemindersSheet } from './RemindersSheet';
import { useHome, type HomeExercise } from './useHome';

const KIND_ICONS: Record<ExerciseKind, Icon> = {
  pitch: ChatsCircle,
  interview: Briefcase,
  pronunciation: WaveformIcon,
  presentation: PresentationChart,
  other: Microphone,
  daily: ChatCircleDots,
};

const enter = (index: number) =>
  FadeInDown.delay(index * 65)
    .springify()
    .damping(motion.enter.damping)
    .stiffness(motion.enter.stiffness);

/** L'accueil invite à pratiquer, puis donne accès à la bibliothèque et à la progression. */
export function HomeScreen() {
  const router = useRouter();
  const { palette, name, toggle } = useTheme();
  const reduced = useReducedMotion();
  const focused = useScreenActive();
  const { active, next, nextExercise, totalReps } = useHome();
  const [listeningId, setListeningId] = useState<string | null>(null);
  const [remindersOpen, setRemindersOpen] = useState(false);
  const featured = nextExercise ?? active.find((exercise) => exercise.currentVersion) ?? null;
  const { width } = useWindowDimensions();

  const openPractice = (id: string) => {
    setListeningId(null);
    router.push({ pathname: '/practice/[exerciseId]', params: { exerciseId: id } });
  };
  const goCreate = () => {
    setListeningId(null);
    router.push('/create/context');
  };
  const showHistory = () => {
    setListeningId(null);
    router.push('/history');
  };

  // Une écoute rapide ne doit pas continuer sous un autre écran ou en arrière-plan.
  useFocusEffect(useCallback(() => () => setListeningId(null), []));
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active') setListeningId(null);
    });
    return () => subscription.remove();
  }, []);

  return (
    <Screen
      testID="home"
      withTabBar
      gap={18}
      aurora={0.8}
      header={
        <View style={styles.header}>
          <View style={styles.brand}>
            <View
              style={[
                styles.brandIcon,
                { backgroundColor: palette.primaryFill, borderColor: palette.glassBorder },
              ]}
            >
              <WaveformIcon size={21} weight="bold" color={palette.accentRamp[300]} />
            </View>
            <Text variant="title22" accessibilityRole="header">
              {t('app.name')}
            </Text>
          </View>
          <View style={styles.headerActions}>
            <IconButton
              size={44}
              accessibilityLabel={t('home.toggleTheme')}
              onPress={toggle}
              icon={
                name === 'dark' ? (
                  <Sun size={19} color={palette.neutral[300]} />
                ) : (
                  <Moon size={19} color={palette.neutral[300]} />
                )
              }
            />
            <IconButton
              size={44}
              accessibilityLabel={t('home.reminders')}
              badge={!!next}
              onPress={() => {
                setListeningId(null);
                setRemindersOpen(true);
              }}
              icon={<Bell size={19} color={palette.neutral[300]} />}
            />
          </View>
        </View>
      }
    >
      {active.length === 0 ? (
        <EmptyState onCreate={goCreate} />
      ) : (
        <>
          <Animated.View entering={reduced ? undefined : enter(0)} style={styles.welcome}>
            <Text variant="caption13" color="neutral500">
              {t('home.welcome')}
            </Text>
            <View
              accessible
              accessibilityRole="header"
              accessibilityLabel={`${t('home.welcomeTitle')} ${t('home.welcomeAccent')}`}
            >
              <Text variant="title34" style={styles.welcomeTitle}>
                {t('home.welcomeTitle')}
              </Text>
              <Text variant="title34" color="accent300" style={styles.welcomeTitle}>
                {t('home.welcomeAccent')}
              </Text>
            </View>
          </Animated.View>

          {featured ? (
            <Animated.View entering={reduced ? undefined : enter(1)}>
              <SessionHero
                exercise={featured}
                reminder={next?.timeOfDay ?? null}
                onPress={() => openPractice(featured.id)}
                compact={width < 360}
              />
            </Animated.View>
          ) : null}

          <Animated.View entering={reduced ? undefined : enter(2)}>
            <Tappable
              accessibilityRole="button"
              accessibilityLabel={t('home.openProgress', { count: totalReps })}
              onPress={showHistory}
              pressScale={0.985}
              style={[
                styles.progress,
                { backgroundColor: palette.glass, borderColor: palette.glassBorder },
              ]}
            >
              <View style={[styles.progressIcon, { backgroundColor: `${palette.accent}18` }]}>
                <ChartLineUp size={22} color={palette.accentRamp[300]} />
              </View>
              <View style={styles.progressText}>
                <Text variant="body15" weight="semibold">
                  {t('home.progressCount', { count: totalReps })}
                </Text>
                <Text variant="caption12" color="neutral500">
                  {totalReps ? t('home.progressHint') : t('home.progressStart')}
                </Text>
              </View>
              <ArrowUpRight size={18} color={palette.accentRamp[300]} />
            </Tappable>
          </Animated.View>

          <Animated.View entering={reduced ? undefined : enter(3)} style={styles.library}>
            <View style={styles.sectionHeader}>
              <View style={{ flex: 1, gap: 4 }}>
                <Text variant="title22" accessibilityRole="header">
                  {t('home.library')}
                </Text>
                <Text variant="caption12" color="neutral500">
                  {t('home.activeCount', { count: active.length })}
                </Text>
              </View>
            </View>
            {active.map((exercise) => (
              <ExerciseCard
                key={exercise.id}
                exercise={exercise}
                listening={focused && listeningId === exercise.id}
                onListen={() => setListeningId(listeningId === exercise.id ? null : exercise.id)}
                onStopped={() =>
                  setListeningId((current) => (current === exercise.id ? null : current))
                }
                onPress={() => openPractice(exercise.id)}
              />
            ))}
          </Animated.View>
          <Animated.View entering={reduced ? undefined : enter(4)}>
            <DailyRow />
          </Animated.View>
          <View style={styles.encouragement}>
            <Sparkle size={15} color={palette.accentRamp[400]} />
            <Text variant="caption12" color="neutral500" align="center">
              {t('home.encouragement')}
            </Text>
          </View>
        </>
      )}
      <RemindersSheet
        visible={remindersOpen}
        onClose={() => setRemindersOpen(false)}
        nextTime={next?.timeOfDay ?? null}
        nextExerciseId={next?.exerciseId ?? null}
        onOpenExercise={openPractice}
      />
    </Screen>
  );
}

function SessionHero({
  exercise,
  reminder,
  onPress,
  compact,
}: {
  exercise: HomeExercise;
  reminder: string | null;
  onPress: () => void;
  compact: boolean;
}) {
  const { palette } = useTheme();
  const minutes = Math.max(
    1,
    Math.ceil(
      ((exercise.currentVersion?.estimatedSeconds ?? 0) * (exercise.repsPerSession + 1)) / 60,
    ),
  );
  return (
    <View style={[styles.heroShadow, palette.shadow.glow]}>
      <View style={[styles.hero, { borderColor: `${palette.onPrimary}26` }]}>
        <LinearGradient
          pointerEvents="none"
          colors={palette.gradient.hero}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0.9 }}
          style={StyleSheet.absoluteFill}
        />
        <LinearGradient
          pointerEvents="none"
          colors={palette.gradient.glow}
          start={{ x: 0, y: 0 }}
          end={{ x: 0.7, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
        <View
          pointerEvents="none"
          accessible={false}
          style={[styles.heroArt, compact && { right: -64, opacity: 0.55 }]}
        >
          <VoiceArtwork />
        </View>
        <View style={styles.heroTop}>
          <View
            style={[
              styles.heroPill,
              { backgroundColor: `${palette.onPrimary}16`, borderColor: `${palette.onPrimary}26` },
            ]}
          >
            <Sparkle size={13} weight="fill" color={palette.onPrimary} />
            <Text
              variant="caption11"
              weight="semibold"
              color={palette.onPrimary}
              style={styles.overline}
            >
              {t('home.featured')}
            </Text>
          </View>
        </View>
        <View style={styles.heroContent}>
          <Text variant="caption12" color={`${palette.onPrimary}cc`}>
            {exercise.kicker}
          </Text>
          <Text variant="title22" color={palette.onPrimary} numberOfLines={2}>
            {exercise.title}
          </Text>
          <View style={styles.heroMeta}>
            <Text variant="caption12" color={`${palette.onPrimary}d9`}>
              {plural(exercise.repsPerSession, t('common.rep'))}
            </Text>
            <View style={[styles.dot, { backgroundColor: `${palette.onPrimary}70` }]} />
            <Clock size={13} color={`${palette.onPrimary}d9`} />
            <Text variant="caption12" color={`${palette.onPrimary}d9`}>
              {t('home.estimatedTime', { minutes })}
            </Text>
          </View>
        </View>
        <Tappable
          accessibilityRole="button"
          accessibilityLabel={t('home.startSessionFor', { title: exercise.title })}
          onPress={onPress}
          pressScale={0.975}
          style={[styles.heroCta, { backgroundColor: palette.onPrimary }]}
        >
          <Play size={16} weight="fill" color={brand.ink} />
          <Text variant="body15" weight="semibold" color={brand.ink} style={{ flex: 1 }}>
            {t('home.startSession')}
          </Text>
          <ArrowRight size={19} weight="bold" color={brand.ink} />
        </Tappable>
        <View style={styles.heroReminder}>
          <Bell size={12} color={`${palette.onPrimary}c2`} />
          <Text variant="caption11" color={`${palette.onPrimary}c2`}>
            {reminder ? t('home.nextReminder', { time: reminder }) : t('home.atYourPace')}
          </Text>
        </View>
      </View>
    </View>
  );
}

/** Motif vectoriel de voix : léger, net à toutes les tailles, sans ressource à télécharger. */
function VoiceArtwork() {
  const { palette } = useTheme();
  return (
    <Svg width={182} height={182} viewBox="0 0 182 182">
      <Defs>
        <SvgGradient id="homeVoice" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor={palette.onPrimary} stopOpacity={0.75} />
          <Stop offset="1" stopColor={palette.onPrimary} stopOpacity={0.08} />
        </SvgGradient>
      </Defs>
      <Circle
        cx={91}
        cy={91}
        r={84}
        stroke={palette.onPrimary}
        strokeOpacity={0.1}
        strokeWidth={1}
        fill="none"
      />
      <Circle
        cx={91}
        cy={91}
        r={66}
        stroke={palette.onPrimary}
        strokeOpacity={0.12}
        strokeWidth={1}
        fill="none"
      />
      <Circle
        cx={91}
        cy={91}
        r={48}
        fill={palette.onPrimary}
        fillOpacity={0.05}
        stroke={palette.onPrimary}
        strokeOpacity={0.15}
        strokeWidth={1}
      />
      <Path
        d="M59 85v12 M70 75v32 M81 62v58 M92 72v38 M103 55v72 M114 74v36 M125 85v14"
        stroke="url(#homeVoice)"
        strokeWidth={5}
        strokeLinecap="round"
      />
      <Circle cx={160} cy={45} r={4} fill={palette.onPrimary} fillOpacity={0.55} />
      <Circle cx={41} cy={143} r={3} fill={palette.onPrimary} fillOpacity={0.3} />
    </Svg>
  );
}

function ExerciseCard({
  exercise,
  listening,
  onListen,
  onStopped,
  onPress,
}: {
  exercise: HomeExercise;
  listening: boolean;
  onListen: () => void;
  onStopped: () => void;
  onPress: () => void;
}) {
  const { palette } = useTheme();
  const Icon = KIND_ICONS[exercise.kind];
  const lastFeeling = exercise.stats.lastSession?.feeling;
  const fresh = exercise.stats.sessionCount === 0;
  return (
    <View
      style={[
        styles.exerciseCard,
        {
          backgroundColor: palette.glass,
          borderColor: listening ? `${palette.accent}80` : palette.glassBorder,
        },
      ]}
    >
      <View style={styles.exerciseTop}>
        <Tappable
          accessibilityRole="button"
          accessibilityLabel={`${exercise.title}, ${exercise.kicker}`}
          onPress={onPress}
          pressScale={0.985}
          style={styles.exerciseOpen}
        >
          <View
            style={[
              styles.exerciseIcon,
              { backgroundColor: `${palette.accent}16`, borderColor: `${palette.accent}1f` },
            ]}
          >
            <Icon size={22} weight="duotone" color={palette.accentRamp[300]} />
          </View>
          <View style={styles.exerciseTitle}>
            <Text variant="caption11" color="accent300" weight="medium">
              {exercise.kicker}
            </Text>
            <Text variant="body15" weight="semibold" numberOfLines={2} style={{ lineHeight: 22 }}>
              {exercise.title}
            </Text>
          </View>
        </Tappable>
        {listening && exercise.currentVersion ? (
          <QuickListen
            text={exercise.currentVersion.text}
            accent={exercise.accent}
            title={exercise.title}
            onStop={onListen}
            onStopped={onStopped}
          />
        ) : (
          <IconButton
            size={44}
            accessibilityLabel={`${t('practice.listen')} — ${exercise.title}`}
            onPress={onListen}
            disabled={!exercise.currentVersion}
            icon={<Headphones size={19} color={palette.accentRamp[300]} />}
          />
        )}
      </View>
      <View style={[styles.exerciseFooter, { borderTopColor: palette.hairline }]}>
        <Text variant="caption12" color="neutral500">
          {fresh ? t('home.readyToBegin') : plural(exercise.stats.totalReps, t('common.rep'))}
        </Text>
        <View style={styles.feeling}>
          {fresh ? (
            <>
              <View style={[styles.newDot, { backgroundColor: palette.accentRamp[400] }]} />
              <Text variant="caption11" color="accent300" weight="medium">
                {t('home.newBadge')}
              </Text>
            </>
          ) : (
            <>
              <Text
                variant="caption12"
                color={lastFeeling && lastFeeling >= 4 ? 'accent300' : 'neutral400'}
              >
                {feelingLabel(lastFeeling)}
              </Text>
              <Sparkline
                values={exercise.stats.feelings}
                height={18}
                barWidth={3}
                gap={3}
                slots={5}
              />
            </>
          )}
        </View>
      </View>
    </View>
  );
}

function QuickListen({
  text,
  accent,
  title,
  onStop,
  onStopped,
}: {
  text: string;
  accent: string;
  title: string;
  onStop: () => void;
  onStopped: () => void;
}) {
  const { palette } = useTheme();
  const pb = useModelPlayback(text, accent);
  const started = useRef(false);
  const wasPlaying = useRef(false);
  useEffect(() => {
    if (!started.current) {
      started.current = true;
      pb.toggle();
    }
    // Lancement unique au montage, libération du lecteur au démontage.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (pb.playing) wasPlaying.current = true;
    else if (wasPlaying.current && !pb.loading) onStopped();
  }, [pb.playing, pb.loading, onStopped]);
  return (
    <View style={styles.quickListen}>
      <IconButton
        size={44}
        variant="accent"
        accessibilityLabel={t('home.pausePreview', { title })}
        onPress={onStop}
        icon={
          pb.loading ? (
            <ActivityIndicator size="small" color={palette.accentRamp[200]} />
          ) : (
            <Pause size={17} weight="fill" color={palette.accentRamp[200]} />
          )
        }
      />
    </View>
  );
}

function EmptyState({ onCreate }: { onCreate: () => void }) {
  const router = useRouter();
  const { palette } = useTheme();
  const focused = useScreenActive();
  return (
    <View style={styles.empty}>
      <View
        style={[
          styles.emptyArtwork,
          { backgroundColor: palette.primaryFill, borderColor: palette.glassBorder },
        ]}
      >
        <View style={[styles.emptyOrbit, { borderColor: `${palette.accent}20` }]} />
        <Waveform active={false} idle={focused} height={56} bars={15} />
      </View>
      <View style={styles.emptyCopy}>
        <Text variant="caption12" color="accent300" weight="medium" style={styles.overline}>
          {t('home.emptyEyebrow')}
        </Text>
        <Text variant="title28" align="center" accessibilityRole="header">
          {t('home.emptyTitle')}
        </Text>
        <Text variant="body15" color="neutral500" align="center">
          {t('home.emptyBody')}
        </Text>
      </View>
      <View
        style={[
          styles.emptySteps,
          { backgroundColor: palette.glass, borderColor: palette.glassBorder },
        ]}
      >
        {[ChatsCircle, Headphones, Microphone].map((Icon, index) => (
          <View key={index} style={styles.emptyStep}>
            <View style={[styles.stepIcon, { backgroundColor: `${palette.accent}18` }]}>
              <Icon size={18} color={palette.accentRamp[300]} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text variant="body14" weight="medium">
                {t(`home.firstSteps.${index}`)}
              </Text>
            </View>
            <Check size={15} color={palette.accentRamp[400]} />
          </View>
        ))}
      </View>
      <PillButton
        label={t('home.emptyCta')}
        accessibilityLabel={t('home.newExercise')}
        onPress={onCreate}
        icon={<Plus size={18} weight="bold" />}
      />
      <PillButton
        label={t('home.emptyLibraryCta')}
        variant="ghost"
        height={46}
        onPress={() => router.push('/library')}
        icon={<BookOpen size={17} />}
      />
      <Text variant="caption12" color="neutral500" align="center">
        {t('home.emptyReassurance')}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  brandIcon: {
    width: 36,
    height: 36,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerActions: { flexDirection: 'row', gap: 8 },
  welcome: { gap: 7, paddingTop: 2 },
  welcomeTitle: { fontSize: 30, lineHeight: 36, letterSpacing: -1.05 },
  overline: { textTransform: 'uppercase', letterSpacing: 1.2 },
  heroShadow: { borderRadius: 26 },
  hero: { borderRadius: 26, padding: 18, borderWidth: 1, overflow: 'hidden' },
  heroTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  heroPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
  },
  heroArt: { position: 'absolute', right: -24, top: -58, opacity: 0.65 },
  heroContent: { gap: 6, paddingRight: 4 },
  heroMeta: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingTop: 2, flexWrap: 'wrap' },
  dot: { width: 3, height: 3, borderRadius: 2 },
  heroCta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 50,
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: 16,
    marginTop: 14,
  },
  heroReminder: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 6,
    paddingTop: 10,
  },
  progress: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: 20,
    borderWidth: 1,
  },
  progressIcon: {
    width: 40,
    height: 40,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  progressText: { flex: 1, gap: 4 },
  library: { gap: 12 },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 2 },
  exerciseCard: { borderRadius: 20, borderWidth: 1, padding: 14, gap: 12 },
  exerciseTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  exerciseOpen: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 50,
  },
  exerciseIcon: {
    width: 40,
    height: 44,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  exerciseTitle: { flex: 1, gap: 4 },
  exerciseFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 9,
    flexWrap: 'wrap',
  },
  feeling: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  newDot: { width: 5, height: 5, borderRadius: 3 },
  quickListen: { alignSelf: 'center' },
  encouragement: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7 },
  empty: { paddingTop: 26, gap: 20 },
  emptyArtwork: {
    width: 156,
    height: 156,
    borderRadius: 78,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    marginVertical: 16,
  },
  emptyOrbit: { position: 'absolute', width: 194, height: 194, borderRadius: 97, borderWidth: 1 },
  emptyCopy: { gap: 12, alignItems: 'center', paddingHorizontal: 12 },
  emptySteps: { borderRadius: 20, borderWidth: 1, padding: 16, gap: 14 },
  emptyStep: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  stepIcon: {
    width: 34,
    height: 34,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
