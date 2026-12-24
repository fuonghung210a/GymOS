import type { ReactNode } from 'react';
import { create } from 'zustand';
import { prepareAlarm, ring } from '@/lib/alarm';
import { today } from '@/lib/date';
import { usePrefs } from './prefs';

export type TrainingTab = 'templates' | 'history' | 'library';

interface UiState {
  modal: ReactNode;
  toast: string;
  toastVisible: boolean;
  toastUndo: (() => void) | null;
  trainingTab: TrainingTab;
  /** Khoảng thời gian (ngày) ở trang Phân tích. */
  period: number;
  /** Hôm nay. Đổi ngay khi qua ngày mới, kể cả khi app mở sẵn từ hôm trước. */
  day: string;
  nutritionDate: string;
  /** Bữa đang chọn ở ô Ghi nhanh; rỗng là tự chọn theo giờ. */
  quickMeal: string;
  /** Buổi tập đang viết bằng chữ, giữ lại khi lỡ đóng hộp thoại. */
  workoutText: string;
  /** Câu đang gõ cho AI, giữ lại khi đóng khung chat. */
  chatText: string;
  selectedExercise: string;
  /** Mốc kết thúc giờ nghỉ (ms), 0 là đang tắt. */
  timerEnd: number;
}

/** Trạng thái giao diện: không lưu lại sau khi tải lại trang. */
export const useUi = create<UiState>()(() => ({
  modal: null,
  toast: '',
  toastVisible: false,
  toastUndo: null,
  trainingTab: 'templates',
  period: 7,
  day: today(),
  nutritionDate: today(),
  quickMeal: '',
  workoutText: '',
  chatText: '',
  selectedExercise: 'RDL',
  timerEnd: 0,
}));

export const setUi = useUi.setState;

/** Qua ngày mới thì đổi `day`; đang xem đúng hôm nay ở trang Dinh dưỡng thì chuyển theo. */
export function refreshDay() {
  const now = today();
  const { day, nutritionDate } = useUi.getState();
  if (now === day) return;
  setUi({ day: now, ...(nutritionDate === day && { nutritionDate: now }) });
}

/** Máy ngủ thì đồng hồ trong trang cũng dừng, nên ngoài hẹn giờ còn xem lại lúc quay về app. */
export function watchDay() {
  setInterval(refreshDay, 20_000);
  document.addEventListener('visibilitychange', refreshDay);
  for (const event of ['focus', 'pageshow']) window.addEventListener(event, refreshDay);
}

export const openModal = (modal: ReactNode) => setUi({ modal });
export const closeModal = () => setUi({ modal: null });

let toastTimer: ReturnType<typeof setTimeout> | undefined;
/** Có `undo` thì hiện nút Hoàn tác và giữ thông báo lâu hơn. */
export function toast(message: string, undo?: () => void) {
  setUi({ toast: message, toastVisible: true, toastUndo: undo ?? null });
  clearTimeout(toastTimer);
  toastTimer = setTimeout(hideToast, undo ? 6000 : 2500);
}
export const hideToast = () => setUi({ toastVisible: false, toastUndo: null });

let restTimer: ReturnType<typeof setTimeout> | undefined;
function setRestEnd(timerEnd: number) {
  clearTimeout(restTimer);
  setUi({ timerEnd });
  if (!timerEnd) return;
  restTimer = setTimeout(() => {
    setUi({ timerEnd: 0 });
    toast('Hết thời gian nghỉ!');
    // Mở lại app sau khi khoá màn hình: đã quá giờ lâu thì thôi, không kêu nữa.
    if (usePrefs.getState().alarm && Date.now() - timerEnd < 5000) ring();
  }, timerEnd - Date.now());
}

export function startRest(seconds: number) {
  if (seconds && usePrefs.getState().alarm) prepareAlarm();
  setRestEnd(seconds ? Date.now() + seconds * 1000 : 0);
}

export const extendRest = (seconds: number) =>
  setRestEnd(useUi.getState().timerEnd + seconds * 1000);
