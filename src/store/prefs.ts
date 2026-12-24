import { create } from 'zustand';

const KEY = 'gymos-prefs';

interface Prefs {
  /** Rung và kêu khi hết giờ nghỉ. */
  alarm: boolean;
  /** Giữ màn hình sáng khi đang tập. */
  awake: boolean;
}

function load(): Partial<Prefs> {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '{}') ?? {};
  } catch {
    return {};
  }
}

/** Tuỳ chọn riêng của máy này, không đồng bộ. */
export const usePrefs = create<Prefs>()(() => ({ alarm: true, awake: true, ...load() }));
usePrefs.subscribe((prefs) => localStorage.setItem(KEY, JSON.stringify(prefs)));
export const setPrefs = (patch: Partial<Prefs>) => usePrefs.setState(patch);
