import { Link } from 'react-router';
import type { Finding } from '@/lib/insights';

const PLACES: Record<string, string> = {
  '/analytics': 'Xem phân tích',
  '/training': 'Mở Tập luyện',
  '/nutrition': 'Mở nhật ký ăn',
  '/economics': 'Xem cách bù rẻ nhất',
  '/settings': 'Mở Cài đặt',
  '/recovery': 'Xem đau mỏi',
  '/recovery/sleep': 'Xem giấc ngủ',
  '/recovery/heart': 'Xem nhịp tim',
  '/recovery/body': 'Xem cân nặng, InBody',
};

/** Mỗi nhận xét gồm kết luận, số liệu làm bằng chứng và việc nên làm. */
export const FindingList = ({ items, wide }: { items: Finding[]; wide?: boolean }) => (
  <ul className={wide ? 'findings wide' : 'findings'}>
    {items.map((f) => (
      <li key={f.id}>
        <div>
          <div className="between">
            <h3>{f.title}</h3>
            <small>{f.area}</small>
          </div>
          <p>{f.evidence}</p>
        </div>
        <div>
          {f.action && <p className="todo">{f.action}</p>}
          {f.link && (
            <Link className="link" to={f.link}>
              {PLACES[f.link]}
            </Link>
          )}
        </div>
      </li>
    ))}
  </ul>
);
