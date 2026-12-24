import { LineChart } from '@/components/LineChart';
import { MusclePanel } from '@/components/MusclePanel';
import { Card, PageHeader, ProgressBar, Stat, Tabs } from '@/components/ui';
import { MUSCLE_GROUPS } from '@/data/constants';
import { AdviceCard } from '@/features/ai/AiCards';
import { estimateMax } from '@/lib/coach';
import { fmt } from '@/lib/format';
import {
  bestOf,
  completedSets,
  findExercise,
  kindOf,
  METRICS,
  progression,
  rankMuscles,
  trainingSummary,
} from '@/lib/stats';
import { useData } from '@/store/data';
import { setUi, useUi } from '@/store/ui';

const PERIODS = [7, 14, 30, 90].map((d) => [d, `${d} ngày`] as const);

export function AnalyticsPage() {
  const data = useData();
  const period = useUi((s) => s.period);
  const selected = useUi((s) => s.selectedExercise);
  const { workouts, sets, volume, muscles } = trainingSummary(data, period);
  const ranked = rankMuscles(muscles);
  const maxDirect = Math.max(1, ...ranked.map(([, v]) => v.direct));
  const exercise = findExercise(data.exercises, selected);
  const metric = METRICS[kindOf(exercise)];
  const allSets = data.workouts.flatMap(completedSets);
  const best = bestOf(allSets, exercise);
  const oneRepMax =
    kindOf(exercise) === 'weight' ? estimateMax(allSets.filter((s) => s.ex === selected)) : 0;
  const trainedIds = new Set(allSets.map((s) => s.ex));
  const trained = data.exercises.filter((e) => trainedIds.has(e.id));
  const others = data.exercises.filter((e) => !trainedIds.has(e.id) && !e.hidden);

  return (
    <>
      <PageHeader title="Phân tích tập luyện" />
      <Tabs options={PERIODS} value={period} onChange={(d) => setUi({ period: d })} />
      <div className="stats">
        <Stat label="Buổi tập" value={workouts.length} hint={`Trong ${period} ngày`} />
        <Stat label="Tổng set" value={sets.length} hint="Set hoàn thành" />
        <Stat label="Tổng tạ nâng" value={fmt(volume)} unit="kg" hint="Tạ × reps" />
        <Stat
          label="Nhóm cơ đã tập"
          value={ranked.filter(([, v]) => v.direct > 0).length}
          unit={`/ ${MUSCLE_GROUPS.length}`}
          hint="Set trực tiếp"
        />
      </div>
      <AdviceCard
        topic="analytics"
        title="AI phân tích nhóm cơ"
        scope={`${period} ngày`}
        days={period}
        intro="Tìm nhóm cơ còn thiếu, bài đang chững và gợi ý bài nên thêm từ thư viện."
      />
      <div className="grid equal">
        <Card title="Bản đồ cơ" sub="Theo số set">
          <MusclePanel volume={muscles} />
        </Card>
        <Card title="Sức mạnh theo bài" sub="Tất cả lịch sử ghi nhận">
          <select
            aria-label="Bài tập"
            value={selected}
            onChange={(e) => setUi({ selectedExercise: e.target.value })}
          >
            {[
              { label: 'Đã tập', items: trained },
              { label: 'Chưa có dữ liệu', items: others },
            ].map((g) => (
              <optgroup key={g.label} label={g.label}>
                {g.items.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.name}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
          <div className="between" style={{ marginTop: 12 }}>
            <span className="metric">
              {best ? fmt(best, 2) : '—'} {metric.unit}
            </span>
            <span className="chip">Kỷ lục</span>
          </div>
          <LineChart data={progression(data.workouts, exercise)} unit={metric.unit} />
          <p className="footnote">
            {metric.label}
            {oneRepMax > 0 &&
              `. 1RM ước tính khoảng ${fmt(oneRepMax)} kg, tính từ set tối đa 12 reps`}
            .
          </p>
        </Card>
      </div>
      <Card title="Volume theo nhóm cơ" sub="Set trực tiếp và gián tiếp được đếm riêng">
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Nhóm cơ</th>
                <th>Trực tiếp</th>
                <th>Gián tiếp</th>
                <th>Phân bổ</th>
              </tr>
            </thead>
            <tbody>
              {ranked.map(([group, v]) => (
                <tr key={group}>
                  <td>{group}</td>
                  <td>{v.direct}</td>
                  <td>{v.indirect}</td>
                  <td style={{ width: '35%' }}>
                    <ProgressBar value={v.direct} goal={maxDirect} color="var(--muscle-high)" />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </>
  );
}
