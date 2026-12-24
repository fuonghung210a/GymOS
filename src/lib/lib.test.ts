import { describe, expect, it } from 'vitest';
import { createInitialData } from '@/data/seed';
import { parseBackup } from './backup';
import { dateStr, today } from './date';
import {
  featuredExercise,
  nutrientsOn,
  progression,
  rankCosts,
  suggestSet,
  trainingSummary,
} from './stats';

const data = createInitialData();

describe('stats', () => {
  it('tổng hợp tập luyện 7 ngày', () => {
    const week = trainingSummary(data, 7);
    expect(week.workouts).toHaveLength(4);
    expect(week.sets).toHaveLength(60);
    expect(week.muscles['Đùi sau']).toEqual({ direct: 12, indirect: 0 });
  });

  it('tính dinh dưỡng theo khẩu phần', () => {
    const day = nutrientsOn(data, today());
    // 3 trứng + 90g bánh mì + 180ml sữa + 250g cơm + 200g ức gà
    expect(day.p).toBeCloseTo(18.9 + 8.1 + 5.8 + 6.75 + 46);
  });

  it('gợi ý set theo buổi gần nhất, mặc định khi chưa từng tập', () => {
    expect(suggestSet(data.workouts, { id: 'RDL' }, 5)).toEqual({ weight: 70, reps: 8, rir: 2 });
    expect(suggestSet(data.workouts, { id: 'SQ' }, 0)).toEqual({ weight: 0, reps: 10, rir: 2 });
  });

  it('chọn bài khác cho Tổng quan khi chưa từng tập RDL', () => {
    expect(featuredExercise(data).id).toBe('RDL');
    expect(
      featuredExercise({ ...data, workouts: data.workouts.filter((w) => w.id === 'w2') }).id,
    ).toBe('incline-press');
    expect(progression(data.workouts, { id: 'RDL' }).map((p) => p.value)).toEqual([65, 70]);
  });

  it('xếp hạng chi phí và bỏ qua sản phẩm không có protein', () => {
    const ranked = rankCosts([...data.costs, { id: 'x', name: 'x', price: 1, protein: 0 }]);
    expect(ranked).toHaveLength(5);
    expect(ranked[0].name).toBe('Ức gà sống');
  });
});

it('ngày tính theo giờ Việt Nam', () => {
  expect(dateStr(new Date('2026-01-01T17:30:00Z'))).toBe('2026-01-02');
});

describe('parseBackup', () => {
  it('đọc lại đúng dữ liệu đã xuất', () => {
    expect(parseBackup(JSON.stringify(data))).toEqual(data);
  });
  it.each([
    ['sai version', { ...data, version: 2 }],
    ['thiếu danh sách', { ...data, meals: undefined }],
    ['id lạ', { ...data, foods: [{ id: '<img>' }] }],
    ['buổi tập thiếu sets', { ...data, workouts: [{ id: 'a' }] }],
    ['null', null],
  ])('từ chối tệp %s', (_, value) => {
    expect(() => parseBackup(JSON.stringify(value))).toThrow();
  });
});
