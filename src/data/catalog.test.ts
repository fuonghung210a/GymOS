import { describe, expect, it } from 'vitest';
import { amountLabel, parseFoods } from '@/lib/foodText';
import { isAssisted } from '@/lib/load';
import { search } from '@/lib/search';
import { bestOf, findFood, setLabel, suggestIncrease, volume } from '@/lib/stats';
import type { AppData, WorkoutSet } from '@/types';
import { exerciseCatalog, foodCatalog } from './catalog';
import { EQUIPMENT, FOOD_CATEGORIES, MUSCLE_GROUPS } from './constants';
import { createInitialData, sampleTemplates } from './seed';
import { upgradeData } from './upgrade';

const plan3 = { sets: 3, reps: 8, rest: 90 };
const unique = (xs: string[]) => new Set(xs).size === xs.length;

describe('danh mục', () => {
  it('thêm giáo án mẫu một lần, giữ giáo án của người dùng', () => {
    const { hasSplit: _, ...fresh } = createInitialData();
    const own = { id: 'cua-toi', name: 'Của tôi', ex: ['BP'] };
    const edited = { id: 'ppl-push', name: 'Push sửa', ex: ['BP'], plan: {} };
    const trial = { id: 'ppl-leg-rdl', name: 'Leg • RDL', ex: ['RDL'] };
    const once = upgradeData({
      ...fresh,
      templates: [own, edited, trial],
      schedule: { 1: 'ppl-leg-rdl', 2: 'cua-toi' },
    });
    expect(once.templates.map((t) => t.name)).toEqual([
      'Của tôi',
      'Push sửa',
      'Pull',
      'Leg • Quad',
      'Leg • Hamstring',
    ]);
    expect(once.schedule).toEqual({ 1: 'ppl-quad', 2: 'cua-toi' });
    expect(upgradeData({ ...once, templates: [own] }).templates).toEqual([own]);
  });
  it('tách buổi Leg của bản trước thành Quad và Hamstring', () => {
    const base = createInitialData();
    const ex = ['SQ', 'leg-ext', 'LC', 'CALF', 'abduction'];
    const plan = Object.fromEntries(ex.map((id) => [id, { sets: 4, reps: 10, rest: 90 }]));
    const leg = { id: 'ppl-leg', name: 'Leg', ex, plan };
    const pull = base.templates[1];
    const old = { ...base, hasSplit: true as const, schedule: { 0: 'ppl-leg', 3: 'ppl-leg' } };

    // Push đã bị xoá thì không thêm lại.
    const next = upgradeData({ ...old, templates: [pull, leg] });
    expect(next.templates.map((t) => t.id)).toEqual(['ppl-pull', 'ppl-quad', 'ppl-ham']);
    expect(next.schedule).toEqual({ 3: 'ppl-quad', 0: 'ppl-ham' });

    // Buổi Leg đã tự sửa thì giữ lại, lịch cũng giữ.
    const mine = { ...leg, name: 'Chân của tôi' };
    const kept = upgradeData({ ...old, templates: [mine] });
    expect(kept.templates.map((t) => t.id)).toEqual(['ppl-leg', 'ppl-quad', 'ppl-ham']);
    expect(kept.schedule).toEqual(old.schedule);
  });
  it('buổi Push cũ đổi Dip sang Assisted Dip một lần, giữ set và reps', () => {
    const base = createInitialData();
    const plan = { dip: { sets: 3, reps: 8, rest: 120 } };
    const push = { id: 'ppl-push', name: 'Push', ex: ['BP', 'dip', 'LR'], plan };
    const mine = { id: 'cua-toi', name: 'Của tôi', ex: ['dip'] };
    const old = {
      ...base,
      exercises: base.exercises.filter((e) => e.id !== 'assisted-dip'),
      templates: [push, mine],
    };
    const next = upgradeData(old);
    expect(next.templates[0]).toMatchObject({
      ex: ['BP', 'assisted-dip', 'LR'],
      plan: { 'assisted-dip': plan.dip },
      swaps: [['assisted-dip', 'dip']],
    });
    expect(next.templates[1]).toEqual(mine);
    expect(upgradeData(next)).toEqual(next);
    // Sau này tự đổi lại Dip thì giữ nguyên.
    const back = { ...next.templates[0], ex: ['BP', 'dip', 'LR'] };
    expect(upgradeData({ ...next, templates: [back] }).templates).toEqual([back]);
  });
  it('chuyển set Dip cũ có ghi kg sang Assisted Dip đúng một lần', () => {
    const { dipsMoved: _, ...base } = createInitialData();
    const set = (ex: string, weight: number) => ({ ex, weight, reps: 8, rir: 2, done: true });
    const day = (id: string, sets: WorkoutSet[], more = {}) => ({
      id,
      date: '2026-12-01',
      name: 'Push',
      sets,
      ...more,
    });
    const free = day('b', [set('dip', 0)], { notes: { dip: 'xà ngoài trời' } });
    const next = upgradeData({
      ...base,
      workouts: [
        day('a', [set('BP', 60), set('dip', 30), set('dip', 25)], { notes: { dip: 'ghế nấc 4' } }),
        free,
        day('c', [set('dip', 20), set('dip', 0)], { notes: { dip: 'x' } }),
      ],
      draft: day('d', [set('dip', 25)], { plan: { dip: plan3 } }),
    });
    const [a, b, c] = next.workouts;
    expect(a.sets).toEqual([set('BP', 60), set('assisted-dip', 30), set('assisted-dip', 25)]);
    expect(a.notes).toEqual({ 'assisted-dip': 'ghế nấc 4' });
    expect(b).toEqual(free);
    expect(c.sets.map((s) => s.ex)).toEqual(['assisted-dip', 'dip']);
    expect(c.notes).toEqual({ dip: 'x' });
    expect(next.draft!.sets[0].ex).toBe('assisted-dip');
    expect(next.draft!.plan!['assisted-dip']).toEqual(plan3);
    expect(upgradeData(next)).toEqual(next);

    // Sau này đeo thêm tạ khi tập Dip thì vẫn là Dip.
    const later = { ...next, workouts: [day('e', [set('dip', 10)])] };
    expect(upgradeData(later).workouts).toEqual(later.workouts);
  });
  it('bài Assisted tự tạo: không thêm bài trùng, số kg là trợ lực', () => {
    const base = createInitialData();
    const own = {
      id: 'u1',
      name: 'Assisted dips',
      group: 'Ngực',
      secondary: '',
      pattern: '',
      cue: '',
    };
    const next = upgradeData({
      ...base,
      exercises: [...base.exercises.filter((e) => e.id !== 'assisted-dip'), own],
      templates: [{ id: 'ppl-push', name: 'Push', ex: ['dip'] }],
    });
    expect(next.exercises.some((e) => e.id === 'assisted-dip')).toBe(false);
    expect(isAssisted(next.exercises.find((e) => e.id === 'u1')!)).toBe(true);
    expect(next.templates[0].ex).toEqual(['u1']);
    expect(isAssisted(next.exercises.find((e) => e.id === 'dip')!)).toBe(false);
  });
  it('giáo án mẫu chỉ dùng bài có trong danh mục', () => {
    const ids = new Set(exerciseCatalog.map((e) => e.id));
    for (const t of sampleTemplates)
      for (const id of [...t.ex, ...(t.swaps ?? []).flat()]) expect(ids).toContain(id);
  });
  it('không trùng id hoặc tên', () => {
    for (const list of [exerciseCatalog, foodCatalog]) {
      expect(unique(list.map((x) => x.id))).toBe(true);
      expect(unique(list.map((x) => x.name))).toBe(true);
    }
  });
  it.each(exerciseCatalog)('bài tập hợp lệ: $name', (e) => {
    expect(e.id).toMatch(/^[a-zA-Z0-9_-]+$/);
    expect(MUSCLE_GROUPS).toContain(e.group);
    expect(['', ...MUSCLE_GROUPS]).toContain(e.secondary);
    expect(e.secondary).not.toBe(e.group);
    expect(EQUIPMENT).toContain(e.equipment);
    expect(e.kind).toBeTruthy();
    expect(e.cue).toBeTruthy();
  });
  it.each(foodCatalog)('thực phẩm hợp lệ: $name', (f) => {
    expect(f.id).toMatch(/^[a-zA-Z0-9_-]+$/);
    expect(FOOD_CATEGORIES).toContain(f.category);
    for (const v of [f.gram, f.kcal, f.p, f.c, f.f, f.price, f.unitGram]) expect(v).not.toBeNaN();
    expect(Boolean(f.unit)).toBe(Boolean(f.unitGram));
    expect(f.p + f.c + f.f).toBeLessThanOrEqual(f.gram * 1.01);
    // Calo phải khớp macro; bia có thêm năng lượng từ cồn, rau quả lệch do chất xơ.
    const energy = 4 * f.p + 4 * f.c + 9 * f.f;
    if (f.id !== 'beer') expect(Math.abs(energy - f.kcal)).toBeLessThan(15 + f.kcal * 0.15);
  });
});

describe('nâng cấp dữ liệu cũ', () => {
  const old = {
    ...createInitialData(),
    combos: undefined,
    foods: [
      { id: 'eggs', name: 'Trứng nhà', gram: 50, kcal: 80, p: 7, c: 0, f: 5, price: 1 },
      { id: 'mine', name: 'phở bò', gram: 100, kcal: 1, p: 0, c: 0, f: 0, price: 0 },
    ],
  } as unknown as AppData;
  const next = upgradeData(old);
  it('giữ số liệu người dùng đã sửa và điền phần còn thiếu', () => {
    expect(findFood(next.foods, 'eggs')).toMatchObject({
      name: 'Trứng nhà',
      kcal: 80,
      unit: 'quả',
    });
  });
  it('không thêm trùng món người dùng tự tạo', () => {
    expect(next.foods.some((f) => f.id === 'pho-bo')).toBe(false);
    expect(next.combos).toEqual([]);
  });
  it('chạy lại không đổi gì', () => expect(upgradeData(next)).toEqual(next));
});

describe('tìm kiếm', () => {
  const first = (q: string) => search(foodCatalog, q)[0]?.id;
  it('không cần dấu, ưu tiên đúng dấu', () => {
    expect(search(exerciseCatalog, 'dui truoc', (e) => e.group)[0].group).toBe('Đùi trước');
    expect(first('uc ga')).toBe('chicken');
    expect(search(foodCatalog, 'cá')[0].name).toMatch(/^Cá/);
    expect(first('khong co mon nay')).toBeUndefined();
  });
  it('món hay dùng lên đầu', () => {
    expect(search(foodCatalog, '', undefined, new Map([['oats', 3]]))[0].id).toBe('oats');
  });
});

describe('nhập nhanh', () => {
  it('đọc nhiều món, đơn vị và số thập phân', () => {
    const { items, unknown } = parseFoods(
      '3 trứng, 200g cơm và 1,5 bát cơm,2 chuối; 0,5kg ức gà, xyz',
      foodCatalog,
    );
    expect(items).toEqual([
      { food: 'eggs', grams: 150 },
      { food: 'rice', grams: 200 },
      { food: 'rice', grams: 225 },
      { food: 'banana', grams: 200 },
      { food: 'chicken', grams: 500 },
    ]);
    expect(unknown).toEqual(['xyz']);
  });
  it('hiện lượng theo đơn vị khi chia chẵn', () => {
    const egg = findFood(foodCatalog, 'eggs');
    expect(amountLabel(egg, 150)).toBe('3 quả (150 g/ml)');
    expect(amountLabel(egg, 137)).toBe('137 g/ml');
  });
});

describe('tập luyện', () => {
  const set = (weight: number, reps: number, more: Partial<WorkoutSet> = {}): WorkoutSet => ({
    ex: 'x',
    weight,
    reps,
    rir: 2,
    done: true,
    ...more,
  });
  const plan = { sets: 3, reps: 10, rest: 90 };
  it('gợi ý tăng tạ chỉ khi đạt đủ mục tiêu', () => {
    const good = [set(60, 10), set(60, 11), set(60, 10)];
    expect(suggestIncrease(good, plan, {})).toEqual({ from: 60, next: 62.5 });
    expect(suggestIncrease(good.slice(1), plan, {})).toBeNull();
    expect(suggestIncrease([...good, set(60, 9)], plan, {})).toBeNull();
    expect(suggestIncrease([...good, set(60, 10, { rir: 0 })], plan, {})).toBeNull();
  });
  it('tính bài không tạ theo số lần và bài giữ theo giây', () => {
    expect(bestOf([set(0, 12), set(0, 15)], { id: 'x', kind: 'bodyweight' })).toBe(15);
    const hold = set(5, 60, { time: true });
    expect(volume([hold])).toBe(0);
    expect(setLabel(hold)).toBe('5 × 60 giây');
    expect(setLabel(set(0, 12))).toBe('12 lần');
  });
});
