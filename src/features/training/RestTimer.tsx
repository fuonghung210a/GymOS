import { Button } from '@/components/ui';
import { extendRest, startRest } from '@/store/ui';
import { useRestCountdown } from './useRestCountdown';

/** Bấm giờ nghỉ bằng tay; tick xong một set thì giờ nghỉ tự chạy. */
export const RestStarter = () => (
  <div className="rest-starter" role="group" aria-label="Bấm giờ nghỉ">
    <span>Nghỉ</span>
    {[60, 90, 120].map((s) => (
      <Button small key={s} onClick={() => startRest(s)}>
        {s}s
      </Button>
    ))}
  </div>
);

/** Thanh đếm giờ nghỉ nổi, luôn thấy khi đang cuộn hoặc ở trang khác. */
export function RestBar() {
  const { running, label } = useRestCountdown();
  if (!running) return null;
  return (
    <div className="rest-bar">
      <span>Nghỉ</span>
      <b className="timer">{label}</b>
      <Button onClick={() => extendRest(30)}>+30s</Button>
      <Button variant="ghost" onClick={() => startRest(0)}>
        Bỏ qua
      </Button>
    </div>
  );
}
