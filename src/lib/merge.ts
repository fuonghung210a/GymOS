import type { AppData, Workout } from '@/types';
import { completedSets } from './stats';

// Gộp hai bản dữ liệu cùng xuất phát từ một lần đồng bộ. Mốc chung chỉ lưu dấu vân tay của từng mục,
// đủ để biết mục nào đã đổi ở bên nào mà không tốn thêm một bản dữ liệu nữa.

type Json = Record<string, unknown>;
type Item = { id: string; date?: string };

/** Dấu vân tay: danh sách và nhóm thiết lập thì theo từng mục, còn lại một chuỗi. */
export interface Snapshot {
  parts: Record<string, string | Record<string, string>>;
  /** Số lần dùng còn lại của supplement, để cộng dồn phần đã dùng ở cả hai máy. */
  left: Record<string, number>;
}

/** Mỗi ngày một bản ghi: hai máy cùng tạo cho một ngày thì là cùng một mục, dù khác id. */
const DAILY = ['recovery', 'measures', 'inbody'];
/** Các nhóm thiết lập, gộp theo từng trường. */
const RECORDS = ['goals', 'profile', 'schedule', 'health'];

const isObject = (x: unknown): x is Json =>
  typeof x === 'object' && x !== null && !Array.isArray(x);

/** JSON với khoá xếp theo thứ tự cố định: server trả về cùng dữ liệu nhưng khác thứ tự khoá. */
const canonical = (value: unknown): string =>
  JSON.stringify(value, (_key, v) =>
    isObject(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v,
  ) ?? '';

/** FNV-1a 32 bit, đủ để nhận ra một mục đã đổi. */
function hash(value: unknown) {
  const text = canonical(value);
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return (h >>> 0).toString(36);
}

/** Tách một phần dữ liệu thành các mục có khoá; null là phần chỉ có một giá trị. */
function split(key: string, value: unknown): Map<string, unknown> | null {
  if (Array.isArray(value)) {
    const items = new Map<string, unknown>();
    for (const item of value as Item[]) {
      const own = DAILY.includes(key) && item.date ? item.date : item.id;
      items.set(items.has(own) ? `${own}|${item.id}` : own, item);
    }
    return items;
  }
  if (!RECORDS.includes(key)) return null;
  return new Map(Object.entries(value ?? {}).filter(([, v]) => v !== undefined));
}

export function snapshot(data: AppData): Snapshot {
  const parts: Snapshot['parts'] = {};
  for (const [key, value] of Object.entries(data)) {
    const items = split(key, value);
    parts[key] = items
      ? Object.fromEntries([...items].map(([id, item]) => [id, hash(item)]))
      : hash(value);
  }
  return { parts, left: Object.fromEntries(data.supplements.map((s) => [s.id, s.left])) };
}

/** Cùng một mục đổi ở cả hai nơi: giữ các trường của cả hai, trùng trường thì máy này thắng. */
function combine(local: unknown, remote: unknown): unknown {
  if (!isObject(local) || !isObject(remote)) return local;
  const result: Json = { ...remote };
  for (const [key, value] of Object.entries(local))
    if (value !== undefined) result[key] = key in remote ? combine(value, remote[key]) : value;
  return result;
}

/** Chọn giá trị của một mục; undefined nghĩa là không có hoặc đã xoá. */
function pick(local: unknown, remote: unknown, base: string | undefined) {
  const changed = (x: unknown) => (x === undefined ? undefined : hash(x)) !== base;
  if (!changed(local)) return remote;
  if (!changed(remote)) return local;
  // Một bên xoá, một bên sửa: giữ bản sửa để không mất số đã ghi.
  if (local === undefined || remote === undefined) return local ?? remote;
  return combine(local, remote);
}

/**
 * Buổi đang tập. Chỉ một bên đổi thì theo bên đó; hai máy cùng tập một buổi thì giữ bản xong nhiều
 * set hơn; hai buổi khác nhau thì giữ buổi của máy này và lưu buổi kia vào lịch sử.
 */
function mergeDraft(
  workouts: Workout[],
  local: Workout | null,
  remote: Workout | null,
  base: string,
): Pick<AppData, 'draft' | 'workouts'> {
  const saved = (w: Workout) => !w.editing && workouts.some((x) => x.id === w.id);
  // Máy kia đã lưu buổi này rồi thì không mở lại nữa.
  const keep = (draft: Workout | null, list = workouts) => ({
    draft: draft && saved(draft) ? null : draft,
    workouts: list,
  });
  if (hash(local) === base) return keep(remote);
  if (hash(remote) === base) return keep(local);
  if (!local || !remote) return keep(local ?? remote);
  const done = (w: Workout) => completedSets(w).length;
  if (local.id === remote.id) return keep(done(remote) > done(local) ? remote : local);
  if (remote.editing || saved(remote) || !done(remote)) return keep(local);
  const { plan: _plan, swaps: _swaps, past: _past, ...workout } = remote;
  return keep(local, [...workouts, { ...workout, sets: remote.sets.filter((s) => s.done) }]);
}

/** Gộp thay đổi của máy này và của server kể từ lần đồng bộ `base`. */
export function mergeData(local: AppData, remote: AppData, base: Snapshot): AppData {
  const merged: Json = {};
  const mine = local as unknown as Json;
  const theirs = remote as unknown as Json;
  for (const key of new Set([...Object.keys(theirs), ...Object.keys(mine)])) {
    const before = base.parts[key];
    const a = split(key, mine[key]);
    const b = split(key, theirs[key]);
    if (!a || !b) {
      const old = typeof before === 'string' ? before : undefined;
      merged[key] = pick(mine[key], theirs[key], old);
      continue;
    }
    const old = typeof before === 'object' ? before : {};
    const items = [...new Set([...a.keys(), ...b.keys()])].flatMap((id) => {
      const item = pick(a.get(id), b.get(id), old[id]);
      return item === undefined ? [] : [[id, item] as const];
    });
    if (Array.isArray(theirs[key])) merged[key] = items.map(([, item]) => item);
    else if (items.length || theirs[key]) merged[key] = Object.fromEntries(items);
  }
  const result = merged as unknown as AppData;
  result.supplements = result.supplements.map((s) => {
    const now = local.supplements.find((x) => x.id === s.id);
    const there = remote.supplements.find((x) => x.id === s.id);
    const before = base.left[s.id];
    if (!now || !there || before === undefined) return s;
    const left = Math.min(s.total, Math.max(0, there.left + now.left - before));
    return { ...s, left: Math.round(left * 100) / 100 };
  });
  const draft = typeof base.parts.draft === 'string' ? base.parts.draft : hash(null);
  return { ...result, ...mergeDraft(result.workouts, local.draft, remote.draft, draft) };
}
