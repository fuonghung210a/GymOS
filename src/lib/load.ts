import type { Exercise, ExerciseKind, WorkoutSet } from '@/types';

/** Phần thông tin của bài đủ để biết số kg đã ghi có nghĩa gì. */
export type Loadable = Pick<Exercise, 'kind'> &
  Partial<Pick<Exercise, 'name' | 'equipment' | 'group' | 'pattern'>>;

const namedAssisted = (name = '') => /\bassisted\b|trợ lực/i.test(name.normalize('NFC'));

/**
 * Bài trợ lực, ví dụ Assisted Pull-up, Assisted Dip: số kg là phần được đỡ, nên càng ít càng khó.
 * Bài tự tạo thì nhận theo tên, dù chọn dụng cụ gì.
 */
export const isAssisted = (e: Loadable) =>
  e.kind === 'bodyweight' && (e.equipment === 'Máy' || namedAssisted(e.name));

/** Bài tên Assisted mà để cách tính "theo mức tạ" thì càng được đỡ nhiều lại càng tính là khoẻ. */
export const kindFor = (name: string, kind: ExerciseKind = 'weight'): ExerciseKind =>
  kind === 'weight' && namedAssisted(name) ? 'bodyweight' : kind;

/** Tên của ô kg, theo cách tính của bài. */
export const loadLabel = (e: Loadable) =>
  isAssisted(e) ? 'Kg trợ lực' : (e.kind ?? 'weight') === 'weight' ? 'Kg' : 'Kg đeo thêm';

const BIG_LEG_MOVES = new Set(['Squat', 'Hip hinge', 'Hip extension']);

/**
 * Nên thêm bao nhiêu kg khi đã đủ sức: bài nhỏ và tạ nhẹ thêm ít, bài chân nặng thêm khoảng 5%.
 * Chỉ trả về mức bánh tạ, tạ đơn hay chốt máy thường có.
 */
export function loadStep(e: Loadable, weight: number) {
  if (e.equipment === 'Tạ đơn') {
    if (!Number.isInteger(weight)) return 2.5;
    return weight < 10 ? 1 : weight % 5 === 0 ? 2.5 : 2;
  }
  const small = e.equipment === 'Cáp' || e.equipment === 'Máy';
  if (small && !isAssisted(e) && weight < 20) return 1.25;
  if (BIG_LEG_MOVES.has(e.pattern ?? '') && e.group !== 'Lưng')
    return weight >= 200 ? 10 : weight >= 100 ? 5 : 2.5;
  return 2.5;
}

/** Set này hơn mọi set trước của một bài dùng sức nặng cơ thể: không set nào vừa nặng vừa nhiều lần bằng. */
export const beatsAll = (set: WorkoutSet, before: WorkoutSet[], e: Loadable) => {
  const load = (s: WorkoutSet) => (isAssisted(e) ? -s.weight : s.weight);
  return before.every((s) => load(s) < load(set) || s.reps < set.reps);
};
