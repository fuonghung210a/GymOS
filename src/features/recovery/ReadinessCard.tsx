import { Link } from 'react-router';
import { Card, ProgressBar } from '@/components/ui';
import { adviceFor, readinessOn } from '@/lib/readiness';
import { useData } from '@/store/data';

const colorOf = (score: number) =>
  score >= 75 ? 'var(--plate-green)' : score >= 50 ? 'var(--plate-yellow)' : 'var(--plate-red)';

const Gauge = ({
  label,
  name,
  score,
  color = colorOf(score),
}: {
  label: string;
  name: string;
  score: number;
  color?: string;
}) => (
  <div>
    <dt>{label}</dt>
    <dd>
      <ProgressBar value={score} goal={100} color={color} />
    </dd>
    <dd>
      <b>{name}</b> {score}
    </dd>
  </div>
);

/**
 * Năng lượng và mức phục hồi ước tính từ giấc ngủ, không cần tự chấm gì. `brief` là bản gọn ở
 * trang Hôm nay, phần giải thích từng dấu hiệu nằm ở trang Phục hồi.
 */
export function ReadinessCard({ date, brief }: { date: string; brief?: boolean }) {
  const data = useData();
  const result = readinessOn(data, date);

  if (!result)
    return (
      <Card title="Chưa có giấc ngủ đêm qua">
        <p className="muted readiness-empty">
          {data.health
            ? 'Chạy phím tắt trên iPhone rồi mở lại GymOS, hoặc nhập số giờ ngủ ngay bên dưới.'
            : 'Nhập số giờ ngủ bên dưới là có đánh giá ngay.'}{' '}
          {!data.health && (
            <>
              Muốn sát hơn thì <Link to="/settings">kết nối Apple Health</Link> để lấy cả giai đoạn
              ngủ và nhịp tim.
            </>
          )}
        </p>
      </Card>
    );

  const { title, steps } = adviceFor(data, date, result);
  const { energy, recovery, factors, missing } = result;
  return (
    <Card
      title={title}
      sub={
        energy.own ? 'Tính từ giấc ngủ và cảm nhận bạn chấm' : 'Tính từ giấc ngủ, thang 0 đến 100'
      }
      action={
        brief && (
          <Link className="link" to="/recovery">
            Vì sao?
          </Link>
        )
      }
    >
      <div className={brief ? undefined : 'readiness'}>
        <div>
          <dl className="gauges">
            {/* Thang năng lượng gọi từ trên 60 là khoẻ, nên màu cũng đổi ở mức đó. */}
            <Gauge
              label="Năng lượng"
              name={energy.name}
              score={energy.score}
              color={colorOf(energy.score + (energy.score > 60 ? 15 : 0))}
            />
            <Gauge label="Phục hồi" {...recovery} />
          </dl>
          <ul className="steps">
            {steps.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
        </div>
        {!brief && (
          <dl className="factors">
            {factors.map((f) => (
              <div key={f.key}>
                <dt>
                  <i style={{ background: colorOf(f.score) }} />
                  {f.label}
                </dt>
                <dd>
                  <b>{f.value}</b> {f.note}
                </dd>
              </div>
            ))}
          </dl>
        )}
      </div>
      {!brief && (
        <p className="footnote">
          {missing.length > 0 && `Còn thiếu ${missing.join(' và ')}, có thêm thì sát hơn. `}
          Đây là ước tính từ đồng hồ và số bạn ghi, không phải chẩn đoán. Cơ thể thấy khác thì tin
          cơ thể.
        </p>
      )}
    </Card>
  );
}
