import { foodCatalog } from '@/data/catalog';
import type { AppData, Food } from '@/types';
import { shiftDate, today } from './date';
import { portionGrams } from './foodText';
import { sum } from './math';
import { countUsage, findFood, inLastDays, nutrientsByDay, nutrientsOn } from './stats';

/** Lượng đạm dùng làm mốc so giá, gần bằng một khẩu phần. */
export const PROTEIN_PORTION = 25;

/**
 * Các ngày đủ để tính trung bình. Bỏ hôm nay vì chưa ăn xong, và bỏ ngày ghi dưới nửa mục tiêu
 * calo vì gần như chắc là ghi thiếu.
 */
export function foodDays(data: AppData, days: number, date = today()) {
  const logged = nutrientsByDay(data, shiftDate(date, -1), days).flatMap((d) =>
    d.total ? [{ date: d.date, total: d.total }] : [],
  );
  const full = logged.filter((d) => d.total.kcal >= data.goals.kcal * 0.5);
  return { full, partial: logged.length - full.length };
}

export interface FoodSpend {
  food: Food;
  money: number;
  protein: number;
  /** Phần của tổng tiền và tổng đạm, 0 tới 1. */
  moneyShare: number;
  proteinShare: number;
}

/** Tiền ăn thực tế theo nhật ký. Chưa có ngày nào ghi đủ thì tạm tính theo hôm nay. */
export function spending(data: AppData, days: number, date = today()) {
  const { full, partial } = foodDays(data, days, date);
  const onlyToday = !full.length;
  const used = onlyToday ? [{ date, total: nutrientsOn(data, date) }] : full;
  const dates = new Set(used.map((d) => d.date));
  const money = sum(used.map((d) => d.total.price));
  const protein = sum(used.map((d) => d.total.p));

  const byFood = new Map<string, number>();
  for (const m of data.meals)
    if (dates.has(m.date)) byFood.set(m.food, (byFood.get(m.food) ?? 0) + m.grams);
  const foods = [...byFood]
    .map(([id, grams]): FoodSpend => {
      const food = findFood(data.foods, id);
      const ratio = grams / food.gram;
      return {
        food,
        money: food.price * ratio,
        protein: food.p * ratio,
        moneyShare: money ? (food.price * ratio) / money : 0,
        proteinShare: protein ? (food.p * ratio) / protein : 0,
      };
    })
    .sort((a, b) => b.money - a.money);

  return {
    days: used.length,
    partial,
    onlyToday,
    money,
    protein,
    perDay: money / used.length,
    perMonth: (money / used.length) * 30,
    proteinPerDay: protein / used.length,
    perPortion: protein ? (money / protein) * PROTEIN_PORTION : 0,
    foods,
  };
}
export type Spending = ReturnType<typeof spending>;

const SOURCES = ['Thịt cá trứng', 'Sữa', 'Bổ sung'];
const kcalPerProtein = (f: Food) => f.kcal / f.p;
export const costPerProtein = (f: Food) => f.price / f.p;

/** Nguồn đạm đúng nghĩa: từ một phần tư calo trở lên là đạm, không tính rau và đồ uống. */
export const isProteinFood = (f: Food) =>
  f.p > 0 &&
  f.price > 0 &&
  f.kcal > 0 &&
  (f.p * 4) / f.kcal >= 0.25 &&
  f.category !== 'Rau củ' &&
  f.category !== 'Đồ uống và khác';

const estimates = new Map(foodCatalog.map((f) => [f.id, f.price]));
/** Vẫn là giá ước tính đi kèm app, người dùng chưa sửa. */
export const isEstimate = (f: Food) => estimates.get(f.id) === f.price;

/** Lượng dễ đong: nửa đơn vị một (nửa quả thì không), hoặc 25 g một. */
function tidyGrams(food: Food, grams: number) {
  const unit = food.unit && food.unitGram ? food.unitGram : 0;
  const step = !unit ? 25 : unit > 100 ? unit / 2 : unit;
  return Math.max(1, Math.round(grams / step)) * step;
}

/** Nhiều nhất cho một lần ăn, để không gợi ý 8 quả trứng. */
function mostAtOnce(food: Food) {
  const unit = food.unit && food.unitGram ? food.unitGram : 0;
  if (!unit) return 250;
  return unit < 20 ? unit * 10 : unit <= 80 ? unit * 4 : unit * 2;
}

export interface ProteinOption {
  food: Food;
  grams: number;
  protein: number;
  kcal: number;
  money: number;
}

/** Cách rẻ nhất để thêm `need` gam đạm trong một lần ăn, ưu tiên món đang hay ăn. */
export function proteinOptions(
  data: Pick<AppData, 'foods' | 'meals'>,
  need: number,
  kcalLeft = Infinity,
  limit = 4,
): ProteinOption[] {
  const usage = countUsage(inLastDays(data.meals, 30).map((m) => m.food));
  // Quá 40 g một lần thì nên chia ra bữa khác.
  const target = Math.min(need, 40);
  const ranked = data.foods
    .filter((f) => !f.hidden && isProteinFood(f))
    .map((food) => {
      const grams = Math.min(tidyGrams(food, (target / food.p) * food.gram), mostAtOnce(food));
      const ratio = grams / food.gram;
      const option = {
        food,
        grams,
        protein: food.p * ratio,
        kcal: food.kcal * ratio,
        money: food.price * ratio,
      };
      return { option, rank: costPerProtein(food) * (usage.has(food.id) ? 1 : 1.4) };
    })
    .filter(
      ({ option }) =>
        option.protein >= target * 0.6 && option.kcal <= Math.max(200, kcalLeft * 1.05),
    )
    .sort((a, b) => a.rank - b.rank);

  // Mỗi tên gốc một lần, để không ra cả "Ức gà sống" lẫn "Ức gà chín".
  const names = new Set<string>();
  return ranked
    .filter(({ option: { food } }) => {
      const name = baseName(food);
      return !names.has(name) && names.add(name);
    })
    .slice(0, limit)
    .map((x) => x.option);
}

const baseName = (f: Food) =>
  f.name
    .toLowerCase()
    .replace(/\(.*?\)|sống|chín|luộc|nướng|hấp|không đường|có đường/g, '')
    .trim();

export interface Swap {
  from: Food;
  to: Food;
  /** Bao nhiêu gam `to` cho cùng số đạm với 100 g `from`. */
  toGrams: number;
  /** Tiền bớt được mỗi tháng nếu đổi một nửa số lần ăn; ít ai bỏ hẳn một món. */
  perMonth: number;
}

const SWAP_WORTH = 20_000;
/** Ít ngày hơn thì nhân lên cả tháng sẽ sai nhiều. */
export const MIN_MONTH_DAYS = 3;

/** Món đạm đang ăn có thể đổi sang món cùng loại rẻ hơn mà không thêm nhiều calo. */
export function swaps(data: AppData, spent: Spending, limit = 3): Swap[] {
  if (spent.days < MIN_MONTH_DAYS) return [];
  const usage = new Set(data.meals.map((m) => m.food));
  const taken = new Set<string>();
  const pool = data.foods.filter(
    (f) => !f.hidden && isProteinFood(f) && SOURCES.includes(f.category ?? ''),
  );
  const found = spent.foods.flatMap(({ food: from, protein, money }): Swap[] => {
    if (!isProteinFood(from) || !SOURCES.includes(from.category ?? '')) return [];
    const to = pool
      .filter(
        (f) =>
          !taken.has(f.id) &&
          f.category === from.category &&
          baseName(f) !== baseName(from) &&
          costPerProtein(f) <= costPerProtein(from) * 0.75 &&
          kcalPerProtein(f) <= Math.max(6, kcalPerProtein(from) * 1.15),
      )
      .sort(
        (a, b) =>
          costPerProtein(a) * (usage.has(a.id) ? 1 : 1.4) -
          costPerProtein(b) * (usage.has(b.id) ? 1 : 1.4),
      )[0];
    if (!to) return [];
    const perMonth = ((money - protein * costPerProtein(to)) / spent.days) * 15;
    if (perMonth < SWAP_WORTH) return [];
    taken.add(to.id);
    return [
      {
        from,
        to,
        toGrams: (((from.p / from.gram) * 100) / to.p) * to.gram,
        perMonth,
      },
    ];
  });
  return found.sort((a, b) => b.perMonth - a.perMonth).slice(0, limit);
}

/** Đạm và calo còn thiếu hôm nay so với mục tiêu. */
export function leftToday(data: AppData, date = today()) {
  const eaten = nutrientsOn(data, date);
  return { protein: data.goals.protein - eaten.p, kcal: data.goals.kcal - eaten.kcal };
}

/** Giá của khẩu phần khi biết số tiền trả cho cả gói. */
export const priceFromPack = (food: Food, paid: number, amount: number, byUnit: boolean) => {
  const grams = byUnit ? amount * portionGrams(food) : amount;
  return grams > 0 ? Math.round((paid / grams) * food.gram) : 0;
};
