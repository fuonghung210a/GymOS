import { MUSCLE_GROUPS, WEEKDAYS } from '@/data/constants';
import type { AppData, Exercise, WorkoutSet } from '@/types';
import { dateLabel, shiftDate, today, weekdayOf } from './date';
import { foodDays, proteinOptions } from './foodCost';
import { servingText } from './foodText';
import { fmt, money } from './format';
import { isAssisted } from './load';
import { dayNumber, mean, median, slope, sum } from './math';
import {
  comparable,
  compareMuscles,
  isFew,
  MIN_GROUPS,
  WEEKLY_SETS,
  type MuscleState,
} from './muscleCompare';
import { bedtime, hoursLabel, SLEEP_TARGET } from './readiness';
import { closestInWeek, MIN_SESSIONS, sorenessPattern } from './soreness';
import {
  byDateAsc,
  completedSets,
  defaultPlan,
  findExercise,
  kindOf,
  muscleVolume,
  previousSets,
  setLabel,
  suggestIncrease,
  templateOn,
} from './stats';

// Nhận xét theo quy tắc, tính trên máy. Mỗi nhận xét phải có số liệu làm bằng chứng; chưa đủ dữ
// liệu thì không đoán mà báo ở phần còn thiếu.

export type Area = 'Tập' | 'Ăn' | 'Phục hồi' | 'Cơ thể';

export interface Finding {
  id: string;
  area: Area;
  /** good: đang tốt, giữ nguyên; act: nên thay đổi; note: để biết. */
  tone: 'good' | 'act' | 'note';
  title: string;
  evidence: string;
  action?: string;
  link?: string;
  /** Càng lớn càng nên đọc trước. */
  weight: number;
}

/** Dữ liệu còn thiếu và ghi thêm thì biết được gì. */
export interface Gap {
  need: string;
  unlocks: string;
  link: string;
}

const WEEKS = 4;
export const PERIOD = WEEKS * 7;

const names = (items: string[]) => items.join(', ').replace(/, ([^,]*)$/, ' và $1');
/** "+4,2"; quá nhỏ để thấy sau khi làm tròn thì chỉ là "0". */
export const signed = (v: number, digits = 1) => {
  const rounded = Number(v.toFixed(digits)) || 0;
  return `${rounded > 0 ? '+' : ''}${fmt(rounded, digits)}`;
};

const within = <T extends { date: string }>(items: T[], date: string, days: number) => {
  const from = shiftDate(date, 1 - days);
  return byDateAsc(items.filter((x) => x.date >= from && x.date <= date));
};

// --- Tập ---

type Trained = Pick<AppData, 'workouts' | 'exercises'> & Partial<Pick<AppData, 'recovery'>>;

interface Score {
  /** Sức của set, gộp tạ và số lần (Epley); bài không tạ là số lần, bài giữ là số giây. */
  power: number;
  /** Sức theo cùng một thang cho mọi bài, để so các nhóm cơ; 0 với bài giữ theo giây. */
  strength: number;
  /** Tạ × số lần, để thấy tiến bộ nhờ thêm set hoặc thêm reps ở các set sau. */
  work: number;
}

/** Phần cân nặng cơ thể phải nâng, ước chừng theo kiểu vận động. */
const BODY_SHARE: Record<string, number> = {
  'Vertical pull': 1,
  'Vertical push': 1,
  Squat: 0.85,
  Lunge: 0.85,
};
const USUAL_WEIGHT = 65;

/** Cách chấm điểm từng set; chỉ dùng để so trong cùng một bài. */
function scorer(data: Trained): (s: WorkoutSet) => Score {
  const body = byDateAsc(data.recovery ?? []).findLast((x) => x.weight)?.weight ?? USUAL_WEIGHT;
  const sets = data.workouts.flatMap(completedSets);
  // Có set đeo tạ thì cả bài tính theo tổng sức nặng, để so được với các buổi chưa đeo.
  const loaded = new Set(sets.filter((s) => s.weight > 0).map((s) => s.ex));
  return (s) => {
    const e = findExercise(data.exercises, s.ex);
    const kind = kindOf(e);
    const curve = (limit: number) => (s.reps > 0 ? 1 + (Math.min(s.reps, limit) - 1) / 30 : 0);
    if (kind === 'weight') {
      const power = s.weight * curve(20);
      return { power, strength: power, work: s.weight * s.reps };
    }
    if (!loaded.has(s.ex))
      return { power: s.reps, strength: kind === 'time' ? 0 : curve(30), work: s.reps };
    // Máy trợ lực mà để trống số kg thì không biết được đỡ bao nhiêu.
    const known = !isAssisted(e) || s.weight > 0;
    const own = body * (BODY_SHARE[e.pattern] ?? 0.6);
    const load = known ? Math.max(0, own + (isAssisted(e) ? -s.weight : s.weight)) : 0;
    const work = load * s.reps;
    return kind === 'time'
      ? { power: work, strength: 0, work }
      : { power: load * curve(30), strength: load * curve(30), work };
  };
}

export type LiftStatus = 'up' | 'flat' | 'down' | 'new';

export interface Lift {
  exercise: Exercise;
  /** `set` là set tốt nhất của buổi, `work` là tổng khối lượng, `count` là số set. */
  sessions: {
    date: string;
    set: WorkoutSet;
    count: number;
    power: number;
    strength: number;
    work: number;
  }[];
  /** Thay đổi của set tốt nhất theo đường xu hướng, phần trăm. */
  change: number;
  status: LiftStatus;
  /** Sức đứng yên nhưng tổng khối lượng tăng bằng này phần trăm: vẫn là đang lên. */
  workGain?: number;
  /** Thay đổi sức trong tối đa 4 tuần, so được giữa các bài; null với bài giữ theo giây. */
  pace: number | null;
  /** Trung bình số lần còn dư sức của các set ở ba buổi cuối. */
  rir: number;
}

/** Sức của từng bài trong 6 tuần, bài tập nhiều buổi nhất lên trước. */
export function lifts(data: Trained, date = today()): Lift[] {
  const workouts = within(data.workouts, date, 42);
  const score = scorer({ ...data, workouts });
  const byExercise = new Map<string, Lift['sessions']>();
  const efforts = new Map<string, number[]>();
  for (const w of workouts) {
    const best = new Map<string, Lift['sessions'][number]>();
    for (const set of completedSets(w)) {
      const { power, strength, work } = score(set);
      if (power <= 0) continue;
      const old = best.get(set.ex);
      const top = old && old.power >= power ? old : { set, power, strength };
      best.set(set.ex, {
        ...top,
        date: w.date,
        count: (old?.count ?? 0) + 1,
        work: (old?.work ?? 0) + work,
      });
      efforts.set(set.ex, [...(efforts.get(set.ex) ?? []), set.rir]);
    }
    for (const [id, session] of best) byExercise.set(id, [...(byExercise.get(id) ?? []), session]);
  }

  return [...byExercise]
    .map(([id, sessions]): Lift => {
      const span = dayNumber(sessions.at(-1)!.date) - dayNumber(sessions[0].date);
      /** Phần trăm thay đổi mỗi ngày theo đường xu hướng. */
      const daily = (key: 'power' | 'strength' | 'work') => {
        const points = sessions.map((s) => ({ x: dayNumber(s.date), y: s[key] }));
        return (slope(points) / mean(points.map((p) => p.y))) * 100;
      };
      const change = daily('power') * span;
      const enough = sessions.length >= 3 && span >= 10;
      const powers = sessions.map((s) => s.power);
      const recent = Math.max(...powers.slice(-3));
      const before = Math.max(0, ...powers.slice(0, -3));
      const stuck = sessions.length >= 5 && span >= 21 && recent <= before * 1.005;
      const strong: LiftStatus = !enough
        ? 'new'
        : change <= -4
          ? 'down'
          : change >= 2.5 && !stuck
            ? 'up'
            : 'flat';
      // So nửa sau với nửa đầu bằng trung vị, để một buổi tập vội không làm lệch.
      const half = Math.floor(sessions.length / 2);
      const works = sessions.map((s) => s.work);
      const workGain = daily('work') * span;
      const moreWork =
        strong === 'flat' &&
        change > -2.5 &&
        workGain >= 10 &&
        median(works.slice(-half)) >= median(works.slice(0, half)) * 1.08;
      return {
        exercise: findExercise(data.exercises, id),
        sessions,
        change,
        status: moreWork ? 'up' : strong,
        ...(moreWork && { workGain }),
        pace: sessions[0].strength > 0 ? daily('strength') * Math.min(span, PERIOD) : null,
        rir: mean((efforts.get(id) ?? []).slice(-9)),
      };
    })
    .sort((a, b) => b.sessions.length - a.sessions.length || b.change - a.change);
}

/** "60 × 8 (01/12) đến 65 × 8 (20/12)"; lên nhờ khối lượng thì kèm tổng số lần và số set. */
export const journey = ({ sessions, workGain }: Lift) => {
  const [first, last] = [sessions[0], sessions.at(-1)!];
  const text = (s: Lift['sessions'][number]) =>
    `${setLabel(s.set)}${workGain === undefined ? '' : `, ${s.count} set`} (${dateLabel(s.date)})`;
  return first === last ? text(last) : `${text(first)} đến ${text(last)}`;
};

/** "+4,2%", hoặc "+30% khối lượng" khi sức giữ nguyên mà tập được nhiều hơn. */
export const gainText = ({ change, workGain }: Lift) =>
  workGain === undefined ? `${signed(change)}%` : `${signed(workGain, 0)}% khối lượng`;

/** `skip` là các bài đã có lời khuyên khác nên không báo là chững. */
function liftFindings(all: Lift[], skip: (l: Lift) => boolean): Finding[] {
  const found: Finding[] = [];
  const up = all
    .filter((l) => l.status === 'up')
    .sort((a, b) => (b.workGain ?? b.change) - (a.workGain ?? a.change));
  const flat = all.filter((l) => l.status === 'flat' && l.sessions.length >= 5 && !skip(l));
  const down = all.filter((l) => l.status === 'down').sort((a, b) => a.change - b.change);
  if (up.length)
    found.push({
      id: 'lifts-up',
      area: 'Tập',
      tone: 'good',
      title: `${names(up.slice(0, 3).map((l) => l.exercise.name))} đang lên`,
      evidence: up
        .slice(0, 3)
        .map((l) => `${l.exercise.name}: ${journey(l)}, ${gainText(l)}`)
        .join('. '),
      weight: 60,
      link: '/analytics',
    });
  for (const l of flat.slice(0, 2))
    found.push({
      id: `flat-${l.exercise.id}`,
      area: 'Tập',
      tone: 'act',
      title: `${l.exercise.name} đang chững`,
      evidence: `${l.sessions.length} buổi trong 6 tuần, từ ${journey(l)}. Các buổi cuối còn dư khoảng ${fmt(l.rir)} lần mỗi set.`,
      action:
        l.rir >= 2.5
          ? 'Vẫn còn dư sức: buổi tới làm thêm 1 đến 2 lần mỗi set với mức tạ cũ, đủ số lần thì tăng tạ.'
          : l.rir <= 1
            ? 'Đang tập sát giới hạn: giảm khoảng 10% tạ trong một tuần, rồi quay lại mức cũ.'
            : 'Giữ tạ, mỗi buổi thêm 1 lần ở set đầu tiên. Sau 3 buổi vẫn không lên thì đổi khoảng số lần, ví dụ từ 10 xuống 6 đến 8.',
      weight: 62,
      link: '/analytics',
    });
  for (const l of down.slice(0, 2))
    found.push({
      id: `down-${l.exercise.id}`,
      area: 'Tập',
      tone: 'act',
      title: `${l.exercise.name} đang giảm sức`,
      evidence: `Từ ${journey(l)}, ${signed(l.change)}% theo xu hướng ${l.sessions.length} buổi.`,
      action:
        'Xem lại giấc ngủ và lượng ăn trước. Nếu hai thứ đó ổn, bớt 1 set và đưa bài này lên đầu buổi.',
      weight: 72,
      link: '/analytics',
    });
  return found;
}

/** Mục tiêu set và số lần của bài, theo giáo án đang có nó. */
const planOf = (data: AppData, e: Exercise) =>
  data.templates.find((t) => t.ex.includes(e.id))?.plan?.[e.id] ?? defaultPlan(e);

const increases = (data: AppData, all: Lift[]) =>
  all.flatMap(({ exercise }) => {
    const last = previousSets(data.workouts, exercise.id);
    const step = suggestIncrease(last, planOf(data, exercise), exercise);
    return step ? [{ exercise, ...step }] : [];
  });

function increaseFinding(found: ReturnType<typeof increases>): Finding[] {
  const ready = found.map(({ exercise, from, next }) =>
    isAssisted(exercise)
      ? `${exercise.name} giảm trợ lực ${fmt(from, 2)} xuống ${fmt(next, 2)} kg`
      : `${exercise.name} ${fmt(from, 2)} lên ${fmt(next, 2)} kg`,
  );
  if (!ready.length) return [];
  return [
    {
      id: 'increase',
      area: 'Tập',
      tone: 'act',
      title: `${ready.length} bài đã sẵn sàng tăng tạ`,
      evidence: 'Buổi gần nhất đủ số set, đủ số lần và đúng mức còn dư sức ở mọi set.',
      action: `Buổi tới: ${ready.slice(0, 4).join('; ')}${ready.length > 4 ? `; và ${ready.length - 4} bài khác` : ''}.`,
      weight: 66,
      link: '/training',
    },
  ];
}

/** Số tuần có dữ liệu trong kỳ, để bắt đầu dùng app giữa kỳ thì không bị chia nhỏ số set. */
const weeksCovered = (dates: string[], date: string) => {
  const first = dates.filter((d) => d > shiftDate(date, -PERIOD)).sort()[0];
  return first ? Math.min(WEEKS, Math.max(1, (dayNumber(date) - dayNumber(first) + 1) / 7)) : 0;
};

export interface MuscleLoad {
  group: string;
  /** Set mỗi tuần: trực tiếp tính 1, gián tiếp tính một nửa. */
  weekly: number;
}

export function weeklyMuscles(data: AppData, date = today()): MuscleLoad[] {
  const workouts = within(data.workouts, date, PERIOD);
  const weeks = weeksCovered(
    workouts.map((w) => w.date),
    date,
  );
  if (!weeks) return [];
  const volume = muscleVolume(workouts.flatMap(completedSets), data.exercises);
  return MUSCLE_GROUPS.map((group) => ({
    group,
    weekly: (volume[group].direct + volume[group].indirect / 2) / weeks,
  })).sort((a, b) => b.weekly - a.weekly);
}

/** Bài nên thêm cho một nhóm cơ: bài đã từng tập, và buổi đang tập nhóm đó hoặc nhóm gần nó. */
function whereToAdd(data: AppData, group: string) {
  const direct = data.exercises.filter((e) => e.group === group && !e.hidden);
  const uses = (id: string) => data.workouts.filter((w) => w.sets.some((s) => s.ex === id)).length;
  const exercise = [...direct].sort((a, b) => uses(b.id) - uses(a.id))[0];
  if (!exercise) return null;
  const share = (ids: string[]) =>
    ids.filter((id) => {
      const e = findExercise(data.exercises, id);
      return e.group === group || e.secondary === group;
    }).length;
  const template = [...data.templates].sort((a, b) => share(b.ex) - share(a.ex))[0];
  return { exercise, template: template && share(template.ex) ? template : undefined };
}

/** Nhóm cơ tiến chậm hơn hẳn các nhóm khác: tập ít thì thêm set, tập đủ thì đổi cách tập. */
function behindFindings(
  data: AppData,
  muscles: MuscleState[],
  all: Lift[],
  ready: ReturnType<typeof increases>,
): Finding[] {
  return muscles
    .filter((m) => m.behind)
    .sort((a, b) => a.pace! - a.others! - (b.pace! - b.others!))
    .slice(0, 2)
    .flatMap((m): Finding[] => {
      const own = all.filter((l) => l.exercise.group === m.group && l.status !== 'new');
      const main = own[0]?.exercise.name;
      const next = ready.find((x) => x.exercise.group === m.group);
      const few = isFew(m);
      const at = few ? whereToAdd(data, m.group) : null;
      const action = few
        ? at &&
          `Mỗi tuần thêm ${Math.min(4, Math.ceil(WEEKLY_SETS[0] - m.weekly))} set ${at.exercise.name}${at.template ? ` vào buổi ${at.template.name}` : ''}, rồi so lại sau 3 tuần.`
        : next
          ? `${next.exercise.name} đã đủ sức đổi mức tạ, hãy làm việc đó trước rồi mới tính tới thêm set.`
          : mean(own.map((l) => l.rir)) >= 2.5
            ? 'Các set còn dư nhiều sức: tập tới khi chỉ còn làm thêm được 1 đến 2 lần, giữ nguyên số set.'
            : m.weekly > WEEKLY_SETS[1]
              ? 'Số set đã nhiều, có thể cơ chưa kịp hồi: bớt 3 đến 5 set mỗi tuần rồi so lại sau 3 tuần.'
              : `Đưa ${main} lên đầu buổi, lúc còn khoẻ, và giữ số set. Sau 3 tuần vẫn không lên thì đổi sang bài khác cùng nhóm.`;
      return [
        {
          id: `behind-${m.group}`,
          area: 'Tập',
          tone: 'act',
          title: few ? `${m.group} đang tụt lại và tập còn ít` : `${m.group} tập đủ mà không lên`,
          evidence: `Sức các bài ${m.group.toLowerCase()} ${signed(m.pace!)}% trong khoảng 4 tuần, các nhóm cơ khác thường ${signed(m.others!)}%. Mỗi tuần ${fmt(m.weekly)} set.`,
          ...(action && { action }),
          weight: 65,
          link: '/analytics',
        },
      ];
    });
}

/** `told` là các nhóm cơ đã được nhắc thêm set ở nhận xét khác. */
function muscleFindings(data: AppData, date: string, told: Set<string>): Finding[] {
  const load = weeklyMuscles(data, date);
  const weeks = weeksCovered(
    data.workouts.map((w) => w.date),
    date,
  );
  // Chưa đủ hai tuần thì tuần đầu lệch là bình thường.
  if (weeks < 2) return [];
  const [min, max] = WEEKLY_SETS;
  const under = load.filter((m) => m.weekly < min * 0.7 && m.group !== 'Bụng').toReversed();
  const low = under.filter((m) => !told.has(m.group));
  const high = load.filter((m) => m.weekly > max * 1.15);
  const found: Finding[] = [];
  if (low.length) {
    const tips = low.slice(0, 2).flatMap(({ group, weekly }) => {
      const at = whereToAdd(data, group);
      if (!at) return [];
      const extra = Math.min(4, Math.ceil(min - weekly));
      return `thêm ${extra} set ${at.exercise.name}${at.template ? ` vào buổi ${at.template.name}` : ''}`;
    });
    found.push({
      id: 'muscle-low',
      area: 'Tập',
      tone: 'act',
      title: `${names(low.slice(0, 3).map((m) => m.group))} tập còn ít`,
      evidence: `${low
        .slice(0, 3)
        .map((m) => `${m.group} ${fmt(m.weekly)} set`)
        .join(
          ', ',
        )} mỗi tuần, trong khi khoảng hay được khuyên để tăng cơ là ${min} đến ${max} set.`,
      ...(tips.length && { action: `Mỗi tuần ${names(tips)}.` }),
      weight: 64,
      link: '/analytics',
    });
  }
  if (high.length)
    found.push({
      id: 'muscle-high',
      area: 'Tập',
      tone: 'act',
      title: `${names(high.slice(0, 2).map((m) => m.group))} tập khá nhiều`,
      evidence: `${high
        .slice(0, 2)
        .map((m) => `${m.group} ${fmt(m.weekly)} set`)
        .join(', ')} mỗi tuần. Quá khoảng ${max} set thì thêm set thường ít tác dụng hơn.`,
      action: 'Bớt 3 đến 5 set, chuyển sang nhóm cơ đang thiếu.',
      weight: 45,
      link: '/analytics',
    });
  if (!under.length && !high.length)
    found.push({
      id: 'muscle-even',
      area: 'Tập',
      tone: 'good',
      title: 'Các nhóm cơ được tập đủ',
      evidence: `Nhóm cơ nào ngoài bụng cũng đạt gần ${min} set trở lên mỗi tuần.`,
      weight: 40,
      link: '/analytics',
    });
  return found;
}

function attendance(data: AppData, date: string): Finding[] {
  const first = byDateAsc(data.workouts)[0]?.date;
  if (!first) return [];
  const from = first > shiftDate(date, -PERIOD) ? first : shiftDate(date, -PERIOD);
  const days = Array.from({ length: dayNumber(date) - dayNumber(from) }, (_, i) =>
    shiftDate(from, i),
  );
  const planned = days.filter((d) => templateOn(data, d));
  const trained = new Set(data.workouts.map((w) => w.date));
  const done = days.filter((d) => trained.has(d)).length;
  if (days.length < 10 || planned.length < 4) return [];
  const rate = done / planned.length;
  const evidence = `${done} buổi trong ${days.length} ngày, lịch hiện tại là ${planned.length} buổi.`;
  if (rate >= 0.85)
    return [
      {
        id: 'attendance',
        area: 'Tập',
        tone: 'good',
        title: 'Tập đều theo lịch',
        evidence,
        weight: 50,
        link: '/training',
      },
    ];
  const missed = (day: number) =>
    planned.filter((d) => weekdayOf(d) === day && !trained.has(d)).length;
  const [worst] = [...WEEKDAYS].sort((a, b) => missed(b[0]) - missed(a[0]));
  return [
    {
      id: 'attendance',
      area: 'Tập',
      tone: 'act',
      title: `Mới tập ${Math.round(rate * 100)}% số buổi đã xếp`,
      evidence:
        evidence +
        (missed(worst[0]) > 1 ? ` Hay bỏ nhất là ${worst[1]}, ${missed(worst[0])} lần.` : ''),
      action:
        missed(worst[0]) > 1
          ? `Dời buổi ${worst[1]} sang ngày khác, hoặc bớt một buổi mỗi tuần để lịch vừa sức.`
          : 'Bớt một buổi mỗi tuần cho vừa sức; tập đều quan trọng hơn lịch dày.',
      weight: 75,
      link: '/training',
    },
  ];
}

// --- Ăn và cân nặng ---

/** Tốc độ đổi cân (kg mỗi tuần) theo xu hướng; null khi số lần cân còn ít. */
export function weightTrend(data: Pick<AppData, 'recovery'>, date = today()) {
  const points = within(data.recovery, date, PERIOD).flatMap((x) =>
    x.weight === undefined ? [] : [{ x: dayNumber(x.date), y: x.weight }],
  );
  if (points.length < 4 || points.at(-1)!.x - points[0].x < 10) return null;
  return {
    perWeek: slope(points) * 7,
    weight: mean(points.slice(-3).map((p) => p.y)),
    count: points.length,
    days: points.at(-1)!.x - points[0].x + 1,
  };
}

function proteinFinding(data: AppData, date: string): Finding[] {
  const { full } = foodDays(data, PERIOD, date);
  const goal = data.goals.protein;
  if (full.length < 4 || goal <= 0) return [];
  const average = mean(full.map((d) => d.total.p));
  const reached = full.filter((d) => d.total.p >= goal * 0.9).length;
  const weight = byDateAsc(data.recovery).findLast((x) => x.weight)?.weight;
  const perKg = weight ? `, tức ${fmt(average / weight, 1)}g cho mỗi kg cân nặng` : '';
  const evidence = `Trung bình ${fmt(average)}/${fmt(goal)}g mỗi ngày${perKg}. Đạt mục tiêu ${reached}/${full.length} ngày.`;
  if (average >= goal * 0.92)
    return [
      {
        id: 'protein',
        area: 'Ăn',
        tone: 'good',
        title: 'Ăn đủ đạm',
        evidence,
        weight: 55,
        link: '/nutrition',
      },
    ];

  const dates = new Set(full.map((d) => d.date));
  const byMeal = ['Sáng', 'Trưa', 'Tối'].map((meal) => {
    const items = data.meals.filter((m) => m.meal === meal && dates.has(m.date));
    const protein = sum(
      items.map((m) => {
        const f = data.foods.find((x) => x.id === m.food);
        return f ? (f.p * m.grams) / f.gram : 0;
      }),
    );
    return { meal, protein: protein / full.length };
  });
  const weakest = byMeal.sort((a, b) => a.protein - b.protein)[0];
  const [best] = proteinOptions(data, goal - average);
  return [
    {
      id: 'protein',
      area: 'Ăn',
      tone: 'act',
      title: `Thiếu khoảng ${fmt(goal - average)}g đạm mỗi ngày`,
      evidence: `${evidence} Bữa ${weakest.meal.toLowerCase()} ít nhất, khoảng ${fmt(weakest.protein)}g.`,
      ...(best && {
        action: `Thêm vào bữa ${weakest.meal.toLowerCase()}: ${servingText(best.food, best.grams)}, được ${fmt(best.protein)}g đạm, khoảng ${money(best.money)}.`,
      }),
      weight: average < goal * 0.8 ? 80 : 65,
      link: '/economics',
    },
  ];
}

/** Tốc độ đổi cân hợp lý mỗi tuần theo mục đích, phần trăm cân nặng. */
const RATES = {
  cut: { low: -1, high: -0.3, text: 'giảm mỡ', want: 'giảm 0,3 đến 1%' },
  keep: { low: -0.25, high: 0.25, text: 'giữ cân', want: 'đổi dưới 0,25%' },
  gain: { low: 0.1, high: 0.5, text: 'tăng cơ', want: 'tăng 0,1 đến 0,5%' },
};

/** Một kg cân nặng thay đổi ứng với khoảng 7700 kcal dư hoặc thiếu. */
const KCAL_PER_KG = 7700;

/** Mức calo giữ cân suy ra từ lượng ăn và cân nặng thật; null khi ghi chưa đủ dày. */
export function realMaintenance(data: AppData, date = today()) {
  const trend = weightTrend(data, date);
  if (!trend || trend.days < 14) return null;
  const { full } = foodDays(data, trend.days, date);
  if (full.length < 10 || full.length < trend.days * 0.6) return null;
  const eaten = mean(full.map((d) => d.total.kcal));
  return { eaten, kcal: eaten - (trend.perWeek * KCAL_PER_KG) / 7, days: full.length };
}

function weightFindings(data: AppData, date: string): Finding[] {
  const trend = weightTrend(data, date);
  if (!trend) return [];
  const percent = (trend.perWeek / trend.weight) * 100;
  const real = realMaintenance(data, date);
  const moving =
    Math.abs(trend.perWeek) < 0.05
      ? 'gần như đứng yên'
      : `${trend.perWeek > 0 ? 'tăng' : 'giảm'} ${fmt(Math.abs(trend.perWeek), 2)} kg mỗi tuần (${fmt(Math.abs(percent), 1)}%)`;
  const maintenance = real
    ? ` Đối chiếu ${real.days} ngày ăn, mức giữ cân thật của bạn khoảng ${fmt(Math.round(real.kcal / 50) * 50)} kcal.`
    : '';
  const seen = `${trend.count} lần cân trong ${trend.days} ngày: ${moving}.`;
  const aim = data.profile?.aim;
  if (!aim)
    return [
      {
        id: 'weight',
        area: 'Cơ thể',
        tone: 'note',
        title: `Cân nặng ${moving}`,
        evidence: seen + maintenance,
        action:
          'Vào Cài đặt, bấm Tính mục tiêu và chọn tăng cơ, giữ cân hay giảm mỡ để biết tốc độ này có hợp không.',
        weight: 48,
        link: '/settings',
      },
    ];
  const rate = RATES[aim];
  const evidence = `${seen} Để ${rate.text}, nên ${rate.want} mỗi tuần.${maintenance}`;
  if (percent >= rate.low && percent <= rate.high)
    return [
      {
        id: 'weight',
        area: 'Cơ thể',
        tone: 'good',
        title: `Cân nặng đi đúng hướng ${rate.text}`,
        evidence,
        weight: 58,
        link: '/recovery/body',
      },
    ];
  const over = percent > rate.high;
  // Lệch bao nhiêu thì chỉnh bấy nhiêu, nhưng mỗi lần chỉ chỉnh 100 tới 300 kcal.
  const off = Math.abs(percent - (over ? rate.high : rate.low)) / 100;
  const raw = (off * trend.weight * KCAL_PER_KG) / 7;
  const step = Math.min(300, Math.max(100, Math.round(raw / 50) * 50));
  const title =
    aim === 'gain' && percent < -0.1
      ? 'Đang sụt cân dù mục đích là tăng cơ'
      : aim === 'cut' && percent > 0.1
        ? 'Đang tăng cân dù mục đích là giảm mỡ'
        : `Cân nặng ${aim === 'cut' ? 'giảm' : aim === 'gain' || over ? 'tăng' : 'giảm'} ${over === (aim !== 'cut') || aim === 'keep' ? 'nhanh' : 'chậm'} hơn mức nên có để ${rate.text}`;
  // Đang ăn thấp rồi thì không khuyên cắt thêm.
  const low = over && real !== null && real.eaten - step < trend.weight * 22;
  const action = low
    ? 'Lượng ăn đã thấp, không nên cắt thêm. Thêm 20 đến 30 phút đi bộ mỗi ngày, và kiểm tra xem có ghi thiếu bữa không.'
    : `${over ? 'Bớt' : 'Thêm'} khoảng ${step} kcal mỗi ngày, giữ nguyên đạm, rồi xem lại sau hai tuần.`;
  return [
    {
      id: 'weight',
      area: 'Cơ thể',
      tone: 'act',
      title,
      evidence,
      action,
      weight: 78,
      link: '/nutrition',
    },
  ];
}

function weekendFinding(data: AppData, date: string): Finding[] {
  const { full } = foodDays(data, PERIOD, date);
  const isWeekend = (d: string) => [0, 6].includes(weekdayOf(d));
  const off = full.filter((d) => isWeekend(d.date)).map((d) => d.total.kcal);
  const on = full.filter((d) => !isWeekend(d.date)).map((d) => d.total.kcal);
  if (off.length < 3 || on.length < 5) return [];
  const gap = mean(off) - mean(on);
  if (Math.abs(gap) < mean(on) * 0.15) return [];
  return [
    {
      id: 'weekend',
      area: 'Ăn',
      tone: 'note',
      title: `Cuối tuần ăn ${gap > 0 ? 'nhiều' : 'ít'} hơn ngày thường ${fmt(Math.abs(gap))} kcal`,
      evidence: `Thứ Bảy, Chủ nhật trung bình ${fmt(mean(off))} kcal; ngày thường ${fmt(mean(on))} kcal.`,
      action: `Hai ngày này đủ làm lệch cả tuần ${fmt((Math.abs(gap) * 2) / 7)} kcal mỗi ngày. Định trước một bữa chính cho cuối tuần sẽ dễ giữ hơn.`,
      weight: 46,
      link: '/nutrition',
    },
  ];
}

// --- Phục hồi ---

function sleepFindings(data: AppData, date: string): Finding[] {
  const nights = within(data.recovery, date, 14);
  const hours = nights.flatMap((x) => x.sleep ?? []);
  if (hours.length < 5) return [];
  const average = mean(hours);
  const short = hours.filter((h) => h < 6.5).length;
  // Giờ đi ngủ tính từ trưa để 23:50 và 00:10 nằm cạnh nhau.
  const beds = nights
    .flatMap((x) => x.night?.from ?? [])
    .map((t) => (Number(t.slice(0, 2)) * 60 + Number(t.slice(3)) + 720) % 1440);
  const spread = beds.length >= 5 ? Math.sqrt(mean(beds.map((b) => (b - mean(beds)) ** 2))) : 0;
  const clock = (b: number) => {
    const m = (b + 720) % 1440;
    return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  };
  const found: Finding[] = [];
  const evidence = `Trung bình ${hoursLabel(average)} trong ${hours.length} đêm, ${short} đêm dưới 6h30.`;
  if (average >= 7)
    found.push({
      id: 'sleep',
      area: 'Phục hồi',
      tone: 'good',
      title: 'Ngủ đủ giấc',
      evidence,
      weight: 52,
      link: '/recovery/sleep',
    });
  else {
    const bed = bedtime(data.recovery, date);
    found.push({
      id: 'sleep',
      area: 'Phục hồi',
      tone: 'act',
      title: `Mỗi đêm ngủ thiếu khoảng ${hoursLabel(SLEEP_TARGET - average)}`,
      evidence,
      action: bed
        ? `Theo giờ bạn hay dậy, lên giường trước ${bed} là đủ ${hoursLabel(SLEEP_TARGET)}.`
        : 'Đi ngủ sớm hơn 30 phút trong tuần này rồi so lại.',
      weight: average < 6 ? 85 : 70,
      link: '/recovery/sleep',
    });
  }
  if (spread > 60)
    found.push({
      id: 'bedtime',
      area: 'Phục hồi',
      tone: 'act',
      title: 'Giờ đi ngủ chưa đều',
      evidence: `Sớm nhất ${clock(Math.min(...beds))}, muộn nhất ${clock(Math.max(...beds))} trong ${beds.length} đêm.`,
      action: 'Chọn một giờ cố định, lệch không quá 30 phút kể cả cuối tuần.',
      weight: 56,
      link: '/recovery/sleep',
    });
  return found;
}

function heartFinding(data: AppData, date: string): Finding[] {
  const rates = within(data.recovery, date, 42).flatMap((x) => x.night?.hr ?? []);
  if (rates.length < 10) return [];
  const now = median(rates.slice(-5));
  const usual = median(rates.slice(0, -5));
  const shift = Math.round(now - usual);
  if (Math.abs(shift) < 3) return [];
  const evidence = `5 đêm gần nhất quanh ${fmt(now)} nhịp, trước đó quanh ${fmt(usual)}.`;
  return [
    shift > 0
      ? {
          id: 'heart',
          area: 'Phục hồi',
          tone: 'act',
          title: `Nhịp tim khi ngủ cao hơn trước ${shift} nhịp`,
          evidence,
          action:
            'Thường gặp khi tập dồn, thiếu ngủ, căng thẳng hoặc sắp ốm. Tập nhẹ vài ngày; kéo dài trên hai tuần hoặc thấy khó chịu thì nên đi khám.',
          weight: 76,
          link: '/recovery/heart',
        }
      : {
          id: 'heart',
          area: 'Phục hồi',
          tone: 'good',
          title: `Nhịp tim khi ngủ thấp hơn trước ${-shift} nhịp`,
          evidence: `${evidence} Thường là dấu hiệu thể lực lên hoặc hồi phục tốt hơn.`,
          weight: 54,
          link: '/recovery/heart',
        },
  ];
}

/** So sức các buổi sau đêm ngủ ít với các buổi sau đêm ngủ đủ. */
export function sleepEffect(
  data: Pick<AppData, 'workouts' | 'exercises' | 'recovery'>,
  date = today(),
) {
  const workouts = within(data.workouts, date, 90);
  const score = scorer({ ...data, workouts });
  const sleepOf = new Map(data.recovery.map((x) => [x.date, x.sleep]));
  const past = new Map<string, number[]>();
  const short: number[] = [];
  const good: number[] = [];
  for (const w of workouts) {
    const best = new Map<string, number>();
    for (const s of completedSets(w)) best.set(s.ex, Math.max(best.get(s.ex) ?? 0, score(s).power));
    // So với chính bài đó ở ba buổi trước, để tiến bộ chung không làm lệch.
    const ratios = [...best].flatMap(([ex, value]) => {
      const before = past.get(ex)?.slice(-3) ?? [];
      return before.length >= 2 && mean(before) > 0 ? [value / mean(before) - 1] : [];
    });
    for (const [ex, value] of best) past.set(ex, [...(past.get(ex) ?? []), value]);
    const hours = sleepOf.get(w.date);
    if (!ratios.length || hours === undefined) continue;
    if (hours < 6.5) short.push(mean(ratios) * 100);
    else if (hours >= 7) good.push(mean(ratios) * 100);
  }
  if (short.length < 4 || good.length < 4) return null;
  return { gap: mean(good) - mean(short), short: short.length, good: good.length };
}

function sleepEffectFinding(data: AppData, date: string): Finding[] {
  const effect = sleepEffect(data, date);
  if (!effect || effect.gap < 1.5) return [];
  return [
    {
      id: 'sleep-effect',
      area: 'Phục hồi',
      tone: 'note',
      title: `Sau đêm ngủ ít, bạn nâng yếu hơn khoảng ${fmt(effect.gap, 1)}%`,
      evidence: `So ${effect.short} buổi sau đêm ngủ dưới 6h30 với ${effect.good} buổi sau đêm từ 7 giờ, tính trên cùng bài tập. Đây là mối liên hệ, chưa chắc là nguyên nhân.`,
      action: 'Xếp buổi nặng nhất vào ngày sau đêm ngủ đủ.',
      weight: 68,
      link: '/recovery/sleep',
    },
  ];
}

const dayText = (day: number) => WEEKDAYS.find(([d]) => d === day)![1];

/** Lịch tập nhóm cơ sớm hơn mức nó kịp hồi, và bài hay làm mỏi lâu. */
function sorenessFindings(data: AppData, date: string): Finding[] {
  const { muscles, exercises } = sorenessPattern(data, date);
  const found: Finding[] = [];
  for (const m of muscles) {
    const close = closestInWeek(data, m.group);
    if (!close || close.gap >= m.restDays) continue;
    found.push({
      id: `rest-${m.group}`,
      area: 'Phục hồi',
      tone: 'act',
      title: `Lịch cho ${m.group.toLowerCase()} nghỉ chưa đủ`,
      evidence: `${m.sessions} buổi gần đây, ${m.group.toLowerCase()} thường ${m.atLeast ? 'cần ít nhất' : 'cần khoảng'} ${m.restDays} ngày mới hết đau. Lịch đang xếp ${dayText(close.from)} rồi ${dayText(close.to)}, cách ${close.gap} ngày.`,
      action: `Dời một trong hai buổi để cách nhau ${m.restDays} ngày, hoặc bớt 1 đến 2 set ${m.group.toLowerCase()} ở buổi đầu.`,
      weight: 63,
      link: '/recovery',
    });
    // Nhóm hồi lâu nhất là đủ để sửa lịch, kể thêm chỉ rối.
    break;
  }
  const [worst] = exercises;
  if (worst) {
    const name = names(worst.exercises.map((e) => e.name));
    found.push({
      id: 'sore-exercise',
      area: 'Phục hồi',
      tone: 'note',
      title: `${name} hay làm ${worst.group.toLowerCase()} mỏi lâu`,
      evidence: `Có bài này thì đau trung bình ${fmt(worst.withDays, 1)} ngày, không có thì ${fmt(worst.withoutDays, 1)} ngày, tính trên ${worst.sessions} buổi có bài. Đây là mối liên hệ, chưa chắc là nguyên nhân.`,
      action: 'Xếp bài này trước ngày nghỉ, hoặc bớt 1 set rồi xem có đỡ mỏi không.',
      weight: 57,
      link: '/recovery',
    });
  }
  return found;
}

// --- Thành phần cơ thể ---

function inbodyFinding(data: AppData): Finding[] {
  const scans = byDateAsc(data.inbody).filter((x) => x.muscle !== undefined && x.fat !== undefined);
  const [a, b] = scans.slice(-2);
  if (!b || dayNumber(b.date) - dayNumber(a.date) < 14) return [];
  const muscle = b.muscle! - a.muscle!;
  const fat = b.fat! - a.fat!;
  const evidence = `Từ ${dateLabel(a.date)} đến ${dateLabel(b.date)}: cơ xương ${signed(muscle)} kg, mỡ ${signed(fat)} kg.`;
  const base = { id: 'inbody', area: 'Cơ thể', evidence, link: '/recovery/body' } as const;
  // Lệch dưới nửa kg nằm trong sai số của máy.
  if (Math.abs(muscle) < 0.5 && Math.abs(fat) < 0.5) return [];
  if (muscle <= -0.5)
    return [
      {
        ...base,
        tone: 'act',
        title: `Đang mất cơ ${fmt(-muscle, 1)} kg`,
        action:
          'Giữ đạm đủ mỗi ngày, giữ mức tạ nặng và đừng cắt quá nhiều calo. Đo lại cùng giờ, trước khi ăn và tập, để chắc không phải do nước.',
        weight: 82,
      },
    ];
  if (muscle >= 0.5 && fat <= 0.3)
    return [
      {
        ...base,
        tone: 'good',
        title: fat <= -0.5 ? 'Vừa tăng cơ vừa giảm mỡ' : 'Tăng cơ mà gần như không thêm mỡ',
        weight: 74,
      },
    ];
  if (fat <= -0.5)
    return [{ ...base, tone: 'good', title: 'Giảm mỡ mà vẫn giữ được cơ', weight: 73 }];
  if (fat > muscle)
    return [
      {
        ...base,
        tone: 'act',
        title: 'Mỡ đang tăng nhanh hơn cơ',
        action: 'Bớt 100 đến 200 kcal mỗi ngày, giữ nguyên đạm và số buổi tập.',
        weight: 71,
      },
    ];
  return [{ ...base, tone: 'note', title: 'Tăng cả cơ lẫn mỡ, cơ nhiều hơn', weight: 50 }];
}

// --- Còn thiếu gì ---

function gapsOf(data: AppData, all: Lift[], date: string): Gap[] {
  const gaps: Gap[] = [];
  const sessions = all[0]?.sessions.length ?? 0;
  if (!all.some((l) => l.status !== 'new'))
    gaps.push({
      need: sessions
        ? 'Tập lại các bài cũ, đủ 3 buổi cách nhau từ 10 ngày'
        : 'Ghi buổi tập đầu tiên',
      unlocks: 'bài nào đang lên, chững hay giảm',
      link: '/training',
    });
  if (
    all.length &&
    weeksCovered(
      data.workouts.map((w) => w.date),
      date,
    ) < 2
  )
    gaps.push({
      need: 'Ghi đủ 2 tuần tập',
      unlocks: 'nhóm cơ nào tập ít, nhóm nào nhiều',
      link: '/training',
    });
  if (
    all.some((l) => l.status !== 'new') &&
    weeklyMuscles(data, date).length &&
    comparable(all).size < MIN_GROUPS
  )
    gaps.push({
      need: `Tập đều ít nhất ${MIN_GROUPS} nhóm cơ, mỗi nhóm có một bài đủ 3 buổi`,
      unlocks: 'nhóm cơ nào đang tụt lại so với các nhóm khác',
      link: '/training',
    });
  const { full, partial } = foodDays(data, PERIOD, date);
  if (full.length < 4)
    gaps.push({
      need: `Ghi đủ bữa thêm ${4 - full.length} ngày${partial ? `, ${partial} ngày trước ghi thiếu nên không tính` : ''}`,
      unlocks: 'đạm và calo thực ăn so với mục tiêu, bữa nào yếu',
      link: '/nutrition',
    });
  if (!weightTrend(data, date))
    gaps.push({
      need: 'Cân ít nhất 4 lần, trải trên 10 ngày',
      unlocks: 'tốc độ tăng giảm cân có hợp mục đích không',
      link: '/recovery',
    });
  else if (!realMaintenance(data, date))
    gaps.push({
      need: 'Cân và ghi ăn đều trong 2 tuần',
      unlocks: 'mức calo giữ cân thật của riêng bạn',
      link: '/nutrition',
    });
  if (within(data.recovery, date, 14).filter((x) => x.sleep !== undefined).length < 5)
    gaps.push({
      need: 'Có giờ ngủ của 5 đêm trong 2 tuần',
      unlocks: 'thiếu ngủ bao nhiêu, nên đi ngủ lúc nào',
      link: '/recovery/sleep',
    });
  if (sessions && !sorenessPattern(data, date).muscles.length)
    gaps.push({
      need: `Chấm đau mỏi nhóm cơ vào các hôm sau khi tập, đủ ${MIN_SESSIONS} buổi`,
      unlocks: 'mỗi nhóm cơ cần nghỉ mấy ngày, bài nào làm mỏi lâu',
      link: '/recovery',
    });
  return gaps;
}

/** Mọi nhận xét cho tới ngày `date`, điều đáng làm nhất lên trước. */
export function insightsOf(data: AppData, date = today()) {
  const all = lifts(data, date);
  const ready = increases(data, all);
  const muscles = compareMuscles(weeklyMuscles(data, date), all);
  const behind = behindFindings(data, muscles, all, ready);
  const told = new Set(
    muscles.filter((m) => behind.some((f) => f.id === `behind-${m.group}`)).map((m) => m.group),
  );
  const findings = [
    ...liftFindings(
      all,
      ({ exercise }) =>
        ready.some((x) => x.exercise.id === exercise.id) || told.has(exercise.group),
    ),
    ...increaseFinding(ready),
    ...behind,
    ...muscleFindings(data, date, told),
    ...attendance(data, date),
    ...proteinFinding(data, date),
    ...weightFindings(data, date),
    ...weekendFinding(data, date),
    ...sleepFindings(data, date),
    ...heartFinding(data, date),
    ...sleepEffectFinding(data, date),
    ...sorenessFindings(data, date),
    ...inbodyFinding(data),
  ].sort((a, b) => b.weight - a.weight);
  return {
    findings,
    lifts: all,
    muscles,
    gaps: gapsOf(data, all, date),
  };
}
