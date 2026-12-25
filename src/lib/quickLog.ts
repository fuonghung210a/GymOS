import type { Food, Meal, RecoveryMetric, RecoveryValues } from '@/types';
import { matchFoods, splitAmounts, splitFoods, type FoodAmount } from './foodText';
import { readMealParts, writeMealPart, type MealPart } from './mealWords';
import { WHOLE_BODY } from './readiness';
import { normalize } from './search';

/** Bữa và ngày chỉ có khi câu nói rõ. */
export type QuickFood = FoodAmount & Pick<MealPart, 'meal' | 'ago'>;

export interface QuickEntry {
  foods: QuickFood[];
  vitals: RecoveryValues;
  /** Cân nặng, năng lượng, đau mỏi là của hôm qua (1) hay của ngày đang ghi (0). */
  vitalsAgo: number;
  /** Phần không hiểu: món chưa có trong kho hoặc số ngoài khoảng hợp lệ. */
  unknown: string[];
  /** Từng món đã tách bữa và lời dẫn, sau khi bỏ cân nặng, giấc ngủ... */
  parts: MealPart[];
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

/** Cách gọi từng nhóm cơ khi ghi đau mỏi, đã bỏ dấu. Tên dài đứng trước để không khớp nhầm. */
const MUSCLE_WORDS: Record<string, string> = {
  'bap tay truoc': 'Tay trước',
  'tay truoc': 'Tay trước',
  'bap tay sau': 'Tay sau',
  'tay sau': 'Tay sau',
  'dui truoc': 'Đùi trước',
  'dui sau': 'Đùi sau',
  'bap chan': 'Bắp chân',
  'bap chuoi': 'Bắp chân',
  mong: 'Mông',
  lung: 'Lưng',
  xo: 'Lưng',
  nguc: 'Ngực',
  vai: 'Vai',
  bung: 'Bụng',
  'toan than': WHOLE_BODY,
  'ca nguoi': WHOLE_BODY,
};
const MUSCLE = `(${Object.keys(MUSCLE_WORDS).join('|')})`;
const SCORE = String.raw`\s*:?\s*(\d+(?:[.,]\d+)?)(?:\s*/\s*10)?(?=$|[\s,;+])`;
const START = String.raw`(?<=^|[\s,;+])`;
/** "mỏi đùi sau 6, ngực 4": sau từ "mỏi" có thể kể nhiều nhóm cơ. "Đau bụng" là chuyện khác. */
const SORE = new RegExp(
  String.raw`${START}(?:dau moi|moi|dau(?!\s+bung))\s+${MUSCLE}${SCORE}(?:[\s,;+]+(?:va\s+)?${MUSCLE}${SCORE})*`,
  'g',
);
const EACH_SORE = new RegExp(`${MUSCLE}\\D*?(\\d+(?:[.,]\\d+)?)`, 'g');
/** "đùi sau mỏi 6" */
const SORE_AFTER = new RegExp(`${START}${MUSCLE}\\s+(?:dau moi|moi|dau)${SCORE}`, 'g');
/** "mỏi đùi 6": chưa rõ trước hay sau thì báo lại, không tính là mỏi toàn thân. */
const SORE_VAGUE = new RegExp(
  `${START}(?:(?:dau moi|moi)\\s+(?:dui|tay|chan)|(?:dui|tay|chan)\\s+(?:dau moi|moi))${SCORE}`,
  'g',
);

const inRange = (key: RecoveryMetric, value: number) =>
  value >= VITAL_LIMITS[key][0] && value <= VITAL_LIMITS[key][1];

/** Đọc câu như "3 trứng, 200g cơm, cân 72,4, ngủ 7h30". */
export function parseQuick(text: string, foods: Food[], usage?: Map<string, number>): QuickEntry {
  const chars = [...text.normalize('NFC')];
  // Bỏ dấu từng ký tự nên vị trí tìm thấy khớp với câu gốc.
  let plain = chars.map((c) => normalize(c)[0] ?? ' ').join('');
  const vitals: RecoveryValues = {};
  const unknown: string[] = [];
  // Đọc đau mỏi từng nhóm cơ trước, rồi xoá khỏi câu để phần sau không đọc lại.
  const soreMuscles: Record<string, number> = {};
  for (const pattern of [SORE, SORE_AFTER, SORE_VAGUE])
    for (const { 0: found, index } of plain.matchAll(pattern)) {
      const end = index + found.length;
      const parts = [...found.matchAll(EACH_SORE)].map((m) => ({
        muscle: MUSCLE_WORDS[m[1]],
        score: Math.round(Number(m[2].replace(',', '.'))),
      }));
      if (!parts.length || parts.some((x) => !inRange('soreness', x.score)))
        unknown.push(chars.slice(index, end).join(''));
      else
        for (const { muscle, score } of parts)
          if (muscle === WHOLE_BODY) vitals.soreness = score;
          else soreMuscles[muscle] = score;
      const blank = ';'.repeat(found.length);
      chars.splice(index, found.length, ...blank);
      plain = plain.slice(0, index) + blank + plain.slice(end);
    }
  if (Object.keys(soreMuscles).length) vitals.soreMuscles = soreMuscles;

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

  const pieces = splitFoods(foodText).filter((part) => {
    // "72,4kg" đứng một mình là cân nặng.
    const alone = part.match(/^(\d+(?:[.,]\d+)?)\s*kg$/i);
    const weight = alone ? Number(alone[1].replace(',', '.')) : 0;
    if (!inRange('weight', weight)) return true;
    vitals.weight = weight;
    return false;
  });
  const parts = readMealParts(pieces).flatMap((part) =>
    splitAmounts(part.text, foods, usage).map((x) => ({ ...part, text: x })),
  );
  const read: QuickFood[] = [];
  const missed: string[] = [];
  for (const { text: name, ...when } of parts) {
    const { query, matches } = matchFoods(name, foods, usage);
    if (query && matches.length) read.push({ ...matches[0], ...when });
    else missed.push(writeMealPart({ text: name, ...when }));
  }
  return {
    foods: read,
    vitals,
    // "Hôm qua ngủ 7 tiếng" thường là đêm vừa rồi, tức giấc ngủ của hôm nay.
    vitalsAgo: /^\s*hom qua(?!\S)/.test(plain) && vitals.sleep === undefined ? 1 : 0,
    unknown: [...missed, ...unknown],
    parts,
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
