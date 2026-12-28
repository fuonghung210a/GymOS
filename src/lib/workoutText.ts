import type { Exercise, Workout, WorkoutSet } from '@/types';
import { isAssisted } from './load';
import { normalize, search } from './search';
import { countUsage, kindOf } from './stats';

// Đọc buổi tập viết bằng chữ, ví dụ "pull up 4 set, set 1 40kg 12 rep, set 2 45kg 12 rep".
// Phần nào không chắc thì báo lại (`issue`) để người dùng sửa, không tự bịa số.

type SetDraft = Partial<Pick<WorkoutSet, 'weight' | 'reps' | 'rir' | 'warmup'>>;

export interface TextExercise {
  /** Tên như người dùng viết, cũng là khoá để nhớ bài họ chọn lại. */
  query: string;
  exercise?: Exercise;
  /** Các bài khớp với tên đã viết, bài hợp nhất lên trước. */
  candidates: Exercise[];
  sets: WorkoutSet[];
  /** Số set đã nói mà chưa kể ra, ví dụ viết 4 set nhưng mới tả 2. */
  missing: number;
  issue?: string;
}

export interface WorkoutText {
  items: TextExercise[];
  /** Tên buổi, nếu có dòng như "Buổi Pull". */
  title?: string;
  yesterday: boolean;
}

/** Không ghi RIR thì dùng mức này, giống khi ghi bằng tay. */
export const DEFAULT_RIR = 2;
const LIMITS = { sets: 20, weight: 1000, reps: 200, seconds: 3600, rir: 10 };

/** Cách gọi quen thuộc của các bài hay tập, đã bỏ dấu. */
const ALIASES: Record<string, string[]> = {
  SQ: ['squat', 'ganh ta', 'ganh dui'],
  BP: ['bench', 'day nguc', 'nam day nguc'],
  RDL: ['rdl'],
  deadlift: ['deadlift', 'dl'],
  'db-bp': ['day nguc', 'nam day nguc'],
  'db-incline-bp': ['day nguc tren', 'day nguc doc'],
  'incline-bp': ['day nguc tren', 'day nguc doc'],
  OHP: ['ohp', 'day vai', 'shoulder press'],
  LP: ['dap dui', 'dap chan'],
  LAT: ['lat', 'keo xo', 'lat pull'],
  ROW: ['row', 'cheo', 'cable row', 'keo cap'],
  BC: ['curl', 'cuon tay truoc', 'tay truoc'],
  PD: ['pushdown', 'tay sau', 'keo cap tay sau'],
  LR: ['dang vai', 'bay vai', 'nang vai'],
  LC: ['leg curl', 'moc dui', 'gap chan', 'dui sau'],
  'leg-ext': ['da dui', 'duoi chan', 'dui truoc'],
  CALF: ['calf', 'nhon chan', 'nhon got', 'bap chan'],
  CR: ['gap bung'],
  HT: ['hip thrust', 'day hong'],
  'pec-deck': ['ep nguc', 'fly', 'pec deck'],
  'push-up': ['chong day'],
  'pull-up': ['du xa', 'len xa'],
  dip: ['dips', 'xa kep'],
  'assisted-dip': ['assisted dips', 'dip tro luc', 'dips tro luc', 'xa kep tro luc', 'dip may'],
  'assisted-pull-up': ['pull up tro luc', 'keo xa tro luc', 'du xa tro luc'],
  abduction: ['mo hong', 'banh dui'],
  adduction: ['khep hong', 'khep dui', 'ep dui'],
  'bayesian-curl': ['bayesian'],
};

const N = String.raw`\d+(?:\.\d{1,2}|,(?:5|50|25|75))?(?![\d])`;
const KG = 'kgs?|ky|ki|kilo|can|k';
const LB = 'lbs?|pounds?';
const REP = 'reps?|lan|cai|r';
const TOKENS: [type: TokenType, pattern: RegExp][] = (
  [
    ['yesterday', String.raw`hom qua\b`],
    ['warm', String.raw`(?:khoi dong|warm[ -]?up|kd)\b`],
    ['main', String.raw`(?:(?:sets?|hiep)\s*)?chinh\b`],
    // Giờ nghỉ và góc ghế là số nhưng không phải kết quả của set.
    // Số thứ tự đầu dòng: "1. Bench".
    ['skip', String.raw`(?<=(?:^|\n)[ \t]*)(?:\d+[.)]|-)\s*(?=[a-z])`],
    ['same', String.raw`(?:nhu|giong|y)\s*(?:sets?|hiep)?\s*(\d+|truoc|tren|cu)\b`],
    ['last', String.raw`(?:sets?|hiep)\s*cuoi(?:\s*cung)?\b`],
    ['fail', String.raw`(?:to\s*)?(?:failure|fail|that bai|kiet suc)\b`],
    // "1: 60x10, 2: 60x8"
    ['marker', String.raw`(\d+)\s*:(?!\d)|(?<=(?:^|\n)[ \t]*)(\d+)[.)]\s+(?=\d)`],
    ['skip', String.raw`nghi\s*\d+\s*(?:giay|phut|s|p)?\b|\d+\s*do\b`],
    ['rir', String.raw`(?:rir|(?:con )?du)\s*:?\s*(\d+)(?:\s*(?:${REP})\b)?`],
    ['rpe', String.raw`rpe\s*:?\s*(${N})`],
    [
      'cross',
      String.raw`(${N})\s*(${KG})?\s*[x×*]\s*(${N})\s*(${KG}|${REP})?(?:\s*[x×*]\s*(${N})\s*(${KG})?)?(?![a-z])`,
    ],
    ['count', String.raw`(\d+)\s*(?:sets?|hiep)\b(\s*:)?`],
    [
      'marker',
      String.raw`(?:sets?|hiep)\s*(?:thu\s*)?(\d+)(?:(?:-|\s*(?:den|toi|va)\s*)(?:set\s*)?(\d+)(?!\d|[.,]\d|\s*(?:${KG}|${REP})\b))?(?!\d|\s*[x×*])`,
    ],
    ['minutes', String.raw`(\d+)\s*(?:phut|p|min)\b\s*(?:(\d+)\s*(?:giay|s)?\b)?`],
    ['seconds', String.raw`(\d+)\s*(?:giay|secs?|s)\b`],
    ['pounds', String.raw`(${N})\s*(?:${LB})\b`],
    ['weight', String.raw`(${N})\s*(?:${KG})\b`],
    ['reps', String.raw`(\d+)\s*(?:${REP})\b`],
    ['number', String.raw`(${N})`],
    ['break', String.raw`[,;\n+…]|\.(?!\d)|(?:roi|sau do|tiep theo|tiep den)\b`],
    ['word', String.raw`[a-z]+`],
  ] as [TokenType, string][]
).map(([type, source]) => [type, new RegExp(source, 'y')]);

type TokenType =
  | 'yesterday'
  | 'warm'
  | 'main'
  | 'skip'
  | 'same'
  | 'last'
  | 'fail'
  | 'rir'
  | 'rpe'
  | 'cross'
  | 'count'
  | 'marker'
  | 'minutes'
  | 'seconds'
  | 'pounds'
  | 'weight'
  | 'reps'
  | 'number'
  | 'break'
  | 'word';
interface Token {
  type: TokenType;
  groups: (string | undefined)[];
  /** Chữ gốc còn dấu. */
  text: string;
}

const FILLER = new Set(
  'hom nay tap bai minh toi duoc voi muc la moi ben at of xong cung thi them x set sets hiep each side o tang giam len xuong con'.split(
    ' ',
  ),
);

const numberOf = (text: string | undefined) => Number((text ?? '').replace(',', '.'));

function tokenize(text: string) {
  const chars = [...text.normalize('NFC')];
  // Bỏ dấu từng ký tự nên vị trí khớp với câu gốc; giữ lại dấu xuống dòng.
  const plain = chars.map((c) => (c === '\n' ? c : (normalize(c)[0] ?? ' '))).join('');
  const tokens: Token[] = [];
  let numbered = false;
  for (let at = 0; at < plain.length;) {
    let length = 1;
    // Chữ phải bắt đầu ở đầu từ, để "lan" trong "plank" không bị tách ra.
    for (const [type, pattern] of TOKENS) {
      pattern.lastIndex = at;
      const m = pattern.exec(plain);
      if (!m) continue;
      // "set 1 40kg 12 set 2 45kg 12": số 12 là số lần, "set 2" là set kế tiếp.
      if (
        type === 'count' &&
        numbered &&
        new RegExp(String.raw`^\s*\d+(?!\d|\s*(?:${REP})\b|\s*[x×*])`).test(
          plain.slice(at + m[0].length),
        )
      )
        continue;
      length = m[0].length;
      if (type === 'marker') numbered = true;
      const original = chars.slice(at, at + length).join('');
      if (type === 'word' && !FILLER.has(m[0])) numbered = false;
      if (type !== 'skip') tokens.push({ type, groups: m.slice(1), text: original });
      // "4 set: 40kg 12 rep, ...": sau dấu hai chấm là danh sách từng set.
      if (type === 'count' && m[2]) tokens.push({ type: 'break', groups: [], text: ':' });
      break;
    }
    at += length;
  }
  return tokens;
}

const isName = (t: Token) => t.type === 'word' && !FILLER.has(normalize(t.text));
const isMarker = (t: Token) => t.type === 'marker' || t.type === 'last';
const hasReps = (tokens: Token[]) =>
  tokens.some((t) => ['reps', 'cross', 'seconds', 'minutes'].includes(t.type)) ||
  tokens.filter((t) => t.type === 'number').length > 1 ||
  (tokens.some((t) => t.type === 'number') && tokens.some((t) => t.type === 'weight'));

/** Tách thành từng đoạn: theo dấu ngắt, theo "set 1", và khi tên bài mới xuất hiện sau một set. */
function segmentsOf(tokens: Token[]) {
  const segments: Token[][] = [[]];
  const cut = () => segments.at(-1)!.length && segments.push([]);
  tokens.forEach((t, i) => {
    const current = segments.at(-1)!;
    if (t.type === 'break') return void cut();
    if (isMarker(t)) {
      // "pull up set 1 40kg": tên bài đứng riêng, "set 1" mở đoạn mới.
      cut();
    } else if (t.type === 'main') {
      // "khởi động 20x10 set chính 60x8"; còn "3 set chính 60x8" thì vẫn là một đoạn.
      if (current.some((x) => x.type === 'warm')) cut();
    } else if (t.type === 'warm') {
      // "3x8 60kg khởi động 20x10"; còn "20x10 khởi động" thì chữ này là của set vừa viết.
      const follows = tokens[i + 1]?.type ?? '';
      if (hasReps(current) && ['cross', 'weight', 'pounds', 'number', 'count'].includes(follows))
        cut();
    } else if (isName(t) && !isName(tokens[i - 1] ?? t) && hasReps(current)) {
      const next = tokens.slice(i).findIndex((x) => x.type === 'break' || isMarker(x));
      const rest = tokens.slice(i, next < 0 ? undefined : i + next);
      const nextIsMarker = next >= 0 && isMarker(tokens[i + next]);
      if (current.some((x) => isName(x) || isMarker(x)) || hasReps(rest) || nextIsMarker) cut();
    }
    segments.at(-1)!.push(t);
  });
  return segments.filter((s) => s.length);
}

const POUND = 0.45359;

/** Gom các số của một đoạn thành set, chưa điền phần thiếu. */
function readSegment(
  tokens: Token[],
  kind: ReturnType<typeof kindOf>,
  weightKnown: boolean,
  repsFirst: Set<Token>,
) {
  const marker = tokens.find((t) => isMarker(t));
  const weighted = tokens.some((t) => t.type === 'weight' || t.type === 'pounds');
  const counted = tokens.some((t) => t.type === 'reps' || t.type === 'seconds');
  const crossed = tokens.some((t) => t.type === 'cross');
  const bare = tokens.filter((t) => t.type === 'number').map((t) => numberOf(t.groups[0]));
  let count = 0;
  const events: { weight?: number; reps?: number }[] = [];
  /** RIR thuộc về set viết ngay trước nó; đứng đầu câu thì cho cả câu (khoá 0). */
  const rirs = new Map<number, number>();
  const noteRir = (rir: number) =>
    rirs.set(events.filter((e) => e.reps !== undefined).length, Math.max(0, rir));

  /** Số trần đầu tiên là mức tạ hay số lần. */
  const firstIsWeight = () => {
    if (weighted || crossed) return false;
    if (counted) return true;
    if (bare.length > 1)
      return (
        Boolean(marker) ||
        (kind === 'weight' ? !weightKnown : bare[0] >= 20 && bare[0] > Math.max(...bare.slice(1)))
      );
    return kind === 'weight' && !weightKnown && !marker && bare[0] > 30;
  };
  const leading = bare.length > 0 && firstIsWeight();
  let seen = 0;

  for (const token of tokens) {
    const { type, groups } = token;
    const value = numberOf(groups[0]);
    if (type === 'weight') events.push({ weight: value });
    else if (type === 'pounds') events.push({ weight: Math.round(value * POUND * 10) / 10 });
    else if (type === 'reps' || type === 'seconds') events.push({ reps: value });
    else if (type === 'minutes') events.push({ reps: value * 60 + (numberOf(groups[1]) || 0) });
    else if (type === 'number')
      events.push(seen++ === 0 && leading ? { weight: value } : { reps: value });
    else if (type === 'rir') noteRir(value);
    else if (type === 'rpe') noteRir(Math.round(10 - value));
    else if (type === 'fail') noteRir(0);
    else if (type === 'count') count = value;
    else if (type === 'cross') {
      const kg = new RegExp(`^(?:${KG})$`);
      const [a, b, c] = [groups[0], groups[2], groups[4]].map(numberOf);
      if (groups[4]) {
        // 60x8x3 là tạ, lần, set; 3x8x60 là set, lần, tạ.
        const setsFirst = !groups[1] && (Boolean(groups[5]) || (a <= 10 && c > 12));
        events.push(setsFirst ? { weight: c, reps: b } : { weight: a, reps: b });
        count = setsFirst ? a : c;
      } else if (groups[1]) events.push({ weight: a }, { reps: b });
      else if (kg.test(groups[3] ?? '') || repsFirst.has(token))
        events.push({ weight: b }, { reps: a });
      else {
        const setsFirst =
          !marker &&
          Number.isInteger(a) &&
          (weighted || weightKnown ? a <= 10 : a <= (kind === 'weight' ? 5 : 10));
        if (setsFirst) {
          count = a;
          events.push({ reps: b });
        } else events.push(weighted ? { reps: b } : { weight: a, reps: b });
      }
    }
  }

  const weights = events.flatMap((e) => e.weight ?? []);
  const repsOnly = events.filter((e) => e.reps !== undefined);
  let sets: SetDraft[];
  if (weights.length <= 1) sets = repsOnly.map((e) => ({ weight: weights[0], reps: e.reps }));
  else if (events[0].weight === undefined && repsOnly.length === weights.length)
    sets = repsOnly.map((e, i) => ({ weight: weights[i], reps: e.reps }));
  else {
    let weight: number | undefined;
    sets = [];
    for (const e of events) {
      weight = e.weight ?? weight;
      if (e.reps !== undefined) sets.push({ weight, reps: e.reps });
    }
  }
  // Chỉ có mức tạ: để dành cho số lần ở đoạn sau, hoặc mỗi mức là một set.
  if (!sets.length) sets = weights.map((weight) => ({ weight }));
  sets = sets.map((s, i) => {
    const rir = rirs.get(i + 1) ?? rirs.get(0);
    return { ...s, ...(rir !== undefined && { rir }) };
  });

  const same = tokens.find((t) => t.type === 'same')?.groups[0];
  const from = marker?.type === 'marker' ? numberOf(marker.groups[0] ?? marker.groups[2]) : 0;
  const to = marker?.groups[1] ? numberOf(marker.groups[1]) : from;
  return {
    index: from,
    isLast: marker?.type === 'last',
    /** "như set 1": số thứ tự, hoặc -1 là set liền trước. */
    same: same ? numberOf(same) || -1 : undefined,
    repeat: from && to && to > from ? Math.min(LIMITS.sets, to - from + 1) : 1,
    count,
    sets,
    /** RIR đứng một mình: "40kg 12 rep, rir 1". */
    rir: sets.length ? undefined : rirs.get(0),
  };
}

/**
 * "khởi động 4x20 4x25 3x8 60kg" không có dấu phẩy: tách để mỗi mức tạ là một đoạn. `joined` là các
 * đoạn vốn viết liền với đoạn trước.
 */
function splitWarmup(segments: Token[][]) {
  const joined = new Set<Token[]>();
  let warm = false;
  const split = segments.flatMap((segment) => {
    if (segment.some((t) => t.type === 'main')) warm = false;
    else if (segment.some((t) => t.type === 'warm')) warm = true;
    if (!warm || segment.some(isMarker)) return [segment];
    const isLoad = (t: Token) => t.type === 'weight' || t.type === 'pounds';
    // "4 rep 20kg 4 rep 25kg": số lần đứng trước thì giữ nguyên, readSegment tự ghép cặp.
    const lead = segment.find((t) => t.type === 'cross' || isLoad(t) || hasReps([t]));
    const lastCross = segment.findLastIndex((t) => t.type === 'cross');
    /** "4x25 60kg 3x8" ghi tạ trước, "2x10 20kg 3x8 60kg" ghi tạ sau. */
    const loadFirst = !segment.slice(lastCross).some(isLoad);
    /**
     * "20x10" hay "4x20kg" đã đủ tạ và số lần, nên mức tạ đứng sau là của set khác. Xuống dòng cũng
     * vậy; mẫu của "20x10" lấy luôn dấu xuống dòng đứng sau.
     */
    const loaded = ({ type, groups: [a, kg, , unit], text }: Token) =>
      type === 'cross' &&
      Boolean(kg || /^k/i.test(unit ?? '') || numberOf(a) > 12 || text.includes('\n'));
    const parts: Token[][] = [[]];
    segment.forEach((t, i) => {
      const current = parts.at(-1)!;
      const crossed = current.some((x) => x.type === 'cross');
      const opens =
        lead?.type === 'cross'
          ? (crossed && t.type === 'cross') ||
            (isLoad(t) && (current.some(loaded) || (crossed && loadFirst && i < lastCross))) ||
            // "20x10 3 set 60x8": số set của phần sau.
            (crossed && t.type === 'count' && segment.slice(i).some((x) => x.type === 'cross'))
          : lead && isLoad(lead) && isLoad(t) && current.some(isLoad) && hasReps(current);
      if (opens) {
        parts.push([]);
        if (!segment[i - 1].text.includes('\n')) joined.add(parts.at(-1)!);
      }
      parts.at(-1)!.push(t);
    });
    return parts;
  });
  return { segments: split, joined };
}

/**
 * "4x20, 4x25, 4x30": cùng số lần, tạ tăng dần. Không ghi kg nên phải nhìn cả dãy mới biết số sau
 * là mức tạ. Dưới 20 thì có thể là số lần (4x8, 4x10), nên để người dùng ghi rõ kg.
 */
function rampCrosses(segments: Token[][], heavier: (a: number, b: number) => boolean) {
  const found: Token[] = [];
  let ramp = false;
  let known = false;
  for (const segment of segments) {
    // Đã nói mức tạ thì "4x20" là 4 set 20 lần, trừ khi chuyển sang kể set khởi động.
    if (segment.some((t) => t.type === 'warm')) known = false;
    if (segment.some((t) => t.type === 'weight' || t.type === 'pounds')) known = true;
    if (known) continue;
    if (segment.some((t) => isMarker(t) || t.type === 'count')) continue;
    for (const t of segment) {
      if (t.type !== 'cross') continue;
      const [reps, kgBefore, load, unit, third] = t.groups;
      const isReps = new RegExp(`^(?:${REP})$`).test(unit ?? '');
      if (kgBefore || third || isReps || !/^\d+$/.test(reps!)) continue;
      if (numberOf(reps) > 12 || numberOf(load) < 20) continue;
      const before = found.at(-1);
      ramp ||= before?.groups[0] === reps && heavier(numberOf(load), numberOf(before?.groups[2]));
      ramp ||= numberOf(reps) >= 3 && segment.some((x) => x.type === 'warm');
      found.push(t);
    }
  }
  return new Set(ramp ? found : []);
}

/**
 * Chữ "khởi động" tính cho cả dãy tạ tăng dần đứng sau nó, tới khi gặp set chính:
 * "khởi động 20x10, 40x6, 50x3, 3x8 60kg". Trả về vị trí các đoạn là set khởi động.
 */
function warmupSegments(
  segments: Token[][],
  joined: Set<Token[]>,
  reads: ReturnType<typeof readSegment>[],
  heavier: (a: number, b: number) => boolean,
) {
  const warm = new Set<number>();
  const has = (i: number, type: TokenType) => segments[i].some((t) => t.type === type);
  for (let start = 0; start < segments.length; start++) {
    if (!has(start, 'warm')) continue;
    warm.add(start);
    let last: SetDraft = reads[start].sets.at(-1) ?? {};
    const chain: { at: number; set: SetDraft; before: SetDraft }[] = [];
    let next = start + 1;
    for (; next < segments.length; next++) {
      const { sets, count, index, isLast } = reads[next];
      const [set] = sets;
      if (sets.length !== 1 || set.weight === undefined || count || index || isLast) break;
      if (has(next, 'warm') || has(next, 'main')) break;
      if (last.weight !== undefined && !heavier(set.weight, last.weight)) break;
      if ((set.reps ?? 0) > (last.reps ?? Infinity)) break;
      chain.push({ at: next, set, before: last });
      last = set;
    }

    const after = reads[next];
    const main = after?.sets[0];
    // "60kg, 8 rep, 8 rep": mức tạ này là của các set sau.
    const started = reads[start].sets.some((s) => s.reps !== undefined);
    if (main && main.weight === undefined && !after.count && started && last.reps === undefined)
      chain.pop();
    // Set chính được nói rõ, lặp lại mức tạ, hoặc nhiều lần hơn set khởi động cuối.
    const clear =
      after &&
      (has(next, 'main') ||
        has(next, 'warm') ||
        after.count > 0 ||
        after.index === 1 ||
        after.sets.length > 1 ||
        (main?.weight !== undefined && main.weight === last.weight) ||
        (main?.reps ?? 0) > (last.reps ?? Infinity));
    const load = after && !has(next, 'warm') ? main?.weight : undefined;
    for (const { at, set, before } of chain) {
      if (load !== undefined && !heavier(load, set.weight!)) break;
      // Không rõ set chính bắt đầu ở đâu: chỉ tính các set cùng số lần, tăng từng nấc nhỏ.
      const [low, high] = [set.weight!, before.weight ?? set.weight!].sort((a, b) => a - b);
      const similar = high <= low * 1.5 && (set.reps ?? before.reps) === (before.reps ?? set.reps);
      if (!clear && !similar && !joined.has(segments[at])) break;
      warm.add(at);
    }
  }
  return warm;
}

/** Ghép các đoạn của một bài, điền phần nói gọn theo set liền trước. */
function buildSets(written: Token[][], exercise: Exercise | undefined) {
  const kind = exercise ? kindOf(exercise) : 'weight';
  const sets: SetDraft[] = [];
  /** Nói chung cho cả bài, ví dụ "4 set 10 rep". */
  const header: SetDraft & { count: number } = { count: 0 };
  /** Đoạn "4 set 40kg 12 rep" đầu tiên đã nhân ra thành nhiều set. */
  let expanded: { from: number; count: number } | null = null;
  let marked = false;
  /** Set vừa mở bằng "set 1" mà còn thiếu số. */
  let open: { set: SetDraft; weight: boolean; reps: boolean } | null = null;
  const last = () => sets.findLast((s) => !s.warmup);
  // Máy trợ lực: bớt kg mới là nặng hơn.
  const assisted = exercise !== undefined && isAssisted(exercise);
  const { segments, joined } = splitWarmup(written);
  const heavier = (a: number, b: number) => (assisted ? a < b : a > b);
  const repsFirst =
    kind === 'weight' || assisted ? rampCrosses(segments, heavier) : new Set<Token>();
  const warm = warmupSegments(
    segments,
    joined,
    segments.map((tokens) => readSegment(tokens, kind, false, repsFirst)),
    heavier,
  );

  for (const [at, tokens] of segments.entries()) {
    const known = header.weight !== undefined && !sets.length;
    const read = readSegment(tokens, kind, known, repsFirst);
    if (warm.has(at)) for (const s of read.sets) s.warmup = true;
    const [first] = read.sets;

    if (read.index || read.isLast) {
      const main = () => sets.filter((x) => !x.warmup);
      // "set cuối" sửa set cuối của "4 set 12 rep", hoặc là set mới khi các set được kể từng cái.
      const adds = !expanded && read.sets.length > 0;
      const index = read.index || Math.max(1, main().length + Number(adds));
      const given: SetDraft[] = read.sets.length ? read.sets : [{ rir: read.rir }];
      let touched: SetDraft = {};
      Array.from({ length: read.repeat }, () => given)
        .flat()
        .forEach((s, i) => {
          const model =
            read.same === undefined ? undefined : main().at(read.same < 0 ? -1 : read.same - 1);
          const old = s.warmup ? undefined : main()[index - 1 + i];
          // "4 set 40kg 12 rep, set 4 10 rep": chỉ sửa phần vừa nói của set đã có.
          const base = model ?? old;
          const before = last();
          touched = {
            ...s,
            weight: s.weight ?? base?.weight ?? before?.weight ?? header.weight,
            reps: s.reps ?? base?.reps ?? header.reps ?? before?.reps,
            rir: s.rir ?? base?.rir ?? header.rir,
          };
          if (old) sets[sets.indexOf(old)] = touched;
          else sets.push(touched);
        });
      marked = true;
      open = {
        set: touched,
        weight: given[0].weight === undefined && read.same === undefined,
        reps: given[0].reps === undefined && read.same === undefined,
      };
      continue;
    }

    const onlyWeight = read.sets.length === 1 && first.reps === undefined;
    const onlyReps = read.sets.length === 1 && first.weight === undefined && !read.count;
    if (open && onlyWeight && open.weight) {
      open.set.weight = first.weight;
      open.weight = false;
      continue;
    }
    if (open && onlyReps && open.reps) {
      open.set.reps = first.reps;
      if (first.rir !== undefined) open.set.rir = first.rir;
      open.reps = false;
      continue;
    }

    // "khởi động 20kg, 25kg, 30kg, 4 rep": số lần nói sau cho các mức tạ vừa kể.
    const unfinished = sets.at(-1);
    if (onlyReps && header.weight === undefined && unfinished?.warmup && !unfinished.reps) {
      for (const s of sets) if (s.warmup) s.reps ??= first.reps;
      continue;
    }

    if (!read.sets.length) {
      if (read.rir !== undefined) (sets.at(-1) ?? header).rir = read.rir;
      if (read.count) header.count = read.count;
      continue;
    }
    const complete = read.sets.map((s): SetDraft => ({
      ...s,
      weight: s.weight ?? last()?.weight ?? header.weight,
      reps:
        s.reps ??
        (s.warmup ? sets.findLast((x) => x.warmup)?.reps : undefined) ??
        header.reps ??
        last()?.reps,
      rir: s.rir ?? header.rir,
    }));
    const ready = complete.every(
      (s) => s.reps !== undefined && (s.weight !== undefined || kind !== 'weight'),
    );
    if (!ready && complete.length === 1 && !first.warmup) {
      // Mới có một nửa: giữ làm số chung cho các đoạn sau.
      if (read.count) header.count = read.count;
      Object.assign(header, complete[0]);
      continue;
    }
    if (read.count && complete.length === 1) {
      // Nói số set hai lần thì mỗi lần là một nhóm riêng.
      if (expanded) marked = true;
      expanded ??= { from: sets.length, count: read.count };
      for (let i = 0; i < Math.min(read.count, LIMITS.sets + 1); i++) sets.push({ ...complete[0] });
    } else {
      if (read.count) header.count = read.count;
      sets.push(...complete);
    }
    open = null;
  }

  // "4 set 40kg 12 rep, 45kg 12 rep, 45kg 10 rep, 40kg 12 rep": đủ đúng 4 set, không phải 4 + 3.
  if (expanded && !marked) {
    const { from, count } = expanded;
    if (count > 1 && sets.length - from - count === count - 1) sets.splice(from, count - 1);
  }

  if (!sets.length && (header.reps !== undefined || header.weight !== undefined)) {
    const { count, ...rest } = header;
    for (let i = 0; i < Math.max(1, Math.min(count, LIMITS.sets)); i++) sets.push({ ...rest });
  }
  // Khởi động kể sau vẫn là tập trước.
  sets.sort((a, b) => Number(b.warmup ?? false) - Number(a.warmup ?? false));
  return { sets, declared: header.count, kind };
}

function issueOf(sets: SetDraft[], kind: ReturnType<typeof kindOf>) {
  if (!sets.length) return 'Chưa thấy số set, số lần';
  if (sets.some((s) => !s.reps)) return 'Thiếu số lần';
  if (kind === 'weight' && sets.some((s) => s.weight === undefined))
    return 'Thiếu số kg; tập không tạ thì ghi 0kg';
  if (sets.length > LIMITS.sets) return `Nhiều hơn ${LIMITS.sets} set, hãy kiểm tra lại`;
  const most = kind === 'time' ? LIMITS.seconds : LIMITS.reps;
  if (sets.some((s) => s.reps! > most || (s.weight ?? 0) > LIMITS.weight))
    return 'Có số quá lớn, hãy kiểm tra lại';
}

/** Tên chính và tên trong ngoặc: "Kéo xà (Pull-up)" → "keo xa pull up", "keo xa", "pull up". */
const plainName = (name: string) =>
  normalize(name)
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
const namesOf = (e: Exercise) => [
  plainName(e.name),
  ...e.name.split(/[()]/).map(plainName).filter(Boolean),
  ...(ALIASES[e.id] ?? []),
];

/** Các bài khớp, bài hay tập lên trước: "pull up" với người chỉ tập máy trợ lực là bài đó. */
function matchExercise(exercises: Exercise[], query: string, usage: Map<string, number>) {
  const keywords = (e: Exercise) =>
    [...(ALIASES[e.id] ?? []), e.equipment ?? '', /dumbbell/i.test(e.name) ? 'db' : ''].join(' ');
  const wanted = plainName(query);
  const found = search(exercises, query, keywords, usage);
  // "tạ đơn" và "tạ đòn" bỏ dấu thì giống nhau, nên so cả dấu.
  const written = query.toLowerCase().normalize('NFC');
  const tool = ['Tạ đơn', 'Tạ đòn'].find((x) => written.includes(x.toLowerCase()));
  const fits = (e: Exercise) => Number(!tool || e.equipment === tool);
  const used = (e: Exercise) => usage.get(e.id) ?? 0;
  const exact = (e: Exercise) => namesOf(e).includes(wanted);
  const rank = (e: Exercise) => (used(e) ? (exact(e) ? 3 : 2) : exact(e) ? 1 : 0);
  const sorted = [...found].sort(
    (a, b) => fits(b) - fits(a) || rank(b) - rank(a) || (rank(a) === 2 ? used(b) - used(a) : 0),
  );
  if (sorted.length) return { exercise: sorted[0], candidates: sorted.slice(0, 8) };
  // Có từ không khớp: chỉ gợi ý, để người dùng tự chọn.
  const near = new Map<string, Exercise>();
  for (const word of wanted.split(' ').filter((w) => w.length > 2))
    for (const e of search(exercises, word, keywords, usage).slice(0, 4)) near.set(e.id, e);
  return { candidates: [...near.values()].slice(0, 8) };
}

/** `choices`: bài người dùng chọn lại cho từng tên đã viết. */
export function parseWorkout(
  text: string,
  exercises: Exercise[],
  usage: Map<string, number> = new Map(),
  choices: Record<string, string> = {},
): WorkoutText {
  const visible = exercises.filter((e) => !e.hidden);
  const tokens = tokenize(text);
  const blocks: { query: string; segments: Token[][] }[] = [];
  let title: string | undefined;
  for (const segment of segmentsOf(tokens)) {
    const names = segment.filter(isName).map((t) => t.text);
    const numbers = segment.filter((t) => t.type !== 'word' && t.type !== 'yesterday');
    if (/^(buoi|ngay)$/.test(normalize(names[0] ?? '')) && !numbers.length) {
      title = names.slice(1).join(' ') || undefined;
      continue;
    }
    if (names.length) blocks.push({ query: names.join(' '), segments: [segment] });
    else if (blocks.length) blocks.at(-1)!.segments.push(segment);
    else if (numbers.length) blocks.push({ query: '', segments: [segment] });
  }

  const items = blocks.map(({ query, segments }): TextExercise => {
    const chosen = visible.find((e) => e.id === choices[query]);
    const match = query ? matchExercise(visible, query, usage) : { candidates: [] };
    const exercise = chosen ?? match.exercise;
    const { sets, declared, kind } = buildSets(segments, exercise);
    const issue = exercise
      ? issueOf(sets, kind)
      : query
        ? 'Chưa nhận ra bài này, chọn giúp mình'
        : 'Chưa có tên bài';
    return {
      query,
      exercise,
      candidates: match.candidates,
      sets: sets.map((s) => ({
        ex: exercise?.id ?? '',
        weight: s.weight ?? 0,
        reps: s.reps ?? 0,
        rir: Math.min(LIMITS.rir, s.rir ?? DEFAULT_RIR),
        done: true,
        ...(kind === 'time' && { time: true }),
        ...(s.warmup && { warmup: true }),
      })),
      missing: Math.max(0, Math.min(LIMITS.sets, declared) - sets.filter((s) => !s.warmup).length),
      ...(issue && { issue }),
    };
  });
  return { items, title, yesterday: tokens.some((t) => t.type === 'yesterday') };
}

/** Câu này tả set tập chứ không phải món ăn, để ô Ghi nhanh chuyển sang ghi buổi tập. */
export const looksLikeWorkout = (text: string) => {
  const plain = normalize(text);
  return (
    /\b\d+\s*(?:sets?|hiep|reps?)\b|\b(?:set|hiep)\s*\d/.test(plain) ||
    /[a-z]{2,}.*\d\s*(?:kg)?\s*[x×*]\s*\d/.test(plain)
  );
};

/** Mỗi bài đã có mặt trong bao nhiêu buổi gần đây, để đoán đúng bài hay tập. */
export const exerciseUsage = (workouts: Workout[]) =>
  countUsage(workouts.slice(-30).flatMap((w) => [...new Set(w.sets.map((s) => s.ex))]));
