import { useState, type ReactNode } from 'react';
import { Modal } from '@/components/form';
import { Button, Card } from '@/components/ui';
import { HEALTH_DAYS } from '@/lib/health';
import { supabase, supabaseKey, supabaseUrl } from '@/lib/supabase';
import { useData } from '@/store/data';
import { connectHealth, disconnectHealth, savedHealthKey } from '@/store/health';
import { useSync } from '@/store/sync';
import { openModal, toast } from '@/store/ui';

function CopyRow({ label, value }: { label: string; value: string }) {
  const copy = () =>
    navigator.clipboard.writeText(value).then(
      () => toast(`Đã chép ${label}`),
      () => toast('Không chép được, hãy nhấn giữ để chọn chữ'),
    );
  return (
    <div className="copy-row">
      <span>{label}</span>
      <code>{value}</code>
      <Button small onClick={() => void copy()}>
        Chép
      </Button>
    </div>
  );
}

const Step = ({ title, children }: { title: string; children: ReactNode }) => (
  <li>
    <b>{title}</b>
    {children}
  </li>
);

function ShortcutGuide({ healthKey }: { healthKey: string }) {
  return (
    <Modal title="Tạo phím tắt trên iPhone" wide>
      <p className="muted">
        Chỉ làm một lần. Mở trang này ngay trên iPhone để chép cho tiện. Tên trong ngoặc là tên
        tiếng Anh; bản tiếng Việt có thể gọi hơi khác.
      </p>
      <ol className="guide">
        <Step title="Tạo phím tắt mới">
          <p>Mở app Phím tắt, bấm +, đặt tên “Giấc ngủ GymOS”.</p>
        </Step>
        <Step title="Thêm tác vụ Tìm mẫu sức khoẻ (Find Health Samples)">
          <p>
            Loại (Type): Giấc ngủ (Sleep). Thêm bộ lọc: Ngày bắt đầu (Start Date), trong vòng (is in
            the last) {HEALTH_DAYS} ngày. Tắt Giới hạn (Limit).
          </p>
        </Step>
        <Step title="Thêm Lặp lại với từng mục (Repeat with Each)">
          <p>Danh sách để lặp là kết quả của bước 2.</p>
        </Step>
        <Step title="Bên trong vòng lặp, thêm Văn bản (Text)">
          <p>
            Chèn biến Mục lặp lại (Repeat Item) ba lần, ngăn bằng dấu gạch đứng, cuối là dấu chấm
            phẩy:
          </p>
          <p className="guide-text">
            <mark>Ngày bắt đầu</mark>|<mark>Ngày kết thúc</mark>|<mark>Giá trị</mark>;
          </p>
          <p>
            Chạm vào từng biến để chọn: Start Date, End Date, Value. Với hai biến ngày, chọn Định
            dạng ngày (Date Format) là ISO 8601 và bật kèm giờ (Include ISO 8601 Time). iPhone tiếng
            Việt, đồng hồ 24 giờ thì để định dạng mặc định cũng được.
          </p>
        </Step>
        <Step title="Dưới Kết thúc lặp, thêm Kết hợp văn bản (Combine Text)">
          <p>Ghép Kết quả lặp lại (Repeat Results) bằng Dòng mới (New Lines).</p>
        </Step>
        <Step title="Thêm Lấy nội dung của URL (Get Contents of URL)">
          <CopyRow label="URL" value={`${supabaseUrl}/rest/v1/rpc/gymos_health_send`} />
          <p>Mở phần mở rộng, chọn Phương thức (Method): POST. Thêm một Tiêu đề (Header):</p>
          <CopyRow label="apikey" value={supabaseKey} />
          <p>Nội dung yêu cầu (Request Body): JSON, thêm hai trường kiểu Văn bản (Text):</p>
          <CopyRow label="key" value={healthKey} />
          <p>
            Trường thứ hai tên là <b>sleep</b>, giá trị là Văn bản đã kết hợp (Combined Text) của
            bước 5.
          </p>
        </Step>
        <Step title="Thêm Hiển thị thông báo (Show Notification)">
          <p>Nội dung là kết quả của bước 6. Có thể xoá tác vụ này khi mọi thứ đã chạy ổn.</p>
        </Step>
        <Step title="Bấm chạy thử">
          <p>
            Cho phép đọc Sức khoẻ và kết nối mạng. Khi hiện “GymOS đã nhận giấc ngủ”, mở lại GymOS
            là giờ ngủ được điền.
          </p>
        </Step>
        <Step title="Cho chạy tự động">
          <p>
            Phím tắt → Tự động hoá (Automation) → + → Ứng dụng (App) → chọn Mi Fitness, Đã đóng (Is
            Closed), Chạy ngay (Run Immediately), rồi chọn “Giấc ngủ GymOS”. Mỗi sáng bạn chỉ cần mở
            Mi Fitness cho đồng hồ đồng bộ rồi thoát ra.
          </p>
        </Step>
        <Step title="Thêm nhịp tim khi ngủ (không bắt buộc)">
          <p>
            Ngay dưới Kết thúc lặp, làm lại bước 2 đến 4 một lần nữa. Chỉ khác ở bước 2: Loại là
            Nhịp tim (Heart Rate), trong vòng 2 ngày, và để Nhóm theo (Group By) là Không (None).
          </p>
          <p>
            Khối Kết hợp văn bản của bước 5 giữ nguyên. Trong trường <b>sleep</b> của bước 6, chèn
            thêm Kết quả lặp lại của vòng thứ hai ngay sau Văn bản đã kết hợp.
          </p>
        </Step>
      </ol>
      <p className="footnote">
        Khoá “key” chỉ gửi được giấc ngủ và nhịp tim vào tài khoản của bạn, không đọc được dữ liệu.
        Vẫn đừng chia sẻ phím tắt này cho người khác.
      </p>
    </Modal>
  );
}

const timeFormat = new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeStyle: 'short' });

export function HealthCard() {
  const health = useData((d) => d.health);
  const userId = useSync((s) => s.userId);
  const [busy, setBusy] = useState(false);
  if (!supabase) return null;

  const run = async (task: () => Promise<void>) => {
    setBusy(true);
    try {
      await task();
    } catch (error) {
      console.warn('Apple Health', error);
      // PGRST202: Supabase chưa có hàm này.
      const missing = (error as { code?: string }).code === 'PGRST202';
      toast(
        missing
          ? 'Hãy chạy supabase/health.sql trong Supabase trước'
          : 'Không kết nối được, hãy thử lại',
      );
    } finally {
      setBusy(false);
    }
  };
  const openGuide = () => {
    const saved = savedHealthKey();
    if (health && saved) return openModal(<ShortcutGuide healthKey={saved} />);
    if (
      health &&
      !confirm('Máy này không lưu khoá. Tạo khoá mới? Phím tắt đang dùng khoá cũ sẽ ngừng chạy.')
    )
      return;
    void run(async () => openModal(<ShortcutGuide healthKey={await connectHealth()} />));
  };
  const disconnect = () => {
    if (!confirm('Ngắt kết nối? Phím tắt sẽ ngừng gửi, giờ ngủ đã ghi vẫn được giữ.')) return;
    void run(async () => {
      await disconnectHealth(userId!);
      toast('Đã ngắt kết nối Apple Health');
    });
  };

  return (
    <Card title="Apple Health" sub="Lấy giấc ngủ, nhịp tim từ iPhone qua app Phím tắt">
      {!userId ? (
        <p className="muted">Cần đăng nhập đồng bộ trước.</p>
      ) : (
        <>
          {health && (
            <p className={health.problem ? 'note warn' : 'muted'}>
              {health.nights === undefined
                ? 'Đã tạo khoá, đang chờ phím tắt gửi lần đầu.'
                : `Nhận lần cuối ${timeFormat.format(new Date(health.at))}: ${
                    health.problem ??
                    `${health.nights} ngày có giờ ngủ, ${health.hearts ?? 0} ngày có nhịp tim.`
                  }`}
            </p>
          )}
          {health?.wrongHeart && (
            <p className="note warn">
              Phần nhịp tim có số quá lớn nên đã bỏ qua. Trong phím tắt, ở khối Tìm mẫu sức khoẻ thứ
              hai: Loại phải là Nhịp tim (Heart Rate), Nhóm theo (Group By) phải là Không (None), vì
              nhóm theo giờ thì iPhone cộng dồn các lần đo.
            </p>
          )}
          <div className="actions">
            <Button disabled={busy} onClick={openGuide}>
              {health ? 'Xem hướng dẫn' : 'Kết nối'}
            </Button>
            {health && (
              <Button variant="ghost" disabled={busy} onClick={disconnect}>
                Ngắt kết nối
              </Button>
            )}
          </div>
        </>
      )}
      <p className="footnote">
        Chỉ gửi giấc ngủ và nhịp tim {HEALTH_DAYS} ngày gần nhất. Số bạn tự ghi hoặc đã sửa không bị
        đè.
      </p>
    </Card>
  );
}
