import { describe, expect, it } from 'vitest';
import { createInitialData } from '@/data/seed';
import type { AppData, Workout } from '@/types';
import { shiftDate, today } from './date';
import { insightsOf, lifts } from './insights';
import { beatsAll, loadStep } from './load';
import { suggestIncrease } from './stats';

const DAYS = [35, 28, 21, 14, 7, 1];
type Row = [weight: number, reps: number, sets: number, rir?: number];
/** Mỗi phần tử là một buổi, từ cũ tới mới. */
const train = (ex: string, rows: Row[]): Workout[] =>
  rows.map(([weight, reps, count, rir = 2], i) => ({
    id: `${ex}${i}`,
    date: shiftDate(today(), -DAYS[i]),
    name: 'Tập',
    sets: Array.from({ length: count }, () => ({ ex, weight, reps, rir, done: true })),
  }));
const repeat = (row: Row) => DAYS.map(() => row);
const rising = (from: number, step: number, sets = 12) =>
  DAYS.map((_, i): Row => [from + i * step, 8, sets]);
const make = (...workouts: Workout[][]): AppData => ({
  ...createInitialData(),
  workouts: workouts.flat(),
  meals: [],
  recovery: [{ id: 'r', date: today(), weight: 70 }],
});
const lift = (data: AppData) => lifts(data)[0];

describe('tiến bộ từng bài', () => {
  it('giữ tạ mà thêm set hoặc thêm reps ở set sau thì vẫn là đang lên', () => {
    const sets = lift(
      make(
        train(
          'BP',
          [3, 3, 3, 4, 4, 4].map((n): Row => [60, 8, n]),
        ),
      ),
    );
    expect(sets.status).toBe('up');
    expect(sets.change).toBeCloseTo(0);
    expect(sets.workGain).toBeGreaterThan(20);

    const later = train('BP', repeat([60, 8, 3]));
    later.forEach((w, i) => w.sets.slice(1).forEach((s) => (s.reps = i < 3 ? 5 : 8)));
    expect(lift(make(later)).status).toBe('up');
  });
  it('một buổi nhiều set không đủ để coi là lên; tập nhiều hơn mà yếu đi thì vẫn là giảm', () => {
    expect(
      lift(
        make(
          train(
            'BP',
            [3, 3, 3, 3, 3, 6].map((n): Row => [60, 8, n]),
          ),
        ),
      ).status,
    ).toBe('flat');
    const weaker = DAYS.map((_, i): Row => [60 - i * 2, 8, 3 + i]);
    expect(lift(make(train('BP', weaker))).status).toBe('down');
  });
  it('đeo thêm tạ khi kéo xà là tiến bộ dù số lần ít đi', () => {
    const rows: Row[] = [
      [0, 8, 3],
      [0, 9, 3],
      [5, 8, 3],
      [7.5, 8, 3],
      [10, 7, 3],
      [12.5, 7, 3],
    ];
    expect(lift(make(train('pull-up', rows)))).toMatchObject({ status: 'up' });
  });
  it('máy trợ lực: đỡ ít đi là lên, đỡ nhiều hơn là giảm', () => {
    const at = (kg: number[]) =>
      lift(
        make(
          train(
            'assisted-pull-up',
            kg.map((w): Row => [w, 8, 3]),
          ),
        ),
      ).status;
    expect(at([30, 27.5, 25, 22.5, 20, 17.5])).toBe('up');
    expect(at([15, 17.5, 20, 22.5, 25, 27.5])).toBe('down');
    // Vài buổi đầu quên ghi số kg trợ lực thì bỏ qua, không coi là từng không cần đỡ.
    expect(at([0, 0, 0, 25, 22.5, 20])).toBe('up');
  });
});

describe('mức tạ nên thử', () => {
  it('bước tăng theo dụng cụ và mức tạ', () => {
    const legPress = { equipment: 'Máy', pattern: 'Squat', group: 'Đùi trước' };
    expect(loadStep({ equipment: 'Tạ đơn' }, 7)).toBe(1);
    expect(loadStep({ equipment: 'Tạ đơn' }, 7.5)).toBe(2.5);
    expect(loadStep({ equipment: 'Tạ đơn' }, 14)).toBe(2);
    expect(loadStep({ equipment: 'Tạ đơn' }, 20)).toBe(2.5);
    expect(loadStep({ equipment: 'Cáp' }, 10)).toBe(1.25);
    expect(loadStep({ equipment: 'Tạ đòn', pattern: 'Horizontal push' }, 100)).toBe(2.5);
    expect([80, 120, 200].map((kg) => loadStep(legPress, kg))).toEqual([2.5, 5, 10]);
  });
  it('bài đeo tạ thì thêm, máy trợ lực thì bớt, bài không đeo tạ thì chưa gợi ý', () => {
    const plan = { sets: 3, reps: 8, rest: 90 };
    const sets = (weight: number) => train('x', [[weight, 8, 3]])[0].sets;
    const free = { kind: 'bodyweight', equipment: 'Không tạ' } as const;
    const machine = { kind: 'bodyweight', equipment: 'Máy' } as const;
    expect(suggestIncrease(sets(10), plan, free)).toEqual({ from: 10, next: 12.5 });
    expect(suggestIncrease(sets(0), plan, free)).toBeNull();
    expect(suggestIncrease(sets(20), plan, machine)).toEqual({ from: 20, next: 17.5 });
    expect(suggestIncrease(sets(2.5), plan, machine)).toEqual({ from: 2.5, next: 0 });
  });
  it('kỷ lục tính cả tạ đeo thêm', () => {
    const [plain] = train('x', [[0, 12, 1]])[0].sets;
    const [heavy] = train('x', [[10, 8, 1]])[0].sets;
    expect(beatsAll(heavy, [plain], { kind: 'bodyweight' })).toBe(true);
    expect(beatsAll({ ...plain, reps: 11 }, [plain], { kind: 'bodyweight' })).toBe(false);
    expect(
      beatsAll({ ...heavy, weight: 20 }, [heavy], { kind: 'bodyweight', equipment: 'Máy' }),
    ).toBe(false);
  });
});

describe('so các nhóm cơ', () => {
  const others = [train('ROW', rising(50, 1.5)), train('SQ', rising(80, 2))];
  const chest = (data: AppData) => insightsOf(data).muscles.find((m) => m.group === 'Ngực')!;
  const found = (data: AppData) => insightsOf(data).findings.find((f) => f.id === 'behind-Ngực');

  it('tập đủ mà không lên: đổi cách tập, và không báo lặp là bài chững', () => {
    const data = make(...others, train('BP', repeat([60, 8, 12])));
    expect(chest(data)).toMatchObject({ behind: true });
    expect(found(data)!.title).toBe('Ngực tập đủ mà không lên');
    expect(found(data)!.action).toContain('đầu buổi');
    expect(insightsOf(data).findings.some((f) => f.id === 'flat-BP')).toBe(false);
  });
  it('tập ít mà tụt lại: thêm set, và chỉ nhắc một lần', () => {
    const data = make(...others, train('BP', repeat([60, 8, 3])));
    expect(found(data)!.title).toContain('tập còn ít');
    expect(found(data)!.action).toMatch(/thêm 4 set/);
    const low = insightsOf(data).findings.find((f) => f.id === 'muscle-low');
    expect(low?.title ?? '').not.toContain('Ngực');
  });
  it('lời khuyên theo tình trạng: còn dư sức, hoặc đã sẵn sàng tăng tạ', () => {
    const easy = make(...others, train('BP', repeat([60, 8, 12, 4])));
    expect(found(easy)!.action).toContain('dư nhiều sức');
    const ready = make(...others, train('BP', repeat([60, 12, 12])));
    expect(found(ready)!.action).toContain('đã đủ sức đổi mức tạ');
  });
  it('không kết luận khi lên đều, khi đang thêm khối lượng, hoặc quá ít nhóm để so', () => {
    expect(chest(make(...others, train('BP', rising(60, 1.5)))).behind).toBe(false);
    const more = [8, 8, 8, 12, 12, 12].map((n): Row => [60, 8, n]);
    expect(chest(make(...others, train('BP', more))).behind).toBe(false);
    const few = make(others[0], train('BP', repeat([60, 8, 12])));
    expect(chest(few)).toMatchObject({ behind: false, others: null });
    expect(insightsOf(few).gaps.some((g) => g.unlocks.includes('tụt lại'))).toBe(true);
  });
  it('số lần của bài không tạ không bị thổi phồng khi so với bài có tạ', () => {
    // 10 lên 13 reps là +30% số lần, nhưng chỉ khoảng +10% sức.
    const reps = [10, 11, 11, 12, 12, 13].map((n): Row => [0, n, 12]);
    const pace = chest(make(...others, train('push-up', reps))).pace!;
    expect(pace).toBeGreaterThan(2);
    expect(pace).toBeLessThan(10);
  });
});
