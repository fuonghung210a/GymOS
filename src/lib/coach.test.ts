import { describe, expect, it } from 'vitest';
import { createInitialData } from '@/data/seed';
import type { Profile, WorkoutSet } from '@/types';
import { estimateMax, suggestGoals, warmupSets } from './coach';
import { shiftDate, today, weekdayOf } from './date';
import {
  completedSets,
  nutrientsByDay,
  previousNote,
  previousSets,
  templateOn,
  trainingSummary,
} from './stats';

const man: Profile = { sex: 'male', height: 175, birthYear: 1996, activity: 1.55, aim: 'keep' };
const set = (weight: number, reps: number, more = {}): WorkoutSet => ({
  ex: 'BP',
  weight,
  reps,
  rir: 2,
  done: true,
  ...more,
});

describe('mục tiêu ăn uống', () => {
  it('theo Mifflin–St Jeor', () => {
    // 10×70 + 6.25×175 − 5×30 + 5 = 1648.75; × 1.55 = 2555.6
    expect(suggestGoals(man, 70, 2026)).toEqual({ kcal: 2560, protein: 112, carbs: 368, fat: 71 });
  });
  it('macro cộng lại gần bằng calo', () => {
    for (const aim of ['cut', 'keep', 'gain'] as const) {
      const g = suggestGoals({ ...man, sex: 'female', aim }, 60, 2026);
      if (typeof g === 'string') throw new Error(g);
      expect(Math.abs(g.protein * 4 + g.carbs * 4 + g.fat * 9 - g.kcal)).toBeLessThan(10);
    }
  });
  it('không xuống dưới mức nghỉ, không tính khi không phù hợp', () => {
    expect(suggestGoals({ ...man, activity: 1.2, aim: 'cut' }, 70, 2026)).toMatchObject({
      kcal: 1650,
    });
    expect(suggestGoals({ ...man, birthYear: 2010 }, 70, 2026)).toMatch('18');
    expect(suggestGoals({ ...man, aim: 'cut' }, 50, 2026)).toMatch('không nên giảm');
  });
});

describe('mức tạ', () => {
  it('ước tính 1RM', () => {
    expect(estimateMax([set(100, 1), set(90, 10), set(60, 20)])).toBeCloseTo(120);
    expect(estimateMax([set(0, 10), set(10, 10, { time: true })])).toBe(0);
  });
  it('set khởi động tăng dần và nhẹ hơn set chính', () => {
    expect(warmupSets(100, true).map((s) => s.weight)).toEqual([40, 60, 80]);
    expect(warmupSets(30, true).map((s) => s.weight)).toEqual([20, 25]);
    expect(warmupSets(20, true)).toEqual([]);
    expect(warmupSets(0, false)).toEqual([]);
  });
  it('set khởi động không tính vào thống kê', () => {
    const w = {
      id: 'x',
      date: today(),
      name: '',
      sets: [set(20, 10, { warmup: true }), set(60, 8)],
      notes: { BP: 'ghế nấc 4' },
    };
    const data = { ...createInitialData(), workouts: [w] };
    expect(completedSets(w)).toHaveLength(1);
    expect(trainingSummary(data, 7).volume).toBe(480);
    expect(previousSets([w], 'BP')).toHaveLength(1);
    expect(previousNote([w], 'BP')).toBe('ghế nấc 4');
  });
});

describe('ngày và lịch', () => {
  it('dời ngày qua tháng, năm nhuận', () => {
    expect(shiftDate('2026-03-01', -1)).toBe('2026-02-28');
    expect(shiftDate('2028-02-28', 1)).toBe('2028-02-29');
    expect(weekdayOf('2026-12-22')).toBe(2);
  });
  it('giáo án theo thứ', () => {
    const data = { ...createInitialData(), schedule: { 2: 'ppl-push', 3: 'da-xoa' } };
    expect(templateOn(data, '2026-12-22')?.name).toBe('Push');
    expect(templateOn(data, '2026-12-23')).toBeUndefined();
  });
  it('phân biệt ngày không ghi với ngày bằng 0', () => {
    const days = nutrientsByDay(createInitialData(), today(), 7);
    expect(days).toHaveLength(7);
    expect(days.at(-1)?.total?.p).toBeGreaterThan(80);
    expect(days[0].total).toBeNull();
  });
});
