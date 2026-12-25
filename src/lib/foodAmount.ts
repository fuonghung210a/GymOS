import { foodPortions } from '@/data/catalog';
import type { Food } from '@/types';
import { normalize } from './search';

/** Lượng đọc được từ câu: "2 bát rưỡi" là 2,5 với đơn vị "bat"; "2 lạng" là 200 gram. */
export interface Amount {
  /** null khi câu không nói số. */
  quantity: number | null;
  /** Đã là gram hoặc ml. */
  metric: boolean;
  /** Đơn vị tự nhiên, đã bỏ dấu và quy về một cách gọi; rỗng nếu không nói. */
  unit: string;
}

export const NO_AMOUNT: Amount = { quantity: null, metric: false, unit: '' };

const UNIT_WORDS = new Set(
  'qua trai bat to chen dia coc ly hop mieng lat o cai goi hu muong thia scoop serving phan suat cu bap lon vien cay la bia cuon mui hat thanh chai con khuc khoanh chum nam bich tui to'.split(
    ' ',
  ),
);
/** Các cách gọi cùng một đơn vị. */
const SAME_UNIT: Record<string, string> = {
  chen: 'bat',
  trai: 'qua',
  coc: 'ly',
  thia: 'muong',
  suat: 'phan',
  tui: 'bich',
};
const sameUnit = (unit: string) => {
  const plain = normalize(unit);
  return SAME_UNIT[plain] ?? plain;
};

const METRIC: Record<string, number> = {
  g: 1,
  gr: 1,
  gam: 1,
  gram: 1,
  ml: 1,
  lang: 100,
  kg: 1000,
  ky: 1000,
  kilo: 1000,
  l: 1000,
  lit: 1000,
};
/** Số viết bằng chữ. */
const NUMBERS: Record<string, number> = {
  một: 1,
  mot: 1,
  hai: 2,
  ba: 3,
  bốn: 4,
  bon: 4,
  năm: 5,
  nam: 5,
  sáu: 6,
  bảy: 7,
  tám: 8,
  chín: 9,
  mười: 10,
  nửa: 0.5,
  nua: 0.5,
};
/** Nói thẳng "hai trứng" thì hiểu, trừ các chữ này: "ba chỉ", "ba rọi" là tên món. */
const CLEAR_NUMBERS = new Set(['một', 'hai', 'ba', 'bốn', 'năm', 'sáu', 'bảy', 'tám', 'mười']);
const NOT_COUNTED = new Set(['chi', 'roi', 'khia', 'te']);

const ABOUT = new Set(['khoảng', 'khoang', 'tầm', 'cỡ', 'chừng', 'gần', 'hơn']);
/** Bát to, quả nhỏ: chỉ là ước chừng, nên lệch một phần tư. */
const SIZES: Record<string, number> = {
  to: 1.25,
  lớn: 1.25,
  bự: 1.25,
  đầy: 1.25,
  nhỏ: 0.75,
  bé: 0.75,
  vơi: 0.75,
};
export const sizeOf = (word = '') => SIZES[word.toLowerCase()];
export const isHalf = (word = '') => ['rưỡi', 'ruoi'].includes(word.toLowerCase());

const parse = (text: string) => Number(text.replace(',', '.'));
const NUMBER = /^(\d+(?:[.,]\d+)?)(?:([/-])(\d+(?:[.,]\d+)?))?(\p{L}*)$/u;

function isUnit(words: string[], i: number) {
  const word = (words[i] ?? '').toLowerCase();
  const plain = normalize(word);
  // Không dấu thì "bia" là đồ uống và "nam" là nấm hoặc số năm.
  if (plain === 'bia') return word === 'bìa' || normalize(words[i + 1] ?? '') === 'dau';
  if (plain === 'nam') return word === 'nắm';
  return UNIT_WORDS.has(plain);
}

/**
 * Đọc lượng ở đầu dãy từ, cho biết đã dùng mấy từ. `whole`: cả dãy phải là lượng,
 * dùng cho phần cuối câu như "cơm 2 bát rưỡi".
 */
export function readAmount(
  words: string[],
  whole = false,
): (Amount & { quantity: number; used: number }) | null {
  const at = (n: number) => (words[n] ?? '').toLowerCase();
  let i = 0;
  while (ABOUT.has(at(i))) i++;
  if (at(i) === 'x' && /^\d/.test(at(i + 1))) i++;
  const digits = at(i).match(NUMBER) ?? at(i).match(/^()()()x(\d+)$/);
  const spelled = NUMBERS[at(i)];
  let quantity: number;
  let joined = '';
  if (digits) {
    const [, first, sign, second, suffix] = digits;
    joined = first ? normalize(suffix) : '';
    if (!first) quantity = Number(suffix);
    else if (!sign) quantity = parse(first);
    // "1/2" là phân số, "2-3" là khoảng giữa.
    else
      quantity = sign === '/' ? parse(first) / parse(second) : (parse(first) + parse(second)) / 2;
  } else if (spelled) quantity = spelled;
  else return null;
  if (!Number.isFinite(quantity)) return null;
  i++;

  let unit = '';
  let scale = 0;
  if (joined && joined !== 'x') {
    if (METRIC[joined]) scale = METRIC[joined];
    else if (UNIT_WORDS.has(joined)) unit = joined;
    else return null;
  } else {
    if (at(i) === 'x' && i + 1 < words.length) i++;
    const more = whole || i + 1 < words.length;
    if (['cân', 'can'].includes(at(i)) && more) scale = 1000;
    else scale = METRIC[normalize(at(i))] ?? 0;
    if (scale) i++;
    else if (more && isUnit(words, i)) unit = normalize(at(i++));
  }
  if (sameUnit(unit) === 'muong') {
    const next = normalize(at(i));
    const pair = `${next} ${normalize(at(i + 1))}`;
    // "1 muỗng cà phê đường", nhưng "1 muỗng cà phê" thì là cà phê.
    if (next === 'canh' && (whole || i + 1 < words.length)) {
      unit = 'muong canh';
      i++;
    } else if (pair === 'ca phe' && (whole || i + 2 < words.length)) {
      unit = 'muong ca phe';
      i += 2;
    }
  }
  if (spelled && !unit && !scale) {
    const clear = CLEAR_NUMBERS.has(at(i - 1)) && !NOT_COUNTED.has(normalize(at(i)));
    if (whole || !clear || i >= words.length) return null;
  }
  if (isHalf(at(i))) {
    quantity += 0.5;
    i++;
  }
  if (unit && sizeOf(at(i))) quantity *= sizeOf(at(i++));
  if (whole && i < words.length) return null;
  return {
    quantity: scale ? quantity * scale : quantity,
    metric: scale > 0,
    unit: sameUnit(unit),
    used: i,
  };
}

/** Từ đầu câu là đơn vị mà không có số: "bát cơm", "chùm nho". */
export const leadingUnit = (words: string[]) =>
  words.length > 1 && isUnit(words, 0) ? sameUnit(words[0]) : '';

/** Số gram của một đơn vị tự nhiên (1 quả, 1 bát...), hoặc của khẩu phần mặc định. */
export const portionGrams = (food: Food) => (food.unit && food.unitGram) || food.gram;

export const hasUnit = (food: Food) => Boolean(food.unit && food.unitGram);

/** Món này tự đếm bằng đơn vị đang nói. */
export const countsIn = (food: Food, unit: string) =>
  Boolean(unit) &&
  ((hasUnit(food) && sameUnit(food.unit!) === unit) ||
    (foodPortions[food.id] ?? []).some(([name]) => sameUnit(name) === unit));

function unitGrams(food: Food, unit: string) {
  const main = portionGrams(food);
  // Đơn vị người dùng tự đặt cho món luôn được ưu tiên hơn bảng ước tính.
  const own = hasUnit(food) ? sameUnit(food.unit!) : '';
  if (!unit || own === unit) return main;
  if (unit === 'muong canh') return own === 'muong' ? main : 15;
  if (unit === 'muong ca phe') return own === 'muong' ? main / 3 : 5;
  return (foodPortions[food.id] ?? []).find(([name]) => sameUnit(name) === unit)?.[1] ?? main;
}

/** "100 cơm" không thể là 100 bát: số lớn mà không nói đơn vị thì hiểu là gram. */
const isGrams = (food: Food, quantity: number) => quantity >= (hasUnit(food) ? 30 : 10);

export function gramsFor(food: Food, { quantity, metric, unit }: Amount) {
  const count = quantity ?? 1;
  if (metric || (!unit && isGrams(food, count))) return count;
  return Math.round(count * unitGrams(food, unit) * 10) / 10;
}

/** "1 bát = 150 g, 1 đĩa = 250 g", để AI tính lượng giống hệt app. */
export const portionText = (food: Food) =>
  [
    ...(hasUnit(food) ? [[food.unit, food.unitGram]] : []),
    ...(foodPortions[food.id] ?? []).filter(
      ([name]) => !hasUnit(food) || sameUnit(name) !== sameUnit(food.unit!),
    ),
  ]
    .map(([name, grams]) => `1 ${name} = ${grams} g`)
    .join(', ');
