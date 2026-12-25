import { Card, Empty } from '@/components/ui';
import { fmt } from '@/lib/format';
import { signed } from '@/lib/insights';
import { isFew, WEEKLY_SETS, type MuscleState } from '@/lib/muscleCompare';

const [MIN, MAX] = WEEKLY_SETS;

/** Số set mỗi tuần của từng nhóm cơ trên khoảng nên đạt, cạnh mức tiến bộ của nhóm đó. */
export function MuscleRange({ muscles }: { muscles: MuscleState[] }) {
  const top = Math.max(MAX * 1.2, ...muscles.map((m) => m.weekly));
  const at = (sets: number) => `${(sets / top) * 100}%`;
  const behind = muscles.filter((m) => m.behind);
  const compared = muscles.some((m) => m.pace !== null && m.others !== null);
  return (
    <Card
      title="So các nhóm cơ"
      sub={`Số set mỗi tuần và sức tăng giảm trong 4 tuần. Vùng sáng là ${MIN} đến ${MAX} set, khoảng hay được khuyên để tăng cơ.`}
    >
      {!muscles.length && <Empty>Chưa có buổi tập nào trong 4 tuần qua.</Empty>}
      {compared && (
        <p className="ranges-note">
          {behind.length
            ? `Đang tụt lại: ${behind.map((m) => `${m.group} (${isFew(m) ? 'tập còn ít' : 'tập đủ set'})`).join(', ')}.`
            : 'Chưa thấy nhóm cơ nào tụt lại so với các nhóm khác.'}
        </p>
      )}
      {muscles.length > 0 && (
        <div className="ranges-head" aria-hidden="true">
          <span>Set</span>
          <span>Sức</span>
        </div>
      )}
      <dl className="ranges">
        {muscles.map(({ group, weekly, pace, behind }) => (
          <div key={group}>
            <dt>{group}</dt>
            <dd className="bar">
              <i className="zone" style={{ left: at(MIN), width: at(MAX - MIN) }} />
              <i className={weekly < MIN * 0.7 ? 'low' : ''} style={{ width: at(weekly) }} />
            </dd>
            <dd aria-label={`${fmt(weekly)} set mỗi tuần`}>{fmt(weekly)}</dd>
            <dd
              className={behind ? 'warn' : pace === null ? 'muted' : pace >= 1 ? 'pos' : ''}
              aria-label={pace === null ? 'Sức: chưa đủ buổi' : `Sức ${signed(pace)}%`}
            >
              {pace === null ? '—' : `${signed(pace)}%`}
            </dd>
          </div>
        ))}
      </dl>
      {muscles.length > 0 && (
        <p className="footnote">
          Set gián tiếp, ví dụ tay sau khi đẩy ngực, tính bằng nửa set. Sức gộp từ các bài tập chính
          của nhóm đó; “—” là chưa bài nào đủ 3 buổi trải trên 10 ngày. Tụt lại là so với các nhóm
          khác của chính bạn.
        </p>
      )}
    </Card>
  );
}
