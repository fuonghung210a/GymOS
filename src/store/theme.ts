import { create } from 'zustand';
import { store } from '@/lib/storage';

export type Theme = 'light' | 'dark' | 'system';

// Tách khỏi dữ liệu đồng bộ: mỗi thiết bị có thể dùng một giao diện khác nhau.
const KEY = 'gymos-theme';
const systemLight = window.matchMedia('(prefers-color-scheme: light)');

const parse = (v: string | null): Theme => (v === 'light' || v === 'system' ? v : 'dark');

const resolve = (theme: Theme) =>
  theme === 'system' ? (systemLight.matches ? 'light' : 'dark') : theme;

const snapshot = (theme: Theme) => ({ theme, resolved: resolve(theme) });

export const useTheme = create(() => snapshot(parse(localStorage.getItem(KEY))));

function paint() {
  const root = document.documentElement;
  root.dataset.theme = useTheme.getState().resolved;
  // Màu thanh trạng thái trên điện thoại đi theo nền trang.
  document
    .querySelector('meta[name=theme-color]')
    ?.setAttribute('content', getComputedStyle(root).getPropertyValue('--bg').trim());
}

export function setTheme(theme: Theme) {
  store(KEY, theme);
  useTheme.setState(snapshot(theme));
}

export function startTheme() {
  paint();
  useTheme.subscribe(paint);
  systemLight.addEventListener('change', () =>
    useTheme.setState(snapshot(useTheme.getState().theme)),
  );
  window.addEventListener('storage', (e) => {
    if (e.key === KEY) useTheme.setState(snapshot(parse(e.newValue)));
  });
}
