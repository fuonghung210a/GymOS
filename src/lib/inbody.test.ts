import { describe, expect, it } from 'vitest';
import { cleanInbody, completeInbody, inbodyMismatch, previousValue } from './inbody';

describe('InBody', () => {
  it('bỏ số trống và số vô lý', () => {
    expect(
      cleanInbody({ weight: '72.44', muscle: '', fat: 0, fatPercent: 185, bmr: 1650 }),
    ).toEqual({ weight: 72.4, bmr: 1650 });
  });
  it('tự tính phần mỡ còn thiếu', () => {
    expect(completeInbody({ weight: 72, fat: 13 })).toEqual({
      weight: 72,
      fat: 13,
      fatPercent: 18.1,
    });
    expect(completeInbody({ weight: 72, fatPercent: 18 })).toEqual({
      weight: 72,
      fat: 13,
      fatPercent: 18,
    });
    expect(completeInbody({ fat: 13 })).toEqual({ fat: 13 });
  });
  it('phát hiện số không khớp nhau', () => {
    expect(inbodyMismatch({ weight: 72, muscle: 33, fat: 13, fatPercent: 18.1 })).toBeNull();
    expect(inbodyMismatch({ weight: 72, fat: 13.5, fatPercent: 28 })).toContain('13,5 kg');
    expect(inbodyMismatch({ weight: 50, muscle: 40, fat: 13 })).toContain('lớn hơn');
  });
  it('so với lần trước có ghi cùng chỉ số', () => {
    const all = [
      { id: 'a', date: '2026-01-01', muscle: 32 },
      { id: 'b', date: '2026-02-01', weight: 70 },
      { id: 'c', date: '2026-03-01', muscle: 33 },
    ];
    expect(previousValue(all, all[2], 'muscle')?.id).toBe('a');
    expect(previousValue(all, all[0], 'muscle')).toBeUndefined();
  });
});
