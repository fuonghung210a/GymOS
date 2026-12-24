import { upgradeData } from '@/data/upgrade';
import type { AppData } from '@/types';
import { today } from './date';

const LISTS = [
  'exercises',
  'foods',
  'templates',
  'costs',
  'workouts',
  'meals',
  'recovery',
  'supplements',
] as const;

/** Đọc file sao lưu; ném lỗi nếu không đúng định dạng GymOS. */
export function parseBackup(text: string): AppData {
  const x = JSON.parse(text);
  const valid =
    x?.version === 1 &&
    typeof x.goals?.name === 'string' &&
    LISTS.every(
      (k) =>
        Array.isArray(x[k]) &&
        x[k].every((v: any) => typeof v?.id === 'string' && /^[a-zA-Z0-9_-]+$/.test(v.id)),
    ) &&
    x.templates.every((t: any) => Array.isArray(t.ex)) &&
    x.workouts.every((w: any) => Array.isArray(w.sets)) &&
    (!x.draft || Array.isArray(x.draft.sets));
  if (!valid) throw new Error('Tệp sao lưu không hợp lệ');
  return upgradeData({ ...x, demo: Boolean(x.demo), draft: x.draft ?? null });
}

export function downloadBackup(data: AppData) {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }),
  );
  const a = document.createElement('a');
  a.href = url;
  a.download = `gymos-backup-${today()}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
