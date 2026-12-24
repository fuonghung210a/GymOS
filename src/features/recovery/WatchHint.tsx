import { Link } from 'react-router';
import { Card } from '@/components/ui';
import { useData } from '@/store/data';

/** Chỗ trống của số liệu từ đồng hồ: nói rõ vì sao chưa có và làm gì tiếp. */
export function WatchHint({ title, what }: { title: string; what: string }) {
  const connected = useData((d) => Boolean(d.health));
  return (
    <Card title={title}>
      <p className="muted">
        {connected
          ? `Chưa nhận được ${what}. Chạy phím tắt trên iPhone rồi mở lại GymOS, hoặc `
          : `Phần này hiện ${what} đo bằng đồng hồ. Để có số, `}
        <Link to="/settings">
          {connected ? 'xem lần gửi gần nhất trong Cài đặt' : 'kết nối Apple Health trong Cài đặt'}
        </Link>
        .
      </p>
    </Card>
  );
}
