import { normalize } from '@/lib/search';
import type { AppData, Template } from '@/types';
import { exerciseCatalog, foodCatalog } from './catalog';
import { sampleTemplates } from './seed';

type Named = { id: string; name: string };

/** Giữ nguyên mục của người dùng, điền trường còn thiếu và thêm mục mới của danh mục. */
function mergeCatalog<T extends Named>(own: T[], catalog: T[]): T[] {
  const known = new Map(catalog.map((x) => [x.id, x]));
  const ids = new Set(own.map((x) => x.id));
  const names = new Set(own.map((x) => normalize(x.name)));
  return [
    ...own.map((x) => ({ ...known.get(x.id), ...x })),
    ...catalog.filter((x) => !ids.has(x.id) && !names.has(normalize(x.name))),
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
 * Đưa dữ liệu từ bản cũ lên cấu trúc hiện tại. Kết quả chỉ phụ thuộc đầu vào, nên các thiết bị
 * tự nâng cấp giống hệt nhau và không tạo xung đột đồng bộ.
 */
export const upgradeData = (data: AppData): AppData => ({
  ...data,
  exercises: mergeCatalog(data.exercises, exerciseCatalog),
  foods: mergeCatalog(data.foods, foodCatalog),
  combos: data.combos ?? [],
  measures: data.measures ?? [],
  inbody: data.inbody ?? [],
  ...addSplit(data),
});
