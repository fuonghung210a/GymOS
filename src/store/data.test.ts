import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createInitialData } from '@/data/seed';
import { today } from '@/lib/date';

let store: typeof import('./data');

beforeAll(async () => {
  const saved = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => saved.get(k) ?? null,
    setItem: (k: string, v: string) => void saved.set(k, v),
  });
  store = await import('./data');
});
beforeEach(() => store.replaceData(createInitialData()));

const state = () => store.useData.getState();
const weights = () =>
  state()
    .draft!.sets.filter((s) => s.ex === 'RDL')
    .map((s) => s.weight);

describe('ghi set', () => {
  it('đổi kg thì các set chưa tập đang cùng số đổi theo', () => {
    store.beginWorkout('ppl-ham');
    expect(weights()).toEqual([70, 70, 70, 70]);
    store.toggleDraftSet(0, true);
    expect(store.changeDraftSet(1, 'weight', '72,5')).toBe(72.5);
    expect(weights()).toEqual([70, 72.5, 72.5, 72.5]);
    store.changeDraftSet(3, 'weight', '75');
    store.changeDraftSet(1, 'weight', '80');
    expect(weights()).toEqual([70, 80, 80, 75]);
  });
  it('sửa buổi đã lưu thì chỉ đổi đúng set đó', () => {
    store.editWorkout('w4');
    store.changeDraftSet(0, 'weight', '60');
    expect(weights()).toEqual([60, 70, 70]);
  });
});

describe('set khởi động', () => {
  const marks = () =>
    state()
      .draft!.sets.filter((s) => s.ex === 'RDL')
      .map((s) => `${s.warmup ? 'KĐ' : ''}${s.weight}x${s.reps}${s.done ? '✓' : ''}`);
  const main = ['70x8', '70x8', '70x8', '70x8'];

  it('lần đầu tính theo tạ chính, bấm nữa thì thêm một set nhẹ hơn tạ chính', () => {
    store.beginWorkout('ppl-ham');
    const reps = state().draft!.sets.find((s) => s.ex === 'RDL')!.reps;
    const rest = main.map((x) => x.replace('x8', `x${reps}`));
    store.addWarmup('RDL');
    expect(marks()).toEqual(['KĐ27.5x10', 'KĐ42.5x6', 'KĐ55x3', ...rest]);
    store.addWarmup('RDL');
    expect(marks().slice(0, 4)).toEqual(['KĐ27.5x10', 'KĐ42.5x6', 'KĐ55x3', 'KĐ67.5x3']);
    store.addWarmup('RDL');
    expect(marks()[4]).toBe('KĐ67.5x3');
  });
  it('lấy lại đúng mức tạ khởi động của buổi trước', () => {
    const ramp = [20, 25, 30].map((weight) => ({
      ex: 'RDL',
      weight,
      reps: 4,
      rir: 2,
      done: true,
      warmup: true,
    }));
    store.saveWorkout(today(), 'Chân', [...ramp, { ...ramp[0], weight: 70, warmup: false }]);
    store.beginWorkout('ppl-ham');
    store.addWarmup('RDL');
    expect(marks().slice(0, 3)).toEqual(['KĐ20x4', 'KĐ25x4', 'KĐ30x4']);
    store.addWarmup('RDL');
    expect(marks()[3]).toBe('KĐ35x4');
  });
  it('đổi qua lại giữa khởi động và set chính, khởi động luôn đứng trước', () => {
    store.editWorkout('w4');
    const before = state().draft!.sets;
    const at = before.findLastIndex((s) => s.ex === 'RDL');
    store.changeDraftSet(at, 'weight', '30');
    store.toggleWarmup(at);
    expect(marks()[0]).toMatch(/^KĐ30x.*✓$/);
    expect(marks()).toHaveLength(3);
    store.toggleWarmup(state().draft!.sets.findIndex((s) => s.warmup));
    expect(marks().some((x) => x.startsWith('KĐ'))).toBe(false);
    expect(state().draft!.sets).toHaveLength(before.length);
  });
});

describe('ghi buổi tập bằng chữ', () => {
  const set = (weight: number, extra = {}) => ({
    ex: 'RDL',
    weight,
    reps: 8,
    rir: 2,
    done: true,
    ...extra,
  });
  const marks = () =>
    state()
      .draft!.sets.filter((s) => s.ex === 'RDL')
      .map((s) => `${s.warmup ? 'KĐ' : ''}${s.weight}${s.done ? '✓' : ''}`);

  it('lưu thành một buổi, hoàn tác thì mất buổi đó', () => {
    const before = state().workouts;
    const undo = store.saveWorkout('2026-01-02', 'Pull', [set(80)]);
    expect(state().workouts.at(-1)).toMatchObject({ date: '2026-01-02', name: 'Pull' });
    undo();
    expect(state().workouts).toEqual(before);
  });
  it('đang tập: điền vào set chưa tick, dư thì thêm, hoàn tác được', () => {
    store.beginWorkout('ppl-ham');
    store.toggleDraftSet(0, true);
    const before = state().draft;
    const undo = store.addSetsToDraft([set(40, { warmup: true }), set(80), set(82.5)]);
    expect(marks()).toEqual(['KĐ40✓', '70✓', '80✓', '82.5✓', '70']);
    undo();
    expect(state().draft).toEqual(before);
    store.addSetsToDraft([set(1), set(2), set(3), set(4)]);
    expect(marks()).toEqual(['70✓', '1✓', '2✓', '3✓', '4✓']);
  });
  it('ghi bù: thay các set điền sẵn; sửa buổi cũ: thêm vào sau', () => {
    store.beginPastWorkout('2026-01-02', 'ppl-ham');
    const order = () => [...new Set(state().draft!.sets.map((s) => s.ex))];
    const before = order();
    store.addSetsToDraft([set(80), set(85)]);
    expect(marks()).toEqual(['80✓', '85✓']);
    expect(order()).toEqual(before);
    store.cancelDraft();
    store.editWorkout('w4');
    const count = marks().length;
    store.addSetsToDraft([set(90)]);
    expect(marks()).toHaveLength(count + 1);
    expect(marks().at(-1)).toBe('90✓');
  });
});

describe('ghi ăn uống và phục hồi', () => {
  it('đổi lượng tính lại kho, xoá rồi hoàn tác trả về như cũ', () => {
    store.update((d) => {
      d.supplements = [{ id: 's', name: 'Whey', left: 10, total: 60, price: 1, food: 'whey' }];
    });
    const portion = state().foods.find((f) => f.id === 'whey')!.gram;
    const [id] = store.logMeal(today(), 'Sáng', [{ food: 'whey', grams: portion }]);
    store.logMeal(today(), 'Sáng', [{ food: 'eggs', grams: 50 }]);
    expect(state().supplements[0].left).toBe(9);
    store.setMealGrams(id, portion * 2);
    expect(state().supplements[0].left).toBe(8);
    const before = state().meals;
    const undo = store.removeMeal(id);
    expect(state().supplements[0].left).toBe(10);
    undo();
    undo();
    expect(state().meals).toEqual(before);
    expect(state().supplements[0].left).toBe(8);
  });
  it('ghi từng phần trong ngày, không mất phần đã có, hoàn tác được', () => {
    const before = state().recovery;
    const undo = store.logRecovery(today(), { weight: 73 });
    expect(state().recovery.find((x) => x.date === today())).toMatchObject({
      weight: 73,
      sleep: 7.5,
    });
    undo();
    expect(state().recovery).toEqual(before);
    const undoNew = store.logRecovery('2020-01-01', { sleep: 6 });
    expect(state().recovery.at(-1)).toMatchObject({ date: '2020-01-01', sleep: 6 });
    expect(state().recovery.at(-1)).not.toHaveProperty('weight');
    undoNew();
    expect(state().recovery).toEqual(before);
  });
});
