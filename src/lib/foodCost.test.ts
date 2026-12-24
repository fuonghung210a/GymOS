import { describe, expect, it } from 'vitest';
import { createInitialData } from '@/data/seed';
import type { AppData } from '@/types';
import { shiftDate, today } from './date';
import { foodDays, isEstimate, priceFromPack, proteinOptions, spending, swaps } from './foodCost';

const day = today();
const withMeals = (rows: [ago: number, food: string, grams: number][]): AppData => ({
  ...createInitialData(),
  meals: rows.map(([ago, food, grams], i) => ({
    id: `m${i}`,
    date: shiftDate(day, -ago),
    meal: 'Trưa',
    food,
    grams,
  })),
});
/** Mỗi ngày 500 g cơm, 300 g cá hồi: đủ calo để tính là ngày ghi đủ. */
const salmonDays = (count: number) =>
  withMeals(
    Array.from({ length: count }, (_, i): [number, string, number][] => [
      [i + 1, 'rice', 500],
      [i + 1, 'salmon', 300],
    ]).flat(),
  );

describe('tiền ăn', () => {
  it('bỏ hôm nay và ngày ghi thiếu khỏi trung bình', () => {
    const data = salmonDays(4);
    data.meals.push(
      { id: 'x', date: day, meal: 'Sáng', food: 'eggs', grams: 50 },
      { id: 'y', date: shiftDate(day, -6), meal: 'Sáng', food: 'eggs', grams: 50 },
    );
    expect(foodDays(data, 28)).toMatchObject({ partial: 1 });
    const s = spending(data, 28);
    expect(s.days).toBe(4);
    expect(s.perDay).toBe(500 * 25 + 300 * 450);
    expect(s.foods[0].food.id).toBe('salmon');
    expect(s.foods.reduce((a, f) => a + f.moneyShare, 0)).toBeCloseTo(1);
  });

  it('chưa có ngày nào đủ thì tính theo hôm nay và nói rõ', () => {
    expect(spending(createInitialData(), 28)).toMatchObject({ onlyToday: true, days: 1 });
    expect(spending(withMeals([]), 28)).toMatchObject({ money: 0, perPortion: 0, foods: [] });
  });

  it('gợi ý đổi món cùng loại, rẻ hơn, không thêm nhiều calo; cần đủ 3 ngày', () => {
    const data = salmonDays(4);
    const [swap] = swaps(data, spending(data, 28));
    expect(swap.from.id).toBe('salmon');
    expect(swap.to.category).toBe('Thịt cá trứng');
    expect((swap.toGrams / swap.to.gram) * swap.to.p).toBeCloseTo(20);
    expect(swap.perMonth).toBeGreaterThan(100_000);
    const short = salmonDays(2);
    expect(swaps(short, spending(short, 28))).toEqual([]);
  });

  it('bù đạm: lượng ăn được trong một lần, không vượt calo còn lại', () => {
    const data = createInitialData();
    const options = proteinOptions(data, 64, 1200);
    expect(options.length).toBe(4);
    for (const o of options) {
      expect(o.protein).toBeLessThanOrEqual(50);
      expect(o.kcal).toBeLessThanOrEqual(1260);
    }
    expect(options.find((o) => o.food.id === 'eggs')!.grams).toBe(200);
    expect(proteinOptions(data, 30, 100).every((o) => o.kcal <= 200)).toBe(true);
  });

  it('không gợi ý món đã ẩn hoặc chưa có giá', () => {
    const data = createInitialData();
    data.foods = data.foods.map((f) =>
      f.id === 'eggs' ? { ...f, price: 0 } : f.id === 'chicken' ? { ...f, hidden: true } : f,
    );
    const ids = proteinOptions(data, 40, 1000, 50).map((o) => o.food.id);
    expect(ids).not.toContain('eggs');
    expect(ids).not.toContain('chicken');
  });

  it('đổi giá cả gói ra giá một khẩu phần', () => {
    const { foods } = createInitialData();
    const eggs = foods.find((f) => f.id === 'eggs')!;
    const chicken = foods.find((f) => f.id === 'chicken')!;
    expect(priceFromPack(eggs, 35_000, 10, true)).toBe(3500);
    expect(priceFromPack(chicken, 90_000, 1000, false)).toBe(9000);
    expect(priceFromPack(chicken, 90_000, 0, false)).toBe(0);
    expect(isEstimate(eggs)).toBe(true);
    expect(isEstimate({ ...eggs, price: 3500 })).toBe(false);
  });
});
