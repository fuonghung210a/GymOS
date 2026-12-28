import type { Profile, WorkoutSet } from '@/types';

// --- Mục tiêu ăn uống ---

export const ACTIVITY: [string, string][] = [
  ['1.2', 'Ít vận động, ngồi nhiều'],
  ['1.375', 'Tập nhẹ 1–3 buổi/tuần'],
  ['1.55', 'Tập vừa 3–5 buổi/tuần'],
  ['1.725', 'Tập nặng 6–7 buổi/tuần'],
];

const AIMS = {
  cut: { energy: 0.8, protein: 2 },
  keep: { energy: 1, protein: 1.6 },
  gain: { energy: 1.1, protein: 1.8 },
};

/**
 * Ước tính theo công thức Mifflin–St Jeor cho người từ 18 tuổi.
 * Trả về chuỗi giải thích khi không nên tính.
 */
export function suggestGoals(profile: Profile, weight: number, year = new Date().getFullYear()) {
  const { sex, height, birthYear, activity, aim } = profile;
  const age = year - birthYear;
  if (age < 18) return 'Công thức này chỉ dành cho người từ 18 tuổi';
  const heightSquared = (height / 100) ** 2;
  if (aim === 'cut' && weight / heightSquared < 18.5)
    return 'Cân nặng đang thấp so với chiều cao, không nên giảm thêm';

  const resting = 10 * weight + 6.25 * height - 5 * age + (sex === 'male' ? 5 : -161);
  const { energy, protein: perKg } = AIMS[aim];
  // Không gợi ý ăn dưới mức cơ thể cần khi nghỉ.
  const kcal = Math.round(Math.max(resting, resting * activity * energy) / 10) * 10;
  // Người thừa cân: tính đạm theo cân nặng quy đổi (BMI 27) để không bị quá cao.
  const protein = Math.round(Math.min(weight, 27 * heightSquared) * perKg);
  const fat = Math.round((kcal * 0.25) / 9);
  const carbs = Math.max(0, Math.round((kcal - protein * 4 - fat * 9) / 4));
  return { kcal, protein, carbs, fat };
}

// --- Mức tạ ---

/** 1RM ước tính cao nhất (Epley). Chỉ tính set tối đa 12 reps, nhiều hơn thì sai số lớn. */
export const estimateMax = (sets: WorkoutSet[]) =>
  Math.max(
    0,
    ...sets
      .filter((s) => !s.time && s.weight > 0 && s.reps >= 1 && s.reps <= 12)
      .map((s) => (s.reps === 1 ? s.weight : s.weight * (1 + s.reps / 30))),
  );

export const BAR_WEIGHT = 20;
const PLATES = [25, 20, 15, 10, 5, 2.5, 1.25];

/** Bánh tạ cần lắp mỗi bên đòn 20 kg; `rest` là phần lẻ không lắp được. Null nếu nhẹ hơn đòn. */
export function platesPerSide(weight: number) {
  let rest = (weight - BAR_WEIGHT) / 2;
  if (rest < 0) return null;
  const plates: number[] = [];
  for (const plate of PLATES)
    while (rest >= plate) {
      plates.push(plate);
      rest -= plate;
    }
  return { plates, rest };
}

const WARMUP = [
  [0.4, 10],
  [0.6, 6],
  [0.8, 3],
] as const;

/** Chọn `count` set từ nhẹ tới nặng; một set thì lấy mức giữa, thiếu thì lặp lại set cuối. */
export function pickWarmups<T>(ramp: T[], count: number): T[] {
  if (!ramp.length) return [];
  const last = ramp.length - 1;
  if (count > last) return Array.from({ length: count }, (_, i) => ramp[Math.min(i, last)]);
  if (count === 1) return [ramp[Math.floor(last / 2)]];
  return Array.from({ length: count }, (_, i) => ramp[Math.round((i * last) / (count - 1))]);
}

/** Các set khởi động trước mức tạ chính; tạ đòn thì nhẹ nhất là đòn không 20 kg. */
export function warmupSets(weight: number, barbell: boolean) {
  const sets: { weight: number; reps: number }[] = [];
  for (const [ratio, reps] of WARMUP) {
    const rounded = Math.round((weight * ratio) / 2.5) * 2.5;
    const load = barbell ? Math.max(BAR_WEIGHT, rounded) : rounded;
    if (load > (sets.at(-1)?.weight ?? 0) && load < weight) sets.push({ weight: load, reps });
  }
  return sets;
}
