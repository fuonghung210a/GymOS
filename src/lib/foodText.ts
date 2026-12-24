import type { Food } from '@/types';
import { fmt } from './format';
import { normalize, search } from './search';

export interface FoodAmount {
  food: string;
  grams: number;
}

export const UNIT_WORDS = new Set(
  'qua trai bat to chen dia coc ly hop mieng lat o cai goi hu muong thia scoop serving phan suat cu bap lon vien cay la bia cuon mui hat thanh'.split(
    ' ',
  ),
);

/** Số gram của một đơn vị tự nhiên (1 quả, 1 bát...), hoặc của khẩu phần mặc định. */
export const portionGrams = (food: Food) => (food.unit && food.unitGram) || food.gram;

export const hasUnit = (food: Food) => Boolean(food.unit && food.unitGram);

/** "3 quả (150 g)" khi chia chẵn theo đơn vị, ngược lại "150 g". */
export function amountLabel(food: Food, grams: number) {
  const units = grams / portionGrams(food);
  const tidy = Math.abs(units * 4 - Math.round(units * 4)) < 1e-6 && units > 0;
  const weight = `${fmt(grams, 1)} g/ml`;
  return hasUnit(food) && tidy ? `${fmt(units, 2)} ${food.unit} (${weight})` : weight;
}

/** "Trứng gà, 4 quả" hoặc "Ức gà sống, 175 g", để đọc trong câu. */
export function servingText(food: Food, grams: number) {
  const units = grams / portionGrams(food);
  const whole = hasUnit(food) && Math.abs(units * 2 - Math.round(units * 2)) < 1e-6;
  return `${shortName(food)}, ${whole ? `${fmt(units, 1)} ${food.unit}` : `${fmt(grams)} g`}`;
}

/** Tên bỏ phần trong ngoặc như "(1 quả)", khi lượng đã ghi riêng. */
export const shortName = (food: Food) => food.name.replace(/\s*\([^)]*\)\s*$/, '');

/** Tách "3 trứng" → số lượng, đơn vị đo và tên cần tìm. */
export function parseAmount(text: string) {
  const m = text.trim().match(/^(\d+(?:[.,]\d+)?)\s*(kg|gram|gr|g|ml|l)?(?=\s|$)\s*(.*)$/i);
  if (!m) return { query: text.trim(), quantity: null, metric: false };
  const unit = m[2]?.toLowerCase();
  const scale = unit === 'kg' || unit === 'l' ? 1000 : 1;
  const rest = m[3].split(/\s+/);
  // "2 bát cơm": bỏ từ chỉ đơn vị, trừ khi chỉ còn mỗi từ đó.
  if (!unit && rest.length > 1 && UNIT_WORDS.has(normalize(rest[0]))) rest.shift();
  return {
    query: rest.join(' '),
    quantity: Number(m[1].replace(',', '.')) * scale,
    metric: Boolean(unit),
  };
}

export const gramsFor = (food: Food, quantity: number | null, metric: boolean) =>
  metric && quantity !== null ? quantity : (quantity ?? 1) * portionGrams(food);

/** Tách câu nhiều món. Dấu phẩy giữa hai chữ số ("1,5") là phần thập phân. */
export const splitFoods = (text: string) =>
  text
    .split(/(?<!\d),|,(?!\d)|[;+\n]|\s+(?:và|với)\s+/i)
    .map((x) => x.trim())
    .filter(Boolean);

/** Đọc câu như "3 trứng, 200g cơm, 1 chuối". */
export function parseFoods(text: string, foods: Food[], usage?: Map<string, number>) {
  const items: FoodAmount[] = [];
  const unknown: string[] = [];
  for (const part of splitFoods(text)) {
    const { query, quantity, metric } = parseAmount(part);
    const food = query ? search(foods, query, undefined, usage)[0] : undefined;
    if (food) items.push({ food: food.id, grams: gramsFor(food, quantity, metric) });
    else unknown.push(part);
  }
  return { items, unknown };
}
