import { foodAliases } from '@/data/catalog';
import type { Food } from '@/types';
import {
  countsIn,
  gramsFor,
  hasUnit,
  isHalf,
  leadingUnit,
  NO_AMOUNT,
  portionGrams,
  readAmount,
  sizeOf,
  type Amount,
} from './foodAmount';
import { fmt } from './format';
import { matchScore, normalize, rank, termsOf, type Terms } from './search';

export { hasUnit, portionGrams };

export interface FoodAmount {
  food: string;
  grams: number;
}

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

// --- Tìm món ---

/** Cách gọi vùng miền, quy về cách gọi trong kho cho cả câu gõ lẫn tên món. */
const SAME_WORDS: [said: string, name: string][] = [
  ['heo', 'lợn'],
  ['hot ga', 'trứng gà'],
  ['hot vit', 'trứng vịt'],
  ['dau hu', 'đậu phụ'],
  ['tau hu', 'đậu phụ'],
  ['com chien', 'cơm rang'],
  ['mi tom', 'mì gói'],
  ['cha gio', 'nem rán'],
];

const wordsOf = (text: string) => text.normalize('NFC').split(/\s+/).filter(Boolean);

function sameWords(text: string) {
  const words = wordsOf(text);
  for (const [said, name] of SAME_WORDS) {
    const size = said.split(' ').length;
    for (let i = 0; i + size <= words.length; i++)
      if (normalize(words.slice(i, i + size).join(' ')) === said)
        words.splice(i, size, ...name.split(' '));
  }
  return words.join(' ');
}

// Món là object bất biến, sửa món thì có object mới, nên giữ lại được tên đã tách.
const namesCache = new WeakMap<Food, Terms[]>();
function namesOf(food: Food) {
  let names = namesCache.get(food);
  if (!names) {
    names = [food.name, shortName(food), ...(foodAliases[food.id] ?? [])].map((x) =>
      termsOf(sameWords(x)),
    );
    namesCache.set(food, names);
  }
  return names;
}

/** Cách nấu không làm đổi món: "ức gà áp chảo" vẫn là ức gà chín. */
const PLAIN_COOKING = /(?<=^|\s)(luoc|hap|nuong|ap chao|chin)(?=\s|$)/g;
/** Có thêm dầu mỡ nên chỉ bỏ qua được với thịt cá trứng. */
const OILY_COOKING = /(?<=^|\s)(chien|ran|xao|quay|rim)(?=\s|$)/g;

/** Bỏ các từ khớp mẫu (mẫu viết không dấu) mà giữ nguyên dấu của các từ còn lại. */
function dropWords(words: string[], pattern: RegExp) {
  const marked = words
    .map(normalize)
    .join(' ')
    .replace(pattern, (x) => x.replace(/\S+/g, '-'));
  return words.filter((_, i) => marked.split(' ')[i] !== '-');
}

interface FindOptions {
  unit: string;
  usage?: Map<string, number>;
  keywords: (food: Food) => string;
}

function find(foods: Food[], words: string[], { unit, usage, keywords }: FindOptions) {
  const query = termsOf(sameWords(words.join(' ')));
  if (!query.plain.length) return [];
  const same = query.plain.join(' ');
  return rank(
    foods,
    (food) => {
      const extra = termsOf(keywords(food)).plain;
      const best = Math.max(
        ...namesOf(food).map((name) => {
          const score = matchScore(query, name, extra);
          return score >= 0 && name.plain.join(' ') === same ? score + 3 : score;
        }),
      );
      // "1 ổ bánh mì" là bánh mì ổ, "1 lát bánh mì" là bánh mì sandwich.
      return best >= 0 && countsIn(food, unit) ? best + 4 : best;
    },
    usage,
  );
}

/** Không có món khớp cả câu: bỏ ghi chú "ít bún", rồi bỏ cách nấu và ưu tiên món chín. */
function findLoosely(foods: Food[], words: string[], options: FindOptions) {
  const note = words.findIndex((w, i) => i > 0 && ['ít', 'nhiều'].includes(w.toLowerCase()));
  const core = note > 0 ? words.slice(0, note) : words;
  if (note > 0) {
    const found = find(foods, core, options);
    if (found.length) return found;
  }
  const plain = dropWords(core, PLAIN_COOKING);
  const bare = dropWords(plain, OILY_COOKING);
  if (!bare.length || bare.length === core.length) return [];
  const oily = bare.length < plain.length;
  const found = find(
    foods.filter((f) => (oily ? f.category === 'Thịt cá trứng' : f.category !== 'Món ăn')),
    bare,
    options,
  );
  const raw = (f: Food) => termsOf(f.name).accented.includes('sống');
  return [...found.filter((f) => !raw(f)), ...found.filter(raw)];
}

/** Hộp, lon... có dung tích riêng: "2 hộp sữa 220ml" là 440 ml, còn "2 bát cơm 300g" là 300 g. */
const PACKS = new Set(['hop', 'lon', 'chai', 'ly', 'goi', 'bich', 'thanh', 'hu']);

interface Reading {
  words: string[];
  amount: Amount;
}

/** Các cách hiểu một mẩu câu, cách chắc chắn hơn đứng trước. */
function readings(text: string): Reading[] {
  const words = wordsOf(text);
  const lead = readAmount(words);
  const body = lead ? words.slice(lead.used) : words;
  const amount: Amount = lead ?? NO_AMOUNT;
  const all: Reading[] = [{ words: body, amount }];

  for (let i = 1; i < body.length; i++) {
    const tail = readAmount(body.slice(i), true);
    if (!tail) continue;
    const name = body.slice(0, i);
    if (!lead) all.push({ words: name, amount: tail });
    else if (tail.metric && !lead.metric)
      all.push({
        words: name,
        amount: PACKS.has(lead.unit) ? { ...tail, quantity: lead.quantity * tail.quantity } : tail,
      });
    break;
  }
  const unit = lead ? '' : leadingUnit(body);
  if (unit) all.push({ words: body.slice(1), amount: { ...NO_AMOUNT, unit } });
  // "2 trái chuối to", "1 bát cơm rưỡi"
  const last = body.at(-1);
  const count = lead?.quantity ?? 1;
  if (body.length > 1 && !lead?.metric)
    if (isHalf(last))
      all.push({ words: body.slice(0, -1), amount: { ...amount, quantity: count + 0.5 } });
    else if (sizeOf(last))
      all.push({
        words: body.slice(0, -1),
        amount: { ...amount, quantity: count * sizeOf(last) },
      });
  return all;
}

export interface FoodMatches {
  /** Tên món đã bỏ phần lượng, để tìm hoặc để tạo món mới. */
  query: string;
  /** Món khớp nhất đứng đầu, kèm lượng tính theo đơn vị của chính món đó. */
  matches: FoodAmount[];
}

/** Đọc một món: "3 trứng", "cơm 200g", "2 bát rưỡi cơm", "ức gà áp chảo 150g". */
export function matchFoods(
  text: string,
  foods: Food[],
  usage?: Map<string, number>,
  keywords: (food: Food) => string = () => '',
): FoodMatches {
  const all = readings(text);
  const result = ({ words, amount }: Reading, found: Food[]): FoodMatches => ({
    query: words.join(' '),
    matches: found.map((food) => ({ food: food.id, grams: gramsFor(food, amount) })),
  });
  const [first] = all;
  if (!first.words.length)
    return result(
      first,
      rank(foods, () => 0, usage),
    );

  // "1 thanh long", "1 bắp bò": từ chỉ đơn vị thật ra nằm trong tên món.
  const words = wordsOf(text);
  const named = words.length - first.words.length - 1;
  if (first.amount.unit && !first.amount.unit.includes(' ') && named > 0) {
    const whole = [words[named], ...first.words];
    const found = find(foods, whole, { unit: first.amount.unit, usage, keywords }).filter((f) =>
      namesOf(f).some((x) => x.plain.includes(normalize(words[named]))),
    );
    if (found.length) return result({ words: whole, amount: first.amount }, found);
  }
  for (const search of [find, findLoosely])
    for (const reading of all) {
      const found = search(foods, reading.words, { unit: reading.amount.unit, usage, keywords });
      if (found.length) return result(reading, found);
    }
  return result(all[1] ?? first, []);
}

// --- Tách câu nhiều món ---

/** Dấu phẩy giữa hai chữ số ("1,5") là phần thập phân. */
export const splitFoods = (text: string) =>
  text
    .split(/(?<!\d),|,(?!\d)|[;+&\n]|\.(?=\s|$)|\s+(?:và|với|kèm|cùng)\s+/i)
    .map((x) => x.trim())
    .filter(Boolean);

/** Một món kèm lượng hiếm khi dài hơn; chặn lại để câu dài vẫn đọc kịp khi đang gõ. */
const MAX_WORDS = 9;

/** "2 trứng 1 chuối" → hai món; giữ nguyên khi không chắc mọi mẩu đều là món có trong kho. */
export function splitAmounts(text: string, foods: Food[], usage?: Map<string, number>): string[] {
  const words = wordsOf(text);
  const amounts = words.filter((_, i) => readAmount(words.slice(i))).length;
  if (amounts < 2 || words.length > 24 || matchFoods(text, foods, usage).matches.length)
    return [text];

  const dead = new Set<number>();
  const split = (from: number): string[] | null => {
    if (from === words.length) return [];
    if (dead.has(from)) return null;
    for (let to = Math.min(words.length, from + MAX_WORDS); to > from; to--) {
      const piece = words.slice(from, to);
      const hasAmount =
        readAmount(piece) || piece.some((_, i) => i > 0 && readAmount(piece.slice(i), true));
      if (!hasAmount) continue;
      const { query, matches } = matchFoods(piece.join(' '), foods, usage);
      if (!query || !matches.length) continue;
      const rest = split(to);
      if (rest) return [piece.join(' '), ...rest];
    }
    dead.add(from);
    return null;
  };
  return split(0) ?? [text];
}

/** Đọc câu như "3 trứng, 200g cơm, 1 chuối". */
export function parseFoods(text: string, foods: Food[], usage?: Map<string, number>) {
  const items: FoodAmount[] = [];
  const unknown: string[] = [];
  for (const part of splitFoods(text).flatMap((x) => splitAmounts(x, foods, usage))) {
    const { query, matches } = matchFoods(part, foods, usage);
    if (query && matches.length) items.push(matches[0]);
    else unknown.push(part);
  }
  return { items, unknown };
}
