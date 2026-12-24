import { useMemo } from 'react';
import { Card } from '@/components/ui';
import { fmt } from '@/lib/format';
import { MIN_SESSIONS, sorenessPattern } from '@/lib/soreness';
import { useData } from '@/store/data';
import { useUi } from '@/store/ui';

const days = (n: number) => `${fmt(n, 1)} ngày`;

/** Mỗi nhóm cơ nên tập lại sau mấy ngày, và bài nào hay làm mỏi lâu, rút từ các lần đã chấm. */
export function SorenessCard() {
  const workouts = useData((d) => d.workouts);
  const exercises = useData((d) => d.exercises);
  const recovery = useData((d) => d.recovery);
  const day = useUi((s) => s.day);
  const pattern = useMemo(
    () => sorenessPattern({ workouts, exercises, recovery }, day),
    [workouts, exercises, recovery, day],
  );
  const { muscles, pending } = pattern;

  return (
    <Card
      title="Cơ nào lâu hồi phục"
      sub="Từ điểm đau mỏi bạn chấm các hôm sau khi tập, trong 90 ngày"
    >
      {muscles.length > 0 ? (
        <ul className="lifts">
          {muscles.map((m) => (
            <li key={m.group}>
              <b>{m.group}</b>
              <span>
                tập lại sau {m.atLeast && 'ít nhất '}
                {days(m.restDays)}
              </span>
              <small>
                {m.sessions} buổi, lúc đau nhất thường {m.peak}/10
                {m.atLeast && '. Hay ngừng chấm khi còn đau, chấm tới lúc hết thì sát hơn'}
              </small>
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted readiness-empty">
          Hôm sau buổi tập, chấm đau mỏi cho nhóm cơ vừa tập, tiếp tục tới khi hết đau. Đủ{' '}
          {MIN_SESSIONS} buổi thì app cho biết nhóm đó nên nghỉ mấy ngày.
        </p>
      )}
      {pattern.exercises.map((x) => (
        <p className="note" key={x.group + x.exercises[0].id}>
          <b>{x.exercises.map((e) => e.name).join(' và ')}</b> hay làm {x.group.toLowerCase()} mỏi
          lâu: đau {days(x.withDays)} khi có, {days(x.withoutDays)} khi không có.
        </p>
      ))}
      {pending.length > 0 && (
        <p className="footnote">
          Chưa đủ buổi: {pending.map((p) => `${p.group} ${p.sessions}/${MIN_SESSIONS}`).join(', ')}.
        </p>
      )}
    </Card>
  );
}
