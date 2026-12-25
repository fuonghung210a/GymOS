import type { Lift, MuscleLoad } from './insights';
import { median, sum } from './math';

// So nhóm cơ của một người với chính các nhóm khác của họ, theo tốc độ tiến bộ chứ không theo số
// kg: tạ của mỗi bài, mỗi máy khác nhau nên đặt cạnh nhau không nói lên gì.

export interface MuscleState extends MuscleLoad {
  /** Sức tăng giảm trong tối đa 4 tuần, phần trăm; null khi chưa bài nào đủ buổi. */
  pace: number | null;
  /** Mức thường gặp của các nhóm còn lại; null khi còn quá ít nhóm để so. */
  others: number | null;
  /** Không tiến mà các nhóm khác thì có. */
  behind: boolean;
}

/** Ít nhóm hơn thì không có mức chung để so. */
export const MIN_GROUPS = 3;
/** Kém các nhóm khác ít hơn chừng này thì coi là dao động bình thường. */
const MARGIN = 2.5;
/** Vẫn tăng chừng này thì là chậm hơn, chưa phải tụt lại. */
const STILL_GROWING = 1;
/** Số set mỗi tuần cho một nhóm cơ, khoảng thường được khuyên khi muốn tăng cơ. */
export const WEEKLY_SETS = [10, 20] as const;

/** Dưới khoảng nên đạt thì việc đầu tiên nên làm là thêm set. */
export const isFew = (m: MuscleLoad) => m.weekly < WEEKLY_SETS[0];

/** Các bài đủ buổi để so, xếp theo nhóm cơ chính. */
export function comparable(lifts: Lift[]) {
  const groups = new Map<string, Lift[]>();
  for (const l of lifts)
    if (l.status !== 'new' && l.pace !== null)
      groups.set(l.exercise.group, [...(groups.get(l.exercise.group) ?? []), l]);
  return groups;
}

export function compareMuscles(load: MuscleLoad[], lifts: Lift[]): MuscleState[] {
  const groups = comparable(lifts);
  // Bài tập nhiều buổi thì đáng tin hơn nên nặng ký hơn.
  const paces = new Map(
    [...groups].map(([group, own]) => [
      group,
      sum(own.map((l) => l.pace! * l.sessions.length)) / sum(own.map((l) => l.sessions.length)),
    ]),
  );
  return load.map((m) => {
    const pace = paces.get(m.group) ?? null;
    const rest = [...paces].filter(([group]) => group !== m.group).map(([, value]) => value);
    const others = rest.length >= MIN_GROUPS - 1 ? median(rest) : null;
    const moreWork = groups.get(m.group)?.some((l) => l.workGain !== undefined) ?? false;
    return {
      ...m,
      pace,
      others,
      behind:
        pace !== null &&
        others !== null &&
        !moreWork &&
        pace < STILL_GROWING &&
        pace <= others - MARGIN,
    };
  });
}
