import { describe, expect, it } from 'vitest';
import { createInitialData } from '@/data/seed';
import type { AppData, Night, RecoveryEntry } from '@/types';
import { shiftDate, today } from './date';
import {
  adviceFor,
  bedtime,
  hoursLabel,
  readinessOn,
  sessionFor,
  sorenessText,
  tiredMuscles,
  trainedMuscles,
} from './readiness';

const day = today();
const night = (over: Partial<Night> = {}): Night => ({
  from: '23:00',
  to: '06:30',
  deep: 80,
  rem: 90,
  core: 260,
  awake: 10,
  hr: 54,
  hrMin: 48,
  ...over,
});
const entry = (ago: number, over: Partial<RecoveryEntry> = {}): RecoveryEntry => ({
  id: `r${ago}`,
  date: shiftDate(day, -ago),
  sleep: 7.5,
  night: night(),
  ...over,
});
const history = [1, 2, 3, 4, 5, 6].map((i) => entry(i));
const of = (last: Partial<RecoveryEntry>, before = history) =>
  readinessOn({ recovery: [...before, entry(0, last)] }, day);

describe('mức phục hồi', () => {
  it('chưa có giấc ngủ đêm qua thì không chấm, kể cả khi đã tự chấm cảm nhận', () => {
    expect(readinessOn({ recovery: history }, day)).toBeNull();
    expect(of({ sleep: undefined, night: undefined, energy: 9 })).toBeNull();
  });

  it('ngủ đủ, nhịp tim như mọi khi thì tập bình thường, không cần tự chấm gì', () => {
    const r = of({})!;
    expect(r.verdict).toBe('go');
    expect(r.recovery.name).toBe('Tốt');
    expect(r.energy.own).toBe(false);
    expect(r.missing).toEqual([]);
    expect(r.factors.map((f) => f.key)).toEqual(['sleep', 'before', 'stages', 'heart']);
  });

  it('ngủ rất ít thì không bị các số tốt khác che đi', () => {
    const r = of({ sleep: 4, night: night({ deep: 45, rem: 45, core: 150 }) })!;
    expect(r.recovery.score).toBeLessThanOrEqual(45);
    expect(r.verdict).toBe('rest');
  });

  it('nhịp tim cao hơn mức của chính mình kéo điểm xuống và nói rõ bao nhiêu', () => {
    const r = of({ night: night({ hr: 60 }) })!;
    const heart = r.factors.find((f) => f.key === 'heart')!;
    expect(heart.note).toContain('cao hơn thường ngày 6 nhịp');
    expect(r.recovery.score).toBeLessThan(of({})!.recovery.score);
    // Mọi thứ khác đều tốt vẫn chưa khuyên tăng tạ.
    expect(r.verdict).toBe('light');
    expect(of({ night: night({ hr: 66 }) })!.verdict).toBe('rest');
  });

  it('chưa đủ đêm thì không so nhịp tim, và báo còn thiếu mấy đêm', () => {
    const r = of({}, [entry(1)])!;
    expect(r.factors.some((f) => f.key === 'heart')).toBe(false);
    expect(r.missing.join()).toContain('2 đêm nữa');
  });

  it('chỉ có giờ ngủ thì vẫn chấm nhưng không quá 80', () => {
    const r = of({ sleep: 9, night: undefined }, [])!;
    expect(r.energy.score).toBe(80);
    expect(r.recovery.score).toBe(80);
    expect(r.missing).toHaveLength(2);
  });

  it('có tự chấm thì năng lượng theo số đó, đau mỏi làm giảm điểm phục hồi', () => {
    const r = of({ energy: 4, soreness: 9 })!;
    expect(r.energy).toMatchObject({ score: 40, name: 'Mệt', own: true });
    expect(r.recovery.score).toBeLessThan(of({})!.recovery.score);
    expect(r.verdict).not.toBe('go');
  });

  it('đau ở một nhóm cơ thì hiện ra nhưng không trừ điểm phục hồi cả người', () => {
    const r = of({ soreMuscles: { Vai: 2, Ngực: 9 } })!;
    expect(r.factors.at(-1)).toMatchObject({ key: 'muscles', value: 'Ngực 9, vai 2' });
    expect(r.recovery).toEqual(of({})!.recovery);
    expect(r.verdict).toBe('go');
  });

  it('viết đau mỏi thành câu, đau nhất trước', () => {
    expect(sorenessText(undefined)).toBe('');
    expect(sorenessText({ soreness: 0 })).toBe('Toàn thân 0');
    expect(sorenessText({ soreness: 3, soreMuscles: { Vai: 2, Ngực: 6 } })).toBe(
      'Ngực 6, vai 2, toàn thân 3',
    );
  });

  it('ngủ dưới 6 giờ thì không được xếp là tốt', () => {
    expect(of({ sleep: 5.8 })!.recovery.name).toBe('Vừa');
  });

  it('ngủ chập chờn thì nói là thức giữa đêm', () => {
    const r = of({ night: night({ awake: 90 }) })!;
    expect(r.factors.find((f) => f.key === 'stages')!.note).toContain('thức 90 phút');
  });

  it('đọc giờ và giờ lên giường', () => {
    expect([hoursLabel(6.67), hoursLabel(7), hoursLabel(0.75)]).toEqual(['6h40', '7h', '45 phút']);
    expect(bedtime(history, day)).toBe('22:45');
    expect(bedtime(history.slice(0, 2), day)).toBeNull();
  });
});

describe('gợi ý buổi tập', () => {
  const data = (over: Partial<AppData> = {}): AppData => ({ ...createInitialData(), ...over });

  it('tránh nhóm cơ vừa tập hôm qua', () => {
    const d = data();
    // Dữ liệu mẫu: hôm qua tập Leg • Hamstring.
    expect(tiredMuscles(d, day)).toContain('Đùi sau');
    expect(['Push', 'Pull']).toContain(sessionFor(d, day).best!.name);
  });

  it('lịch trùng cơ mới tập thì gợi ý đổi buổi', () => {
    const d = data();
    for (let i = 0; i < 7; i++) d.schedule[i] = 'ppl-ham';
    const text = adviceFor(d, day, of({})!).steps.join(' ');
    expect(text).toContain('đùi sau');
    expect(text).toMatch(/đổi sang (Push|Pull)/);
  });

  it('đưa ra các nhóm cơ mới tập kèm số ngày, bỏ buổi quá ba hôm', () => {
    const { workouts, ...rest } = data();
    const [w] = workouts;
    const sets = (ex: string) => [{ ex, weight: 50, reps: 10, rir: 2, done: true }];
    const d = {
      ...rest,
      workouts: [
        { ...w, date: day, sets: sets('SQ') },
        { ...w, date: shiftDate(day, -1), sets: [...sets('LC'), ...sets('SQ')] },
        { ...w, date: shiftDate(day, -3), sets: sets('CALF') },
      ],
    };
    expect(trainedMuscles(d, day)).toEqual([
      { group: 'Đùi trước', ago: 0 },
      { group: 'Đùi sau', ago: 1 },
    ]);
  });

  it('cơ chấm từ 5 trở lên thì tránh, dù đã nghỉ quá hai ngày', () => {
    const plan = (soreMuscles: Record<string, number>) => {
      const d = data({ workouts: [], recovery: [...history, entry(0, { soreMuscles })] });
      for (let i = 0; i < 7; i++) d.schedule[i] = 'ppl-ham';
      return adviceFor(d, day, readinessOn(d, day)!).steps.join(' ');
    };
    expect(plan({ 'Đùi sau': 5 })).toMatch(/đùi sau còn đau; đổi sang/);
    expect(plan({ 'Đùi sau': 4 })).toContain('các cơ này đã được nghỉ');
  });

  it('không có giáo án nào vẫn trả lời được', () => {
    const { title, steps } = adviceFor(data({ templates: [], workouts: [] }), day, of({})!);
    expect(title).toBe('Tập bình thường được');
    expect(steps.length).toBeGreaterThan(0);
  });
});
