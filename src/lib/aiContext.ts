import { WEEKDAYS } from '@/data/constants';
import type { AppData, Exercise, RecoveryEntry } from '@/types';
import { clockOf, daysAgo, shiftDate, today } from './date';
import { portionGrams, portionText } from './foodAmount';
import { num } from './format';
import { insightsOf } from './insights';
import { median } from './math';
import { adviceFor, BASELINE_NIGHTS, readinessOn, sessionFor, SLEEP_TARGET } from './readiness';
import {
  byDateAsc,
  completedSets,
  findExercise,
  inLastDays,
  kindOf,
  METRICS,
  muscleVolume,
  nutrientsOf,
  progression,
  rankMuscles,
  setLabel,
  templateOn,
  trainingSummary,
} from './stats';

// Chỉ gửi cho AI phần dữ liệu cần cho câu hỏi. Không gửi tên hay email.

const round = (n: number) => Math.round(n * 10) / 10;

const goalsOf = ({ goals }: AppData) => ({
  kcal: goals.kcal,
  protein: goals.protein,
  carbs: goals.carbs,
  fat: goals.fat,
});

export function workoutsOf(data: AppData, days: number) {
  return byDateAsc(inLastDays(data.workouts, days)).map((w) => {
    const byExercise = new Map<string, string[]>();
    for (const s of completedSets(w)) {
      const name = findExercise(data.exercises, s.ex).name;
      byExercise.set(name, [...(byExercise.get(name) ?? []), `${setLabel(s)} RIR ${s.rir}`]);
    }
    const notes = Object.entries(w.notes ?? {}).map(
      ([id, text]) => `${findExercise(data.exercises, id).name}: ${text}`,
    );
    return {
      date: w.date,
      name: w.name,
      sets: Object.fromEntries(byExercise),
      ...((w.note || notes.length > 0) && { notes: [w.note, ...notes].filter(Boolean) }),
    };
  });
}

/** Tổng mỗi ngày; ngày không ghi bữa nào thì không có trong danh sách. */
function nutritionByDay(data: AppData, days: number) {
  const meals = inLastDays(data.meals, days);
  return [...new Set(meals.map((m) => m.date))].sort().map((date) => {
    const t = nutrientsOf(
      meals.filter((m) => m.date === date),
      data.foods,
    );
    return {
      date,
      kcal: Math.round(t.kcal),
      protein: round(t.p),
      carbs: round(t.c),
      fat: round(t.f),
      cost: Math.round(t.price),
    };
  });
}

const recoveryOf = (data: AppData, days: number) =>
  byDateAsc(inLastDays(data.recovery, days)).map(
    ({ date, weight, sleep, energy, soreness, soreMuscles, night, heart }) => ({
      date,
      weight,
      sleep,
      energy,
      soreness,
      soreMuscles,
      ...(heart && { dayHeartRate: { min: heart.min, avg: heart.avg, max: heart.max } }),
      ...(night && {
        asleepFrom: night.from,
        wokeAt: night.to,
        deepSleepMin: night.deep,
        remSleepMin: night.rem,
        lightSleepMin: night.core,
        awakeMin: night.awake,
        sleepingHeartRate: night.hr,
        lowestHeartRate: night.hrMin,
      }),
    }),
  );

const measuresOf = (data: AppData) =>
  byDateAsc(data.measures)
    .slice(-4)
    .map(({ id: _id, ...m }) => m);

/** Vài lần đo InBody gần nhất, tên khoá kèm đơn vị cho AI dễ hiểu. */
const inbodyOf = (data: AppData) =>
  byDateAsc(data.inbody)
    .slice(-4)
    .map((x) => ({
      date: x.date,
      weightKg: x.weight,
      skeletalMuscleKg: x.muscle,
      bodyFatKg: x.fat,
      bodyFatPercent: x.fatPercent,
      visceralFatLevel: x.visceral,
      bmrKcal: x.bmr,
      inbodyScore: x.score,
    }));

const scheduleOf = (data: AppData) => ({
  todayPlanned: templateOn(data, today())?.name ?? 'nghỉ hoặc chưa xếp lịch',
  week: Object.fromEntries(
    WEEKDAYS.flatMap(([day, name]) => {
      const t = data.templates.find((x) => x.id === data.schedule[day]);
      return t ? [[name, t.name]] : [];
    }),
  ),
});

const supplementsOf = (data: AppData) =>
  data.supplements.map((s) => ({
    name: s.name,
    servingsLeft: num(s.left),
    servingsTotal: num(s.total),
    pricePerServing: s.total ? Math.round(s.price / s.total) : null,
    timesLoggedInMeals14Days: s.food
      ? inLastDays(data.meals, 14).filter((m) => m.food === s.food).length
      : null,
  }));

const base = (data: AppData) => ({
  today: today(),
  ...(data.demo && { note: 'Đây có thể là dữ liệu mẫu, chưa phải dữ liệu thật của người dùng.' }),
});

/** Nhận xét app đã tự tính, để AI nối ý chứ không lặp lại. */
const findingsOf = (data: AppData) =>
  insightsOf(data).findings.map(({ title, evidence, action }) => ({ title, evidence, action }));

/** Đánh giá phục hồi hôm nay app đã tự tính; null khi chưa có giấc ngủ đêm qua. */
function readinessNow(data: AppData) {
  const result = readinessOn(data, today());
  if (!result) return null;
  const { energy, recovery, factors } = result;
  const { title, steps } = adviceFor(data, today(), result);
  return {
    energy0to100: energy.score,
    recovery0to100: recovery.score,
    verdict: title,
    suggestions: steps,
    signals: factors.map((f) => `${f.label}: ${f.value}, ${f.note}`),
  };
}

export const insightsContext = (data: AppData) => ({
  ...base(data),
  appFindings: findingsOf(data),
  goals: goalsOf(data),
  workouts14Days: workoutsOf(data, 14),
  setsByMuscle7Days: trainingSummary(data, 7).muscles,
  nutrition14Days: nutritionByDay(data, 14),
  recovery14Days: recoveryOf(data, 14),
  bodyMeasuresCm: measuresOf(data),
  inbody: inbodyOf(data),
  schedule: scheduleOf(data),
  supplements: supplementsOf(data),
});

const SLEEP_FINDINGS = ['sleep', 'bedtime', 'heart', 'sleep-effect'];

/** Tính sẵn phần trăm và chênh lệch: mô hình nhỏ hay tính sai hoặc bỏ qua nếu phải tự làm. */
function nightOf({ date, sleep, night }: RecoveryEntry, dayBefore?: RecoveryEntry) {
  const asleep = night ? (night.deep ?? 0) + (night.rem ?? 0) + (night.core ?? 0) : 0;
  const part = (minutes: number | undefined, whole = asleep) =>
    minutes === undefined || !whole ? undefined : Math.round((minutes / whole) * 100);
  const dayRate = dayBefore?.heart?.avg;
  return {
    wokeOn: date,
    sleepHours: sleep,
    asleepFrom: night?.from,
    wokeAt: night?.to,
    deepMin: night?.deep,
    deepPercent: part(night?.deep),
    remMin: night?.rem,
    remPercent: part(night?.rem),
    awakeMin: night?.awake,
    awakePercent: part(night?.awake, asleep + (night?.awake ?? 0)),
    sleepingHeartRate: night?.hr,
    lowestHeartRate: night?.hrMin,
    // Tim chậm lại bao nhiêu so với trung bình cả ngày hôm trước.
    heartRateDropPercent:
      night?.hr && dayRate ? Math.round((1 - night.hr / dayRate) * 100) : undefined,
  };
}
type SleepNight = ReturnType<typeof nightOf>;

const COMPARED = [
  'sleepHours',
  'deepMin',
  'deepPercent',
  'remMin',
  'remPercent',
  'awakeMin',
  'sleepingHeartRate',
  'heartRateDropPercent',
] as const satisfies (keyof SleepNight)[];

/** Mức thường ngày từ các đêm trước đêm gần nhất, và đêm gần nhất lệch bao nhiêu. */
function compareNights(nights: SleepNight[]) {
  const last = nights.at(-1);
  const usual: Partial<Record<(typeof COMPARED)[number], number>> = {};
  const lastVsUsual: typeof usual = {};
  for (const key of COMPARED) {
    const before = nights.slice(0, -1).flatMap((x) => x[key] ?? []);
    if (before.length < BASELINE_NIGHTS) continue;
    usual[key] = round(median(before));
    const now = last?.[key];
    if (now !== undefined) lastVsUsual[key] = round(now - usual[key]);
  }
  return { usual, lastVsUsual };
}

const HALF = 3;

/** Nửa sau so với nửa trước của các đêm; thay đổi nhỏ hơn sai số đồng hồ thì coi là giữ nguyên. */
function trendOf(nights: SleepNight[]) {
  const change = (
    key: 'deepMin' | 'remMin' | 'sleepingHeartRate',
    noise: number,
    up: string,
    down: string,
  ) => {
    const values = nights.flatMap((x) => x[key] ?? []);
    const half = Math.floor(values.length / 2);
    if (half < HALF) return 'chưa đủ đêm';
    const from = round(median(values.slice(0, half)));
    const to = round(median(values.slice(-half)));
    const word = Math.abs(to - from) < noise ? 'giữ nguyên' : to > from ? up : down;
    return `${word}, ${from} → ${to}`;
  };
  return {
    deepMin: change('deepMin', 10, 'tốt lên', 'xấu đi'),
    remMin: change('remMin', 10, 'tốt lên', 'xấu đi'),
    sleepingHeartRate: change('sleepingHeartRate', 3, 'xấu đi', 'tốt lên'),
  };
}

/** Các buổi tập 4 ngày qua, kèm những gì làm cơ và hệ thần kinh mệt. */
const trainingLoad = (data: AppData) =>
  byDateAsc(inLastDays(data.workouts, 5)).map((w) => {
    const sets = completedSets(w);
    const muscles = Object.entries(muscleVolume(sets, data.exercises));
    return {
      date: w.date,
      name: w.name,
      ...(w.started && w.duration && { endedAt: clockOf(w.started + w.duration * 60_000) }),
      sets: sets.length,
      directSetsByMuscle: Object.fromEntries(
        muscles.flatMap(([group, v]) => (v.direct ? [[group, v.direct]] : [])),
      ),
      setsNearFailure: sets.filter((x) => x.rir <= 1).length,
      heavySetsUpTo6Reps: sets.filter((x) => !x.time && x.weight > 0 && x.reps <= 6).length,
    };
  });

/** Giấc ngủ 14 ngày, đặt cạnh buổi tập, đạm và buổi sắp tới để nói được về khả năng hồi phục. */
export function sleepContext(data: AppData) {
  const day = today();
  const entries = byDateAsc(inLastDays(data.recovery, 14));
  const nights = entries
    .filter((x) => x.sleep !== undefined || x.night)
    .map((x) => {
      const before = shiftDate(x.date, -1);
      return nightOf(
        x,
        data.recovery.find((y) => y.date === before),
      );
    });
  const last = nights.at(-1);
  const drinks = inLastDays(data.meals, 14).flatMap((m) => {
    const food = data.foods.find((f) => f.id === m.food);
    return food?.category === 'Đồ uống và khác'
      ? [{ date: m.date, drink: food.name, meal: m.meal }]
      : [];
  });
  const feeling = data.recovery.find((x) => x.date === last?.wokeOn);
  const { planned, clash, best } = sessionFor(data, day);
  const next = planned ?? best;
  const previous = next && byDateAsc(data.workouts).findLast((w) => w.name === next.name);
  return {
    ...base(data),
    sleepTargetHours: SLEEP_TARGET,
    lastNight: last ?? null,
    ...compareNights(nights),
    trend: trendOf(nights),
    nights,
    trainingLast5Days: trainingLoad(data),
    usualSetsPerWorkout: Math.round(
      median(inLastDays(data.workouts, 30).map((w) => completedSets(w).length)),
    ),
    nutritionRecentDays: nutritionByDay(data, 4).map(({ date, kcal, protein }) => ({
      date,
      kcal,
      protein,
    })),
    goals: { kcal: data.goals.kcal, protein: data.goals.protein },
    weightKg: byDateAsc(data.recovery).findLast((x) => x.weight)?.weight,
    selfRated: {
      energy: feeling?.energy,
      soreness: feeling?.soreness,
      soreMuscles: feeling?.soreMuscles,
    },
    nextSession: {
      trainedToday: data.workouts.some((w) => w.date === day),
      plannedToday: planned?.name ?? null,
      plannedMusclesStillTired: clash,
      mostRestedTemplate: best?.name ?? null,
      ...(previous && {
        lastTimeSameSession: { date: previous.date, sets: completedSets(previous).length },
      }),
    },
    drinks,
    appFindings: insightsOf(data)
      .findings.filter((f) => SLEEP_FINDINGS.includes(f.id))
      .map(({ title, evidence }) => ({ title, evidence })),
  };
}

export const recoveryContext = (data: AppData) => ({
  ...base(data),
  appEstimateToday: readinessNow(data),
  recovery14Days: recoveryOf(data, 14),
  workouts7Days: workoutsOf(data, 7),
  setsByMuscle7Days: trainingSummary(data, 7).muscles,
  goals: goalsOf(data),
  nutrition7Days: nutritionByDay(data, 7),
  schedule: scheduleOf(data),
  templates: data.templates.map((t) => ({
    name: t.name,
    exercises: t.ex.map((id) => findExercise(data.exercises, id).name),
  })),
});

export function analyticsContext(data: AppData, days: number) {
  const now = trainingSummary(data, days);
  const from = daysAgo(days * 2 - 1);
  const until = daysAgo(days);
  const before = data.workouts
    .filter((w) => w.date >= from && w.date <= until)
    .flatMap(completedSets);
  const trained = new Set(now.sets.map((s) => s.ex));
  const library: Record<string, string[]> = {};
  for (const e of data.exercises) if (!e.hidden) (library[e.group] ??= []).push(e.name);
  const trend = (e: Exercise) => ({
    name: e.name,
    unit: METRICS[kindOf(e)].unit,
    bestPerWorkout: progression(data.workouts, e).map((x) => `${x.label}: ${x.value}`),
  });
  return {
    ...base(data),
    periodDays: days,
    workouts: now.workouts.length,
    volumeKg: Math.round(now.volume),
    setsByMuscle: Object.fromEntries(rankMuscles(now.muscles)),
    setsByMusclePreviousPeriod: muscleVolume(before, data.exercises),
    trends: data.exercises.filter((e) => trained.has(e.id)).map(trend),
    // App đã so sẵn sức từng nhóm cơ với các nhóm còn lại.
    muscleProgress4Weeks: insightsOf(data).muscles.map((m) => ({
      muscle: m.group,
      setsPerWeek: round(m.weekly),
      strengthChangePercent: m.pace === null ? 'chưa đủ buổi' : round(m.pace),
      laggingBehindOthers: m.behind,
    })),
    exerciseLibrary: library,
  };
}

export const supplementsContext = (data: AppData) => ({
  ...base(data),
  supplements: supplementsOf(data),
  goals: goalsOf(data),
  nutrition14Days: nutritionByDay(data, 14),
  workoutsIn14Days: inLastDays(data.workouts, 14).length,
  latestWeight: byDateAsc(data.recovery).findLast((x) => x.weight)?.weight ?? null,
});

/** Kho món đang dùng, mỗi món một dòng cho ngắn. */
export const foodList = (data: Pick<AppData, 'foods'>) =>
  data.foods
    .filter((f) => !f.hidden)
    .map((f) => {
      const portions = portionText(f);
      return `${f.id} | ${f.name} | ${f.gram} g: ${f.kcal} kcal, P${f.p} C${f.c} F${f.f}, ${f.price}đ${portions && ` | ${portions}`}`;
    })
    .join('\n');

/** Chỉ mã, tên và đơn vị: đủ để nhận ra món người dùng kể, mà nhẹ hơn foodList nhiều. */
export const foodNames = (data: Pick<AppData, 'foods'>) =>
  data.foods
    .filter((f) => !f.hidden)
    .map((f) => `${f.id} | ${f.name} | ${portionText(f) || `1 phần = ${portionGrams(f)} g`}`)
    .join('\n');

export const exerciseList = (data: Pick<AppData, 'exercises'>) =>
  data.exercises
    .filter((e) => !e.hidden)
    .map((e) => [e.id, e.name, e.group, e.equipment, kindOf(e)].join(' | '))
    .join('\n');

export function nutritionContext(data: AppData, date: string) {
  const meals = data.meals.filter((m) => m.date === date);
  const eaten = nutrientsOf(meals, data.foods);
  const { kcal, protein, carbs, fat } = goalsOf(data);
  return {
    ...base(data),
    date,
    goals: { kcal, protein, carbs, fat },
    remaining: {
      kcal: Math.round(kcal - eaten.kcal),
      protein: round(protein - eaten.p),
      carbs: round(carbs - eaten.c),
      fat: round(fat - eaten.f),
    },
    mealsLogged: [...new Set(meals.map((m) => m.meal))],
    recentFoods: [...new Set(inLastDays(data.meals, 14).map((m) => m.food))],
  };
}
