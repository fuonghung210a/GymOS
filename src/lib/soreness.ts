import type { AppData, Exercise } from '@/types';
import { shiftDate, today } from './date';
import { dayNumber, mean, median } from './math';
import { SORE_FROM } from './readiness';
import { completedSets, findExercise, muscleVolume } from './stats';

// Nối đau mỏi từng nhóm cơ với buổi tập gây ra nó. Chỉ dùng số người dùng đã chấm: ngày không chấm
// thì không đoán, và buổi nào không có ngày chấm sau đó thì bỏ qua.

const WINDOW = 90;
/** Đau sau tập thường hết trong một tuần; lâu hơn thì khó còn là do buổi đó. */
const FOLLOW = 7;
/** Ít set hơn thì chưa đủ gây mỏi rõ. */
const MIN_SETS = 3;
/** Số buổi có chấm trước khi kết luận về một nhóm cơ, hoặc về một bài. */
export const MIN_SESSIONS = 3;
/** Chênh từ mức này mới coi là một bài làm mỏi lâu hơn. */
const LONGER_BY = 0.75;

type Source = Pick<AppData, 'workouts' | 'exercises' | 'recovery'>;

/** Một buổi tập của một nhóm cơ và những gì xảy ra với nhóm đó trong các ngày sau. */
interface Session {
  group: string;
  /** Ngày cuối còn chấm từ mức đau vừa trở lên, tính từ hôm tập; 0 là hôm sau đã ổn. */
  soreDays: number;
  peak: number;
  /** Lần chấm cuối vẫn còn đau, nên thực tế có thể lâu hơn. */
  open: boolean;
  /** Các bài có nhóm này là cơ chính hoặc cơ phụ. */
  exercises: string[];
}

function sessionsOf(data: Source, date: string): Session[] {
  const from = shiftDate(date, -WINDOW);
  const ratings = new Map(data.recovery.map((x) => [x.date, x.soreMuscles]));
  const days = new Map<string, string[]>();
  const setsOn = new Map<string, ReturnType<typeof completedSets>>();
  for (const w of data.workouts)
    if (w.date >= from && w.date < date)
      setsOn.set(w.date, [...(setsOn.get(w.date) ?? []), ...completedSets(w)]);
  for (const [day, sets] of setsOn)
    for (const [group, v] of Object.entries(muscleVolume(sets, data.exercises)))
      if (v.direct >= MIN_SETS) days.set(group, [...(days.get(group) ?? []), day]);

  return [...days].flatMap(([group, list]) => {
    const dates = list.sort();
    return dates.flatMap((day, i): Session[] => {
      // Dừng trước buổi kế tiếp của nhóm này, vì sau đó là mỏi của buổi mới.
      const next = dates[i + 1];
      const last = Math.min(
        FOLLOW,
        dayNumber(date) - dayNumber(day),
        next ? dayNumber(next) - dayNumber(day) - 1 : FOLLOW,
      );
      const rated: { ago: number; score: number }[] = [];
      for (let ago = 1; ago <= last; ago++) {
        const score = ratings.get(shiftDate(day, ago))?.[group];
        if (score !== undefined) rated.push({ ago, score });
      }
      if (!rated.length) return [];
      const soreDays = rated.findLast((x) => x.score >= SORE_FROM)?.ago ?? 0;
      return [
        {
          group,
          soreDays,
          peak: Math.max(...rated.map((x) => x.score)),
          open: soreDays > 0 && rated.at(-1)!.ago === soreDays,
          exercises: [...new Set(setsOn.get(day)!.map((s) => s.ex))].filter((id) => {
            const e = findExercise(data.exercises, id);
            return e.group === group || e.secondary === group;
          }),
        },
      ];
    });
  });
}

export interface MuscleRest {
  group: string;
  sessions: number;
  /** Nên tập lại nhóm này sau bao nhiêu ngày kể từ hôm tập. */
  restDays: number;
  peak: number;
  /** Đa số lần chấm dừng khi còn đau, nên con số là mức ít nhất. */
  atLeast: boolean;
}

/** Bài (hoặc các bài luôn tập cùng nhau) đi kèm những lần mỏi lâu hơn hẳn. */
export interface SoreExercise {
  exercises: Exercise[];
  group: string;
  /** Số ngày đau trung bình khi có bài này và khi không có. */
  withDays: number;
  withoutDays: number;
  sessions: number;
}

export interface SorenessPattern {
  muscles: MuscleRest[];
  exercises: SoreExercise[];
  /** Nhóm cơ đã chấm nhưng chưa đủ buổi. */
  pending: { group: string; sessions: number }[];
}

export function sorenessPattern(data: Source, date = today()): SorenessPattern {
  const byGroup = new Map<string, Session[]>();
  for (const s of sessionsOf(data, date))
    byGroup.set(s.group, [...(byGroup.get(s.group) ?? []), s]);

  const result: SorenessPattern = { muscles: [], exercises: [], pending: [] };
  for (const [group, sessions] of byGroup) {
    if (sessions.length < MIN_SESSIONS) {
      result.pending.push({ group, sessions: sessions.length });
      continue;
    }
    const sore = sessions.filter((s) => s.soreDays > 0);
    result.muscles.push({
      group,
      sessions: sessions.length,
      restDays: Math.ceil(median(sessions.map((s) => s.soreDays))) + 1,
      peak: Math.round(median(sessions.map((s) => s.peak))),
      atLeast: sore.length > 0 && sore.filter((s) => s.open).length * 2 > sore.length,
    });

    // Các bài luôn đi cùng nhau thì không tách được, nên gộp thành một dòng.
    const together = new Map<string, string[]>();
    for (const id of new Set(sessions.flatMap((s) => s.exercises))) {
      const pattern = sessions.map((s) => Number(s.exercises.includes(id))).join('');
      together.set(pattern, [...(together.get(pattern) ?? []), id]);
    }
    for (const [pattern, ids] of together) {
      const having = sessions.filter((_, i) => pattern[i] === '1');
      const others = sessions.filter((_, i) => pattern[i] === '0');
      if (having.length < MIN_SESSIONS || others.length < MIN_SESSIONS) continue;
      const withDays = mean(having.map((s) => s.soreDays));
      const withoutDays = mean(others.map((s) => s.soreDays));
      if (withDays - withoutDays < LONGER_BY) continue;
      result.exercises.push({
        exercises: ids.map((id) => findExercise(data.exercises, id)),
        group,
        withDays,
        withoutDays,
        sessions: having.length,
      });
    }
  }
  result.muscles.sort((a, b) => b.restDays - a.restDays || b.sessions - a.sessions);
  result.exercises.sort((a, b) => b.withDays - b.withoutDays - (a.withDays - a.withoutDays));
  result.pending.sort((a, b) => b.sessions - a.sessions);
  return result;
}

/** Hai buổi gần nhau nhất trong lịch tuần cùng tập một nhóm cơ; null khi mỗi tuần chỉ có một buổi. */
export function closestInWeek(
  data: Pick<AppData, 'schedule' | 'templates' | 'exercises'>,
  group: string,
) {
  const days = [1, 2, 3, 4, 5, 6, 0].filter((day) => {
    const template = data.templates.find((t) => t.id === data.schedule[day]);
    return template?.ex.some((id) => findExercise(data.exercises, id).group === group);
  });
  if (days.length < 2) return null;
  return days
    .map((from, i) => {
      const to = days[(i + 1) % days.length];
      return { from, to, gap: (to - from + 7) % 7 };
    })
    .sort((a, b) => a.gap - b.gap)[0];
}

/** Các nhóm cơ còn đau ở lần chấm hôm qua hoặc hôm kia, để hôm nay hỏi tiếp cho tới khi hết. */
export function stillSore(recovery: AppData['recovery'], date: string) {
  for (const ago of [1, 2]) {
    const rated = recovery.find((x) => x.date === shiftDate(date, -ago))?.soreMuscles;
    if (rated)
      return Object.entries(rated).flatMap(([group, score]) =>
        score >= SORE_FROM ? [{ group, score, ago }] : [],
      );
  }
  return [];
}
