/** Fonctions pures de lecture (dérivées de la logique de la maquette). */
import type { Reminder, Session } from './schema';

const DAY_MS = 86_400_000;
export const MONTHS_FR = [
  'janvier',
  'février',
  'mars',
  'avril',
  'mai',
  'juin',
  'juillet',
  'août',
  'septembre',
  'octobre',
  'novembre',
  'décembre',
];
export const WEEKDAYS_FR = [
  'dimanche',
  'lundi',
  'mardi',
  'mercredi',
  'jeudi',
  'vendredi',
  'samedi',
];

export interface ScheduledReminder {
  exerciseId: string;
  exerciseTitle: string;
  timeOfDay: string;
  /** Instant de la prochaine occurrence. */
  at: Date;
}

function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

export function parseTime(hhmm: string): { h: number; m: number } {
  const [h = '0', m = '0'] = hhmm.split(':');
  return { h: Number(h), m: Number(m) };
}

/** Prochain rappel (le plus proche dans le futur) parmi des rappels actifs. */
export function nextReminder(
  items: (Pick<Reminder, 'exerciseId' | 'timeOfDay'> & { exerciseTitle: string })[],
  now: Date = new Date(),
): ScheduledReminder | null {
  let best: ScheduledReminder | null = null;
  for (const r of items) {
    const { h, m } = parseTime(r.timeOfDay);
    const at = startOfDay(now);
    at.setHours(h, m, 0, 0);
    if (at.getTime() <= now.getTime()) at.setTime(at.getTime() + DAY_MS);
    if (!best || at < best.at)
      best = {
        exerciseId: r.exerciseId,
        exerciseTitle: r.exerciseTitle,
        timeOfDay: r.timeOfDay,
        at,
      };
  }
  return best;
}

/** Ressentis dans l'ordre chronologique. */
export function feelingSeries(sessionsDesc: Pick<Session, 'feeling' | 'startedAt'>[]): number[] {
  return [...sessionsDesc]
    .filter((s) => s.feeling != null)
    .sort((a, b) => a.startedAt - b.startedAt)
    .map((s) => s.feeling as number);
}

/** Tendance = dernier − premier, ou null s'il y a moins de 3 points (maquette : « — »). */
export function trend(series: number[]): number | null {
  if (series.length < 3) return null;
  return Math.max(0, (series.at(-1) ?? 0) - (series[0] ?? 0));
}

/** « Aujourd'hui », « Hier », « lundi 8 septembre » (< 7 j), « 8 août ». */
export function dayLabel(ts: number, now: Date = new Date()): string {
  const d = new Date(ts);
  const k = Math.round((startOfDay(now).getTime() - startOfDay(d).getTime()) / DAY_MS);
  if (k <= 0) return "Aujourd'hui";
  if (k === 1) return 'Hier';
  if (k < 7) return `${WEEKDAYS_FR[d.getDay()]} ${d.getDate()} ${MONTHS_FR[d.getMonth()]}`;
  return `${d.getDate()} ${MONTHS_FR[d.getMonth()]}`;
}

export function timeLabel(ts: number): string {
  const d = new Date(ts);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/** « 0:27 » à partir de millisecondes. */
export function durationLabel(ms: number): string {
  const s = Math.round(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export interface DayGroup<T> {
  label: string;
  items: T[];
}

/** Regroupe des sessions (déjà triées de la plus récente à la plus ancienne) par jour. */
export function groupSessionsByDay<T extends Pick<Session, 'startedAt'>>(
  list: T[],
  now: Date = new Date(),
): DayGroup<T>[] {
  const groups: DayGroup<T>[] = [];
  for (const s of list) {
    const label = dayLabel(s.startedAt, now);
    const g = groups.at(-1);
    if (g && g.label === label) g.items.push(s);
    else groups.push({ label, items: [s] });
  }
  return groups;
}

/** Pluriel simple : « 1 répétition », « 5 répétitions ». */
export function plural(n: number, singular: string, pluralForm = `${singular}s`): string {
  return `${n} ${n > 1 ? pluralForm : singular}`;
}
