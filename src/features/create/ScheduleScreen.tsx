import { useRouter } from 'expo-router';
import { Bell, ChartLineUp, Check, Microphone, Play } from 'phosphor-react-native';
import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { plural } from '@/db';
import { t } from '@/i18n';
import { requestPermission } from '@/notifications';
import { HOUR_OPTIONS, slotOf, useCreateFlow, type PerDay, type Reps } from '@/store/createFlow';
import {
  BackRow,
  BottomSheet,
  ListCard,
  ListRow,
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

  const repsLabel = plural(flow.reps, t('common.rep'));
  const canCreate = !saving;

  const create = async () => {
    if (!canCreate) return;
    setSaving(true);
    try {
      const granted = await requestPermission();
      if (!granted) flash(t('create.notifDenied'));
      const ex = await createExerciseFromFlow();
      flow.setCreatedId(ex.id);
    } finally {
      setSaving(false);
    }
  };

  const finish = (target: 'practice' | 'home') => {
    const id = flow.createdId;
    flow.reset();
    if (target === 'practice' && id)
      router.replace({ pathname: '/practice/[exerciseId]', params: { exerciseId: id } });
    else {
      router.dismissAll();
      flash(t('create.addedToast'));
    }
  };

  return (
    <Screen
      header={<BackRow label={t('create.modelCrumb')} onPress={() => router.back()} />}
      gap={24}
      footer={<PillButton label={t('create.savePlan')} dimmed={!canCreate} onPress={create} />}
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

      <View style={[styles.keepRow, { borderTopColor: palette.neutral[900] }]}>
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
          {t('create.whatHappensBody', { reps: repsLabel })}
        </Text>
      </View>

      <BottomSheet
        visible={picker !== null}
        onClose={() => setPicker(null)}
        title={picker === 'reps' ? t('create.repsPerSession') : t('create.remindersPerDay')}
      >
        <ListCard tone="bg">
          {(picker === 'reps' ? REPS : PER_DAY).map((n, i) => {
            const on = picker === 'reps' ? flow.reps === n : flow.perDay === n;
            const label =
              picker === 'reps'
                ? plural(n, t('common.rep'))
                : `${t('common.times', { count: n })} ${t('common.perDay')}`;
            return (
              <ListRow
                key={n}
                first={i === 0}
                minHeight={50}
                title={label}
                titleColor={on ? palette.text : palette.neutral[300]}
                chevron={false}
                right={
                  on ? <Check size={18} weight="bold" color={palette.accentRamp[300]} /> : null
                }
                onPress={() => {
                  if (picker === 'reps') flow.setReps(n as Reps);
                  else flow.setPerDay(n as PerDay);
                  setPicker(null);
                }}
              />
            );
          })}
        </ListCard>
      </BottomSheet>

      <BottomSheet
        visible={hourPicker !== null}
        onClose={() => setHourPicker(null)}
        title={t('create.reminderN', { n: (hourPicker ?? 0) + 1 })}
        maxHeight={0.7}
      >
        <ListCard tone="bg">
          {HOUR_OPTIONS.map((h, i) => {
            const on = hourPicker !== null && flow.hours[hourPicker] === h;
            const taken = !on && flow.hours.includes(h);
            return (
              <ListRow
                key={h}
                first={i === 0}
                minHeight={48}
                title={h}
                titleColor={on ? palette.text : taken ? palette.neutral[600] : palette.neutral[300]}
                subtitle={taken ? t('create.hourTaken') : undefined}
                chevron={false}
                right={
                  on ? <Check size={18} weight="bold" color={palette.accentRamp[300]} /> : null
                }
                onPress={
                  taken
                    ? undefined
                    : () => {
                        if (hourPicker !== null) flow.setHour(hourPicker, h);
                        setHourPicker(null);
                      }
                }
              />
            );
          })}
        </ListCard>
      </BottomSheet>

      <BottomSheet visible={!!flow.createdId} onClose={() => finish('home')} closable={false}>
        <View style={[styles.checkCircle, { backgroundColor: `${palette.accent}33` }]}>
          <Check size={26} weight="bold" color={palette.accentRamp[200]} />
        </View>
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
          icon={<Play size={15} weight="fill" color={palette.accentRamp[100]} />}
        />
        <PillButton
          label={t('create.laterReminder')}
          variant="ghost"
          height={46}
          onPress={() => finish('home')}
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
    width: 56,
    height: 56,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
  },
});
