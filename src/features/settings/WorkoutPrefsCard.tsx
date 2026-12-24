import { Button, Card } from '@/components/ui';
import { prepareAlarm, ring } from '@/lib/alarm';
import { setPrefs, usePrefs } from '@/store/prefs';

export function WorkoutPrefsCard() {
  const { alarm, awake } = usePrefs();
  return (
    <Card title="Khi đang tập" sub="Lưu riêng trên từng thiết bị">
      <label className="row-item pick-row">
        <input
          type="checkbox"
          checked={alarm}
          onChange={(e) => setPrefs({ alarm: e.target.checked })}
        />
        <span className="grow">
          <b>Rung và kêu khi hết giờ nghỉ</b>
          <small>Chỉ hoạt động khi app đang mở và màn hình sáng</small>
        </span>
      </label>
      <label className="row-item pick-row">
        <input
          type="checkbox"
          checked={awake}
          onChange={(e) => setPrefs({ awake: e.target.checked })}
        />
        <span className="grow">
          <b>Giữ màn hình sáng</b>
          <small>Trong lúc có buổi tập đang diễn ra</small>
        </span>
      </label>
      <Button
        small
        onClick={() => {
          prepareAlarm();
          // Chờ trình duyệt mở âm thanh xong mới kêu.
          setTimeout(ring, 150);
        }}
      >
        Nghe thử
      </Button>
    </Card>
  );
}
