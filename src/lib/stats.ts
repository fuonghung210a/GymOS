import { MUSCLE_GROUPS } from '@/data/constants';
import type {
  AppData,
  CostItem,
  Exercise,
  ExerciseKind,
  ExercisePlan,
  Food,
  Workout,
  WorkoutSet,
} from '@/types';
import { dateLabel, daysAgo, shiftDate, today, weekdayOf } from './date';
import { fmt, num } from './format';
import { isAssisted, loadStep, type Loadable } from './load';

export type MuscleVolume = Record<string, { direct: number; indirect: number }>;
export interface ChartPoint {
  label: string;
  value: number;
}

const MISSING_EXERCISE: Exercise = {
  id: '',
  name: 'Bài tập đã xoá',
  group: 'Khác',
  secondary: '',
  pattern: '',
  cue: '',
};
const MISSING_FOOD: Food = {
  id: '',
  name: 'Thực phẩm đã xoá',
  gram: 100,
  kcal: 0,
  p: 0,
  c: 0,
  f: 0,
  price: 0,
};

export const findExercise = (exercises: Exercise[], id: string) =>
  exercises.find((e) => e.id === id) ?? MISSING_EXERCISE;

export const findFood = (foods: Food[], id: string) =>
  foods.find((f) => f.id === id) ?? MISSING_FOOD;

/** Set chính đã hoàn thành, không gồm set khởi động. */
export const completedSets = (w: Workout) => w.sets.filter((s) => s.done && !s.warmup);

export const volume = (sets: WorkoutSet[]) =>
  sets.reduce((sum, s) => sum + (s.time ? 0 : num(s.weight) * num(s.reps)), 0);

export const byDateDesc = <T extends { date: string }>(items: T[]) =>
  [...items].sort((a, b) => b.date.localeCompare(a.date));

export const byDateAsc = <T extends { date: string }>(items: T[]) =>
  [...items].sort((a, b) => a.date.localeCompare(b.date));

export const inLastDays = <T extends { date: string }>(items: T[], days: number) => {
  const from = daysAgo(days - 1);
  const to = today();
  return items.filter((x) => x.date >= from && x.date <= to);
};

/** Đếm set trực tiếp và gián tiếp cho từng nhóm cơ. */
export function muscleVolume(sets: WorkoutSet[], exercises: Exercise[]): MuscleVolume {
  const result: MuscleVolume = Object.fromEntries(
    MUSCLE_GROUPS.map((g) => [g, { direct: 0, indirect: 0 }]),
  );
  for (const s of sets) {
    const e = findExercise(exercises, s.ex);
    if (result[e.group]) result[e.group].direct++;
    if (result[e.secondary]) result[e.secondary].indirect++;
  }
  return result;
}

export const rankMuscles = (v: MuscleVolume) =>
  Object.entries(v).sort((a, b) => b[1].direct - a[1].direct);

export function trainingSummary(data: AppData, days: number) {
  const workouts = inLastDays(data.workouts, days);
  const sets = workouts.flatMap(completedSets);
  return {
    workouts,
    sets,
    volume: volume(sets),
    muscles: muscleVolume(sets, data.exercises),
  };
}

export function nutrientsOf(items: { food: string; grams: number }[], foods: Food[]) {
  const total = { kcal: 0, p: 0, c: 0, f: 0, price: 0 };
  for (const item of items) {
    const f = findFood(foods, item.food);
    const ratio = num(item.grams) / f.gram;
    for (const k of ['kcal', 'p', 'c', 'f', 'price'] as const) total[k] += f[k] * ratio;
  }
  return total;
}

export const nutrientsOn = (data: Pick<AppData, 'meals' | 'foods'>, date: string) =>
  nutrientsOf(
    data.meals.filter((m) => m.date === date),
    data.foods,
  );
export type Nutrients = ReturnType<typeof nutrientsOf>;

type Measured = Pick<Exercise, 'id' | 'kind'>;

export const kindOf = (e: Pick<Exercise, 'kind'>): ExerciseKind => e.kind ?? 'weight';

export const METRICS: Record<ExerciseKind, { unit: string; label: string }> = {
  weight: { unit: 'kg', label: 'Mức tạ cao nhất mỗi buổi' },
  bodyweight: { unit: 'reps', label: 'Số lần nhiều nhất mỗi buổi' },
  time: { unit: 'giây', label: 'Thời gian lâu nhất mỗi buổi' },
};

/** Thành tích tốt nhất trong các set, theo cách tính của bài. */
export const bestOf = (sets: WorkoutSet[], e: Measured) =>
  Math.max(
    0,
    ...sets
      .filter((s) => s.ex === e.id)
      .map((s) => num(kindOf(e) === 'weight' ? s.weight : s.reps)),
  );

/** Thành tích tốt nhất mỗi buổi, 9 buổi gần nhất có tập bài này. */
export const progression = (workouts: Workout[], e: Measured): ChartPoint[] =>
  byDateAsc(workouts)
    .map((w) => ({ label: dateLabel(w.date), value: bestOf(completedSets(w), e) }))
    .filter((x) => x.value > 0)
    .slice(-9);

/** Bài hiện ở Tổng quan: RDL nếu đã từng tập, nếu không thì bài tập gần nhất. */
export function featuredExercise(
  { workouts, exercises }: Pick<AppData, 'workouts' | 'exercises'>,
  fallback = 'RDL',
) {
  const hasData = (e: Exercise) => progression(workouts, e).length > 0;
  const preferred = findExercise(exercises, fallback);
  if (hasData(preferred)) return preferred;
  const recent = byDateDesc(workouts)
    .flatMap(completedSets)
    .map((s) => findExercise(exercises, s.ex))
    .find(hasData);
  return recent ?? preferred;
}

export const DEFAULT_PLAN: ExercisePlan = { sets: 3, reps: 10, rest: 90 };

export const defaultPlan = (e: Pick<Exercise, 'kind'>): ExercisePlan =>
  kindOf(e) === 'time' ? { sets: 3, reps: 30, rest: 60 } : DEFAULT_PLAN;

const range = (min: number, max = min) => (max > min ? `${min}–${max}` : `${min}`);

/** "3 × 8–12" hoặc "4 × 10". */
export const planLabel = (p: ExercisePlan) => `${p.sets} × ${range(p.reps, p.maxReps)}`;

/** "RIR 1–2", rỗng khi giáo án không đặt. */
export const rirLabel = (p: ExercisePlan) =>
  p.minRir === undefined ? '' : `RIR ${range(p.minRir, p.maxRir)}`;

/**
 * Mức tạ nên thử khi buổi trước làm đủ số set, mọi set đạt số reps mục tiêu và vẫn còn dư sức
 * (RIR từ 1, hoặc theo giáo án). Giáo án có khoảng reps thì mọi set phải cùng mức tạ và đạt mức cao
 * nhất. Bài đeo thêm tạ cũng tính; máy trợ lực thì là mức đỡ ít hơn. Null nếu chưa nên đổi.
 */
export function suggestIncrease(
  previous: WorkoutSet[],
  plan: ExercisePlan,
  e: Loadable,
): { from: number; next: number } | null {
  if (kindOf(e) === 'time' || previous.length < plan.sets) return null;
  const { reps, maxReps = reps, minRir = 1 } = plan;
  // Chưa đeo tạ mà đã đạt mức cao nhất của khoảng reps thì bắt đầu đeo thêm.
  const free = Boolean(plan.maxReps) && kindOf(e) === 'bodyweight' && !isAssisted(e);
  const ready = previous.every(
    (s) => (s.weight > 0 || free) && s.reps >= maxReps && s.rir >= minRir,
  );
  if (!ready) return null;
  if (plan.maxReps && previous.some((s) => s.weight !== previous[0].weight)) return null;
  const weights = previous.map((s) => s.weight);
  if (isAssisted(e)) {
    const from = Math.min(...weights);
    return { from, next: Math.max(0, from - loadStep(e, from)) };
  }
  const from = Math.max(...weights);
  return { from, next: from + loadStep(e, from) };
}

/**
 * Mức tạ nên lùi về khi hai buổi liền ở cùng mức tạ đều có set không đủ số reps thấp nhất tại RIR
 * mục tiêu. Dừng sớm khi còn dư sức thì không tính là hụt. Chỉ dùng cho giáo án có khoảng reps.
 */
export function suggestDecrease(
  workouts: Workout[],
  plan: ExercisePlan,
  e: Measured,
): { from: number; next: number } | null {
  if (!plan.maxReps || kindOf(e) === 'time') return null;
  const [last, before] = byDateDesc(workouts)
    .map((w) => completedSets(w).filter((s) => s.ex === e.id))
    .filter((sets) => sets.length);
  if (!before) return null;
  const load = (sets: WorkoutSet[]) => {
    const weights = sets.map((s) => s.weight);
    return isAssisted(e) ? Math.min(...weights) : Math.max(...weights);
  };
  const missed = (sets: WorkoutSet[]) =>
    sets.some((s) => s.reps + s.rir - (plan.minRir ?? 1) < plan.reps);
  const from = load(last);
  if (!from || from !== load(before) || !missed(last) || !missed(before)) return null;
  const step = loadStep(e, from);
  const next = isAssisted(e) ? from + step : from - step;
  return next > 0 ? { from, next } : null;
}

/** Đếm số lần dùng để đưa mục quen thuộc lên đầu danh sách. */
export function countUsage(ids: string[]) {
  const usage = new Map<string, number>();
  for (const id of ids) usage.set(id, (usage.get(id) ?? 0) + 1);
  return usage;
}

/** Các set đã hoàn thành của bài này ở buổi gần nhất có tập nó. */
export const previousSets = (workouts: Workout[], exerciseId: string) =>
  byDateDesc(workouts)
    .map((w) => completedSets(w).filter((s) => s.ex === exerciseId))
    .find((sets) => sets.length) ?? [];

/** Các set khởi động của bài này ở buổi gần nhất có khởi động. */
export const previousWarmups = (workouts: Workout[], exerciseId: string) =>
  byDateDesc(workouts)
    .map((w) => w.sets.filter((s) => s.ex === exerciseId && s.done && s.warmup))
    .find((sets) => sets.length) ?? [];

/**
 * Set còn phải tập. Đã vào set chính thì các set khởi động chưa tick coi như bỏ qua, để không giữ
 * bài đó lại.
 */
export const isWaiting = (sets: WorkoutSet[], set: WorkoutSet) =>
  !set.done && !(set.warmup && sets.some((s) => s.ex === set.ex && !s.warmup && s.done));

/** Ghi chú gần nhất của bài này ở các buổi trước. */
export const previousNote = (workouts: Workout[], exerciseId: string) =>
  byDateDesc(workouts).find((w) => w.notes?.[exerciseId])?.notes?.[exerciseId];

/** Giáo án được xếp cho một ngày; undefined là ngày nghỉ. */
export const templateOn = (data: Pick<AppData, 'schedule' | 'templates'>, date: string) =>
  data.templates.find((t) => t.id === data.schedule[weekdayOf(date)]);

/** Tổng dinh dưỡng của `days` ngày kết thúc ở `date`; null là ngày không ghi gì. */
export const nutrientsByDay = (
  data: Pick<AppData, 'meals' | 'foods'>,
  date: string,
  days: number,
) =>
  Array.from({ length: days }, (_, i) => {
    const day = shiftDate(date, i - days + 1);
    const logged = data.meals.some((m) => m.date === day);
    return { date: day, total: logged ? nutrientsOn(data, day) : null };
  });

/** Set tiếp theo: lặp lại buổi trước, chưa từng tập thì theo mục tiêu của giáo án. */
export function suggestSet(workouts: Workout[], e: Measured, index: number, plan = defaultPlan(e)) {
  const prev = previousSets(workouts, e.id);
  const s = prev[index] ?? prev.at(-1);
  const time = kindOf(e) === 'time' ? { time: true } : {};
  return s
    ? { weight: s.weight, reps: s.reps, rir: s.rir, ...time }
    : { weight: 0, reps: plan.reps, rir: plan.maxRir ?? 2, ...time };
}

/** "70 × 8", "12 lần" hoặc "45 giây". */
export function setLabel(s: WorkoutSet) {
  const load = s.weight ? `${fmt(s.weight, 2)} × ` : '';
  if (s.time) return `${load}${s.reps} giây`;
  return load ? load + s.reps : `${s.reps} lần`;
}

export const pricePerGram = (x: CostItem) => x.price / x.protein;

export const rankCosts = (costs: CostItem[]) =>
  costs.filter((x) => x.protein > 0).sort((a, b) => pricePerGram(a) - pricePerGram(b));
