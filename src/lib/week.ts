import type { AppData } from '@/types';
import { shiftDate, today, weekdayOf } from './date';
import { foodDays } from './foodCost';
import { insightsOf, lifts, type Finding, type Lift } from './insights';
import { dayNumber, mean } from './math';
import { completedSets, templateOn, volume } from './stats';

// Tổng kết một tuần, từ thứ Hai tới Chủ nhật. Tuần đang chạy thì tính tới hôm nay.

/** Thứ Hai của tuần có ngày `date`. */
export const mondayOf = (date: string) => shiftDate(date, -((weekdayOf(date) + 6) % 7));

/** Tuần nên mở đầu tiên: tuần này, riêng thứ Hai thì tuần vừa xong vì tuần mới chưa có gì. */
export const latestWeek = (date = today()) =>
  mondayOf(weekdayOf(date) === 1 ? shiftDate(date, -1) : date);

export interface WeekSummary {
  from: string;
  to: string;
  /** Tuần đã qua hết. */
  finished: boolean;
  /** Không ghi gì trong tuần. */
  empty: boolean;
  workouts: number;
  /** Số buổi theo lịch tuần hiện tại; 0 khi chưa xếp lịch. */
  planned: number;
  sets: number;
  volume: number;
  lifts: Record<'up' | 'flat' | 'down' | 'new', Lift[]>;
  /** null khi chưa có ngày nào ghi đủ bữa. */
  food: { protein: number; kcal: number; reached: number; days: number } | null;
  /** Cân nặng trung bình của tuần, và chênh với tuần trước khi cả hai đều có cân. */
  weight: { average: number; count: number; change: number | null } | null;
  sleep: { average: number; nights: number; short: number; change: number | null } | null;
  todos: Finding[];
}

/** Chỉ giữ nhật ký tới hết ngày `to`, để xem lại tuần cũ không bị lẫn số của các tuần sau. */
const upTo = (data: AppData, to: string): AppData => {
  const cut = <T extends { date: string }>(items: T[]) => items.filter((x) => x.date <= to);
  return {
    ...data,
    workouts: cut(data.workouts),
    meals: cut(data.meals),
    recovery: cut(data.recovery),
    measures: cut(data.measures),
    inbody: cut(data.inbody),
  };
};

/** Hai việc đáng làm nhất, ưu tiên hai mảng khác nhau để không dồn vào một chỗ. */
function pickTodos(findings: Finding[]) {
  const act = findings.filter((f) => f.tone === 'act' && f.action);
  const [first] = act;
  if (!first) return [];
  const second = act.find((f) => f.area !== first.area) ?? act[1];
  return second ? [first, second] : [first];
}

export function weekOf(all: AppData, monday: string, now = today()): WeekSummary {
  const from = monday;
  const to = shiftDate(monday, 6);
  const finished = to < now;
  const until = finished ? to : now;
  const data = upTo(all, until);
  const during = <T extends { date: string }>(items: T[], start = from, end = until) =>
    items.filter((x) => x.date >= start && x.date <= end);

  const workouts = during(data.workouts).filter((w) => completedSets(w).length);
  const sets = workouts.flatMap(completedSets);
  const trained = new Set(sets.map((s) => s.ex));
  const groups: WeekSummary['lifts'] = { up: [], flat: [], down: [], new: [] };
  for (const lift of lifts(data, until))
    if (trained.has(lift.exercise.id)) groups[lift.status].push(lift);

  // foodDays bỏ ngày cuối vì hôm đó chưa ăn xong; tuần đã qua thì tính đủ cả Chủ nhật.
  const dayAfter = finished ? shiftDate(to, 1) : now;
  const { full } = foodDays(data, dayNumber(dayAfter) - dayNumber(from), dayAfter);

  const before = shiftDate(from, -7);
  const values = (key: 'weight' | 'sleep', start?: string, end?: string) =>
    during(data.recovery, start, end).flatMap((x) => x[key] ?? []);
  /** Chênh với trung bình tuần trước; tuần trước không có số thì không so. */
  const changeOf = (key: 'weight' | 'sleep', average: number) => {
    const old = values(key, before, shiftDate(from, -1));
    return old.length ? average - mean(old) : null;
  };
  const weights = values('weight');
  const nights = values('sleep');

  return {
    from,
    to,
    finished,
    empty: !workouts.length && !during(data.meals).length && !weights.length && !nights.length,
    workouts: workouts.length,
    planned: Array.from({ length: 7 }, (_, i) => shiftDate(from, i)).filter((d) =>
      templateOn(data, d),
    ).length,
    sets: sets.length,
    volume: volume(sets),
    lifts: groups,
    food: full.length
      ? {
          protein: mean(full.map((d) => d.total.p)),
          kcal: mean(full.map((d) => d.total.kcal)),
          reached: full.filter((d) => d.total.p >= data.goals.protein * 0.9).length,
          days: full.length,
        }
      : null,
    weight: weights.length
      ? {
          average: mean(weights),
          count: weights.length,
          change: changeOf('weight', mean(weights)),
        }
      : null,
    sleep: nights.length
      ? {
          average: mean(nights),
          nights: nights.length,
          short: nights.filter((h) => h < 6.5).length,
          change: changeOf('sleep', mean(nights)),
        }
      : null,
    todos: pickTodos(insightsOf(data, dayAfter).findings),
  };
}

/** "2 bài lên, 1 bài đứng yên"; rỗng khi chưa bài nào đủ buổi để so. */
export const liftCounts = ({ lifts: { up, flat, down } }: WeekSummary) =>
  [
    up.length && `${up.length} bài lên`,
    flat.length && `${flat.length} bài đứng yên`,
    down.length && `${down.length} bài giảm`,
  ]
    .filter(Boolean)
    .join(', ');
