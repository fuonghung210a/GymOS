import { describe, expect, it } from 'vitest';
import { createInitialData } from '@/data/seed';
import type { AppData, Meal, Workout } from '@/types';
import { shiftDate } from './date';
import { latestWeek, liftCounts, mondayOf, weekOf } from './week';

// 2026-12-14 là thứ Hai.
const MONDAY = '2026-12-14';
const NOW = '2026-12-24';
const at = (n: number) => shiftDate(MONDAY, n);
const session = (date: string, ex: string, weight: number): Workout => ({
  id: `${date}-${ex}`,
  date,
  name: 'Tập',
  sets: [1, 2, 3].map(() => ({ ex, weight, reps: 8, rir: 2, done: true })),
});
/** Ăn đủ calo, 200 g ức gà mỗi ngày. */
const eating = (date: string, chicken = 200): Meal[] => [
  { id: `a${date}`, date, meal: 'Trưa', food: 'rice', grams: 1400 },
  { id: `b${date}`, date, meal: 'Tối', food: 'chicken', grams: chicken },
];
const make = (over: Partial<AppData>): AppData => ({
  ...createInitialData(),
  demo: false,
  workouts: [],
  meals: [],
  recovery: [],
  ...over,
});

describe('tuần', () => {
  it('bắt đầu từ thứ Hai; thứ Hai thì mở tuần vừa xong', () => {
    expect(mondayOf('2026-12-20')).toBe(MONDAY);
    expect(mondayOf(MONDAY)).toBe(MONDAY);
    expect(latestWeek('2026-12-21')).toBe(MONDAY);
    expect(latestWeek('2026-12-22')).toBe('2026-12-21');
  });

  it('đếm buổi, đạm, cân nặng, giấc ngủ của đúng tuần và so với tuần trước', () => {
    const week = weekOf(
      make({
        workouts: [session(at(-1), 'RDL', 60), session(at(0), 'RDL', 60), session(at(6), 'BP', 50)],
        meals: [-1, 0, 6, 7].flatMap((n) => eating(at(n))),
        recovery: [
          { id: '1', date: at(-3), weight: 72, sleep: 6 },
          { id: '2', date: at(1), weight: 72.4, sleep: 7 },
          { id: '3', date: at(6), weight: 72.8, sleep: 6 },
          { id: '4', date: at(7), weight: 80, sleep: 9 },
        ],
        schedule: { 1: 'ppl-push', 3: 'ppl-pull' },
      }),
      MONDAY,
      NOW,
    );
    expect(week).toMatchObject({ to: '2026-12-20', finished: true, workouts: 2, planned: 2 });
    expect(week.sets).toBe(6);
    // Chủ nhật của tuần đã qua vẫn được tính, ngày ngoài tuần thì không.
    expect(week.food?.days).toBe(2);
    expect(week.weight).toMatchObject({ count: 2, average: 72.6 });
    expect(week.weight?.change).toBeCloseTo(0.6);
    expect(week.sleep).toMatchObject({ nights: 2, average: 6.5, short: 1, change: 0.5 });
  });

  it('xếp bài theo xu hướng tính tới cuối tuần đó, không nhìn trước tuần sau', () => {
    const workouts = [-28, -21, -14, -7, 0].flatMap((n, i) => [
      session(at(n), 'RDL', 60 + i * 2.5),
      session(at(n), 'BP', 60),
    ]);
    const later = [session(at(8), 'RDL', 20), session(at(9), 'RDL', 20)];
    const week = weekOf(make({ workouts: [...workouts, ...later] }), MONDAY, NOW);
    expect(week.lifts.up.map((l) => l.exercise.id)).toEqual(['RDL']);
    expect(week.lifts.flat.map((l) => l.exercise.id)).toEqual(['BP']);
    expect(liftCounts(week)).toBe('1 bài lên, 1 bài đứng yên');
  });

  it('nhiều nhất hai việc, ưu tiên hai mảng khác nhau', () => {
    const { todos } = weekOf(
      make({
        workouts: [-28, -21, -14, -7, 0].map((n) => session(at(n), 'BP', 60)),
        meals: Array.from({ length: 14 }, (_, i) => eating(at(i - 7), 50)).flat(),
        recovery: Array.from({ length: 7 }, (_, i) => ({ id: `s${i}`, date: at(i), sleep: 5.5 })),
      }),
      MONDAY,
      NOW,
    );
    expect(todos).toHaveLength(2);
    expect(todos[0].area).not.toBe(todos[1].area);
    expect(todos.every((t) => t.action)).toBe(true);
  });

  it('tuần đang chạy tính tới hôm nay, tuần không ghi gì thì báo trống', () => {
    const data = make({ meals: [...eating('2026-12-23'), ...eating(NOW)] });
    const week = weekOf(data, '2026-12-21', NOW);
    expect(week).toMatchObject({ finished: false, empty: false });
    // Hôm nay chưa ăn xong nên chưa tính vào trung bình.
    expect(week.food?.days).toBe(1);
    expect(weekOf(data, MONDAY, NOW).empty).toBe(true);
  });
});
