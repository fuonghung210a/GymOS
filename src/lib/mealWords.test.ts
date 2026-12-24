import { describe, expect, it } from 'vitest';
import { foodCatalog } from '@/data/catalog';
import { readMealParts } from './mealWords';
import { parseQuick } from './quickLog';

const read = (text: string) => {
  const { foods, unknown } = parseQuick(text, foodCatalog);
  return [...foods.map((x) => [x.food, x.grams, x.meal, x.ago ?? 0]), ...unknown];
};

describe('ghi món bằng câu nói', () => {
  it('nhận ra bữa, bỏ lời dẫn; món sau theo bữa của món trước', () => {
    const lunch = [
      ['pho-bo', 500, 'Trưa', 0],
      ['milk', 180, 'Trưa', 0],
    ];
    for (const text of [
      'trưa ăn phở bò, 1 ly sữa',
      'trua an pho bo, 1 ly sua',
      'Trưa nay mình vừa ăn một tô phở bò với 1 ly sữa nha',
      'bữa trưa: phở bò và 1 ly sữa',
    ])
      expect(read(text)).toEqual(lunch);
  });

  it('nhiều bữa trong một câu, có hoặc không có dấu phẩy', () => {
    const day = [
      ['eggs', 100, 'Sáng', 0],
      ['pho-bo', 500, 'Trưa', 0],
      ['rice', 200, 'Tối', 0],
    ];
    expect(read('sáng 2 trứng, trưa ăn phở bò, tối 200g cơm')).toEqual(day);
    expect(read('sáng ăn 2 trứng trưa ăn phở bò tối ăn 200g cơm')).toEqual(day);
    expect(read('sau tập uống 1 ly sữa')).toEqual([['milk', 180, 'Sau tập', 0]]);
  });

  it('hôm qua và tối qua ghi vào ngày hôm trước', () => {
    expect(read('tối qua ăn phở bò, sáng 2 trứng')).toEqual([
      ['pho-bo', 500, 'Tối', 1],
      ['eggs', 100, 'Sáng', 0],
    ]);
    expect(read('hôm qua trưa ăn phở bò, tối 2 trứng')).toEqual([
      ['pho-bo', 500, 'Trưa', 1],
      ['eggs', 100, 'Tối', 1],
    ]);
  });

  it('phân biệt "tôi" với "tối"', () => {
    expect(read('tôi ăn phở bò')).toEqual([['pho-bo', 500, undefined, 0]]);
    expect(read('tối ăn phở bò')).toEqual([['pho-bo', 500, 'Tối', 0]]);
  });

  it('số viết bằng chữ chỉ khi đứng trước đơn vị', () => {
    expect(read('sáng ăn ba quả trứng')).toEqual([['eggs', 150, 'Sáng', 0]]);
    expect(readMealParts(['ba chỉ heo'])).toEqual([{ text: 'ba chỉ heo' }]);
  });

  it('món không có trong kho thì báo lại kèm bữa để sửa tiếp', () => {
    expect(read('trưa ăn zzzz, 1 ly sữa')).toEqual([['milk', 180, 'Trưa', 0], 'trưa zzzz']);
    expect(read('hôm qua trưa zzzz')).toEqual(['hôm qua trưa zzzz']);
  });

  it('giấc ngủ, cân nặng đi kèm từ chỉ buổi không thành món lạ', () => {
    const x = parseQuick('tối qua ngủ 7h30, sáng cân 72,4', foodCatalog);
    expect(x).toMatchObject({ vitals: { sleep: 7.5, weight: 72.4 }, unknown: [], vitalsAgo: 0 });
    expect(parseQuick('hôm qua cân 72', foodCatalog).vitalsAgo).toBe(1);
  });

  it('không cắt nhầm tên món nào trong kho, kể cả khi gõ không dấu', () => {
    const plain = (s: string) =>
      s.normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd').replace(/Đ/g, 'D');
    for (const { name } of foodCatalog)
      for (const text of [name, plain(name)]) expect(readMealParts([text])).toEqual([{ text }]);
  });
});
