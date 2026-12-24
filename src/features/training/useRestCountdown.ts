import { useEffect, useReducer } from 'react';
import { useUi } from '@/store/ui';

const pad = (v: number) => String(v).padStart(2, '0');

/** Thời gian nghỉ còn lại dạng mm:ss; việc báo hết giờ do store/ui đảm nhiệm. */
export function useRestCountdown() {
  const timerEnd = useUi((s) => s.timerEnd);
  const [, redraw] = useReducer((n: number) => n + 1, 0);

  useEffect(() => {
    if (!timerEnd) return;
    const interval = setInterval(redraw, 500);
    return () => clearInterval(interval);
  }, [timerEnd]);

  const seconds = timerEnd ? Math.max(0, Math.ceil((timerEnd - Date.now()) / 1000)) : 0;
  return { running: timerEnd > 0, label: `${pad(Math.floor(seconds / 60))}:${pad(seconds % 60)}` };
}
