import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createInitialData } from '@/data/seed';

const saved = new Map<string, string>();
/** Mở app với bản lưu cho trước. */
const open = async (raw?: string) => {
  saved.clear();
  if (raw !== undefined) saved.set('gymos-v1', raw);
  vi.resetModules();
  return import('./data');
};

beforeEach(() => {
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => saved.get(k) ?? null,
    setItem: (k: string, v: string) => void saved.set(k, v),
  });
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

const real = { ...createInitialData(), demo: false };

describe('mở bản lưu trên máy', () => {
  it('đọc lại đúng dữ liệu cũ, máy mới thì có dữ liệu mẫu', async () => {
    const own = await open(JSON.stringify(real));
    expect(own.unreadable).toBeNull();
    expect(own.useData.getState().demo).toBe(false);
    const fresh = await open();
    expect(fresh.unreadable).toBeNull();
    expect(JSON.parse(saved.get('gymos-v1')!).demo).toBe(true);
  });

  it.each([
    ['bị cắt cụt', JSON.stringify(real).slice(0, -50)],
    ['thuộc bản app mới hơn', JSON.stringify({ ...real, version: 2 })],
    ['thiếu một phần', JSON.stringify({ ...real, templates: undefined })],
  ])('không ghi đè bản lưu %s', async (_, raw) => {
    const store = await open(raw);
    expect(store.unreadable).toBe(raw);
    store.update((d) => void (d.goals.name = 'Khác'));
    expect(saved.get('gymos-v1')).toBe(raw);
  });
});

it('bộ nhớ đầy thì báo thay vì ném lỗi, lưu lại được thì hết báo', async () => {
  const data = await open(JSON.stringify(real));
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  let full = true;
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => saved.get(k) ?? null,
    setItem: (k: string, v: string) => {
      if (full) throw new Error('QuotaExceededError');
      saved.set(k, v);
    },
  });
  data.update((d) => void (d.goals.name = 'Mới'));
  expect(data.useSaved.getState().ok).toBe(false);
  expect(data.useData.getState().goals.name).toBe('Mới');
  full = false;
  data.update((d) => void (d.goals.name = 'Mới hơn'));
  expect(data.useSaved.getState().ok).toBe(true);
  expect(JSON.parse(saved.get('gymos-v1')!).goals.name).toBe('Mới hơn');
});
