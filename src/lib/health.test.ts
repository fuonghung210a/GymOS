import { describe, expect, it } from 'vitest';
import { readSleep } from './health';

const at = '2026-12-23T00:30:00.123456+00:00'; // 7:30 sáng 23/12 ở Việt Nam
const row = (start: string, end: string, label: string) =>
  `2026-12-${start}:00+07:00|2026-12-${end}:00+07:00|${label};`;
const nights = (...rows: string[]) =>
  readSleep(rows.join('\n'), at).nights.map(({ date, hours }) => ({ date, hours }));

describe('giấc ngủ từ Apple Health', () => {
  it('cộng các giai đoạn ngủ, bỏ lúc thức và nằm trên giường', () => {
    expect(
      nights(
        row('22T22:30', '23T07:00', 'In Bed'),
        row('22T23:00', '23T02:00', 'Core'),
        row('23T02:00', '23T02:30', 'Awake'),
        row('23T02:30', '23T06:30', 'Deep'),
      ),
    ).toEqual([{ date: '2026-12-23', hours: 7 }]);
    expect(
      nights(
        row('22T22:30', '23T07:00', 'Trên giường'.normalize('NFD')),
        row('22T23:00', '23T06:00', 'Ngủ'),
        row('23T06:00', '23T06:30', 'Thức'),
      ),
    ).toEqual([{ date: '2026-12-23', hours: 7 }]);
  });
  it('hai nguồn ghi trùng thì tính một lần, không cần đúng thứ tự', () => {
    expect(
      nights(
        row('23T01:00', '23T03:00', 'Core'),
        row('22T23:00', '23T06:00', 'Asleep'),
        row('23T05:00', '23T07:00', 'Asleep'),
      ),
    ).toEqual([{ date: '2026-12-23', hours: 8 }]);
  });
  it('chia đúng đêm, bỏ đêm có thể bị cắt và giấc của ngày mai', () => {
    const rows = [
      row('16T00:18', '16T05:28', 'Asleep'),
      row('16T23:00', '17T06:00', 'Asleep'),
      row('20T23:00', '21T05:00', 'Asleep'),
      row('21T21:00', '22T04:00', 'Asleep'),
      row('22T13:00', '22T13:30', 'Asleep'),
      row('22T19:00', '22T20:00', 'Asleep'),
    ];
    expect(nights(...rows)).toEqual([
      { date: '2026-12-17', hours: 7 },
      { date: '2026-12-21', hours: 6 },
      { date: '2026-12-22', hours: 7.5 },
      { date: '2026-12-23', hours: 1 },
    ]);
    const evening = readSleep(rows.join(''), '2026-12-22T14:00:00+00:00').nights;
    expect(evening.map((x) => x.date)).toEqual([
      '2026-12-16',
      '2026-12-17',
      '2026-12-21',
      '2026-12-22',
    ]);
  });
  it('tách giai đoạn ngủ, giờ ngủ dậy và nhịp tim khi ngủ', () => {
    const night = (...rows: string[]) => readSleep(rows.join('\n'), at).nights.at(-1)!.night;
    const sleep = [
      row('22T13:00', '22T13:40', 'Core'),
      row('22T23:00', '23T02:00', 'Core'),
      row('23T02:00', '23T03:00', 'Deep'),
      row('23T03:00', '23T03:10', 'Awake'),
      row('23T03:10', '23T04:40', 'REM'),
      row('23T02:30', '23T03:00', 'Deep'),
      row('22T22:30', '23T07:00', 'In Bed'),
    ];
    const stages = { from: '23:00', to: '04:40', deep: 60, rem: 90, core: 180, awake: 10 };
    expect(night(...sleep)).toEqual(stages);
    expect(
      night(
        ...sleep,
        row('22T20:00', '22T21:00', '95'),
        row('23T01:00', '23T02:00', '58,4 nhịp/phút'),
        row('23T02:00', '23T03:00', '50 count/min'),
        row('23T03:15', '23T03:15', '54'),
        row('23T00:00', '23T07:00', '70'),
      ),
    ).toEqual({ ...stages, hr: 54, hrMin: 50 });
    // Nhóm theo giờ thì iPhone cộng dồn: bỏ cả loạt, kể cả số trông giống nhịp tim.
    const sums = readSleep(
      [...sleep, row('23T01:00', '23T02:00', '56'), row('23T06:00', '23T07:00', '775')].join('\n'),
      at,
    );
    expect(sums.wrongHeart).toBe(true);
    expect(sums.nights.at(-1)!.night).toEqual(stages);
    // Đồng hồ không ghi giai đoạn thì không bịa ra số 0.
    expect(night(row('22T23:00', '23T06:00', 'Asleep'))).toEqual({ from: '23:00', to: '06:00' });
    expect(readSleep(row('23T01:00', '23T02:00', '58'), at).problem).toContain('nhịp tim');
  });
  it('nhịp tim cả ngày: từng giờ, không đếm trùng, vẫn có khi chưa có giấc ngủ', () => {
    const report = readSleep(
      [
        row('22T06:10', '22T06:10', '50'),
        row('22T06:40', '22T06:40', '60'),
        row('22T06:40', '22T06:40', '60'),
        row('22T18:05', '22T18:05', '150 nhịp/phút'),
        row('22T23:59', '22T23:59', '65'),
        row('23T00:00', '23T00:00', '64'),
        row('23T00:00', '23T07:00', '40'),
      ].join('\n'),
      at,
    );
    expect(report.problem).toBeTruthy();
    const [first, second] = report.hearts;
    expect(first).toMatchObject({
      date: '2026-12-22',
      heart: { min: 50, avg: 90, max: 150, count: 4 },
    });
    expect(first.heart.hours[6]).toEqual([50, 60]);
    expect(first.heart.hours[7]).toBeNull();
    expect(second).toMatchObject({ date: '2026-12-23', heart: { min: 64, max: 64, count: 1 } });
    expect(second.heart.hours[0]).toEqual([64, 64]);
  });
  it('đọc ngày giờ kiểu iPhone tiếng Việt', () => {
    const rows = [
      '00:18 ngày 22 thg 12, 2026|01:36 ngày 22 thg 12, 2026|Core;',
      '00:18 ngày 22 thg 12, 2026|05:28 ngày 22 thg 12, 2026|In Bed;',
      '01:36\u202fngày 22 thg 12, 2026|01:48 ngày 22 thg 12, 2026|REM;',
      '1:48 ngày 22 thg 12, 2026|02:50 ngày 22 thg 12, 2026|Deep;'.normalize('NFD'),
      '23:30 ngày 22 thg 12, 2026|6:30 ngày 23 thg 12, 2026|Core;',
      '',
    ];
    expect(nights(...rows)).toEqual([
      { date: '2026-12-22', hours: 2.5 },
      { date: '2026-12-23', hours: 7 },
    ]);
    expect(
      readSleep('11:30 CH ngày 22 thg 12, 2026|6:30 SA ngày 23 thg 12, 2026|Core;', at).problem,
    ).toBeTruthy();
  });
  it('nói rõ vì sao không lấy được', () => {
    expect(readSleep('', at).problem).toContain('quyền');
    expect(readSleep('2026-12-22|2026-12-23|Asleep;', at).problem).toContain('ISO 8601');
    expect(readSleep(row('22T23:00', '23T06:00', ''), at).problem).toContain('Giá trị');
    expect(readSleep(row('22T23:00', '23T06:00', 'In Bed'), at).problem).toContain('trên giường');
  });
});
