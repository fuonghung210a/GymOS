import type { HeartDay, Night } from '@/types';
import { dateStr, shiftDate } from './date';

const HOUR = 3_600_000;
/** Phím tắt gửi giấc ngủ của chừng này ngày gần nhất. */
export const HEALTH_DAYS = 7;
/** Đêm tính từ 18 giờ hôm trước, giống app Sức khoẻ. */
const NIGHT_SHIFT = 6 * HOUR;

/** Nằm trên giường hoặc đang thức thì không phải ngủ; mọi nhãn khác là một giai đoạn ngủ. */
const NOT_ASLEEP = /giường|bed|thức|tỉnh|awake/i;
const ISO_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/;
// Giờ 12 tiếng (SA/CH) không nhận, thà báo lỗi còn hơn hiểu nhầm sáng thành tối.
const CLOCK = /(?<!\d)(\d{1,2}):(\d{2})(?!\d|\s*(?:SA|CH|AM|PM))/i;
const VN_DATE = /(\d{1,2}) (?:thg|tháng) (\d{1,2}),? (\d{4})/i;

/** Mốc thời gian từ ISO 8601 hoặc kiểu mặc định của iPhone tiếng Việt, NaN nếu không đọc được. */
function parseTime(text = '') {
  if (ISO_TIME.test(text)) return Date.parse(text);
  const plain = text.replace(/\s+/g, ' ');
  const clock = CLOCK.exec(plain);
  const date = VN_DATE.exec(plain);
  if (!clock || !date) return NaN;
  const [day, month, hour, minute] = [date[1], date[2], clock[1], clock[2]].map((x) =>
    x.padStart(2, '0'),
  );
  return Date.parse(`${date[3]}-${month}-${day}T${hour}:${minute}:00+07:00`);
}

interface Span {
  start: number;
  end: number;
}

/** Gộp các đoạn chồng nhau hoặc liền nhau; `spans` xếp theo lúc bắt đầu. */
function merge(spans: Span[]): Span[] {
  const merged: Span[] = [];
  for (const { start, end } of spans) {
    const last = merged.at(-1);
    if (last && start <= last.end) last.end = Math.max(last.end, end);
    else merged.push({ start, end });
  }
  return merged;
}
const lengthOf = (spans: Span[]) => spans.reduce((sum, x) => sum + x.end - x.start, 0);

const nightOf = (x: Span) => dateStr(new Date(x.end + NIGHT_SHIFT));
const minutes = (ms: number) => Math.round(ms / 60_000);
const clock = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Ho_Chi_Minh',
  hour: '2-digit',
  minute: '2-digit',
});

/** Giấc dài nhất trong ngày; thức dưới 2 tiếng vẫn tính là cùng một giấc. */
function mainSleep(asleep: Span[]) {
  const blocks: Span[][] = [];
  for (const span of asleep) {
    const block = blocks.at(-1);
    if (block && span.start - block.at(-1)!.end < 2 * HOUR) block.push(span);
    else blocks.push([span]);
  }
  const main = blocks.reduce((a, b) => (lengthOf(b) > lengthOf(a) ? b : a));
  const span = { start: main[0].start, end: main.at(-1)!.end };
  return { ...span, awake: span.end - span.start - lengthOf(main) };
}

const STAGES = {
  deep: /deep|sâu/i,
  rem: /rem/i,
  core: /core|light|nhẹ|cơ bản|chính|cốt lõi/i,
};
type Row = Span & { label: string };

function stagesOf(rows: Row[], awake: number) {
  const of = (pattern: RegExp) =>
    minutes(lengthOf(merge(rows.filter((x) => pattern.test(x.label)))));
  const stages = { deep: of(STAGES.deep), rem: of(STAGES.rem), core: of(STAGES.core) };
  return stages.deep + stages.rem + stages.core ? { ...stages, awake: minutes(awake) } : {};
}

const BEATS = /^\d+(?:[.,]\d+)?(?!\d)/;

const beatOf = (x: Row) => Number(BEATS.exec(x.label)![0].replace(',', '.'));
/** Có số như 700 thì cả loạt là tổng theo giờ hoặc thứ khác, kể cả những số trông giống nhịp tim. */
const notHeart = (beats: Row[]) => beats.some((x) => beatOf(x) > 250);

function heartOf(beats: Row[], sleep: Span) {
  const values = beats
    // Số gộp cả ngày không nói được gì về lúc ngủ.
    .filter((x) => x.end - x.start <= 2 * HOUR)
    .filter((x) => {
      const middle = (x.start + x.end) / 2;
      return middle >= sleep.start && middle <= sleep.end;
    })
    .map(beatOf)
    .filter((x) => x >= 25 && x <= 230);
  if (!values.length) return {};
  const mean = values.reduce((sum, x) => sum + x, 0) / values.length;
  return { hr: Math.round(mean), hrMin: Math.round(Math.min(...values)) };
}

/** Nhịp tim từng ngày. Trung bình tính theo giờ, vì lúc tập đồng hồ đo dày hơn lúc khác. */
function heartDays(beats: Row[], today: string): { date: string; heart: HeartDay }[] {
  const days = new Map<string, Map<string, { hour: number; value: number }>>();
  for (const x of beats) {
    const value = beatOf(x);
    if (x.end - x.start > 2 * HOUR || value < 25 || value > 230) continue;
    const time = new Date((x.start + x.end) / 2);
    const date = dateStr(time);
    if (date > today) continue;
    // Phím tắt có thể gửi lặp cùng một lần đo.
    const day = days.get(date) ?? new Map();
    day.set(`${x.start} ${x.label}`, { hour: Number(clock.format(time).slice(0, 2)), value });
    days.set(date, day);
  }
  return [...days].map(([date, day]) => {
    const all = [...day.values()];
    const byHour = Array.from({ length: 24 }, (_, hour) =>
      all.filter((x) => x.hour === hour).map((x) => x.value),
    );
    const means = byHour
      .filter((x) => x.length)
      .map((x) => x.reduce((sum, v) => sum + v, 0) / x.length);
    const hours = byHour.map((x): [number, number] | null =>
      x.length ? [Math.round(Math.min(...x)), Math.round(Math.max(...x))] : null,
    );
    return {
      date,
      heart: {
        min: Math.min(...hours.flatMap((x) => (x ? [x[0]] : []))),
        avg: Math.round(means.reduce((sum, v) => sum + v, 0) / means.length),
        max: Math.max(...hours.flatMap((x) => (x ? [x[1]] : []))),
        hours,
        count: all.length,
      },
    };
  });
}

/** Tăng khi đổi cách đọc, để app đọc lại lần gửi gần nhất thay vì bắt chạy lại phím tắt. */
export const HEALTH_READER = 2;

export interface SleepReport {
  nights: { date: string; hours: number; night: Night }[];
  hearts: { date: string; heart: HeartDay }[];
  /** Vì sao không lấy được đêm nào. */
  problem?: string;
  /** Phần số gửi kèm không phải nhịp tim nên đã bỏ qua. */
  wrongHeart?: boolean;
}

/**
 * Đọc các dòng "bắt đầu|kết thúc|giá trị;" do Phím tắt gửi. Giá trị là chữ (Core, Deep…) thì là
 * giấc ngủ, là số thì là nhịp tim. Nhiều nguồn có thể ghi trùng một đêm nên các đoạn chồng nhau
 * chỉ tính một lần.
 */
export function readSleep(samples: string, receivedAt: string): SleepReport {
  const today = dateStr(new Date(receivedAt));
  let hearts: SleepReport['hearts'] = [];
  const fail = (problem: string) => ({ nights: [], hearts, problem });
  const lines = samples
    .normalize('NFC')
    .split(/[;\n]/)
    .map((line) => line.split('|').map((x) => x.trim()))
    .filter((line) => line.some(Boolean));
  if (!lines.length) return fail('Phím tắt không gửi giấc ngủ nào. Kiểm tra quyền đọc Sức khoẻ.');

  const rows = lines
    .map(([start, end, label]) => ({ start: parseTime(start), end: parseTime(end), label }))
    .filter((x) => x.start && x.end && x.label)
    .sort((a, b) => a.start - b.start);
  if (!rows.length)
    return fail(
      'Dữ liệu sai dạng. Xem lại bước 4: ngày giờ kiểu ISO 8601 có kèm giờ, và có Giá trị.',
    );

  const numbers = rows.filter((x) => BEATS.test(x.label));
  const wrongHeart = notHeart(numbers);
  const beats = wrongHeart ? [] : numbers;
  hearts = heartDays(beats, today);
  const sleep = rows.filter((x) => !BEATS.test(x.label));
  if (!sleep.length) return fail('Chỉ có nhịp tim, không có giấc ngủ nào.');
  const asleep = sleep.filter((x) => !NOT_ASLEEP.test(x.label) && x.end > x.start);
  if (!asleep.length) return fail('Chỉ có thời gian nằm trên giường, không có giờ ngủ.');

  // Phím tắt lấy từ đầu ngày đầu tiên nên đêm trước đó bị cắt mất một phần; giấc ngủ sau 18 giờ
  // thuộc về ngày mai, để lần sau.
  const firstNight = shiftDate(today, 1 - HEALTH_DAYS);
  const byNight = new Map<string, Span[]>();
  for (const span of merge(asleep)) {
    const date = nightOf(span);
    byNight.set(date, [...(byNight.get(date) ?? []), span]);
  }
  const nights = [...byNight]
    .filter(([date]) => date >= firstNight && date <= today)
    .map(([date, spans]) => {
      const main = mainSleep(spans);
      const ofNight = asleep.filter((x) => nightOf(x) === date);
      return {
        date,
        hours: Math.round((lengthOf(spans) / HOUR) * 10) / 10,
        night: {
          from: clock.format(main.start),
          to: clock.format(main.end),
          ...stagesOf(ofNight, main.awake),
          ...heartOf(beats, main),
        },
      };
    })
    .filter((x) => x.hours > 0 && x.hours <= 24);
  return nights.length
    ? { nights, hearts, ...(wrongHeart && { wrongHeart }) }
    : fail('Chưa có giấc ngủ của mấy hôm nay.');
}
