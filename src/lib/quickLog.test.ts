import { describe, expect, it } from 'vitest';
import { createInitialData } from '@/data/seed';
import type { Meal } from '@/types';
import { platesPerSide } from './coach';
import { parseNum } from './format';
import { frequentFoods, parseQuick } from './quickLog';

const { foods } = createInitialData();
const read = (text: string) => parseQuick(text, foods);

describe('ghi nhanh', () => {
  it('đọc món ăn, cân nặng và giấc ngủ trong một câu', () => {
    const x = read('3 trứng, 200g cơm, cân 72,4, ngủ 7h30');
    expect(x.foods).toEqual([
      { food: 'eggs', grams: 150 },
      { food: 'rice', grams: 200 },
    ]);
    expect(x.vitals).toEqual({ weight: 72.4, sleep: 7.5 });
    expect(x.unknown).toEqual([]);
  });
  it('không cần dấu phẩy hay dấu tiếng Việt', () => {
    expect(read('can nang 72.4kg ngu 7 tieng nang luong 8 dau moi 3/10').vitals).toEqual({
      weight: 72.4,
      sleep: 7,
      energy: 8,
      soreness: 3,
    });
  });
  it('số kg đứng một mình là cân nặng, có tên món thì là món', () => {
    expect(read('72,4kg').vitals).toEqual({ weight: 72.4 });
    const x = read('1kg cơm');
    expect(x.vitals).toEqual({});
    expect(x.foods).toEqual([{ food: 'rice', grams: 1000 }]);
  });
  it('đau mỏi theo nhóm cơ, kể được nhiều nhóm và lẫn với món ăn', () => {
    const x = read('mỏi đùi sau 6, ngực 4/10, 3 trứng, ngủ 7');
    expect(x.vitals).toEqual({ sleep: 7, soreMuscles: { 'Đùi sau': 6, Ngực: 4 } });
    expect(x.foods).toEqual([{ food: 'eggs', grams: 150 }]);
    expect(x.unknown).toEqual([]);
    for (const text of ['đùi sau mỏi 6', 'dau moi dui sau: 6', 'đau đùi sau 6'])
      expect(read(text).vitals).toEqual({ soreMuscles: { 'Đùi sau': 6 } });
    expect(read('mỏi toàn thân 4, vai 5').vitals).toEqual({
      soreness: 4,
      soreMuscles: { Vai: 5 },
    });
    expect(read('mỏi 3').vitals).toEqual({ soreness: 3 });
  });
  it('nhóm cơ chưa rõ hoặc điểm ngoài thang thì báo lại, không ghi thành toàn thân', () => {
    for (const text of ['mỏi đùi 6', 'chân mỏi 5', 'mỏi ngực 60']) {
      const x = read(text);
      expect(x.vitals).toEqual({});
      expect(x.foods).toEqual([]);
      expect(x.unknown).toEqual([text]);
    }
    expect(read('5 quả vải').vitals).toEqual({});
    expect(read('đậu phụ 200').vitals).toEqual({});
  });
  it('báo lại phần không hiểu thay vì đoán', () => {
    const x = read('cân 720, 2 zzzz');
    expect(x.vitals).toEqual({});
    expect(x.foods).toEqual([]);
    expect(x.unknown).toEqual(['2 zzzz', 'cân 720']);
  });
  it('món hay ăn: nhiều lần nhất trước, theo lượng gần nhất, bỏ món đã ẩn', () => {
    const meal = (date: string, food: string, grams: number): Meal => ({
      id: date + food,
      date,
      meal: 'Sáng',
      food,
      grams,
    });
    const meals = [
      meal('2026-01-03', 'eggs', 100),
      meal('2026-01-01', 'eggs', 150),
      meal('2026-01-02', 'rice', 200),
      meal('2026-01-02', 'milk', 180),
    ];
    const own = foods.map((f) => (f.id === 'milk' ? { ...f, hidden: true } : f));
    expect(frequentFoods(meals, own)).toEqual([
      { food: 'eggs', grams: 100 },
      { food: 'rice', grams: 200 },
    ]);
  });
});

describe('bánh tạ mỗi bên', () => {
  it('xếp từ bánh nặng nhất', () => {
    expect(platesPerSide(70)).toEqual({ plates: [25], rest: 0 });
    expect(platesPerSide(102.5)).toEqual({ plates: [25, 15, 1.25], rest: 0 });
  });
  it('đòn không, nhẹ hơn đòn và phần lẻ', () => {
    expect(platesPerSide(20)).toEqual({ plates: [], rest: 0 });
    expect(platesPerSide(15)).toBeNull();
    expect(platesPerSide(61)).toEqual({ plates: [20], rest: 0.5 });
  });
});

it('đọc số có dấu phẩy', () => {
  expect(parseNum('72,5')).toBe(72.5);
  expect(parseNum(' ')).toBeNull();
  expect(parseNum('abc')).toBeNull();
});
