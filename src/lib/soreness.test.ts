import { describe, expect, it } from 'vitest';
import { createInitialData } from '@/data/seed';
import type { AppData, RecoveryEntry, Workout } from '@/types';
import { shiftDate, today } from './date';
import { insightsOf } from './insights';
import { closestInWeek, sorenessPattern, stillSore } from './soreness';

const day = today();
const ago = (n: number) => shiftDate(day, -n);
const session = (n: number, ...ex: string[]): Workout => ({
  id: `w${n}`,
  date: ago(n),
  name: 'Tập',
  sets: ex.flatMap((id) =>
    [1, 2, 3].map(() => ({ ex: id, weight: 50, reps: 10, rir: 2, done: true })),
  ),
});
/** Chấm đùi sau cho các ngày liên tiếp sau buổi tập cách đây `n` ngày. */
const rate = (n: number, scores: (number | null)[]): RecoveryEntry[] =>
  scores.flatMap((score, i) =>
    score === null
      ? []
      : [{ id: `r${n}-${i}`, date: ago(n - 1 - i), soreMuscles: { 'Đùi sau': score } }],
  );
const data = (over: Partial<AppData>): AppData => ({
  ...createInitialData(),
  workouts: [],
  recovery: [],
  ...over,
});
const hams = (d: AppData) => sorenessPattern(d).muscles.find((m) => m.group === 'Đùi sau');

describe('cơ cần nghỉ mấy ngày', () => {
  const workouts = [28, 21, 14].map((n) => session(n, 'RDL'));

  it('lấy ngày cuối còn đau của từng buổi rồi cộng một', () => {
    const recovery = [28, 21, 14].flatMap((n) => rate(n, [7, 6, 3]));
    expect(hams(data({ workouts, recovery }))).toEqual({
      group: 'Đùi sau',
      sessions: 3,
      restDays: 3,
      peak: 7,
      atLeast: false,
    });
  });

  it('ngừng chấm khi còn đau thì chỉ nói là ít nhất', () => {
    const recovery = [28, 21, 14].flatMap((n) => rate(n, [7, 6]));
    expect(hams(data({ workouts, recovery }))).toMatchObject({ restDays: 3, atLeast: true });
  });

  it('không đau từ hôm sau thì tập lại được sau một ngày', () => {
    const recovery = [28, 21, 14].flatMap((n) => rate(n, [2]));
    expect(hams(data({ workouts, recovery }))).toMatchObject({ restDays: 1, atLeast: false });
  });

  it('chưa đủ buổi có chấm thì không kết luận', () => {
    const pattern = sorenessPattern(data({ workouts, recovery: rate(28, [7, 3]) }));
    expect(pattern.muscles).toEqual([]);
    expect(pattern.pending).toEqual([{ group: 'Đùi sau', sessions: 1 }]);
  });

  it('không tính đau của buổi sau cho buổi trước', () => {
    const close = [20, 18, 16].map((n) => session(n, 'RDL'));
    const recovery = [20, 18, 16].flatMap((n) => rate(n, [6]));
    // Mỗi buổi chỉ có một ngày trước khi tập lại, nên không buổi nào ra quá 1 ngày đau.
    expect(hams(data({ workouts: close, recovery }))?.restDays).toBe(2);
  });
});

describe('bài làm mỏi lâu', () => {
  const long = [60, 53, 46];
  const short = [39, 32, 25];
  const recovery = [
    ...long.flatMap((n) => rate(n, [8, 7, 6, 3])),
    ...short.flatMap((n) => rate(n, [5, 2])),
  ];

  it('so buổi có bài với buổi không có bài', () => {
    const workouts = [
      ...long.map((n) => session(n, 'RDL', 'LC')),
      ...short.map((n) => session(n, 'LC')),
    ];
    const { exercises } = sorenessPattern(data({ workouts, recovery }));
    expect(exercises).toHaveLength(1);
    expect(exercises[0]).toMatchObject({ withDays: 3, withoutDays: 1, sessions: 3 });
    expect(exercises[0].exercises.map((e) => e.id)).toEqual(['RDL']);
    const found = insightsOf(data({ workouts, recovery })).findings;
    expect(found.find((f) => f.id === 'sore-exercise')?.title).toContain('Romanian Deadlift');
  });

  it('bài nào cũng có mặt ở mọi buổi thì không đổ lỗi cho bài nào', () => {
    const workouts = [...long, ...short].map((n) => session(n, 'RDL', 'LC'));
    expect(sorenessPattern(data({ workouts, recovery })).exercises).toEqual([]);
  });
});

it('lịch xếp dày hơn mức cơ kịp hồi thì nhắc dời buổi', () => {
  const workouts = [28, 21, 14].map((n) => session(n, 'RDL'));
  const recovery = [28, 21, 14].flatMap((n) => rate(n, [7, 6, 3]));
  const schedule: Record<string, string> = { 2: 'ppl-ham', 4: 'ppl-ham' };
  const tight = data({ workouts, recovery, schedule });
  expect(closestInWeek(tight, 'Đùi sau')).toEqual({ from: 2, to: 4, gap: 2 });
  const found = insightsOf(tight).findings.find((f) => f.id === 'rest-Đùi sau');
  expect(found?.evidence).toContain('Thứ Ba rồi Thứ Năm, cách 2 ngày');
  const loose = data({ workouts, recovery, schedule: { 1: 'ppl-ham', 4: 'ppl-ham' } });
  expect(insightsOf(loose).findings.some((f) => f.id.startsWith('rest-'))).toBe(false);
  expect(closestInWeek(data({ schedule: { 1: 'ppl-ham' } }), 'Đùi sau')).toBeNull();
});

it('nhóm còn đau ở lần chấm trước thì được hỏi tiếp', () => {
  const recovery: RecoveryEntry[] = [
    { id: 'a', date: ago(1), soreMuscles: { 'Đùi sau': 6, Ngực: 2 } },
    { id: 'b', date: ago(2), soreMuscles: { Vai: 8 } },
  ];
  expect(stillSore(recovery, day)).toEqual([{ group: 'Đùi sau', score: 6, ago: 1 }]);
});
