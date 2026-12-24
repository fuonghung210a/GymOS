import { ENERGY_LEVELS, levelOf, SORENESS_LEVELS } from '@/data/constants';
import type { AppData, Night, RecoveryEntry, Template } from '@/types';
import { shiftDate } from './date';
import { fmt } from './format';
import { clamp, mean, median } from './math';
import { completedSets, muscleVolume, rankMuscles, templateOn } from './stats';

// Ước tính năng lượng và mức phục hồi từ số đo khi ngủ. Quy tắc cố định, tính ngay trên máy.
// Phần nào không có số thì bỏ khỏi phép tính, không thay bằng số giả.

/** Số giờ ngủ nên đạt, trong khoảng 7 đến 9 giờ thường khuyên cho người lớn. */
export const SLEEP_TARGET = 7.5;
/** Số đêm có nhịp tim cần có trước khi so được với mức thường ngày. */
export const BASELINE_NIGHTS = 3;
const BASELINE_DAYS = 28;

const list = (items: string[]) => items.map((x) => x.toLowerCase()).join(', ');

export interface Factor {
  key: 'sleep' | 'before' | 'stages' | 'heart' | 'energy' | 'soreness' | 'muscles';
  label: string;
  /** Con số chính, ví dụ "6h40". */
  value: string;
  /** Vì sao số này tốt hay xấu. */
  note: string;
  /** 0 tới 100. */
  score: number;
}

export type Verdict = 'go' | 'light' | 'rest';

export interface Readiness {
  energy: { score: number; name: string; own: boolean };
  recovery: { score: number; name: string };
  verdict: Verdict;
  factors: Factor[];
  /** Số liệu có thêm thì kết quả sát hơn. */
  missing: string[];
}

/** 6.67 → "6h40", dưới một giờ thì "45 phút". */
export function hoursLabel(hours: number) {
  const minutes = Math.round(hours * 60);
  if (minutes < 60) return `${minutes} phút`;
  const rest = minutes % 60;
  return `${Math.floor(minutes / 60)}h${rest ? String(rest).padStart(2, '0') : ''}`;
}

const asleepOf = (n: Night) => (n.deep ?? 0) + (n.rem ?? 0) + (n.core ?? 0);

/** Tỷ lệ ngủ sâu cộng REM; null khi đồng hồ không ghi giai đoạn. */
function goodShare(night: Night | undefined) {
  if (!night || night.deep === undefined || night.rem === undefined) return null;
  const asleep = asleepOf(night);
  return asleep ? (night.deep + night.rem) / asleep : null;
}

/** Các đêm trước `date`, để biết mức thường ngày của chính người dùng. */
const nightsBefore = (entries: RecoveryEntry[], date: string, days: number) => {
  const from = shiftDate(date, -days);
  return entries.filter((x) => x.date >= from && x.date < date);
};

/** Nhịp tim khi ngủ thường ngày; null khi chưa đủ đêm để so. */
export function usualHeartRate(entries: RecoveryEntry[], date: string) {
  const rates = nightsBefore(entries, date, BASELINE_DAYS).flatMap((x) => x.night?.hr ?? []);
  return rates.length >= BASELINE_NIGHTS ? median(rates) : null;
}

function sleepFactor(hours: number): Factor {
  const short = SLEEP_TARGET - hours;
  return {
    key: 'sleep',
    label: 'Ngủ đêm qua',
    value: hoursLabel(hours),
    note:
      short <= 0.25
        ? 'đủ giấc'
        : short < 1
          ? `gần đủ, thiếu ${hoursLabel(short)} so với ${hoursLabel(SLEEP_TARGET)}`
          : `thiếu ${hoursLabel(short)} so với ${hoursLabel(SLEEP_TARGET)}`,
    score: clamp(((hours - 4) / (SLEEP_TARGET - 4)) * 100),
  };
}

function beforeFactor(entries: RecoveryEntry[], date: string): Factor | null {
  const hours = nightsBefore(entries, date, 3).flatMap((x) => x.sleep ?? []);
  if (hours.length < 2) return null;
  const average = mean(hours);
  return {
    key: 'before',
    label: 'Mấy đêm trước đó',
    value: hoursLabel(average),
    note: average < 6.5 ? 'thiếu ngủ dồn lại' : 'trung bình mỗi đêm, ổn',
    score: clamp(((average - 4) / (SLEEP_TARGET - 4)) * 100),
  };
}

function stagesFactor(entries: RecoveryEntry[], date: string, night: Night): Factor | null {
  const share = goodShare(night);
  if (share === null) return null;
  // Mỗi loại đồng hồ đoán giai đoạn một kiểu, nên ưu tiên so với chính các đêm trước.
  const own = nightsBefore(entries, date, BASELINE_DAYS).flatMap((x) => goodShare(x.night) ?? []);
  const usual = own.length >= 5 ? clamp(median(own), 0.25, 0.45) : 0.35;
  const awake = night.awake ?? 0;
  const wakeShare = awake / (asleepOf(night) + awake);
  const depth = clamp(100 - ((usual - share) / 0.2) * 100);
  const steady = clamp(100 - ((wakeShare - 0.08) / 0.17) * 100);
  const broken = steady < depth && steady < 70;
  return {
    key: 'stages',
    label: 'Ngủ sâu và REM',
    value: `${Math.round(share * 100)}%`,
    note: broken
      ? `ngủ chập chờn, thức ${awake} phút giữa đêm`
      : depth >= 80
        ? own.length >= 5
          ? 'ngang hoặc hơn mức thường ngày'
          : 'ở mức thường gặp'
        : `thấp hơn mức ${own.length >= 5 ? 'thường ngày' : 'hay gặp'}, khoảng ${Math.round(usual * 100)}%`,
    score: Math.min(depth, steady) * 0.6 + Math.max(depth, steady) * 0.4,
  };
}

function heartFactor(entries: RecoveryEntry[], date: string, hr: number): Factor | null {
  const usual = usualHeartRate(entries, date);
  if (usual === null) return null;
  const over = Math.round(hr - usual);
  return {
    key: 'heart',
    label: 'Nhịp tim khi ngủ',
    value: `${hr} nhịp`,
    note:
      over >= 3
        ? `cao hơn thường ngày ${over} nhịp, hay gặp khi mệt, sắp ốm, uống rượu hoặc ăn khuya`
        : over <= -3
          ? `thấp hơn thường ngày ${-over} nhịp`
          : `sát mức thường ngày, ${fmt(usual)}`,
    score: clamp(100 - Math.max(0, hr - usual - 1) * 12),
  };
}

const energyFactor = (value: number): Factor => ({
  key: 'energy',
  label: 'Năng lượng bạn chấm',
  value: `${value}/10`,
  note: levelOf(ENERGY_LEVELS, value).name.toLowerCase(),
  score: value * 10,
});

const sorenessFactor = (value: number): Factor => ({
  key: 'soreness',
  label: 'Đau mỏi toàn thân',
  value: `${value}/10`,
  note: levelOf(SORENESS_LEVELS, value).name.toLowerCase(),
  score: clamp(100 - Math.max(0, value - 2) * 12.5),
});

/** Tên gọi của mức đau mỏi chung, đứng cạnh tên các nhóm cơ. */
export const WHOLE_BODY = 'Toàn thân';
/** Từ mức "Đau vừa" thì coi là cơ chưa hồi phục. */
export const SORE_FROM = 5;

/** Các nhóm cơ đã chấm, đau nhất trước. */
const ratedMuscles = (entry: Pick<RecoveryEntry, 'soreMuscles'> | undefined) =>
  Object.entries(entry?.soreMuscles ?? {}).sort((a, b) => b[1] - a[1]);

/** "Ngực 6, vai 3, toàn thân 2"; rỗng khi chưa chấm. */
export function sorenessText(entry: Pick<RecoveryEntry, 'soreness' | 'soreMuscles'> | undefined) {
  const all = ratedMuscles(entry);
  if (entry?.soreness !== undefined) all.push([WHOLE_BODY, entry.soreness]);
  return all.map(([name, v], i) => `${i ? name.toLowerCase() : name} ${v}`).join(', ');
}

/** Đau ở vài nhóm cơ chỉ đổi buổi nên tập, không kéo điểm phục hồi cả người xuống. */
function musclesFactor(entry: RecoveryEntry): Factor | null {
  const rated = ratedMuscles(entry);
  if (!rated.length) return null;
  const sore = rated.filter(([, v]) => v >= SORE_FROM).map(([name]) => name);
  return {
    key: 'muscles',
    label: 'Đau mỏi từng cơ',
    value: sorenessText({ soreMuscles: entry.soreMuscles }),
    note: sore.length ? `nên để ${list(sore)} nghỉ thêm` : 'không cơ nào đau đáng kể',
    score: sorenessFactor(rated[0][1]).score,
  };
}

/** Mỗi dấu hiệu nặng bao nhiêu; thiếu dấu hiệu nào thì các phần còn lại tự chia lại. */
const ENERGY_WEIGHTS = { sleep: 45, stages: 20, before: 20, heart: 15 };
const RECOVERY_WEIGHTS = { heart: 35, sleep: 30, stages: 20, before: 15, soreness: 25, energy: 15 };

const MAIN: Factor['key'][] = ['sleep', 'heart', 'energy'];

function weigh(factors: Factor[], weights: Partial<Record<Factor['key'], number>>) {
  const used = factors.flatMap((f) => {
    const weight = weights[f.key];
    return weight ? [{ ...f, weight }] : [];
  });
  const total = used.reduce((all, f) => all + f.weight, 0);
  const score = used.reduce((all, f) => all + f.score * f.weight, 0) / (total || 1);
  // Dấu hiệu chính xấu thì không để các số khác kéo điểm lên: rất xấu là kém, hơi xấu thì chưa tốt.
  const worst = Math.min(100, ...used.filter((f) => MAIN.includes(f.key)).map((f) => f.score));
  // Mới biết mỗi giờ ngủ thì chưa đủ để khen là rất tốt.
  const thin = !used.some((f) => f.key === 'stages' || f.key === 'heart');
  return Math.round(Math.min(score, worst < 25 ? 45 : worst < 60 ? 74 : 100, thin ? 80 : 100));
}

const recoveryName = (score: number) => (score >= 75 ? 'Tốt' : score >= 50 ? 'Vừa' : 'Kém');

/** Đánh giá một ngày; null khi chưa có số đo nào của đêm trước ngày đó. */
export function readinessOn(data: Pick<AppData, 'recovery'>, date: string): Readiness | null {
  const entry = data.recovery.find((x) => x.date === date);
  if (!entry || (entry.sleep === undefined && !entry.night)) return null;
  const { sleep, night, energy, soreness } = entry;
  const hours = sleep ?? (night && asleepOf(night) / 60);
  const entries = data.recovery;
  const factors = [
    hours ? sleepFactor(hours) : null,
    beforeFactor(entries, date),
    night ? stagesFactor(entries, date, night) : null,
    night?.hr ? heartFactor(entries, date, night.hr) : null,
    energy === undefined ? null : energyFactor(energy),
    soreness === undefined ? null : sorenessFactor(soreness),
    musclesFactor(entry),
  ].filter((x) => x !== null);
  if (!factors.some((f) => f.key === 'sleep' || f.key === 'heart' || f.key === 'stages'))
    return null;

  const has = (key: Factor['key']) => factors.some((f) => f.key === key);
  const missing: string[] = [];
  if (!has('stages')) missing.push('giai đoạn ngủ');
  if (!has('heart')) {
    const known = nightsBefore(entries, date, BASELINE_DAYS).filter((x) => x.night?.hr).length;
    missing.push(
      night?.hr
        ? `nhịp tim khi ngủ của ${BASELINE_NIGHTS - known} đêm nữa để biết mức thường ngày`
        : 'nhịp tim khi ngủ',
    );
  }

  // Người dùng tự chấm thì tin cảm nhận của họ hơn số ước tính.
  const energyScore = energy === undefined ? weigh(factors, ENERGY_WEIGHTS) : energy * 10;
  const recoveryScore = weigh(factors, RECOVERY_WEIGHTS);
  const lowest = Math.min(energyScore, recoveryScore);
  // Có dấu hiệu đang đỏ thì chưa phải ngày để tăng tạ, dù điểm chung vẫn khá.
  const warned = factors.some((f) => f.key !== 'before' && f.key !== 'muscles' && f.score < 50);
  return {
    energy: {
      score: energyScore,
      name: levelOf(ENERGY_LEVELS, energyScore / 10).name,
      own: energy !== undefined,
    },
    recovery: { score: recoveryScore, name: recoveryName(recoveryScore) },
    verdict: recoveryScore < 50 || lowest < 35 ? 'rest' : lowest < 65 || warned ? 'light' : 'go',
    factors,
    missing,
  };
}

/** Các nhóm cơ đã tập từ 3 set trực tiếp trở lên trong ngày `date` hoặc hôm trước đó. */
export function tiredMuscles(data: Pick<AppData, 'workouts' | 'exercises'>, date: string) {
  const from = shiftDate(date, -1);
  const sets = data.workouts.filter((w) => w.date >= from && w.date <= date).flatMap(completedSets);
  return Object.entries(muscleVolume(sets, data.exercises))
    .filter(([, v]) => v.direct >= 3)
    .map(([group]) => group);
}

/** Các nhóm cơ tập trực tiếp trong `date` và hai hôm trước, mới nhất rồi tới nhiều set nhất. */
export function trainedMuscles(data: Pick<AppData, 'workouts' | 'exercises'>, date: string) {
  const result: { group: string; ago: number }[] = [];
  for (let ago = 0; ago <= 2; ago++) {
    const day = shiftDate(date, -ago);
    const sets = data.workouts.filter((w) => w.date === day).flatMap(completedSets);
    for (const [group, v] of rankMuscles(muscleVolume(sets, data.exercises)))
      if (v.direct && !result.some((x) => x.group === group)) result.push({ group, ago });
  }
  return result;
}

/** Các nhóm cơ người dùng chấm là còn đau trong ngày. */
const soreMusclesOn = (entries: RecoveryEntry[], date: string) =>
  ratedMuscles(entries.find((x) => x.date === date))
    .filter(([, v]) => v >= SORE_FROM)
    .map(([group]) => group);

const musclesOf = (t: Template, data: Pick<AppData, 'exercises'>) =>
  new Set(t.ex.flatMap((id) => data.exercises.find((e) => e.id === id)?.group ?? []));

/**
 * Buổi tập hợp nhất hôm nay: theo lịch nếu cơ đã được nghỉ, không thì buổi ít trùng cơ mệt nhất.
 * Cơ mệt là cơ mới tập hoặc được chấm là còn đau.
 */
export function sessionFor(data: AppData, date: string) {
  const sore = soreMusclesOn(data.recovery, date);
  const tired = [...new Set([...sore, ...tiredMuscles(data, date)])];
  const clash = (t: Template) => [...musclesOf(t, data)].filter((g) => tired.includes(g));
  const planned = templateOn(data, date);
  const last = (t: Template) =>
    data.workouts.reduce((d, w) => (w.name === t.name && w.date > d ? w.date : d), '');
  const best = [...data.templates]
    .filter((t) => t.ex.length)
    .sort((a, b) => clash(a).length - clash(b).length || last(a).localeCompare(last(b)))[0];
  return { planned, clash: planned ? clash(planned) : [], best, tired, sore };
}

const VERDICTS: Record<Verdict, string> = {
  go: 'Tập bình thường được',
  light: 'Tập được, nhưng nhẹ hơn',
  rest: 'Nên nghỉ hoặc vận động nhẹ',
};

/** Câu kết luận và việc nên làm hôm nay. */
export function adviceFor(data: AppData, date: string, { verdict, factors }: Readiness) {
  const trained = data.workouts.some((w) => w.date === date && completedSets(w).length);
  const { planned, clash, best, tired, sore } = sessionFor(data, date);
  /** "ngực còn đau và vai mới tập trong hai ngày qua" */
  const why = (groups: string[]) => {
    const hurt = groups.filter((g) => sore.includes(g));
    const recent = groups.filter((g) => !sore.includes(g));
    return [
      hurt.length && `${list(hurt)} còn đau`,
      recent.length && `${list(recent)} mới tập trong hai ngày qua`,
    ]
      .filter(Boolean)
      .join(' và ');
  };
  const steps: string[] = [];

  if (trained) steps.push('Hôm nay đã tập xong. Phần còn lại của ngày là ăn đủ đạm và ngủ đủ.');
  else if (verdict === 'rest')
    steps.push(
      'Đi bộ hoặc giãn cơ 20 đến 30 phút là đủ. Nếu vẫn muốn tập, bớt một nửa số set và giữ tạ nhẹ.',
    );
  else {
    const other = best && best.id !== planned?.id ? best : undefined;
    if (planned && !clash.length)
      steps.push(`Theo lịch: ${planned.name}, các cơ này đã được nghỉ.`);
    else if (planned)
      steps.push(
        `Lịch là ${planned.name} nhưng ${why(clash)}` +
          (other ? `; đổi sang ${other.name} sẽ hợp hơn.` : '; giảm bớt set cho các cơ đó.'),
      );
    else if (best)
      steps.push(
        tired.length
          ? `Nếu tập, chọn ${best.name}, vì ${why(tired)}.`
          : `Nếu tập, ${best.name} là buổi lâu chưa tập nhất.`,
      );
    steps.push(
      verdict === 'go'
        ? 'Bài nào buổi trước còn dư sức thì có thể tăng tạ.'
        : 'Bớt 1 set mỗi bài, dừng khi còn làm thêm được 2 đến 3 lần, chưa thử mức tạ mới.',
    );
  }

  const slept = factors.find((f) => f.key === 'sleep');
  const bed = slept && slept.score < 86 ? bedtime(data.recovery, date) : null;
  if (bed) steps.push(`Tối nay lên giường trước ${bed} để ngủ đủ ${hoursLabel(SLEEP_TARGET)}.`);
  return { title: trained ? 'Đã tập, giờ là lúc hồi phục' : VERDICTS[verdict], steps };
}

/** Giờ nên lên giường, tính lùi từ giờ hay dậy; null khi chưa biết giờ dậy. */
export function bedtime(entries: RecoveryEntry[], date: string) {
  const wakes = [...nightsBefore(entries, date, 14), ...entries.filter((x) => x.date === date)]
    .flatMap((x) => x.night?.to ?? [])
    .map((t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3)));
  if (wakes.length < 3) return null;
  // Thêm 15 phút để vào giấc, làm tròn 15 phút.
  const at = Math.round((median(wakes) - SLEEP_TARGET * 60 - 15) / 15) * 15;
  const minutes = (at + 1440) % 1440;
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}
