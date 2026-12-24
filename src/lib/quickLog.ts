import type { Food, Meal, RecoveryEntry, RecoveryMetric } from '@/types';
import { parseAmount, parseFoods, splitFoods, type FoodAmount } from './foodText';
import { normalize } from './search';

type Vitals = Partial<Pick<RecoveryEntry, RecoveryMetric>>;

export interface QuickEntry {
  foods: FoodAmount[];
  vitals: Vitals;
  /** Phần không hiểu: món chưa có trong kho hoặc số ngoài khoảng hợp lệ. */
  unknown: string[];
  /** Phần còn lại sau khi tách cân nặng, giấc ngủ... */
  foodText: string;
}

const WORDS: Record<string, RecoveryMetric> = {
  'can nang': 'weight',
  can: 'weight',
  nang: 'weight',
  ngu: 'sleep',
  'nang luong': 'energy',
  'dau moi': 'soreness',
  moi: 'soreness',
};
export const VITAL_LIMITS: Record<RecoveryMetric, [min: number, max: number]> = {
  weight: [20, 300],
  sleep: [0, 24],
  energy: [0, 10],
  soreness: [0, 10],
};

const VITAL =
  /(?<=^|[\s,;+])(can nang|can|nang luong|nang|ngu|dau moi|moi)\s*:?\s*(\d+(?:[.,]\d+)?)(?:\s*(kg|gio|tieng|h)(\d{1,2})?|\/10)?(?=$|[\s,;+])/g;

const inRange = (key: RecoveryMetric, value: number) =>
  value >= VITAL_LIMITS[key][0] && value <= VITAL_LIMITS[key][1];

/** Đọc câu như "3 trứng, 200g cơm, cân 72,4, ngủ 7h30". */
export function parseQuick(text: string, foods: Food[], usage?: Map<string, number>): QuickEntry {
  const chars = [...text.normalize('NFC')];
  // Bỏ dấu từng ký tự nên vị trí tìm thấy khớp với câu gốc.
  const plain = chars.map((c) => normalize(c)[0] ?? ' ').join('');
  const vitals: Vitals = {};
  const unknown: string[] = [];
  let foodText = '';
  let from = 0;
  for (const m of plain.matchAll(VITAL)) {
    const end = m.index + m[0].length;
    const key = WORDS[m[1]];
    const value = Number(m[2].replace(',', '.')) + Number(m[4] ?? 0) / 60;
    foodText += chars.slice(from, m.index).join('') + ';';
    from = end;
    const whole = key === 'energy' || key === 'soreness';
    if (inRange(key, value))
      vitals[key] = whole ? Math.round(value) : Math.round(value * 100) / 100;
    else unknown.push(chars.slice(m.index, end).join(''));
  }
  foodText += chars.slice(from).join('');

  const parts = splitFoods(foodText).filter((part) => {
    // "72,4kg" đứng một mình là cân nặng.
    const { query, quantity } = parseAmount(part);
    const weight = quantity !== null && !query && /kg$/i.test(part) ? quantity / 1000 : 0;
    if (!inRange('weight', weight)) return true;
    vitals.weight = weight;
    return false;
  });
  const parsed = parseFoods(parts.join('; '), foods, usage);
  return {
    foods: parsed.items,
    vitals,
    unknown: [...parsed.unknown, ...unknown],
    foodText: parts.join(', '),
  };
}

/** Món ghi nhiều nhất gần đây, kèm lượng của lần ghi mới nhất. */
export function frequentFoods(meals: Meal[], foods: Food[], limit = 6): FoodAmount[] {
  const known = new Set(foods.filter((f) => !f.hidden).map((f) => f.id));
  const seen = new Map<string, { grams: number; count: number }>();
  const recent = [...meals].sort((a, b) => a.date.localeCompare(b.date)).slice(-150);
  for (const { food, grams } of recent)
    if (known.has(food)) seen.set(food, { grams, count: (seen.get(food)?.count ?? 0) + 1 });
  return [...seen]
    .sort((a, b) => b[1].count - a[1].count)
    .slice(0, limit)
    .map(([food, { grams }]) => ({ food, grams }));
}
