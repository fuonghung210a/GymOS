import { describe, expect, it } from 'vitest';
import { createInitialData } from '@/data/seed';
import type { AppData, Meal, Workout } from '@/types';
import { mergeData, snapshot } from './merge';

const start: AppData = {
  ...createInitialData(),
  demo: false,
  workouts: [],
  recovery: [{ id: 'r1', date: '2026-12-20', weight: 72 }],
  meals: [
    { id: 'm1', date: '2026-12-20', meal: 'Sáng', food: 'eggs', grams: 100 },
    { id: 'm2', date: '2026-12-20', meal: 'Trưa', food: 'rice', grams: 200 },
  ],
  supplements: [{ id: 's1', name: 'Whey', left: 20, total: 60, price: 1 }],
};
const base = snapshot(start);
/** Server lưu jsonb nên trả khoá theo thứ tự khác. */
const reorder = <T>(x: T): T =>
  Array.isArray(x)
    ? (x.map(reorder) as T)
    : x && typeof x === 'object'
      ? (Object.fromEntries(
          Object.entries(x)
            .reverse()
            .map(([k, v]) => [k, reorder(v)]),
        ) as T)
      : x;
const merge = (local: Partial<AppData>, remote: Partial<AppData>) =>
  mergeData({ ...start, ...local }, reorder({ ...start, ...remote }), base);
const meal = (id: string): Meal => ({
  id,
  date: '2026-12-21',
  meal: 'Tối',
  food: 'rice',
  grams: 100,
});
const session = (id: string, done: number, over: Partial<Workout> = {}): Workout => ({
  id,
  date: '2026-12-21',
  name: id,
  sets: [0, 1, 2].map((i) => ({ ex: 'RDL', weight: 70, reps: 8, rir: 2, done: i < done })),
  ...over,
});

describe('gộp hai máy', () => {
  it('không bên nào đổi thì giữ nguyên', () => {
    expect(merge({}, {})).toEqual(start);
  });

  it('giữ món ghi thêm ở cả hai và món đã xoá ở một bên', () => {
    const [m1, m2] = start.meals;
    const merged = merge({ meals: [m2, meal('mine')] }, { meals: [m1, m2, meal('theirs')] });
    expect(merged.meals.map((m) => m.id).sort()).toEqual(['m2', 'mine', 'theirs']);
  });

  it('một bên xoá, một bên sửa thì giữ bản sửa', () => {
    const [m1, m2] = start.meals;
    const { meals } = merge({ meals: [m2] }, { meals: [{ ...m1, grams: 150 }, m2] });
    expect(meals.find((m) => m.id === 'm1')?.grams).toBe(150);
  });

  it('cùng một ngày phục hồi thì gộp từng số, không thành hai bản ghi', () => {
    const merged = merge(
      {
        recovery: [
          ...start.recovery,
          { id: 'a', date: '2026-12-21', weight: 73, soreMuscles: { Ngực: 6 } },
        ],
      },
      {
        recovery: [
          ...start.recovery,
          { id: 'b', date: '2026-12-21', sleep: 7, soreMuscles: { Vai: 3 } },
        ],
      },
    );
    expect(merged.recovery).toHaveLength(2);
    expect(merged.recovery[1]).toMatchObject({
      weight: 73,
      sleep: 7,
      soreMuscles: { Ngực: 6, Vai: 3 },
    });
  });

  it('thiết lập gộp theo từng trường, lịch tuần bỏ được ngày', () => {
    const plan = snapshot({ ...start, schedule: { 1: 'ppl-push', 2: 'ppl-pull' } });
    const merged = mergeData(
      { ...start, goals: { ...start.goals, protein: 160 }, schedule: { 1: 'ppl-push' } },
      {
        ...start,
        goals: { ...start.goals, kcal: 2600 },
        schedule: { 1: 'ppl-push', 2: 'ppl-pull', 4: 'ppl-quad' },
      },
      plan,
    );
    expect(merged.goals).toMatchObject({ protein: 160, kcal: 2600 });
    expect(merged.schedule).toEqual({ 1: 'ppl-push', 4: 'ppl-quad' });
  });

  it('trừ kho supplement cho cả hai máy', () => {
    const left = (n: number) => ({ supplements: [{ ...start.supplements[0], left: n }] });
    expect(merge(left(18), left(19)).supplements[0].left).toBe(17);
  });
});

describe('gộp buổi đang tập', () => {
  it('máy này đang tập, máy kia ghi món ăn: giữ cả hai', () => {
    const merged = merge({ draft: session('A', 2) }, { meals: [...start.meals, meal('lunch')] });
    expect(merged.draft?.id).toBe('A');
    expect(merged.meals).toHaveLength(3);
  });

  it('máy kia đã lưu buổi thì không mở lại buổi đó', () => {
    const going = snapshot({ ...start, draft: session('A', 1) });
    const merged = mergeData(
      { ...start, draft: session('A', 2) },
      { ...start, workouts: [session('A', 3)] },
      going,
    );
    expect(merged.draft).toBeNull();
    expect(merged.workouts).toHaveLength(1);
  });

  it('huỷ buổi ở máy này thì buổi đó không tự vào lịch sử', () => {
    const going = snapshot({ ...start, draft: session('A', 1) });
    const merged = mergeData(
      { ...start, draft: session('B', 1) },
      { ...start, draft: session('A', 1), meals: [...start.meals, meal('x')] },
      going,
    );
    expect(merged.draft?.id).toBe('B');
    expect(merged.workouts).toHaveLength(0);
  });

  it('hai máy tập hai buổi khác nhau: giữ buổi máy này, buổi kia vào lịch sử', () => {
    const merged = merge({ draft: session('A', 1) }, { draft: session('B', 2) });
    expect(merged.draft?.id).toBe('A');
    expect(merged.workouts.map((w) => [w.id, w.sets.length])).toEqual([['B', 2]]);
  });
});
