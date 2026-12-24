import { afterEach, beforeEach, expect, it, vi } from 'vitest';

let ui: typeof import('./ui');

beforeEach(async () => {
  vi.useFakeTimers({ now: new Date('2026-12-24T23:00:00+07:00') });
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {} });
  vi.resetModules();
  ui = await import('./ui');
});
afterEach(() => vi.useRealTimers());

const later = () => vi.setSystemTime(new Date('2026-12-25T07:00:00+07:00'));

it('app mở qua đêm thì chuyển sang ngày mới', () => {
  later();
  ui.refreshDay();
  expect(ui.useUi.getState()).toMatchObject({ day: '2026-12-25', nutritionDate: '2026-12-25' });
});

it('đang xem ngày cũ thì giữ nguyên ngày đang xem', () => {
  ui.setUi({ nutritionDate: '2026-12-20' });
  later();
  ui.refreshDay();
  expect(ui.useUi.getState()).toMatchObject({ day: '2026-12-25', nutritionDate: '2026-12-20' });
});
