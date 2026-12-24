import { useState } from 'react';
import { Card, Empty, Tabs } from '@/components/ui';
import { WEEKDAYS } from '@/data/constants';
import { dateLabel, weekdayOf } from '@/lib/date';
import { fmt } from '@/lib/format';
import { nutrientsByDay } from '@/lib/stats';
import { useData } from '@/store/data';
import { setUi } from '@/store/ui';

const VIEWS = [
  ['kcal', 'Calo'],
  ['p', 'Đạm'],
] as const;

/** 7 ngày tới ngày đang xem, so với mục tiêu. Chạm vào cột để mở ngày đó. */
export function WeekCard({ date }: { date: string }) {
  const data = useData();
  const [view, setView] = useState<'kcal' | 'p'>('kcal');
  const days = nutrientsByDay(data, date, 7);
  const goal = view === 'kcal' ? data.goals.kcal : data.goals.protein;
  const unit = view === 'kcal' ? 'kcal' : 'g';
  const values = days.map((d) => d.total?.[view] ?? 0);
  const logged = days.filter((d) => d.total);
  const average = values.reduce((a, b) => a + b, 0) / (logged.length || 1);
  const top = Math.max(goal, ...values, 1) * 1.1;

  return (
    <Card title="7 ngày qua" sub={`Đường kẻ là mục tiêu ${fmt(goal)} ${unit} mỗi ngày`}>
      <Tabs options={VIEWS} value={view} onChange={setView} />
      {logged.length ? (
        <>
          <div className="week-bars">
            <div className="week-goal" style={{ bottom: `${(goal / top) * 100}%` }} />
            {days.map((d, i) => (
              <button
                key={d.date}
                type="button"
                aria-label={`${dateLabel(d.date)}: ${d.total ? `${fmt(values[i])} ${unit}` : 'không ghi'}`}
                aria-pressed={d.date === date}
                onClick={() => setUi({ nutritionDate: d.date })}
              >
                <span style={{ height: `${(values[i] / top) * 100}%` }} />
              </button>
            ))}
          </div>
          <div className="week-labels" aria-hidden="true">
            {days.map((d, i) => (
              <span key={d.date}>
                {WEEKDAYS.find(([w]) => w === weekdayOf(d.date))![2]}
                <b>{d.total ? fmt(values[i]) : '–'}</b>
              </span>
            ))}
          </div>
          <p className="subtext">
            Trung bình {fmt(average)} {unit}, tính trên {logged.length} ngày có ghi.
          </p>
        </>
      ) : (
        <Empty>Chưa ghi bữa nào trong 7 ngày này.</Empty>
      )}
    </Card>
  );
}
