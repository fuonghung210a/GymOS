import { kindFor } from '@/lib/load';
import { normalize } from '@/lib/search';
import type { AppData, Exercise, Template, Workout } from '@/types';
import { exerciseCatalog, foodCatalog } from './catalog';
import { sampleTemplates } from './seed';
import { weekPlan } from './weekPlan';

type Named = { id: string; name: string };

/** "Assisted Dips" tự tạo và "Assisted Dip" của danh mục là một bài. */
const sameName = (name: string) => normalize(name).replace(/s\b/g, '');

/** Giữ nguyên mục của người dùng, điền trường còn thiếu và thêm mục mới của danh mục. */
function mergeCatalog<T extends Named>(own: T[], catalog: T[]): T[] {
  const known = new Map(catalog.map((x) => [x.id, x]));
  const ids = new Set(own.map((x) => x.id));
  const names = new Set(own.map((x) => sameName(x.name)));
  return [
    ...own.map((x) => ({ ...known.get(x.id), ...x })),
    ...catalog.filter((x) => !ids.has(x.id) && !names.has(sameName(x.name))),
  ];
}

const LEG_DAYS = ['ppl-quad', 'ppl-ham'];
const WEEK = ['1', '2', '3', '4', '5', '6', '0'];

/** Giáo án mẫu của bản trước mà người dùng chưa sửa, nên thay được. */
function isOldSample(t: Template) {
  if (t.id === 'ppl-leg')
    return (
      t.name === 'Leg' &&
      t.ex.join() === 'SQ,leg-ext,LC,CALF,abduction' &&
      t.ex.every((id) => {
        const p = t.plan?.[id];
        return p?.sets === 4 && p.reps === 10 && p.rest === 90;
      })
    );
  // Bản thử đầu tiên không có plan, còn giáo án đã lưu từ form thì luôn có.
  return t.id.startsWith('ppl-') && !t.plan;
}

/** Thêm giáo án mẫu đúng một lần cho mỗi bản, không đụng tới giáo án người dùng đã sửa. */
function addSplit(data: AppData): Pick<AppData, 'templates' | 'schedule' | 'hasSplit'> {
  const { templates, schedule = {}, hasSplit } = data;
  if (hasSplit === 2) return { templates, schedule, hasSplit };
  const kept = templates.filter((t) => !isOldSample(t));
  const ids = new Set(kept.map((t) => t.id));
  // Đã có bản đầu thì chỉ thêm hai buổi chân; Push, Pull có thể đã bị xoá có chủ ý.
  const added = structuredClone(sampleTemplates).filter(
    (t) => !ids.has(t.id) && (!hasSplit || LEG_DAYS.includes(t.id)),
  );
  // Ngày đang xếp buổi Leg cũ: lần lượt đổi sang Quad rồi Hamstring.
  const next = { ...schedule };
  let legs = 0;
  for (const day of WEEK) {
    const id = next[day];
    if (id?.startsWith('ppl-leg') && !ids.has(id)) next[day] = LEG_DAYS[legs++ % 2];
  }
  return { templates: [...kept, ...added], schedule: next, hasSplit: 2 };
}

/**
 * Buổi Push mẫu từng dùng Dip không trợ lực: đổi sang Assisted Dip, giữ nguyên set và reps. Dip vẫn
 * là bài đổi được, nên khi đã có nhóm đổi bài đó thì thôi, để người dùng tự chọn.
 */
function assistDip(templates: Template[], to: string): Template[] {
  return templates.map((t) => {
    if (t.id !== 'ppl-push' || !t.ex.includes('dip') || t.ex.includes(to)) return t;
    if (t.swaps?.some((group) => group.includes('dip'))) return t;
    const { dip, ...plan } = t.plan ?? {};
    return {
      ...t,
      ex: t.ex.map((id) => (id === 'dip' ? to : id)),
      ...(t.plan && { plan: { ...plan, ...(dip && { [to]: dip }) } }),
      swaps: [...(t.swaps ?? []), [to, 'dip']],
    };
  });
}

/**
 * Trước khi có Assisted Dip, số kg ghi ở Dip là mức trợ lực: chuyển các set đó sang bài mới. Set
 * 0 kg giữ nguyên là Dip. Chỉ chạy một lần, để sau này đeo thêm tạ khi tập Dip không bị chuyển.
 */
function moveDips<T extends Workout | null>(workout: T, to: string): T {
  const moved = (s: Workout['sets'][number]) => s.ex === 'dip' && s.weight > 0;
  if (!workout?.sets.some(moved)) return workout;
  const sets = workout.sets.map((s) => (moved(s) ? { ...s, ex: to } : s));
  const { notes, plan } = workout;
  const next = { ...workout, sets };
  if (plan?.dip) next.plan = { [to]: plan.dip, ...plan };
  if (notes?.dip && !sets.some((s) => s.ex === 'dip')) {
    const { dip, ...rest } = notes;
    next.notes = { ...rest, [to]: [rest[to], dip].filter(Boolean).join('. ') };
  }
  return next;
}

/**
 * Thêm lịch 6 buổi đúng một lần: thứ Hai tới thứ Bảy, Chủ nhật nghỉ. Đứng đầu danh sách để mục tiêu
 * của các bài chung lấy theo lịch này. Giáo án khác giữ nguyên, buổi đã có (Push A) thì giữ bản
 * đang dùng. Bài trùng tên do người dùng tự tạo thì dùng bài đó.
 */
function addWeek(
  templates: Template[],
  exercises: Exercise[],
): Pick<AppData, 'templates' | 'schedule' | 'pushA' | 'weekPlan'> {
  const own = (id: string) => {
    if (exercises.some((e) => e.id === id)) return id;
    const name = sameName(exerciseCatalog.find((e) => e.id === id)?.name ?? '');
    return exercises.find((e) => sameName(e.name) === name)?.id ?? id;
  };
  const week = weekPlan.map(
    (t): Template =>
      templates.find((x) => x.id === t.id) ?? {
        ...t,
        ex: t.ex.map(own),
        plan: Object.fromEntries(Object.entries(t.plan!).map(([id, plan]) => [own(id), plan])),
        ...(t.swaps && { swaps: t.swaps.map((group) => group.map(own)) }),
      },
  );
  const ids = new Set(week.map((t) => t.id));
  return {
    templates: [...week, ...templates.filter((t) => !ids.has(t.id))],
    schedule: Object.fromEntries(week.map((t, i) => [String(i + 1), t.id])),
    pushA: true,
    weekPlan: 1,
  };
}

/**
 * Đưa dữ liệu từ bản cũ lên cấu trúc hiện tại. Kết quả chỉ phụ thuộc đầu vào, nên các thiết bị
 * tự nâng cấp giống hệt nhau và không tạo xung đột đồng bộ.
 */
export const upgradeData = (data: AppData): AppData => {
  const exercises = mergeCatalog(data.exercises, exerciseCatalog).map((e) => {
    const kind = kindFor(e.name, e.kind);
    return kind === (e.kind ?? 'weight') ? e : { ...e, kind };
  });
  const split = addSplit(data);
  const isAssistedDip = (e: Exercise) => sameName(e.name) === 'assisted dip';
  const dip = exercises.find((e) => isAssistedDip(e) && !e.hidden) ?? exercises.find(isAssistedDip);
  const templates = dip && !dip.hidden ? assistDip(split.templates, dip.id) : split.templates;
  return {
    ...data,
    exercises,
    foods: mergeCatalog(data.foods, foodCatalog),
    combos: data.combos ?? [],
    measures: data.measures ?? [],
    inbody: data.inbody ?? [],
    ...split,
    templates,
    ...(!data.weekPlan && addWeek(templates, exercises)),
    ...(dip &&
      !data.dipsMoved && {
        workouts: data.workouts.map((w) => moveDips(w, dip.id)),
        draft: moveDips(data.draft, dip.id),
        dipsMoved: true as const,
      }),
  };
};
