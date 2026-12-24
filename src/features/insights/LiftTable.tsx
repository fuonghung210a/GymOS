import { useState } from 'react';
import { Card, Empty } from '@/components/ui';
import { dateLabel } from '@/lib/date';
import { fmt } from '@/lib/format';
import type { Lift, LiftStatus } from '@/lib/insights';
import { setLabel } from '@/lib/stats';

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
  sub = 'Set tốt nhất, gộp cả mức tạ lẫn số lần',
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
          const first = l.sessions[0];
          const last = l.sessions.at(-1)!;
          const { text, className } = STATUS[l.status];
          return (
            <li key={l.exercise.id || l.exercise.name}>
              <b>{l.exercise.name}</b>
              <span className={className}>
                {text}
                {l.status !== 'new' && ` ${l.change > 0 ? '+' : ''}${fmt(l.change, 1)}%`}
              </span>
              <small>
                {l.sessions.length > 1
                  ? `${setLabel(first.set)} (${dateLabel(first.date)}) đến ${setLabel(last.set)} (${dateLabel(last.date)})`
                  : `${setLabel(last.set)} (${dateLabel(last.date)})`}
                , {l.sessions.length} buổi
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
