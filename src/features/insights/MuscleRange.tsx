import { Card, Empty } from '@/components/ui';
import { fmt } from '@/lib/format';
import { WEEKLY_SETS, type MuscleLoad } from '@/lib/insights';

const [MIN, MAX] = WEEKLY_SETS;

/** Số set mỗi tuần của từng nhóm cơ, đặt trên khoảng nên đạt. */
export function MuscleRange({ muscles }: { muscles: MuscleLoad[] }) {
  const top = Math.max(MAX * 1.2, ...muscles.map((m) => m.weekly));
  const at = (sets: number) => `${(sets / top) * 100}%`;
  return (
    <Card
      title="Set mỗi tuần theo nhóm cơ"
      sub={`Trung bình 4 tuần gần nhất. Vùng sáng là ${MIN} đến ${MAX} set, khoảng hay được khuyên để tăng cơ.`}
    >
      {!muscles.length && <Empty>Chưa có buổi tập nào trong 4 tuần qua.</Empty>}
      <dl className="ranges">
        {muscles.map(({ group, weekly }) => (
          <div key={group}>
            <dt>{group}</dt>
            <dd>
              <i className="zone" style={{ left: at(MIN), width: at(MAX - MIN) }} />
              <i className={weekly < MIN * 0.7 ? 'low' : ''} style={{ width: at(weekly) }} />
            </dd>
            <dd>{fmt(weekly)}</dd>
          </div>
        ))}
      </dl>
      {muscles.length > 0 && (
        <p className="footnote">Set gián tiếp, ví dụ tay sau khi đẩy ngực, tính bằng nửa set.</p>
      )}
    </Card>
  );
}
