import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { daysAgo } from '@/lib/date';
import { isWaiting, planLabel, rirLabel, suggestDecrease, suggestIncrease } from '@/lib/stats';
import type { Exercise, Workout, WorkoutSet } from '@/types';
import { exerciseCatalog } from './catalog';
import { createInitialData } from './seed';
import { upgradeData } from './upgrade';
import { weekPlan } from './weekPlan';

const { pushA: _, weekPlan: __, ...old } = createInitialData();
const pushA = weekPlan[1];
const plan = pushA.plan!['incline-press'];
const machine = exerciseCatalog.find((e) => e.id === 'incline-press')!;
const assisted = exerciseCatalog.find((e) => e.id === 'assisted-dip')!;

const set = (ex: string, weight: number, reps: number, rir = 1): WorkoutSet => ({
  ex,
  weight,
  reps,
  rir,
  done: true,
});
const day = (ago: number, sets: WorkoutSet[]): Workout => ({
  id: `d${ago}`,
  date: daysAgo(ago),
  name: 'Push',
  sets,
});

const WEEK = { 1: 'legs-a', 2: 'push-a', 3: 'pull-a', 4: 'legs-b', 5: 'push-b', 6: 'pull-b' };

describe('lịch 6 buổi', () => {
  it('đúng số set mỗi buổi, chỉ dùng bài có trong danh mục', () => {
    const ids = exerciseCatalog.map((e) => e.id);
    const total = weekPlan.map((t) => {
      for (const id of [...t.ex, ...(t.swaps ?? []).flat()]) expect(ids).toContain(id);
      expect(new Set(t.ex).size).toBe(t.ex.length);
      return [t.name, Object.values(t.plan!).reduce((n, p) => n + p.sets, 0)];
    });
    expect(total).toEqual([
      ['Legs A', 14],
      ['Push A', 16],
      ['Pull A', 15],
      ['Legs B', 19],
      ['Push B', 16],
      ['Pull B', 19],
    ]);
    expect(planLabel(plan)).toBe('3 × 8–12');
    expect(rirLabel(plan)).toBe('RIR 1–2');
  });
  it('bài có ở nhiều buổi thì cùng mục tiêu', () => {
    const seen = new Map<string, string>();
    for (const t of weekPlan)
      for (const [id, p] of Object.entries(t.plan!)) {
        const goal = `${planLabel(p)} ${rirLabel(p)}`;
        expect(seen.get(id) ?? goal).toBe(goal);
        seen.set(id, goal);
      }
  });
  it('xếp thứ Hai tới thứ Bảy, giữ giáo án cũ và Push A đã có', () => {
    const mine = { ...pushA, name: 'Push A của tôi' };
    const next = upgradeData({
      ...old,
      pushA: true,
      templates: [mine, ...old.templates],
      schedule: { 0: 'ppl-pull', 1: 'ppl-quad', 2: 'push-a' },
    });
    expect(next.templates).toEqual([weekPlan[0], mine, ...weekPlan.slice(2), ...old.templates]);
    expect(next.schedule).toEqual(WEEK);
    expect(upgradeData(next)).toEqual(next);
  });
  it('xoá hoặc đổi lịch rồi thì không thêm lại', () => {
    const next = upgradeData(old);
    const mine = { ...next, templates: old.templates, schedule: { 2: 'ppl-pull' } };
    expect(upgradeData(mine)).toEqual(mine);
  });
  it('bài trùng tên do người dùng tự tạo thì dùng bài đó', () => {
    const own: Exercise = {
      ...exerciseCatalog.find((e) => e.id === 'adduction')!,
      id: 'u1',
      name: 'Hip adductions',
    };
    const exercises = [...old.exercises.filter((e) => e.id !== 'adduction'), own];
    const added = upgradeData({ ...old, exercises }).templates[3];
    expect(added.ex.at(-1)).toBe('u1');
    expect(added.plan!.u1).toEqual(weekPlan[3].plan!.adduction);
  });
});

describe('double progression', () => {
  const sets = (reps: number[], rir = 1, weight = 40) =>
    reps.map((r) => set('incline-press', weight, r, rir));

  it('chỉ tăng khi mọi set đạt mức cao nhất, đúng RIR và cùng mức tạ', () => {
    expect(suggestIncrease(sets([12, 12, 12]), plan, machine)).toEqual({ from: 40, next: 42.5 });
    expect(suggestIncrease(sets([12, 12, 11]), plan, machine)).toBeNull();
    expect(suggestIncrease(sets([12, 12, 12], 0), plan, machine)).toBeNull();
    expect(suggestIncrease(sets([12, 12]), plan, machine)).toBeNull();
    const mixed = [...sets([12, 12]), ...sets([12], 1, 35)];
    expect(suggestIncrease(mixed, plan, machine)).toBeNull();
  });
  it('bài cho phép RIR 0 thì tập hết sức vẫn được tăng', () => {
    const fly = pushA.plan!['pec-deck'];
    expect(suggestIncrease(sets([15, 15, 15], 0), fly, machine)).toEqual({ from: 40, next: 42.5 });
  });
  it('bài không tạ đạt mức cao nhất thì bắt đầu đeo thêm, máy trợ lực về 0 thì thôi', () => {
    const dip = exerciseCatalog.find((e) => e.id === 'dip')!;
    const free = (ex: string, reps: number) => Array.from({ length: 3 }, () => set(ex, 0, reps));
    expect(suggestIncrease(free('dip', 12), plan, dip)).toEqual({ from: 0, next: 2.5 });
    expect(suggestIncrease(free('dip', 11), plan, dip)).toBeNull();
    expect(suggestIncrease(free('assisted-dip', 12), plan, assisted)).toBeNull();
  });
  it('lùi khi hai buổi liền hụt ở cùng mức tạ', () => {
    const down = (...days: WorkoutSet[][]) =>
      suggestDecrease(
        days.map((x, i) => day(i * 3 + 1, x)),
        plan,
        machine,
      );
    const bad = sets([8, 8, 7]);
    expect(down(bad, bad)).toEqual({ from: 40, next: 37.5 });
    expect(down(bad)).toBeNull();
    expect(down(bad, sets([9, 9, 8]))).toBeNull();
    // Đủ 8 lần nhưng phải tập tới hết sức thì vẫn là hụt.
    expect(down(sets([8, 8, 8], 0), bad)).toEqual({ from: 40, next: 37.5 });
    // Dừng sớm khi còn dư sức, hoặc vừa lùi tạ rồi, thì chưa lùi thêm.
    expect(down(sets([7, 7, 7], 4), bad)).toBeNull();
    expect(down(sets([8, 8, 7], 1, 37.5), bad)).toBeNull();
  });
  it('máy trợ lực thì lùi là thêm trợ lực; giáo án một mức reps không đổi cách tính', () => {
    const bad = [set('assisted-dip', 20, 5)];
    const days = [day(1, bad), day(4, bad)];
    expect(suggestDecrease(days, plan, assisted)).toEqual({ from: 20, next: 22.5 });
    expect(suggestDecrease(days, { sets: 3, reps: 10, rest: 90 }, assisted)).toBeNull();
  });
});

describe('bắt đầu Push A', () => {
  let store: typeof import('@/store/data');
  beforeAll(async () => {
    const saved = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => saved.get(k) ?? null,
      setItem: (k: string, v: string) => void saved.set(k, v),
    });
    store = await import('@/store/data');
  });
  beforeEach(() => store.replaceData(upgradeData(old)));
  const draft = () => store.useData.getState().draft!;
  const of = (ex: string) => draft().sets.filter((s) => s.ex === ex);
  const warm = (ex: string) =>
    of(ex)
      .filter((s) => s.warmup)
      .map((s) => `${s.weight}x${s.reps}`);

  it('điền sẵn đúng số set khởi động và set chính', () => {
    store.beginWorkout('push-a');
    expect(draft().sets.filter((s) => !s.warmup)).toHaveLength(16);
    // Buổi mẫu tập 40 kg.
    expect(warm('incline-press')).toEqual(['15x10', '25x6', '32.5x3']);
    expect(warm('pec-deck')).toEqual([]);
    // Chưa từng tập nên chưa biết mức tạ.
    expect(warm('cable-lr')).toEqual(['0x10']);
    expect(of('cable-lr').filter((s) => !s.warmup)).toHaveLength(4);
    expect(of('cable-lr').at(-1)).toMatchObject({ reps: 12, rir: 1 });
    expect(draft().sets.some((s) => s.done)).toBe(false);
  });
  it('ghi bù thì không tự thêm khởi động', () => {
    store.beginPastWorkout(daysAgo(1), 'push-a');
    expect(draft().sets).toHaveLength(16);
  });
  it('đổi sang máy khác vẫn giữ mục tiêu, không mang lưu ý của bài cũ', () => {
    store.beginWorkout('push-a');
    store.swapDraftExercise('smith-bp', 'chest-press');
    expect(warm('chest-press')).toEqual(['30x6']);
    expect(of('chest-press')).toHaveLength(4);
    expect(draft().plan!['chest-press']).toMatchObject({ reps: 6, maxReps: 10 });
    expect(draft().plan!['chest-press'].note).toBeUndefined();
  });
  it('bỏ qua khởi động rồi tập set chính thì không bị giữ lại ở khởi động', () => {
    store.beginWorkout('push-a');
    const waiting = () =>
      draft().sets.filter((s) => s.ex === 'smith-bp' && isWaiting(draft().sets, s));
    expect(waiting()).toHaveLength(4);
    store.toggleDraftSet(
      draft().sets.findIndex((s) => s.ex === 'smith-bp' && !s.warmup),
      true,
    );
    expect(waiting().map((s) => Boolean(s.warmup))).toEqual([false, false]);
  });
});
