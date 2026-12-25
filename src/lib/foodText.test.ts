import { describe, expect, it } from 'vitest';
import { foodAliases, foodCatalog, foodPortions } from '@/data/catalog';
import { gramsFor, NO_AMOUNT, portionText } from './foodAmount';
import { matchFoods, parseFoods, shortName } from './foodText';
import { parseQuick } from './quickLog';

/** "rice 300, eggs 100"; phần không hiểu đứng sau dấu "?". */
const read = (text: string) => {
  const { items, unknown } = parseFoods(text, foodCatalog);
  return [...items.map((x) => `${x.food} ${x.grams}`), ...unknown.map((x) => `? ${x}`)].join(', ');
};
const check = (cases: Record<string, string>) => {
  for (const [text, expected] of Object.entries(cases)) expect(read(text), text).toBe(expected);
};

describe('đọc lượng', () => {
  it('lượng đứng sau tên món', () =>
    check({
      'cơm 200g': 'rice 200',
      'ức gà 150 g': 'chicken 150',
      'phở bò 1 tô': 'pho-bo 500',
      'trứng 3 quả': 'eggs 150',
      'trứng x2': 'eggs 100',
      'com 2 chen': 'rice 300',
      'cơm 2 bát, ức gà 150g': 'rice 300, chicken 150',
    }));
  it('nửa, rưỡi, phân số, khoảng và số viết bằng chữ', () =>
    check({
      '2 bát rưỡi cơm': 'rice 375',
      'một bát cơm rưỡi': 'rice 225',
      '1/2 bát cơm': 'rice 75',
      'nửa quả bơ': 'avocado 100',
      '2-3 trứng': 'eggs 125',
      'khoảng 200g cơm': 'rice 200',
      'hai trứng': 'eggs 100',
      'ba trứng': 'eggs 150',
      'ba chỉ 200g': 'pork-belly 200',
    }));
  it('lạng, cân, lít', () =>
    check({
      '2 lạng thịt bò': 'beef-lean 200',
      'nửa cân ức gà': 'chicken 500',
      '1 lít sữa': 'milk 1000',
    }));
  it('số lớn không kèm đơn vị là gram, không phải số bát', () =>
    check({ '100 cơm': 'rice 100', '150 ức gà': 'chicken 150', '3 trứng': 'eggs 150' }));
  it('mỗi đơn vị có cỡ riêng theo món', () =>
    check({
      '1 bát cơm': 'rice 150',
      '1 đĩa cơm': 'rice 250',
      '5 miếng ba chỉ': 'pork-belly 125',
      '5 con tôm': 'shrimp 60',
      '1 nắm hạt điều': 'cashew 30',
      '1 muỗng canh dầu ăn': 'cooking-oil 14',
      '1 muỗng cà phê đường': 'sugar 4',
      '2 trái chuối to': 'banana 250',
    }));
  it('hộp, lon có ghi dung tích thì nhân lên; bát thì số gram là tổng', () =>
    check({ '2 hộp sữa 220ml': 'milk 440', '2 bát cơm 300g': 'rice 300' }));
  it('đơn vị người dùng tự đặt cho món được ưu tiên hơn bảng ước tính', () => {
    const rice = { ...foodCatalog.find((f) => f.id === 'rice')!, unit: 'đĩa', unitGram: 320 };
    expect(gramsFor(rice, { ...NO_AMOUNT, quantity: 1, unit: 'dia' })).toBe(320);
    expect(portionText(rice)).not.toContain('250');
  });
});

describe('nhận ra món', () => {
  it('cách nấu: chọn bản chín, trứng rán khác trứng luộc', () =>
    check({
      'ức gà áp chảo 200g': 'chicken-cooked 200',
      '200g thịt bò xào': 'beef-cooked 200',
      '2 trứng luộc': 'eggs 100',
      '2 trứng chiên': 'fried-egg 92',
    }));
  it('tên gọi vùng miền', () =>
    check({
      'thịt heo 100g': 'pork 100',
      '2 hột gà': 'eggs 100',
      'mì tôm': 'instant-noodle 75',
      'đậu hũ': 'tofu 120',
      'cơm chiên': 'com-rang 350',
      '1 trái bắp': 'corn 130',
    }));
  it('đơn vị giúp chọn đúng món', () =>
    check({
      '1 ổ bánh mì': 'baguette 90',
      '1 lát bánh mì': 'bread 28',
      '1 gói mì': 'instant-noodle 75',
    }));
  it('từ giống đơn vị nhưng nằm trong tên món', () =>
    check({
      '1 thanh long': 'dragon-fruit 300',
      '1 bắp bò': 'beef-shank 100',
      '2 bia': 'beer 660',
    }));
  it('món không có trong kho thì báo lại, không ép vào món na ná', () => {
    for (const text of ['mì xào bò', 'phở xào', 'canh bí đỏ', '5 quả vải'])
      expect(read(text)).toBe(`? ${text}`);
  });
  it('món hay dùng vẫn lên đầu khi câu chung chung', () => {
    const { matches } = matchFoods('1 bát cơm', foodCatalog, new Map([['brown-rice', 5]]));
    expect(matches[0]).toEqual({ food: 'brown-rice', grams: 150 });
  });
  it('gõ đúng tên món nào trong kho cũng ra món đó, lượng đứng trước hay sau', () => {
    for (const food of foodCatalog)
      for (const text of [`150g ${shortName(food)}`, `${shortName(food)} 150g`])
        expect(read(text), text).toBe(`${food.id} 150`);
  });
});

describe('nhiều món không có dấu phẩy', () => {
  it('tách theo lượng của từng món', () =>
    check({
      '2 trứng 1 chuối': 'eggs 100, banana 100',
      '200g cơm 150g ức gà': 'rice 200, chicken 150',
      '2 bát cơm ức gà 150g': 'rice 300, chicken 150',
      'cơm 200g ức gà 150g 1 ly sữa': 'rice 200, chicken 150, milk 180',
    }));
  it('mẩu nào không hiểu thì giữ nguyên cả câu', () =>
    check({ '2 trứng 1 zzzz': '? 2 trứng 1 zzzz' }));
  it('từng món vẫn giữ bữa và ngày đã nói', () => {
    const { foods, unknown } = parseQuick('tối qua ăn 2 bát cơm 150g ức gà', foodCatalog);
    expect(unknown).toEqual([]);
    expect(foods).toEqual([
      { food: 'rice', grams: 300, meal: 'Tối', ago: 1 },
      { food: 'chicken', grams: 150, meal: 'Tối', ago: 1 },
    ]);
  });
});

it('bảng tên gọi và khẩu phần chỉ trỏ tới món có thật', () => {
  const ids = new Set(foodCatalog.map((f) => f.id));
  for (const id of [...Object.keys(foodAliases), ...Object.keys(foodPortions)])
    expect(ids).toContain(id);
  for (const [unit, grams] of Object.values(foodPortions).flat()) {
    expect(unit).toBeTruthy();
    expect(grams).toBeGreaterThan(0);
  }
});
