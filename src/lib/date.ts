const TIME_ZONE = 'Asia/Ho_Chi_Minh';

const isoFormat = new Intl.DateTimeFormat('en-CA', {
  timeZone: TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** YYYY-MM-DD theo giờ Việt Nam. */
export function dateStr(d = new Date()) {
  const p = Object.fromEntries(isoFormat.formatToParts(d).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}`;
}

/** HH:MM theo giờ Việt Nam của một thời điểm. */
export const clockOf = (at: number) =>
  new Date(at).toLocaleTimeString('en-GB', {
    timeZone: TIME_ZONE,
    hour: '2-digit',
    minute: '2-digit',
  });

export const today = () => dateStr();

export function daysAgo(days: number) {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return dateStr(d);
}

/** Thứ trong tuần của một ngày YYYY-MM-DD, 0 là Chủ nhật. */
export const weekdayOf = (date: string) => new Date(date + 'T12:00:00').getDay();

/** Dời một ngày YYYY-MM-DD đi `days` ngày. */
export function shiftDate(date: string, days: number) {
  const d = new Date(date + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export const dateLabel = (v: string) =>
  v
    ? new Date(v + 'T12:00:00').toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' })
    : '—';

/** Ngày kèm năm, cho những thứ vài tháng mới ghi một lần. */
export const fullDate = (v: string) =>
  new Date(v + 'T12:00:00').toLocaleDateString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });

export const longToday = () =>
  new Date().toLocaleDateString('vi-VN', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: TIME_ZONE,
  });
