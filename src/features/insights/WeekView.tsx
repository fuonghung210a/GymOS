import { useMemo, useState } from 'react';
import { Card, Empty, IconButton, Stat } from '@/components/ui';
import { dateLabel, shiftDate } from '@/lib/date';
import { fmt } from '@/lib/format';
import { hoursLabel } from '@/lib/readiness';
import { latestWeek, liftCounts, mondayOf, weekOf, type WeekSummary } from '@/lib/week';
import { useData } from '@/store/data';
import { useUi } from '@/store/ui';
import { FindingList } from './FindingList';
import { LiftTable } from './LiftTable';

/** "+0,3 kg so với tuần trước"; chênh quá nhỏ thì nói thẳng là như cũ. */
const versus = (change: number | null, text: (size: number) => string, least: number) =>
  change === null
    ? ''
    : Math.abs(change) < least
      ? 'ngang tuần trước'
      : `${change > 0 ? '+' : '−'}${text(Math.abs(change))} so với tuần trước`;

const hint = (...parts: string[]) => parts.filter(Boolean).join(', ');

function WeekStats({ week, proteinGoal }: { week: WeekSummary; proteinGoal: number }) {
  const { food, weight, sleep } = week;
  return (
    <div className="stats">
      <Stat
        label="Buổi tập"
        value={week.workouts}
        unit={week.planned ? `/ ${week.planned} theo lịch` : undefined}
        hint={week.sets ? `${week.sets} set, ${fmt(week.volume)} kg` : 'Chưa tập buổi nào'}
      />
      <Stat
        label="Đạm mỗi ngày"
        value={food ? fmt(food.protein) : '—'}
        unit={food ? (proteinGoal > 0 ? `/ ${fmt(proteinGoal)}g` : 'g') : undefined}
        hint={
          !food
            ? 'Chưa có ngày nào ghi đủ bữa'
            : proteinGoal > 0
              ? `Đạt ${food.reached}/${food.days} ngày ghi đủ bữa`
              : `${food.days} ngày ghi đủ bữa`
        }
      />
      <Stat
        label="Cân nặng"
        value={weight ? fmt(weight.average, 1) : '—'}
        unit={weight ? 'kg' : undefined}
        hint={
          weight
            ? hint(
                `${weight.count} lần cân`,
                versus(weight.change, (v) => `${fmt(v, 1)} kg`, 0.05),
              )
            : 'Tuần này chưa cân'
        }
      />
      <Stat
        label="Giấc ngủ"
        value={sleep ? hoursLabel(sleep.average) : '—'}
        hint={
          sleep
            ? hint(
                `${sleep.nights} đêm`,
                sleep.short ? `${sleep.short} đêm dưới 6h30` : '',
                versus(sleep.change, hoursLabel, 0.1),
              )
            : 'Chưa có giờ ngủ'
        }
      />
    </div>
  );
}

/** Một tuần nhìn lại: tập, ăn, cân nặng, giấc ngủ, rồi một hai việc cho tuần sau. */
export function WeekView() {
  const data = useData();
  const day = useUi((s) => s.day);
  const [monday, setMonday] = useState(() => latestWeek(day));
  const week = useMemo(() => weekOf(data, monday, day), [data, monday, day]);
  const { up, flat, down } = week.lifts;

  return (
    <div>
      <div className="date-nav week-nav">
        <IconButton
          icon="left"
          label="Tuần trước"
          onClick={() => setMonday(shiftDate(monday, -7))}
        />
        <h2>
          {dateLabel(week.from)} đến {dateLabel(week.to)}
          {!week.finished && <small>tính tới hôm nay</small>}
        </h2>
        <IconButton
          icon="right"
          label="Tuần sau"
          disabled={monday >= mondayOf(day)}
          onClick={() => setMonday(shiftDate(monday, 7))}
        />
      </div>
      {week.empty ? (
        <Empty>Tuần này chưa ghi buổi tập, bữa ăn, cân nặng hay giấc ngủ nào.</Empty>
      ) : (
        <>
          <WeekStats week={week} proteinGoal={data.goals.protein} />
          <Card title={week.finished ? 'Việc cho tuần kế tiếp' : 'Việc cho tuần tới'}>
            {week.todos.length ? (
              <FindingList items={week.todos} wide />
            ) : (
              <p className="muted readiness-empty">
                Chưa thấy gì cần sửa. Giữ nguyên cách tập và ăn, và ghi đều để tuần sau so được.
              </p>
            )}
          </Card>
          <LiftTable
            lifts={[...up, ...flat, ...down, ...week.lifts.new]}
            title="Các bài đã tập trong tuần"
            sub={`${liftCounts(week) || 'Chưa bài nào đủ buổi để so'}. Xu hướng tính từ 6 tuần gần nhất.`}
            empty="Tuần này chưa tập bài nào."
          />
        </>
      )}
    </div>
  );
}
