import { describe, expect, it } from 'vitest';
import { createInitialData } from '@/data/seed';
import type { AppData, Workout } from '@/types';
import { shiftDate, today } from './date';
import { insightsOf, lifts, realMaintenance, sleepEffect, weightTrend } from './insights';

const day = today();
const ago = (n: number) => shiftDate(day, -n);
const empty = (over: Partial<AppData> = {}): AppData => ({
  ...createInitialData(),
  workouts: [],
  meals: [],
  recovery: [],
  ...over,
});
const session = (n: number, ex: string, weight: number, reps = 8, rir = 2): Workout => ({
  id: `w${n}-${ex}`,
  date: ago(n),
  name: 'Tập',
  sets: Array.from({ length: 4 }, () => ({ ex, weight, reps, rir, done: true })),
});
const find = (data: AppData, id: string) => insightsOf(data).findings.find((f) => f.id === id);
/** Ăn đều `grams` g cơm và `chicken` g ức gà mỗi ngày trong 28 ngày trước. */
const eating = (grams: number, chicken: number) =>
  Array.from({ length: 28 }, (_, i) => [
    { id: `a${i}`, date: ago(i + 1), meal: 'Trưa', food: 'rice', grams },
    { id: `b${i}`, date: ago(i + 1), meal: 'Tối', food: 'chicken', grams: chicken },
  ]).flat();
const weighing = (start: number, perDay: number) =>
  Array.from({ length: 14 }, (_, i) => ({
    id: `r${i}`,
    date: ago(27 - i * 2),
    weight: start + perDay * i * 2,
  }));

describe('sức từng bài', () => {
  it('nhận ra bài đang lên, chững và giảm', () => {
    const workouts = [35, 28, 21, 14, 7, 1].flatMap((n, i) => [
      session(n, 'RDL', 60 + i * 2.5),
      session(n, 'BP', 60),
      session(n, 'SQ', 100 - i * 3),
    ]);
    const status = Object.fromEntries(
      lifts({ ...empty(), workouts }).map((l) => [l.exercise.id, l.status]),
    );
    expect(status).toEqual({ RDL: 'up', BP: 'flat', SQ: 'down' });
    const data = empty({ workouts });
    expect(find(data, 'lifts-up')!.evidence).toContain('60 × 8');
    expect(find(data, 'flat-BP')!.tone).toBe('act');
    expect(find(data, 'down-SQ')).toBeDefined();
  });

  it('ít buổi quá thì không kết luận', () => {
    const data = empty({ workouts: [session(8, 'RDL', 60), session(1, 'RDL', 80)] });
    expect(lifts(data)[0].status).toBe('new');
    expect(insightsOf(data).gaps[0].unlocks).toContain('đang lên');
  });

  it('lời khuyên khi chững tuỳ còn dư sức bao nhiêu', () => {
    const at = (rir: number) =>
      find(
        empty({ workouts: [35, 28, 21, 14, 7, 1].map((n) => session(n, 'BP', 60, 8, rir)) }),
        'flat-BP',
      )!.action;
    expect(at(4)).toContain('còn dư sức');
    expect(at(0)).toContain('10%');
  });
});

describe('nhóm cơ và lịch tập', () => {
  it('chỉ nhóm cơ thiếu và nói thêm bài nào, ở buổi nào', () => {
    const workouts = [24, 20, 17, 13, 10, 6, 3].map((n) => session(n, 'BP', 60));
    const low = find(empty({ workouts }), 'muscle-low')!;
    expect(low.evidence).toContain('10 đến 20 set');
    expect(low.action).toMatch(/thêm 4 set .+ vào buổi /);
  });

  it('chưa đủ hai tuần thì chưa nhận xét phân bổ', () => {
    const data = empty({ workouts: [session(5, 'BP', 60)] });
    expect(find(data, 'muscle-low')).toBeUndefined();
  });

  it('chỉ ra thứ hay bỏ tập nhất', () => {
    const schedule = { 1: 'ppl-push', 3: 'ppl-pull', 6: 'ppl-quad' };
    const workouts = Array.from({ length: 28 }, (_, i) => 28 - i)
      .filter((n) => [1, 3].includes(new Date(`${ago(n)}T12:00:00`).getDay()))
      .map((n) => session(n, 'BP', 60));
    const f = find(empty({ workouts, schedule }), 'attendance')!;
    expect(f.tone).toBe('act');
    expect(f.evidence).toContain('Thứ Bảy');
  });
});

describe('ăn và cân nặng', () => {
  it('thiếu đạm thì chỉ bữa yếu nhất và cách bù kèm giá', () => {
    const f = find(empty({ meals: eating(1100, 300) }), 'protein')!;
    expect(f.tone).toBe('act');
    expect(f.evidence).toContain('Bữa sáng ít nhất');
    expect(f.action).toMatch(/Thêm vào bữa sáng: .+g đạm, khoảng .+đ/);
  });

  it('suy ra mức calo giữ cân từ lượng ăn và cân nặng thật', () => {
    // 2000 kcal mỗi ngày, mỗi tuần giảm 0,35 kg → giữ cân khoảng 2385 kcal.
    const data = empty({ meals: eating(1000, 583.33), recovery: weighing(70, -0.05) });
    expect(weightTrend(data)!.perWeek).toBeCloseTo(-0.35);
    expect(realMaintenance(data)!.kcal).toBeCloseTo(2385, 0);
  });

  it('so tốc độ đổi cân với mục đích', () => {
    const profile = { sex: 'male', height: 172, birthYear: 2000, activity: 1.55 } as const;
    const data = (aim: 'cut' | 'gain') =>
      empty({ recovery: weighing(70, -0.05), profile: { ...profile, aim } });
    expect(find(data('cut'), 'weight')!.tone).toBe('good');
    expect(find(data('gain'), 'weight')).toMatchObject({
      tone: 'act',
      title: 'Đang sụt cân dù mục đích là tăng cơ',
    });
    expect(find(empty({ recovery: weighing(70, -0.05) }), 'weight')!.tone).toBe('note');
  });
});

describe('phục hồi và cơ thể', () => {
  it('thiếu ngủ thì nói giờ nên lên giường', () => {
    const recovery = Array.from({ length: 10 }, (_, i) => ({
      id: `r${i}`,
      date: ago(i),
      sleep: 6,
      night: { from: '00:30', to: '06:30' },
    }));
    expect(find(empty({ recovery }), 'sleep')!.action).toContain('22:45');
  });

  it('so sức sau đêm ngủ ít với đêm ngủ đủ, cần ít nhất 4 buổi mỗi bên', () => {
    const plan = Array.from({ length: 14 }, (_, i) => ({ n: 80 - i * 5, short: i % 2 === 0 }));
    const workouts = plan.map(({ n, short }) => session(n, 'BP', short ? 57 : 60));
    const recovery = plan.map(({ n, short }) => ({
      id: `r${n}`,
      date: ago(n),
      sleep: short ? 5.5 : 7.5,
    }));
    expect(sleepEffect({ ...empty(), workouts, recovery })!.gap).toBeGreaterThan(3);
    expect(find(empty({ workouts, recovery }), 'sleep-effect')!.evidence).toContain('chưa chắc');
    expect(sleepEffect({ ...empty(), workouts: workouts.slice(0, 6), recovery })).toBeNull();
  });

  it('đọc hai lần InBody, bỏ qua chênh lệch trong sai số', () => {
    const scans = (muscle: number, fat: number) =>
      empty({
        inbody: [
          { id: 'a', date: ago(40), muscle: 31, fat: 14 },
          { id: 'b', date: ago(2), muscle, fat },
        ],
      });
    expect(find(scans(32, 13), 'inbody')!.title).toBe('Vừa tăng cơ vừa giảm mỡ');
    expect(find(scans(30, 13), 'inbody')!.tone).toBe('act');
    expect(find(scans(31.2, 13.8), 'inbody')).toBeUndefined();
  });

  it('chưa có gì thì không có nhận xét, chỉ nói cần ghi gì', () => {
    const { findings, gaps } = insightsOf(empty());
    expect(findings).toEqual([]);
    expect(gaps.length).toBeGreaterThan(3);
  });

  it('dữ liệu mẫu và số liệu hỏng không làm sập trang', () => {
    expect(() => insightsOf(createInitialData())).not.toThrow();
    const odd = empty({
      workouts: [session(3, 'đã-xoá', 0, 0)],
      goals: { name: '', kcal: 0, protein: 0, carbs: 0, fat: 0 },
    });
    expect(() => insightsOf(odd)).not.toThrow();
  });
});
