import { UNIT_WORDS } from './foodText';
import { normalize } from './search';

/** Bữa đoán theo giờ, khi người dùng không nói rõ. */
export const mealByHour = () => {
  const hour = new Date().getHours();
  if (hour >= 4 && hour < 10) return 'Sáng';
  if (hour >= 10 && hour < 14) return 'Trưa';
  if (hour >= 17 && hour < 21) return 'Tối';
  return 'Bữa phụ';
};

/** Một món trong câu, kèm bữa và ngày nếu câu có nói. */
export interface MealPart {
  text: string;
  meal?: string;
  /** Số ngày trước hôm nay: "hôm qua", "tối qua" là 1. */
  ago?: number;
}

// "tôi" không có ở đây: chỉ "tối" (hoặc "toi" không dấu) mới là bữa tối.
const MEALS: Record<string, string> = {
  sáng: 'Sáng',
  sang: 'Sáng',
  trưa: 'Trưa',
  trua: 'Trưa',
  chiều: 'Bữa phụ',
  chieu: 'Bữa phụ',
  tối: 'Tối',
  toi: 'Tối',
  khuya: 'Bữa phụ',
};
/** Tên bữa hai chữ, đã bỏ dấu. */
const LONG_MEALS: Record<string, string> = {
  'truoc tap': 'Trước tập',
  'sau tap': 'Sau tập',
  'bua phu': 'Bữa phụ',
  'an vat': 'Bữa phụ',
};
/** Từ dẫn vào món, bỏ đi được khi đứng đầu. */
const LEAD = new Set(
  'tôi mình minh em tui đã vừa vua mới moi ăn an uống uong thêm them bằng với'.split(' '),
);
const TAIL = new Set(['rồi', 'nha', 'nhé', 'nghen', 'ạ', 'luôn']);
const NUMBERS: Record<string, string> = {
  một: '1',
  mot: '1',
  hai: '2',
  ba: '3',
  bốn: '4',
  bon: '4',
  năm: '5',
  nam: '5',
  sáu: '6',
  bảy: '7',
  tám: '8',
  chín: '9',
  mười: '10',
  nửa: '0,5',
  nua: '0,5',
};

/** Bữa mới bắt đầu giữa câu mà không có dấu phẩy: "trưa ăn phở tối ăn cơm". */
const NEXT_MEAL =
  /\s+(?=(?:sáng|trưa|chiều|tối|sang|trua|chieu|toi)\s+(?:(?:nay|qua)\s+)?(?:ăn|uống|an|uong)\s)/i;

/** Tách từ chỉ ngày, bữa và lời dẫn ở đầu một mẩu câu. */
function readPart(part: string) {
  const words = part.normalize('NFC').split(/\s+/).filter(Boolean);
  const at = (i: number) => (words[i] ?? '').toLowerCase().replace(/:$/, '');
  const plain = (i: number) => normalize(at(i));
  let day: number | undefined;
  let meal: string | undefined;
  let mealAgo = 0;
  let i = 0;
  for (; i < words.length; i++) {
    const pair = `${plain(i)} ${plain(i + 1)}`;
    if (pair === 'hom qua' || pair === 'hom nay') {
      day = pair === 'hom qua' ? 1 : 0;
      i++;
    } else if (LONG_MEALS[pair]) {
      meal = LONG_MEALS[pair];
      i++;
    } else if (['bua', 'buoi'].includes(plain(i)) && MEALS[at(i + 1)]) {
      // "bữa trưa", nhưng "bưởi" thì vẫn là quả bưởi.
      continue;
    } else if (MEALS[at(i)]) {
      meal = MEALS[at(i)];
      const next = plain(i + 1);
      if (next === 'nay' || next === 'qua') {
        mealAgo = next === 'qua' ? 1 : 0;
        i++;
      }
    } else if (!LEAD.has(at(i))) break;
  }
  const rest = words.slice(i);
  while (rest.length && TAIL.has(rest.at(-1)!.toLowerCase())) rest.pop();
  // "ba quả trứng" là số 3, còn "ba chỉ" thì không.
  const count = NUMBERS[rest[0]?.toLowerCase()];
  if (count && rest.length > 2 && UNIT_WORDS.has(normalize(rest[1]))) rest[0] = count;
  return { text: rest.join(' '), meal, mealAgo, day };
}

/** Đọc "trưa ăn phở bò", "tối qua uống 1 ly sữa"; món sau không nói bữa thì theo món trước. */
export function readMealParts(parts: string[]): MealPart[] {
  const result: MealPart[] = [];
  let meal: string | undefined;
  let mealAgo = 0;
  let day = 0;
  for (const part of parts.flatMap((x) => x.split(NEXT_MEAL))) {
    const read = readPart(part);
    if (read.day !== undefined) day = read.day;
    if (read.meal) ({ meal, mealAgo } = read as { meal: string; mealAgo: number });
    if (!read.text) continue;
    const ago = day || mealAgo;
    result.push({ text: read.text, ...(meal && { meal }), ...(ago && { ago }) });
  }
  return result;
}

/** Viết lại mẩu câu kèm bữa và ngày, để sửa lại chữ sai mà không mất phần đó. */
export const writeMealPart = ({ text, meal, ago }: MealPart) =>
  [ago && 'hôm qua', meal?.toLowerCase(), text].filter(Boolean).join(' ');
