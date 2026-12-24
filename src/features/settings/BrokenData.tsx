import { useState } from 'react';
import { Button, Card, PageHeader } from '@/components/ui';
import { today } from '@/lib/date';
import { downloadText } from '@/lib/backup';
import { STORAGE_KEY } from '@/store/data';
import { BASE_KEY, META_KEY } from '@/store/sync';

/** Bản lưu hỏng gần nhất, giữ lại trên máy phòng khi tệp tải về bị lạc. */
const BROKEN_KEY = 'gymos-v1-broken';

/** Cất bản hỏng sang khoá khác rồi mở lại từ đầu. Trả về false nếu không cất được. */
function startOver(raw: string) {
  localStorage.removeItem(STORAGE_KEY);
  try {
    localStorage.setItem(BROKEN_KEY, raw);
  } catch {
    localStorage.setItem(STORAGE_KEY, raw);
    return false;
  }
  // Quên trạng thái đồng bộ: lần mở tới, máy đã đăng nhập sẽ lấy lại bản trên server.
  localStorage.removeItem(META_KEY);
  localStorage.removeItem(BASE_KEY);
  location.reload();
  return true;
}

/** Thay cho cả app khi không đọc được dữ liệu đã lưu. Chưa có gì bị xoá ở bước này. */
export function BrokenData({ raw }: { raw: string }) {
  const [problem, setProblem] = useState('');
  const save = () => downloadText(raw, `gymos-chua-doc-duoc-${today()}.json`);
  return (
    <main className="main broken-data">
      <PageHeader title="Chưa đọc được dữ liệu trên máy này" />
      <Card
        title="Dữ liệu của bạn chưa bị xoá"
        sub="App dừng lại để không ghi đè lên nó. Hãy thử lần lượt từng cách dưới đây."
      >
        <ol className="steps">
          <li>Tải lại trang. Nếu lỗi do bản app cũ thì tải lại một, hai lần là hết.</li>
          <li>Tải tệp dữ liệu về máy để giữ lại.</li>
          <li>
            Bắt đầu lại. Nếu bạn đã đăng nhập đồng bộ, app sẽ lấy lại bản gần nhất trên server;
            không thì app mở với dữ liệu mẫu và bạn nhập bản sao lưu ở Cài đặt.
          </li>
        </ol>
        <div className="actions">
          <Button variant="primary" onClick={() => location.reload()}>
            Tải lại trang
          </Button>
          <Button onClick={save}>Tải tệp dữ liệu</Button>
          <Button
            variant="danger"
            onClick={() => {
              if (!confirm('Bắt đầu lại? Bản đang lỗi vẫn được cất riêng trên máy này.')) return;
              if (!startOver(raw)) setProblem('Không cất được bản đang lỗi nên chưa đổi gì.');
            }}
          >
            Bắt đầu lại
          </Button>
        </div>
        {problem && (
          <p className="note warn" role="alert">
            {problem} Hãy tải tệp dữ liệu về trước, rồi báo lỗi này cho người làm app.
          </p>
        )}
      </Card>
    </main>
  );
}
