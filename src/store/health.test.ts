import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

let store: typeof import('./data');
let applySleep: typeof import('./health').applySleep;

beforeAll(async () => {
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {} });
  store = await import('./data');
  ({ applySleep } = await import('./health'));
});

const at = '2026-12-23T00:30:00+00:00';
const night = (end: string) => `2026-12-22T23:00:00+07:00|2026-12-23T${end}:00+07:00|Asleep;`;
const day = () => store.useData.getState().recovery.find((x) => x.date === '2026-12-23');

describe('điền giờ ngủ từ Apple Health', () => {
  beforeEach(() =>
    store.update((d) => {
      d.recovery = [];
      d.health = undefined;
    }),
  );
  it('điền ngày trống và cập nhật khi đồng hồ gửi lại đủ hơn', () => {
    store.logRecovery('2026-12-23', { weight: 72 });
    applySleep(night('05:00'), at);
    expect(day()).toMatchObject({ weight: 72, sleep: 6 });
    applySleep(night('06:30'), at);
    expect(day()?.sleep).toBe(7.5);
    applySleep(night('02:00'), at);
    expect(day()?.sleep).toBe(7.5);
    expect(store.useData.getState().health).toMatchObject({ at, nights: 1, hearts: 0 });
  });
  it('không đè số tự ghi, số đã sửa hoặc đã xoá', () => {
    store.logRecovery('2026-12-23', { sleep: 5 });
    applySleep(night('06:00'), at);
    expect(day()).toMatchObject({ sleep: 5, night: { from: '23:00', to: '06:00' } });

    store.update((d) => void (d.recovery = []));
    applySleep(night('06:00'), at);
    store.logRecovery('2026-12-23', { sleep: 6.5 });
    applySleep(night('07:00'), at);
    expect(day()?.sleep).toBe(6.5);
    store.logRecovery('2026-12-23', { sleep: undefined });
    applySleep(night('07:00'), at);
    expect(day()?.sleep).toBeUndefined();
  });
  it('dữ liệu hỏng thì giữ nguyên nhật ký và ghi lại lý do', () => {
    applySleep('abc', at);
    expect(day()).toBeUndefined();
    expect(store.useData.getState().health?.problem).toBeTruthy();
  });
});
