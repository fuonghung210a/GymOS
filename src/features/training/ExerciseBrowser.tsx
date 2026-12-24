import { useMemo, useState, type ReactNode } from 'react';
import { Button, Empty } from '@/components/ui';
import { EQUIPMENT, MUSCLE_GROUPS } from '@/data/constants';
import { search } from '@/lib/search';
import { byDateDesc, countUsage } from '@/lib/stats';
import { useData } from '@/store/data';
import type { Exercise } from '@/types';

const PAGE = 20;

/** Ô tìm, bộ lọc và danh sách bài tập; mỗi nơi dùng tự quyết định một hàng trông thế nào. */
export function ExerciseBrowser({
  row,
  hidden = false,
}: {
  row: (e: Exercise) => ReactNode;
  hidden?: boolean;
}) {
  const exercises = useData((d) => d.exercises);
  const workouts = useData((d) => d.workouts);
  const [query, setQuery] = useState('');
  const [group, setGroup] = useState('');
  const [equipment, setEquipment] = useState('');
  const [limit, setLimit] = useState(PAGE);

  // Đếm theo buổi, không theo set, trong các buổi gần đây.
  const usage = useMemo(
    () =>
      countUsage(
        byDateDesc(workouts)
          .slice(0, 30)
          .flatMap((w) => [...new Set(w.sets.map((s) => s.ex))]),
      ),
    [workouts],
  );
  const matches = search(
    exercises.filter(
      (e) =>
        Boolean(e.hidden) === hidden &&
        (!group || e.group === group) &&
        (!equipment || e.equipment === equipment),
    ),
    query,
    (e) => `${e.group} ${e.secondary} ${e.pattern} ${e.equipment ?? ''}`,
    usage,
  );

  return (
    <div className="browser">
      <input
        type="search"
        aria-label="Tìm bài tập"
        placeholder="Tìm bài tập, nhóm cơ..."
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setLimit(PAGE);
        }}
        onKeyDown={(e) => e.key === 'Enter' && e.preventDefault()}
      />
      <div className="filters">
        <select aria-label="Nhóm cơ" value={group} onChange={(e) => setGroup(e.target.value)}>
          <option value="">Mọi nhóm cơ</option>
          {MUSCLE_GROUPS.map((g) => (
            <option key={g}>{g}</option>
          ))}
        </select>
        <select
          aria-label="Dụng cụ"
          value={equipment}
          onChange={(e) => setEquipment(e.target.value)}
        >
          <option value="">Mọi dụng cụ</option>
          {EQUIPMENT.map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
      </div>
      <div>{matches.slice(0, limit).map(row)}</div>
      {!matches.length && <Empty>Không tìm thấy bài tập.</Empty>}
      {matches.length > limit && (
        <Button variant="ghost" onClick={() => setLimit(limit + PAGE)}>
          Xem thêm ({matches.length - limit})
        </Button>
      )}
    </div>
  );
}

export const describeExercise = (e: Exercise) =>
  [e.group, e.secondary && `phụ: ${e.secondary}`, e.equipment].filter(Boolean).join(' · ');
