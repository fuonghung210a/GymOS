import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { Card, PageHeader } from '@/components/ui';
import { AdviceCard, CoachCard } from '@/features/ai/AiCards';
import { insightsOf } from '@/lib/insights';
import { useData } from '@/store/data';
import { useUi } from '@/store/ui';
import { FindingList } from './FindingList';
import { LiftTable } from './LiftTable';
import { MuscleRange } from './MuscleRange';

/** Nhiều việc một lúc thì không làm được việc nào: chỉ đưa ba việc đáng làm nhất lên đầu. */
const TOP = 3;

export function InsightsPage() {
  const data = useData();
  const day = useUi((s) => s.day);
  const [more, setMore] = useState(false);
  const { findings, lifts, muscles, gaps } = useMemo(() => insightsOf(data, day), [data, day]);
  const todo = findings.filter((f) => f.tone === 'act');
  const good = findings.filter((f) => f.tone === 'good');
  const rest = [...todo.slice(TOP), ...findings.filter((f) => f.tone === 'note')];

  return (
    <>
      <PageHeader title="Nhận xét" sub="Từ nhật ký 4 đến 6 tuần gần nhất, tính ngay trên máy" />
      {data.demo && (
        <p className="price-note">
          Đang là dữ liệu minh hoạ, nên nhận xét còn ít và chỉ để xem thử.
        </p>
      )}
      <Card
        title={
          todo.length
            ? 'Nên làm trước'
            : gaps.length
              ? 'Chưa đủ dữ liệu để kết luận'
              : 'Chưa thấy gì cần sửa'
        }
      >
        {todo.length ? (
          <FindingList items={todo.slice(0, TOP)} wide />
        ) : (
          <p className="muted readiness-empty">
            {gaps.length
              ? 'Mục “Ghi thêm để biết nhiều hơn” ở dưới nói rõ cần ghi gì.'
              : 'Các chỉ số đều ổn. Giữ nguyên cách tập và ăn hiện tại.'}
          </p>
        )}
      </Card>
      <div className="grid equal">
        <div>
          {rest.length > 0 && (
            <Card title="Để ý thêm">
              <FindingList items={more ? rest : rest.slice(0, TOP)} />
              {rest.length > TOP && (
                <button type="button" className="link more-days" onClick={() => setMore(!more)}>
                  {more ? 'Thu gọn' : `Xem thêm ${rest.length - TOP} nhận xét`}
                </button>
              )}
            </Card>
          )}
          <LiftTable lifts={lifts} />
        </div>
        <div>
          {good.length > 0 && (
            <Card title="Đang tốt, giữ nguyên">
              <FindingList items={good} />
            </Card>
          )}
          <MuscleRange muscles={muscles} />
        </div>
      </div>
      {gaps.length > 0 && (
        <Card title="Ghi thêm để biết nhiều hơn">
          <ul className="gaps">
            {gaps.map((g) => (
              <li key={g.need}>
                <Link to={g.link}>{g.need}</Link>
                <span>để biết {g.unlocks}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}
      <div className="grid equal">
        <AdviceCard
          topic="insights"
          title="AI nối các nhận xét lại"
          scope="14 ngày"
          intro="AI đọc các nhận xét ở trên cùng nhật ký và ghi chú của bạn, rồi chỉ ra điều gì kéo theo điều gì và nên làm gì trước."
        />
        <CoachCard />
      </div>
      <p className="footnote">
        Các khoảng khuyên dùng là mức tham khảo chung cho người khoẻ mạnh, không thay cho tư vấn của
        huấn luyện viên hay bác sĩ.
      </p>
    </>
  );
}
