import { describe, expect, it } from 'vitest';
import { createInitialData } from '@/data/seed';
import { looksLikeWorkout, parseWorkout } from './workoutText';

const { exercises } = createInitialData();
const read = (text: string, usage?: Map<string, number>) => parseWorkout(text, exercises, usage);
/** "pull-up: 40x12 45x12" cho dễ so. */
const brief = (text: string, usage?: Map<string, number>) =>
  read(text, usage).items.map(
    (x) =>
      `${x.exercise?.id}: ${x.sets.map((s) => `${s.warmup ? 'KĐ ' : ''}${s.weight}x${s.reps}`).join(' ')}${x.missing ? ` +${x.missing}` : ''}`,
  );

describe('đọc buổi tập bằng chữ', () => {
  it('đúng kiểu người dùng hay viết', () => {
    const text =
      'pull up 4 set, set 1 40kg 12 rep, set 2 45kg 12 rep, set 3 45kg 10 rep, set 4 40kg 12 rep';
    expect(brief(text)).toEqual(['pull-up: 40x12 45x12 45x10 40x12']);
    expect(read(text).items[0].issue).toBeUndefined();
  });

  it('nói 4 set mà mới tả 2 thì báo còn thiếu 2, không tự điền', () => {
    expect(brief('pull up 4 set, set 1 40kg 12 rep, set 2 45kg 12 rep, ...')).toEqual([
      'pull-up: 40x12 45x12 +2',
    ]);
  });

  it.each([
    ['bench 60kg 4 set 10 rep', 'BP: 60x10 60x10 60x10 60x10'],
    ['4 set bench 10 rep 60kg', 'BP: 60x10 60x10 60x10 60x10'],
    ['bench 4x10 60kg', 'BP: 60x10 60x10 60x10 60x10'],
    ['bench 60kg 4x10', 'BP: 60x10 60x10 60x10 60x10'],
    ['bench 60kg x 10 x 3', 'BP: 60x10 60x10 60x10'],
    ['bench 3x8x60', 'BP: 60x8 60x8 60x8'],
    ['bench 60x8, 60x8, 57.5x7', 'BP: 60x8 60x8 57.5x7'],
    ['bench 60x8 60x8 57,5x7', 'BP: 60x8 60x8 57.5x7'],
    ['bench 60kg 8,8,7', 'BP: 60x8 60x8 60x7'],
    ['bench 60kg 8 8 7', 'BP: 60x8 60x8 60x7'],
    ['bench 60 8 8 7', 'BP: 60x8 60x8 60x7'],
    ['bench 60kg, 10 rep, 9 rep, 8 rep', 'BP: 60x10 60x9 60x8'],
    ['bench 40kg 12 45kg 10 50kg 8', 'BP: 40x12 45x10 50x8'],
    ['bench 12 rep 40kg, 10 rep 45kg', 'BP: 40x12 45x10'],
    ['bench 3 set 10 rep, 40kg, 45kg, 50kg', 'BP: 40x10 45x10 50x10'],
    ['bench 3 set 40kg 12 rep, 1 set 45kg 8 rep', 'BP: 40x12 40x12 40x12 45x8'],
    ['bench set 1 40 12 set 2 45 10', 'BP: 40x12 45x10'],
    ['bench set 1 40kg 12 set 2 45kg 10', 'BP: 40x12 45x10'],
    ['bench set 1: 40kg, 12 rep; set 2: 45kg, 10 rep', 'BP: 40x12 45x10'],
    ['bench set 1-3 40kg 12 rep, set 4 45kg 8 rep', 'BP: 40x12 40x12 40x12 45x8'],
    ['bench 4 set 40kg 12 rep, set 4 9 rep', 'BP: 40x12 40x12 40x12 40x9'],
    ['bench 60kg 4 set, set 1 12 rep, set 2 10 rep, set 3 9, set 4 8', 'BP: 60x12 60x10 60x9 60x8'],
    ['bench khởi động 20kg 10 rep, 3x8 60kg', 'BP: KĐ 20x10 60x8 60x8 60x8'],
    ['bench 100lb 3x10', 'BP: 45.4x10 45.4x10 45.4x10'],
    ['hít đất 3 set 15 cái', 'push-up: 0x15 0x15 0x15'],
    ['hít đất 15 12 10', 'push-up: 0x15 0x12 0x10'],
    ['plank 3 set 45 giây', 'plank: 0x45 0x45 0x45'],
    ['plank 1 phút 30, 45s', 'plank: 0x90 0x45'],
    ['kéo xô 45kg 3x12 nghỉ 90 giây', 'LAT: 45x12 45x12 45x12'],
    [
      'bench 4 set: 40kg 12 rep, 45kg 12 rep, 45kg 10 rep, 40kg 12 rep',
      'BP: 40x12 45x12 45x10 40x12',
    ],
    [
      'bench 4 set 40kg 12 rep, 45kg 12 rep, 45kg 10 rep, 40kg 12 rep',
      'BP: 40x12 45x12 45x10 40x12',
    ],
    ['bench 1: 60x10, 2: 60x8', 'BP: 60x10 60x8'],
    ['bench\n1. 60x10\n2. 60x8', 'BP: 60x10 60x8'],
    ['- bench: 60kg 10/9/8', 'BP: 60x10 60x9 60x8'],
    ['bench 60kg 10-9-8', 'BP: 60x10 60x9 60x8'],
    ['bench 4 set 12 rep 45kg, set cuối 50kg 8 rep', 'BP: 45x12 45x12 45x12 50x8'],
    ['bench 60x10 60x8, set cuối 65x6', 'BP: 60x10 60x8 65x6'],
    ['bench set 1 60kg 10 rep, set 2 50kg 12 rep, set 3 như set 1', 'BP: 60x10 50x12 60x10'],
    ['bench 60kg 3 set, set 1 10, set 2 9, set 3 8, set 2 rir 0', 'BP: 60x10 60x9 60x8'],
    ['tạ đơn đẩy ngực 20kg 3x10', 'db-bp: 20x10 20x10 20x10'],
    ['SQUAT 100KG 5X5', 'SQ: 100x5 100x5 100x5 100x5 100x5'],
  ])('%s', (text, expected) => {
    expect(brief(text)).toEqual([expected]);
  });

  it.each([
    ['bench 4x20, 4x25, 4x30', 'BP: 20x4 25x4 30x4'],
    ['bench khởi động 4x20, 4x25, 4x30', 'BP: KĐ 20x4 KĐ 25x4 KĐ 30x4'],
    ...[
      'bench khởi động 4x20, 4x25, 4x30, 3x8 60kg',
      'bench khởi động 4x20kg, 4x25kg, 4x30kg, 3x8 60kg',
      'bench kđ 4x20kg, 4x25, 4x30, 60kg 8 8 8',
      'bench kđ 4x20 4x25 4x30 3x8 60kg',
      'bench kđ 4x20 4x25 4x30 60kg 3x8',
      'bench kđ 4x20 4x25 4x30 60x8 60x8 60x8',
      'bench\nkđ\n4x20\n4x25\n4x30\n60kg 8 8 8',
      'bench kđ 20kg 4 rep, 25kg, 30kg, 60kg 3x8',
      'bench 3x8 60kg, kđ 4x20, 4x25, 4x30',
    ].map((text) => [text, 'BP: KĐ 20x4 KĐ 25x4 KĐ 30x4 60x8 60x8 60x8']),
    ['bench kđ 4x20, 4x25, 5x60, 5x60', 'BP: KĐ 20x4 KĐ 25x4 60x5 60x5'],
    ['bench kđ 20x10, 40x6, 50x3, 60x8, 60x8', 'BP: KĐ 20x10 KĐ 40x6 KĐ 50x3 60x8 60x8'],
    ['bench kđ 20x10, 40x6, 50x3, set chính 60x3', 'BP: KĐ 20x10 KĐ 40x6 KĐ 50x3 60x3'],
    ['bench kđ 20kg, 25kg, 4 rep', 'BP: KĐ 20x4 KĐ 25x4'],
    ['bench kđ 2x10 20kg 3x8 60kg', 'BP: KĐ 20x10 KĐ 20x10 60x8 60x8 60x8'],
    // Không nói rõ thì đừng nuốt set chính vào khởi động.
    ['bench kđ 20x10, 60x8, 60x8', 'BP: KĐ 20x10 60x8 60x8'],
    ['bench kđ 20x10, 60x8, 65x6', 'BP: KĐ 20x10 60x8 65x6'],
    ['bench kđ 20kg 10 rep, 60kg, 8 rep, 8 rep', 'BP: KĐ 20x10 60x8 60x8'],
    [
      'assisted pull up kđ 4x40, 4x35, 3x8 20kg',
      'assisted-pull-up: KĐ 40x4 KĐ 35x4 20x8 20x8 20x8',
    ],
  ])('mức tạ khởi động: %s', (text, expected) => {
    expect(brief(text)).toEqual([expected]);
    expect(read(text).items[0].issue).toBeUndefined();
  });

  it.each([
    ['assisted dips 30x8 25x8', 'assisted-dip: 30x8 25x8'],
    ['assisted dip 3x8 30kg', 'assisted-dip: 30x8 30x8 30x8'],
    ['dip trợ lực kđ 4x40, 4x35, 3x8 30kg', 'assisted-dip: KĐ 40x4 KĐ 35x4 30x8 30x8 30x8'],
    ['pull up trợ lực 3x8 30kg', 'assisted-pull-up: 30x8 30x8 30x8'],
    ['dips 3x8', 'dip: 0x8 0x8 0x8'],
    ['xà kép 3x8', 'dip: 0x8 0x8 0x8'],
  ])('bài trợ lực: %s', (text, expected) => {
    expect(brief(text)).toEqual([expected]);
  });

  it('4x8, 4x10 không ghi kg thì vẫn hỏi, vì có thể là số lần', () => {
    expect(read('bench 4x8, 4x10, 4x12').items[0].issue).toContain('Thiếu số kg');
    expect(read('bench kđ 2x15, 3x10 60kg').items[0].issue).toContain('Thiếu số kg');
  });

  it('nhiều bài, ngăn bằng dòng mới, dấu phẩy, "rồi" hoặc không ngăn', () => {
    const want = ['BP: 60x8 60x8', 'SQ: 100x5', 'plank: 0x60'];
    expect(brief('bench 60x8 60x8\nsquat 100x5\nplank 60 giây')).toEqual(want);
    expect(brief('1. bench 60x8 60x8\n2. squat 100x5\n3) plank 60 giây')).toEqual(want);
    expect(brief('bench 60x8, 60x8, squat 100x5, plank 60 giây')).toEqual(want);
    expect(brief('bench 60x8 60x8 rồi squat 100x5 rồi plank 1 phút')).toEqual(want);
    expect(brief('bench 60x8 60x8 squat 100x5 plank 60 giây')).toEqual(want);
    expect(brief('bench set 1 60kg 8 rep set 2 60kg 8 rep squat set 1 100kg 5 rep')).toEqual(
      want.slice(0, 2),
    );
  });

  it('RIR và RPE', () => {
    const rir = (t: string) => read(t).items[0].sets.map((s) => s.rir);
    expect(rir('bench 60kg 8 rep rir 1, 60kg 7 rep dư 0')).toEqual([1, 0]);
    expect(rir('bench 60x8 rpe 9')).toEqual([1]);
    expect(rir('bench 60x10 60x8 rir 1 65x6 rir 0')).toEqual([2, 1, 0]);
    expect(rir('bench 3x8 60kg rir 1')).toEqual([1, 1, 1]);
    expect(rir('bench 3 set 60kg 10 rep, set cuối failure')).toEqual([2, 2, 0]);
    expect(rir('bench rir 1 60x10 60x8')).toEqual([1, 1]);
    expect(rir('bench set 1 60kg 8 rep, rir 1, set 2 60kg 7 rep, rir 0')).toEqual([1, 0]);
    expect(rir('bench 3x8 60kg')).toEqual([2, 2, 2]);
  });

  it('ưu tiên bài hay tập, và cho chọn lại', () => {
    const usage = new Map([['assisted-pull-up', 5]]);
    expect(brief('pull up 40kg 12 rep', usage)).toEqual(['assisted-pull-up: 40x12']);
    const { candidates, query } = read('pull up 40kg 12 rep', usage).items[0];
    expect(candidates.map((e) => e.id)).toContain('pull-up');
    const again = parseWorkout('pull up 40kg 12 rep', exercises, usage, { [query]: 'pull-up' });
    expect(again.items[0].exercise?.id).toBe('pull-up');
  });

  it('không chắc thì báo, không đoán', () => {
    const issue = (t: string) => read(t).items[0].issue;
    expect(issue('bench 4 set 10 rep')).toContain('Thiếu số kg');
    expect(issue('bench 60kg 4 set')).toContain('Thiếu số lần');
    expect(issue('bench')).toContain('Chưa thấy');
    expect(issue('zzzz 60kg 10 rep')).toContain('Chưa nhận ra');
    expect(issue('40kg 10 rep')).toContain('Chưa có tên');
    expect(issue('bench 60kg 900 rep')).toContain('quá lớn');
    expect(read('').items).toEqual([]);
    expect(read('...,,\n').items).toEqual([]);
  });

  it('tên buổi và hôm qua', () => {
    const x = read('hôm qua tập\nBuổi Pull\nlat 45x10');
    expect(x).toMatchObject({ title: 'Pull', yesterday: true });
    expect(x.items.map((i) => i.exercise?.id)).toEqual(['LAT']);
  });

  it('phân biệt với món ăn', () => {
    for (const t of ['pull up 4 set', 'bench 60x8', 'squat 100kg 5 rep', 'set 1 40kg'])
      expect(looksLikeWorkout(t)).toBe(true);
    for (const t of ['3 trứng, 200g cơm', 'cân 72,4, ngủ 7', '1kg cơm', '2 hộp sữa 180ml'])
      expect(looksLikeWorkout(t)).toBe(false);
  });
});
