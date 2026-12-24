import { useEffect } from 'react';

/** Giữ màn hình sáng khi `on`. Trình duyệt tự nhả khi rời app, nên xin lại lúc quay về. */
export function useWakeLock(on: boolean) {
  useEffect(() => {
    if (!on || !('wakeLock' in navigator)) return;
    let lock: WakeLockSentinel | undefined;
    let stopped = false;
    const request = async () => {
      if (document.visibilityState !== 'visible') return;
      try {
        const next = await navigator.wakeLock.request('screen');
        if (stopped) return void next.release();
        lock = next;
      } catch {
        // Máy đang tiết kiệm pin có thể từ chối; app vẫn dùng bình thường.
      }
    };
    void request();
    document.addEventListener('visibilitychange', request);
    return () => {
      stopped = true;
      document.removeEventListener('visibilitychange', request);
      void lock?.release();
    };
  }, [on]);
}
