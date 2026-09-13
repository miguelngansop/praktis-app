/** Recherche de l'Historique (F-51) : titre, kicker, jour (« hier »), heure (« 18:32 »). */
import { dayLabel, timeLabel, type Session } from '@/db';

export interface Searchable {
  title: string;
  kicker: string;
  sessions: Pick<Session, 'startedAt'>[];
}

export function matchesQuery(item: Searchable, query: string, now: Date = new Date()): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const hay = [
    item.title,
    item.kicker,
    ...item.sessions.map((s) => `${dayLabel(s.startedAt, now)} ${timeLabel(s.startedAt)}`),
  ]
    .join(' ')
    .toLowerCase();
  return hay.includes(q);
}
