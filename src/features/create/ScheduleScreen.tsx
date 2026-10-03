import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { Bell, ChartLineUp, Check, Microphone, Play } from 'phosphor-react-native';
import React, { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { ZoomIn } from 'react-native-reanimated';

import { plural, repos } from '@/db';
import { modelTtsInput, prefetchModelVoice } from '@/features/model/useModelPlayback';
import { resyncNotifications } from '@/features/notifications';
import { t } from '@/i18n';
import { log } from '@/lib/log';
import { requestPermission } from '@/notifications';
import { HOUR_OPTIONS, slotOf, useCreateFlow, type PerDay, type Reps } from '@/store/createFlow';
import {
  BackRow,
  BottomSheet,
  ListCard,
  ListRow,
  PickerSheet,
  PillButton,
  Screen,
  SectionLabel,
  StepTitle,
  Text,
  Toggle,
  useTheme,
  useToast,
} from '@/ui';

import { createExerciseFromFlow } from './createExercise';

const REPS: Reps[] = [3, 5, 8];
const PER_DAY: PerDay[] = [1, 2, 3];

/** Étape 3 — Écoute & répétition (F-30 → F-35). */
export function ScheduleScreen() {
  const router = useRouter();
  const { palette } = useTheme();
  const { flash } = useToast();
  const flow = useCreateFlow();
  const [picker, setPicker] = useState<'reps' | 'perDay' | null>(null);
  /** Index du rappel dont on choisit l'heure. */
  const [hourPicker, setHourPicker] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  /** Verrou synchrone : deux appuis dans le même instant passaient tous deux `!saving`. */
  const submitting = useRef(false);

  const repsLabel = plural(flow.reps, t('common.rep'));
  const canCreate = !saving && !flow.createdId;

  const create = async () => {
    if (submitting.current || useCreateFlow.getState().createdId) return;
    submitting.current = true;
    setSaving(true);
    try {
      // La permission ne conditionne pas la création : refus ou échec, on crée quand même.
      const granted = await requestPermission().catch((e: unknown) => {
        log.error(e, { where: 'requestPermission' });
        return false;
      });
      if (!granted) flash(t('create.notifDenied'));
      const ex = createExerciseFromFlow();
      // Créé : la sheet s'ouvre tout de suite, avant la replanification qui peut échouer.
      flow.setCreatedId(ex.id);
      // La voix se prépare pendant que la sheet s'affiche : la première écoute de la séance
      // part aussitôt au lieu d'attendre la synthèse.
      if (ex.currentVersion && !ex.libraryItemId) {
        const s = repos.settings.get();
        void prefetchModelVoice(modelTtsInput(ex.currentVersion.text, s, ex.accent), {
          deviceId: s.deviceId,
        });
      }
      try {
        await resyncNotifications();
      } catch (e) {
        log.error(e, { where: 'resyncNotifications' });
      }
    } catch (e) {
      // « Modèle manquant », écriture BD… : on le dit au lieu de laisser le bouton muet.
      log.error(e, { where: 'createExercise' });
      flash(t('create.createError'));
    } finally {
      submitting.current = false;
      setSaving(false);
    }
  };

  const finish = (target: 'practice' | 'home') => {
    const id = flow.createdId;
    flow.reset();
    // Les écrans de création quittent la pile : sinon, après la séance, « Retour »
    // retombait sur un écran « Ton texte » vidé par reset(), sans aucune action.
    router.dismissAll();
    if (target === 'practice' && id)
      router.push({ pathname: '/practice/[exerciseId]', params: { exerciseId: id } });
    else flash(t('create.addedToast'));
  };

  return (
    <Screen
      header={
        <BackRow
          label={flow.library ? t('library.crumb') : t('create.modelCrumb')}
          onPress={() => router.back()}
        />
      }
      gap={24}
      footer={
        <PillButton
          label={t('create.savePlan')}
          dimmed={!canCreate}
          onPress={create}
          testID="schedule-save"
        />
      }
      testID="create-schedule"
    >
      <StepTitle title={t('create.scheduleTitle')} intro={t('create.scheduleIntro')} />

      <View style={{ gap: 10 }}>
        <SectionLabel>{t('create.frequency')}</SectionLabel>
        <ListCard>
          <ListRow
            first
            title={t('create.repsPerSession')}
            value={`${flow.reps} ×`}
            onPress={() => setPicker('reps')}
          />
          <ListRow
            title={t('create.remindersPerDay')}
            value={t('common.times', { count: flow.perDay })}
            onPress={() => setPicker('perDay')}
          />
        </ListCard>
      </View>

      <View style={{ gap: 10 }}>
        <SectionLabel>{t('create.hours')}</SectionLabel>
        <ListCard>
          {flow.hours.map((h, i) => (
            <ListRow
              key={i}
              first={i === 0}
              title={t('create.reminderN', { n: i + 1 })}
              subtitle={t(`create.slots.${slotOf(h)}`)}
              value={h}
              onPress={() => setHourPicker(i)}
            />
          ))}
        </ListCard>
        <Text variant="caption12" color="neutral600">
          {t('create.scheduleSummary', { reps: repsLabel, hours: flow.hours.join(', ') })}
        </Text>
      </View>

      <View style={[styles.keepRow, { borderTopColor: palette.divider }]}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="body15">{t('create.keepTitle')}</Text>
          <Text variant="caption12" color="neutral600">
            {t('create.keepSub')}
          </Text>
        </View>
        <Toggle
          value={flow.keep}
          onChange={flow.setKeep}
          accessibilityLabel={t('create.keepTitle')}
        />
      </View>

      <View style={styles.explain}>
        <Text variant="caption13" color="neutral300">
          {t('create.whatHappens')}
        </Text>
        <Text variant="caption13" color="neutral500">
          {t('create.whatHappensBody', { count: flow.reps })}
        </Text>
      </View>

      <PickerSheet
        visible={picker !== null}
        title={picker === 'reps' ? t('create.repsPerSession') : t('create.remindersPerDay')}
        options={(picker === 'reps' ? REPS : PER_DAY).map((n) => ({
          key: String(n),
          label:
            picker === 'reps'
              ? plural(n, t('common.rep'))
              : `${t('common.times', { count: n })} ${t('common.perDay')}`,
        }))}
        selected={String(picker === 'reps' ? flow.reps : flow.perDay)}
        onPick={(k) => {
          if (picker === 'reps') flow.setReps(Number(k) as Reps);
          else flow.setPerDay(Number(k) as PerDay);
          setPicker(null);
        }}
        onClose={() => setPicker(null)}
      />

      <PickerSheet
        visible={hourPicker !== null}
        title={t('create.reminderN', { n: (hourPicker ?? 0) + 1 })}
        maxHeight={0.7}
        options={HOUR_OPTIONS.map((h) => {
          const taken =
            hourPicker !== null && flow.hours[hourPicker] !== h && flow.hours.includes(h);
          return {
            key: h,
            label: h,
            subtitle: taken ? t('create.hourTaken') : undefined,
            disabled: taken,
          };
        })}
        selected={hourPicker !== null ? (flow.hours[hourPicker] ?? null) : null}
        onPick={(h) => {
          if (hourPicker !== null) flow.setHour(hourPicker, h);
          setHourPicker(null);
        }}
        onClose={() => setHourPicker(null)}
      />

      <BottomSheet visible={!!flow.createdId} onClose={() => finish('home')} closable={false}>
        <Animated.View
          entering={ZoomIn.springify().damping(12).stiffness(220)}
          style={[styles.checkCircle, palette.shadow.glow]}
        >
          <LinearGradient
            colors={palette.gradient.primary}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={[StyleSheet.absoluteFill, { borderRadius: 999 }]}
          />
          <Check size={28} weight="bold" color={palette.onPrimary} />
        </Animated.View>
        <View style={{ alignItems: 'center', gap: 6 }}>
          <Text variant="title22" accessibilityRole="header">
            {t('create.createdTitle')}
          </Text>
          <Text variant="body14" color="neutral500" align="center">
            {t('create.createdSummary', {
              reps: repsLabel,
              reminders: t('create.reminder', { count: flow.perDay }),
              hours: flow.hours.join(', '),
            })}
          </Text>
        </View>
        <ListCard tone="bg">
          {[
            [Bell, t('create.createdNotif')],
            [Microphone, t('create.createdLoop')],
            [ChartLineUp, t('create.createdProgress')],
          ].map(([IconCmp, label], i) => {
            const I = IconCmp as typeof Bell;
            return (
              <ListRow
                key={i}
                first={i === 0}
                minHeight={44}
                title={label as string}
                chevron={false}
                titleColor={palette.neutral[300]}
                left={<I size={18} color={palette.accentRamp[300]} />}
              />
            );
          })}
        </ListCard>
        <PillButton
          label={t('create.startFirst')}
          onPress={() => finish('practice')}
          icon={<Play size={15} weight="fill" />}
          testID="schedule-start-first"
        />
        <PillButton
          label={t('create.laterReminder')}
          variant="ghost"
          height={46}
          onPress={() => finish('home')}
          testID="schedule-later"
        />
      </BottomSheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  keepRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    borderTopWidth: 1,
    paddingTop: 18,
  },
  explain: { gap: 4, paddingHorizontal: 4 },
  checkCircle: {
    width: 64,
    height: 64,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
  },
});
