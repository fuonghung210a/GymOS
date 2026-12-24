import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createInitialData } from '@/data/seed';
import type { AppData, Meal } from '@/types';

/** Bảng gymos_data giả, chỉ có một dòng. */
const server = vi.hoisted(() => ({
  row: null as { data: any; updated_at: string } | null,
  writes: 0,
  signedIn: undefined as ((event: string, session: unknown) => void) | undefined,
}));

vi.mock('@/lib/supabase', () => {
  const from = (table: string) => {
    let write: any;
    let at: string | undefined;
    const run = async () => {
      if (table !== 'gymos_data') return { data: null, error: null };
      if (!write) return { data: server.row && structuredClone(server.row), error: null };
      if (at && server.row?.updated_at !== at) return { data: [], error: null };
      server.writes++;
      server.row = JSON.parse(JSON.stringify(write));
      return { data: [{ updated_at: server.row!.updated_at }], error: null };
    };
    const query: any = {
      select: () => query,
      filter: () => query,
      eq: (column: string, value: string) => {
        if (column === 'updated_at') at = value;
        return query;
      },
      insert: (row: unknown) => ((write = row), query),
      update: (row: unknown) => ((write = row), query),
      maybeSingle: run,
      single: run,
      then: (ok: any, bad: any) => run().then(ok, bad),
    };
    return query;
  };
  return {
    supabase: {
      from,
      auth: { onAuthStateChange: (fn: any) => void (server.signedIn = fn) },
    },
  };
});

const saved = new Map<string, string>();
const T0 = '2026-12-24T01:00:00.000Z';
const T1 = '2026-12-24T02:00:00.000Z';
const start: AppData = { ...createInitialData(), demo: false };
const meal = (id: string): Meal => ({
  id,
  date: '2026-12-24',
  meal: 'Trưa',
  food: 'rice',
  grams: 200,
});
const ask = vi.fn(() => true);

/** Mở app trên một máy đã đăng nhập, rồi chờ đồng bộ xong. */
async function openApp() {
  vi.resetModules();
  const data = await import('./data');
  const sync = await import('./sync');
  sync.startSync();
  server.signedIn!('SIGNED_IN', { user: { id: 'u1', email: 'a@example.com' } });
  await vi.waitFor(() => expect(sync.useSync.getState().status).toBe('synced'));
  return { ...data, ...sync };
}

beforeEach(() => {
  saved.clear();
  server.writes = 0;
  server.row = { data: structuredClone(start), updated_at: T0 };
  ask.mockClear();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => saved.get(k) ?? null,
    setItem: (k: string, v: string) => void saved.set(k, v),
    removeItem: (k: string) => void saved.delete(k),
  });
  vi.stubGlobal('window', { addEventListener: () => {} });
  vi.stubGlobal('document', { addEventListener: () => {}, visibilityState: 'visible' });
  vi.stubGlobal('confirm', ask);
});

describe('đồng bộ', () => {
  it('máy mới lấy bản trên server mà không hỏi', async () => {
    server.row!.data.goals.name = 'Thật';
    const app = await openApp();
    expect(app.useData.getState().goals.name).toBe('Thật');
    expect(ask).not.toHaveBeenCalled();
    expect(server.writes).toBe(0);
  });

  it('cả hai nơi cùng đổi thì gộp, không hỏi và không mất bên nào', async () => {
    const app = await openApp();
    app.update((d) => void d.meals.push(meal('phone')));
    server.row = {
      data: { ...structuredClone(start), meals: [...start.meals, meal('laptop')] },
      updated_at: T1,
    };
    await app.syncNow();
    const ids = (d: AppData) => d.meals.map((m) => m.id);
    expect(ids(app.useData.getState())).toEqual(expect.arrayContaining(['phone', 'laptop']));
    expect(ids(server.row!.data)).toEqual(expect.arrayContaining(['phone', 'laptop']));
    expect(ask).not.toHaveBeenCalled();
    // Đã khớp: đồng bộ lại không ghi thêm.
    const { writes } = server;
    await app.syncNow();
    expect(server.writes).toBe(writes);
  });

  it('máy có dữ liệu riêng nối vào tài khoản lần đầu thì vẫn hỏi', async () => {
    saved.set('gymos-v1', JSON.stringify({ ...start, meals: [meal('own')] }));
    await openApp();
    expect(ask).toHaveBeenCalledOnce();
  });

  it('bộ nhớ máy đầy thì vẫn đẩy lên server, lần mở sau không lấy bản cũ đè lên', async () => {
    const app = await openApp();
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { setItem } = localStorage;
    localStorage.setItem = (k: string, v: string) => {
      if (k === 'gymos-v1') throw new Error('QuotaExceededError');
      setItem(k, v);
    };
    app.update((d) => void d.meals.push(meal('full')));
    await app.syncNow();
    expect(server.row!.data.meals.at(-1).id).toBe('full');
    localStorage.setItem = setItem;
    const again = await openApp();
    expect(again.useData.getState().meals.at(-1)?.id).toBe('full');
  });
});
