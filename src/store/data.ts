import { create } from 'zustand';
import { immer } from 'zustand/middleware/immer';
import { exerciseCatalog, foodCatalog } from '@/data/catalog';
import { createInitialData } from '@/data/seed';
import { upgradeData } from '@/data/upgrade';
import { isUsable } from '@/lib/backup';
import { today } from '@/lib/date';
import { parseNum, uid } from '@/lib/format';
import { pickWarmups, warmupSets } from '@/lib/coach';
import { portionGrams, type FoodAmount } from '@/lib/foodText';
import { store } from '@/lib/storage';
import {
  defaultPlan,
  findExercise,
  findFood,
  kindOf,
  previousWarmups,
  suggestSet,
} from '@/lib/stats';
import type {
  AppData,
  Exercise,
  ExercisePlan,
  Food,
  InBody,
  Meal,
  RecoveryValues,
  Template,
  Workout,
  WorkoutSet,
} from '@/types';

// Cùng khoá và định dạng với bản GymOS.html gốc.
export const STORAGE_KEY = 'gymos-v1';

/** Máy này đã có dữ liệu từ lần mở trước. */
export const hadSavedData = localStorage.getItem(STORAGE_KEY) !== null;

/**
 * Nguyên văn bản lưu mà app không đọc được, null là bình thường. Khi có thì app chỉ hiện trang báo
 * lỗi (BrokenData) và không ghi gì, để bản lưu còn nguyên cho tới khi người dùng quyết định.
 */
export let unreadable: string | null = null;

function load(): AppData {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (raw === null) return createInitialData();
  try {
    const saved = JSON.parse(raw);
    const data = saved?.version === 1 && upgradeData(saved);
    if (data && isUsable(data)) return data;
  } catch (error) {
    console.error('Không đọc được dữ liệu đã lưu', error);
  }
  unreadable = raw;
  return createInitialData();
}

/** Lần lưu gần nhất có thành công không; đầy bộ nhớ thì App hiện cảnh báo tới khi lưu lại được. */
export const useSaved = create(() => ({ ok: true }));

const persist = (data: AppData) => {
  if (unreadable !== null) return;
  const ok = store(STORAGE_KEY, JSON.stringify(data));
  if (ok !== useSaved.getState().ok) useSaved.setState({ ok });
};

export const useData = create<AppData>()(immer(load));
persist(useData.getState());
useData.subscribe(persist);

/** Sửa trực tiếp trên bản nháp immer, ví dụ: update((d) => { d.demo = false; }) */
export const update = (recipe: (data: AppData) => void) => useData.setState(recipe);

export const replaceData = (data: AppData) => useData.setState(data, true);

type ListKey =
  | 'exercises'
  | 'foods'
  | 'templates'
  | 'costs'
  | 'combos'
  | 'recovery'
  | 'measures'
  | 'inbody'
  | 'supplements'
  | 'workouts';

/** Thêm mới khi không có id, ngược lại cập nhật mục đang có. */
export function saveItem<K extends ListKey>(
  key: K,
  id: string | undefined,
  item: Omit<AppData[K][number], 'id'>,
) {
  update((d) => {
    const list = d[key] as { id: string }[];
    const existing = list.find((x) => x.id === id);
    if (existing) Object.assign(existing, item);
    else list.push({ id: uid(), ...item });
  });
}

/** Thêm món vào kho và trả về mã, để dùng ngay trong bữa đang ghi. */
export function addFood(food: Omit<Food, 'id'>) {
  const id = uid();
  update((d) => void d.foods.push({ id, ...food }));
  return id;
}

export function removeItem(key: ListKey, id: string) {
  update((d) => {
    const list = d[key] as { id: string }[];
    const i = list.findIndex((x) => x.id === id);
    if (i >= 0) list.splice(i, 1);
  });
}

/** Xoá giáo án và bỏ nó khỏi lịch tuần. */
export function removeTemplate(id: string) {
  removeItem('templates', id);
  update((d) => {
    for (const day of Object.keys(d.schedule)) if (d.schedule[day] === id) delete d.schedule[day];
  });
}

/** Thêm nhiều giáo án một lúc; `replaceWeek` thì xếp lại cả lịch tuần theo chúng. */
export const addTemplates = (
  items: (Omit<Template, 'id'> & { weekday: number })[],
  replaceWeek: boolean,
) =>
  update((d) => {
    if (replaceWeek) d.schedule = {};
    for (const { weekday, ...template } of items) {
      const id = uid();
      d.templates.push({ id, ...template });
      if (replaceWeek) d.schedule[weekday] = id;
    }
  });

const catalogIds = new Set([...exerciseCatalog, ...foodCatalog].map((x) => x.id));

/** Xoá hẳn mục tự tạo chưa dùng; mục có sẵn hoặc còn trong nhật ký thì chỉ ẩn đi. */
export function retireItem(key: 'exercises' | 'foods', id: string) {
  update((d) => {
    const used =
      key === 'foods'
        ? d.meals.some((m) => m.food === id) ||
          d.combos.some((c) => c.items.some((x) => x.food === id)) ||
          [...d.costs, ...d.supplements].some((x) => x.food === id)
        : [...d.workouts, ...(d.draft ? [d.draft] : [])].some((w) =>
            w.sets.some((x) => x.ex === id),
          ) || d.templates.some((t) => t.ex.includes(id));
    const list = d[key] as { id: string; hidden?: boolean }[];
    const i = list.findIndex((x) => x.id === id);
    if (i < 0) return;
    if (used || catalogIds.has(id)) list[i].hidden = true;
    else list.splice(i, 1);
  });
}

export const restoreItem = (key: 'exercises' | 'foods', id: string) =>
  update((d) => {
    const item = d[key].find((x) => x.id === id);
    if (item) delete item.hidden;
  });

// --- Bữa ăn, tồn kho và giá liên kết ---

/** Trừ (sign = -1) hoặc hoàn (sign = 1) kho theo số serving của một mục đã ghi. */
function moveStock(d: AppData, meal: Meal, sign: 1 | -1) {
  const s = d.supplements.find((x) => x.id === meal.stock);
  if (!s) return;
  const servings = meal.grams / portionGrams(findFood(d.foods, meal.food));
  s.left = Math.round(Math.min(s.total, Math.max(0, s.left + sign * servings)) * 100) / 100;
}

function dropMeal(d: AppData, id: string) {
  const i = d.meals.findIndex((m) => m.id === id);
  if (i < 0) return;
  moveStock(d, d.meals[i], 1);
  d.meals.splice(i, 1);
}

/** Ghi nhiều món vào một bữa, trả về id các mục vừa ghi. Có `replaceId` thì thay cho mục đó. */
export function logMeal(
  date: string,
  meal: string,
  items: (FoodAmount & { stock?: string })[],
  replaceId?: string,
) {
  const ids = items.map((_, i) => (i === 0 && replaceId) || uid());
  update((d) => {
    const { food, stock: usedStock } = d.meals.find((m) => m.id === replaceId) ?? {};
    if (replaceId) dropMeal(d, replaceId);
    items.forEach(({ stock: chosen, ...item }, i) => {
      // Sửa mục cũ thì vẫn trừ đúng hũ đã dùng, kể cả khi có hai hũ cùng loại.
      const stock =
        chosen ??
        (item.food === food ? usedStock : undefined) ??
        d.supplements.find((s) => s.food === item.food)?.id;
      const entry: Meal = { id: ids[i], date, meal, ...item };
      if (stock) entry.stock = stock;
      d.meals.push(entry);
      moveStock(d, entry, -1);
    });
  });
  return ids;
}

/** Ghi các món đã có sẵn ngày và bữa riêng. Trả về hàm hoàn tác. */
export function logFoods(items: (FoodAmount & { date: string; meal: string })[]) {
  const ids = items.flatMap(({ date, meal, food, grams }) =>
    logMeal(date, meal, [{ food, grams }]),
  );
  return () => ids.forEach((id) => void removeMeal(id));
}

/** Đổi lượng của một mục đã ghi, giữ nguyên vị trí và tính lại kho. */
export const setMealGrams = (id: string, grams: number) =>
  update((d) => {
    const meal = d.meals.find((m) => m.id === id);
    if (!meal || grams <= 0) return;
    moveStock(d, meal, 1);
    meal.grams = grams;
    moveStock(d, meal, -1);
  });

/** Xoá một mục, trả về hàm hoàn tác đưa nó về đúng chỗ cũ. */
export function removeMeal(id: string) {
  const { meals } = useData.getState();
  const index = meals.findIndex((m) => m.id === id);
  update((d) => dropMeal(d, id));
  return () =>
    update((d) => {
      if (index < 0 || d.meals.some((m) => m.id === id)) return;
      d.meals.splice(index, 0, meals[index]);
      moveStock(d, meals[index], -1);
    });
}

/** Hoàn tác việc xoá một kết quả InBody, trừ khi ngày đó đã có kết quả khác. */
export const restoreInbody = (entry: InBody) =>
  update((d) => {
    if (!d.inbody.some((x) => x.date === entry.date)) d.inbody.push(entry);
  });

/** Ghi một phần nhật ký phục hồi của ngày, giữ các phần đã ghi. Trả về hàm hoàn tác. */
export function logRecovery(date: string, patch: RecoveryValues) {
  const before = useData.getState().recovery.find((x) => x.date === date);
  update((d) => {
    const entry = d.recovery.find((x) => x.date === date);
    if (entry) Object.assign(entry, patch);
    else d.recovery.push({ id: uid(), date, ...patch });
  });
  return () =>
    update((d) => {
      const i = d.recovery.findIndex((x) => x.date === date);
      if (i < 0) return;
      if (before) d.recovery[i] = before;
      else d.recovery.splice(i, 1);
    });
}

/** Cập nhật giá thực phẩm từ sản phẩm đã liên kết, theo lượng đạm. */
export const syncLinkedPrices = () =>
  update((d) => {
    for (const cost of d.costs) {
      const food = d.foods.find((f) => f.id === cost.food);
      if (food && food.p > 0 && cost.protein > 0)
        food.price = Math.round((cost.price / cost.protein) * food.p);
    }
  });

export const clearLogs = () =>
  update((d) => {
    Object.assign(d, {
      demo: false,
      workouts: [],
      meals: [],
      recovery: [],
      measures: [],
      inbody: [],
      supplements: [],
      draft: null,
    });
  });

// --- Buổi tập đang diễn ra ---

/** Buổi đã tập xong (đang sửa hoặc ghi bù), không phải đang tập thật. */
export const isFinished = (w: Workout) => Boolean(w.editing || w.past);

/** Bắt đầu buổi tập từ giáo án (hoặc tự do). Không ghi đè buổi đang tập dở. */
export const beginWorkout = (templateId?: string) => openDraft(templateId, today(), false);

/** Ghi bù một buổi đã tập: các set tick sẵn, không tính giờ nghỉ và thời lượng. */
export const beginPastWorkout = (date: string, templateId?: string) =>
  openDraft(templateId, date, true);

type Load = Pick<WorkoutSet, 'weight' | 'reps'>;

const asWarmup = (ex: string, { weight, reps }: Load, done: boolean): WorkoutSet => ({
  ex,
  weight,
  reps,
  rir: 5,
  done,
  warmup: true,
});

/** Các mức tạ khởi động nhẹ hơn tạ chính: theo buổi trước, chưa có thì tính theo tạ chính. */
function warmupRamp(history: Workout[], e: Exercise, main: number): Load[] {
  const used = previousWarmups(history, e.id).filter((s) => !main || s.weight < main);
  return used.length ? used : warmupSets(main, e.equipment === 'Tạ đòn');
}

/** Các set điền sẵn của một bài theo giáo án. Ghi bù thì không đoán set khởi động. */
function plannedSets(history: Workout[], e: Exercise, plan: ExercisePlan, past: boolean) {
  const main: WorkoutSet[] = Array.from({ length: plan.sets }, (_, i) => ({
    ex: e.id,
    ...suggestSet(history, e, i, plan),
    done: past,
  }));
  if (past || !plan.warmups || kindOf(e) !== 'weight') return main;
  const ramp = warmupRamp(history, e, main[0].weight);
  // Chưa biết tạ chính: để sẵn set cho người dùng điền số.
  const warm = pickWarmups(ramp.length ? ramp : [{ weight: 0, reps: 10 }], plan.warmups);
  return [...warm.map((s) => asWarmup(e.id, s, false)), ...main];
}

const openDraft = (templateId: string | undefined, date: string, past: boolean) =>
  update((d) => {
    if (d.draft) return;
    const history = d.workouts.filter((w) => w.date <= date);
    const t = d.templates.find((x) => x.id === templateId);
    const plan = Object.fromEntries(
      (t?.ex ?? []).map((id) => [id, t?.plan?.[id] ?? defaultPlan(findExercise(d.exercises, id))]),
    );
    d.draft = {
      id: uid(),
      date,
      name: t?.name || 'Buổi tập tự do',
      sets: (t?.ex ?? []).flatMap((ex) =>
        plannedSets(history, { ...findExercise(d.exercises, ex), id: ex }, plan[ex], past),
      ),
      ...(past ? { past } : { started: Date.now() }),
      plan,
      ...(t?.swaps && { swaps: t.swaps }),
    };
  });

/** Mở lại một buổi đã lưu để sửa; bản gốc giữ nguyên tới khi lưu. Trả về false nếu đang tập dở. */
export function editWorkout(id: string) {
  const { draft, workouts } = useData.getState();
  const workout = workouts.find((w) => w.id === id);
  if (draft || !workout) return false;
  update((d) => {
    d.draft = { ...workout, editing: true };
  });
  return true;
}

/** Thêm set cho bài đang có trong buổi, chép số của set cuối. */
export const addDraftSet = (ex: string) =>
  update((d) => {
    const last = d.draft?.sets.filter((s) => s.ex === ex).at(-1);
    // Đang sửa buổi cũ thì set thêm vào coi như đã tập.
    if (!d.draft || !last) return;
    const { warmup: _warmup, ...set } = last;
    d.draft.sets.push({ ...set, done: isFinished(d.draft) });
  });

/** Lưu một buổi đã tập viết bằng chữ. Trả về hàm hoàn tác. */
export function saveWorkout(date: string, name: string, sets: WorkoutSet[]) {
  const id = uid();
  update((d) => void d.workouts.push({ id, date, name, sets }));
  return () => removeItem('workouts', id);
}

/**
 * Đưa các set viết bằng chữ vào buổi đang ghi. Trả về hàm hoàn tác.
 * Đang tập: điền vào các set chưa tick trước, dư thì thêm set mới.
 * Ghi bù: thay các set điền sẵn của bài đó. Sửa buổi cũ: thêm vào sau.
 */
export function addSetsToDraft(sets: WorkoutSet[]) {
  const before = useData.getState().draft;
  update(({ draft }) => {
    if (!draft) return;
    for (const ex of new Set(sets.map((s) => s.ex))) {
      const typed = sets.filter((s) => s.ex === ex);
      const at = draft.sets.findIndex((s) => s.ex === ex);
      if (at >= 0 && draft.past) {
        draft.sets = draft.sets.filter((s) => s.ex !== ex);
        draft.sets.splice(at, 0, ...typed);
        continue;
      }
      for (const set of typed) {
        const waiting = draft.sets.findIndex(
          (s) => s.ex === ex && !s.done && Boolean(s.warmup) === Boolean(set.warmup),
        );
        const firstMain = draft.sets.findIndex((s) => s.ex === ex && !s.warmup);
        if (waiting >= 0) draft.sets[waiting] = set;
        else if (set.warmup && firstMain >= 0) draft.sets.splice(firstMain, 0, set);
        else draft.sets.push(set);
      }
    }
  });
  return () =>
    update((d) => {
      if (d.draft && d.draft.id === before?.id) d.draft = before;
    });
}

/**
 * Thêm set khởi động trước set chính đầu tiên. Lần đầu: lấy lại các mức tạ khởi động buổi trước,
 * chưa có thì tính theo tạ chính. Bấm nữa: thêm một set, tăng theo nấc vừa dùng.
 */
export const addWarmup = (ex: string) =>
  update((d) => {
    const { draft } = d;
    const first = draft?.sets.findIndex((s) => s.ex === ex && !s.warmup) ?? -1;
    if (!draft || first < 0) return;
    const main = draft.sets[first];
    const lighter = (weight: number) => !main.weight || weight < main.weight;
    const own = draft.sets.filter((s) => s.ex === ex && s.warmup);
    const last = own.at(-1);
    let added: Load[];
    if (last) {
      const step = last.weight - (own.at(-2)?.weight ?? last.weight);
      const next = last.weight + (step > 0 ? step : 5);
      added = [{ weight: lighter(next) ? next : last.weight, reps: last.reps }];
    } else {
      const history = d.workouts.filter((w) => w.id !== draft.id && w.date <= draft.date);
      added = warmupRamp(history, { ...findExercise(d.exercises, ex), id: ex }, main.weight);
      // Tạ chính quá nhẹ hoặc chưa nhập: để sẵn một set cho người dùng sửa số.
      if (!added.length) added = [main];
    }
    const done = isFinished(draft);
    draft.sets.splice(first, 0, ...added.map((s) => asWarmup(ex, s, done)));
  });

/** Đổi một set giữa khởi động và set chính; set khởi động luôn đứng trước set chính. */
export const toggleWarmup = (index: number) =>
  update((d) => {
    const set = d.draft?.sets[index];
    if (!d.draft || !set) return;
    const { sets } = d.draft;
    sets.splice(index, 1);
    const { warmup, ...rest } = set;
    const firstMain = sets.findIndex((s) => s.ex === set.ex && !s.warmup);
    const at = firstMain < 0 ? sets.findLastIndex((s) => s.ex === set.ex) + 1 || index : firstMain;
    sets.splice(at, 0, warmup ? rest : { ...rest, warmup: true });
  });

export const setDraftNote = (ex: string, text: string) =>
  update((d) => {
    if (!d.draft) return;
    d.draft.notes ??= {};
    if (text.trim()) d.draft.notes[ex] = text.trim();
    else delete d.draft.notes[ex];
  });

/** Thêm một bài với số set mặc định; bài đã có trong buổi thì bỏ qua. */
export const addDraftExercise = (ex: string) =>
  update((d) => {
    if (!d.draft || d.draft.sets.some((s) => s.ex === ex)) return;
    const done = isFinished(d.draft);
    const { id, date } = d.draft;
    const history = d.workouts.filter((w) => w.id !== id && w.date <= date);
    const exercise = { ...findExercise(d.exercises, ex), id: ex };
    const count = d.draft.editing ? 1 : defaultPlan(exercise).sets;
    for (let i = 0; i < count; i++)
      d.draft.sets.push({ ex, ...suggestSet(history, exercise, i), done });
  });

/** Đổi sang bài thay thế, giữ vị trí và mục tiêu set/reps. Chỉ dùng khi chưa tick set nào. */
export const swapDraftExercise = (from: string, to: string) =>
  update((d) => {
    const { draft } = d;
    if (!draft || draft.sets.some((s) => s.ex === to || (s.ex === from && s.done && !draft.past)))
      return;
    const first = draft.sets.findIndex((s) => s.ex === from);
    if (first < 0) return;
    const exercise = { ...findExercise(d.exercises, to), id: to };
    const history = d.workouts.filter((w) => w.date <= draft.date);
    // Lưu ý viết cho bài cũ thì không mang sang bài mới.
    const { note: _note, ...plan } = draft.plan?.[from] ?? defaultPlan(exercise);
    const sets = plannedSets(history, exercise, plan, Boolean(draft.past));
    draft.plan = { ...draft.plan, [to]: plan };
    draft.sets = [
      ...draft.sets.slice(0, first),
      ...sets,
      ...draft.sets.slice(first).filter((s) => s.ex !== from),
    ];
    if (draft.notes) delete draft.notes[from];
  });

export const removeDraftSet = (index: number) =>
  update((d) => {
    d.draft?.sets.splice(index, 1);
  });

export const SET_LIMITS = {
  weight: { min: 0, max: 1000, step: 0.25 },
  reps: { min: 1, max: 200, step: 1 },
  rir: { min: 0, max: 10, step: 1 },
} as const;
export const MAX_SECONDS = 3600;
export type SetField = keyof typeof SET_LIMITS;

/**
 * Đổi số của một set và trả về giá trị đã được giới hạn trong khoảng hợp lệ. Đổi kg hoặc reps thì
 * các set chưa tập phía sau đang cùng số cũng đổi theo, khỏi nhập lại từng set.
 */
export function changeDraftSet(index: number, key: SetField, raw: string) {
  const { min } = SET_LIMITS[key];
  const timed = key === 'reps' && useData.getState().draft?.sets[index]?.time;
  const max = timed ? MAX_SECONDS : SET_LIMITS[key].max;
  const value = Math.min(max, Math.max(min, parseNum(raw) ?? 0));
  update((d) => {
    const set = d.draft?.sets[index];
    if (!d.draft || !set) return;
    const old = set[key];
    set[key] = value;
    if (key === 'rir' || set.warmup || d.draft.editing) return;
    for (const s of d.draft.sets.slice(index + 1))
      if (s.ex === set.ex && !s.warmup && s[key] === old && (!s.done || d.draft.past))
        s[key] = value;
  });
  return value;
}

export const toggleDraftSet = (index: number, done: boolean) =>
  update((d) => {
    if (d.draft?.sets[index]) d.draft.sets[index].done = done;
  });

export const cancelDraft = () =>
  update((d) => {
    d.draft = null;
  });

/** Lưu các set đã tick vào lịch sử và đóng buổi tập. */
export const finishDraft = (name: string, date: string, note = '') =>
  update((d) => {
    if (!d.draft) return;
    const { editing, past, plan: _plan, swaps: _swaps, ...draft } = d.draft;
    const workout = {
      ...draft,
      name,
      date,
      note: note.trim(),
      sets: draft.sets.filter((s) => s.done),
      duration:
        editing || past
          ? draft.duration
          : Math.round((Date.now() - (draft.started ?? Date.now())) / 60000),
    };
    const i = d.workouts.findIndex((w) => w.id === workout.id);
    if (i >= 0) d.workouts[i] = workout;
    else d.workouts.push(workout);
    d.draft = null;
  });
