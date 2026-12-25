import { useState } from 'react';
import { Card, Empty } from '@/components/ui';
import { gainText, journey, type Lift, type LiftStatus } from '@/lib/insights';

const STATUS: Record<LiftStatus, { text: string; className: string }> = {
  up: { text: 'Đang lên', className: 'pos' },
  flat: { text: 'Đứng yên', className: '' },
  down: { text: 'Đang giảm', className: 'warn' },
  new: { text: 'Chưa đủ buổi', className: 'muted' },
};
const SHORT = 6;

/** Sức của từng bài: set tốt nhất buổi đầu và buổi cuối, cùng xu hướng của cả các buổi ở giữa. */
export function LiftTable({
  lifts,
  title = 'Từng bài trong 6 tuần',
  sub = 'So set tốt nhất, gộp mức tạ và số lần. Sức giữ nguyên mà tập được nhiều hơn cũng là đang lên.',
  empty = 'Chưa có buổi tập nào trong 6 tuần qua.',
}: {
  lifts: Lift[];
  title?: string;
  sub?: string;
  empty?: string;
}) {
  const [all, setAll] = useState(false);
  return (
    <Card title={title} sub={sub}>
      {!lifts.length && <Empty>{empty}</Empty>}
      <ul className="lifts">
        {(all ? lifts : lifts.slice(0, SHORT)).map((l) => {
          const { text, className } = STATUS[l.status];
          return (
            <li key={l.exercise.id || l.exercise.name}>
              <b>{l.exercise.name}</b>
              <span className={className}>
                {text}
                {l.status !== 'new' && ` ${gainText(l)}`}
              </span>
              <small>
                {journey(l)}, {l.sessions.length} buổi
              </small>
            </li>
          );
        })}
      </ul>
      {lifts.length > SHORT && (
        <button type="button" className="link more-days" onClick={() => setAll(!all)}>
          {all ? 'Thu gọn' : `Xem cả ${lifts.length} bài`}
        </button>
      )}
    </Card>
  );
}
