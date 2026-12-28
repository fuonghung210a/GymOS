import type { ExercisePlan, Template } from '@/types';

// Lịch 6 buổi, Chủ nhật nghỉ. Số set, reps và RIR theo giáo án của người dùng; set khởi động và giờ
// nghỉ theo cùng một quy ước: bài nặng nghỉ 3 phút, bài nhỏ nghỉ 1,5 đến 2 phút.

const heavy = (reps: number, maxReps: number, more: Partial<ExercisePlan> = {}): ExercisePlan => ({
  sets: 3,
  reps,
  maxReps,
  minRir: 1,
  maxRir: 2,
  rest: 180,
  ...more,
});

const light = (reps: number, maxReps: number, more: Partial<ExercisePlan> = {}): ExercisePlan => ({
  sets: 3,
  reps,
  maxReps,
  minRir: 0,
  maxRir: 1,
  rest: reps >= 12 ? 90 : 120,
  ...more,
});

const LAST_SET = 'Set cuối có thể tập tới hết sức.';

const inclinePress = (warmups: number) =>
  heavy(8, 12, { warmups, note: 'Giữ biên độ như nhau ở mọi set, hạ có kiểm soát.' });
const lateralRaise = light(12, 20, {
  sets: 4,
  warmups: 1,
  note: `Mỗi bên 4 set, ghi số của bên yếu hơn. Không lấy đà, không nhún vai. ${LAST_SET}`,
});

const INCLINE = ['incline-press', 'smith-incline', 'db-incline-bp'];

const day = (
  id: string,
  name: string,
  rows: [string, ExercisePlan][],
  swaps?: string[][],
): Template => ({
  id,
  name,
  ex: rows.map(([ex]) => ex),
  plan: Object.fromEntries(rows),
  ...(swaps && { swaps }),
});

/** Từ thứ Hai tới thứ Bảy. */
export const weekPlan: Template[] = [
  day('legs-a', 'Legs A', [
    ['SQ', heavy(6, 10, { warmups: 3 })],
    ['leg-ext', light(10, 15, { warmups: 1 })],
    ['LC', light(10, 15, { warmups: 1 })],
    ['abduction', light(12, 20, { sets: 2 })],
    ['CALF', light(10, 15, { warmups: 1 })],
  ]),
  day(
    'push-a',
    'Push A',
    [
      ['incline-press', inclinePress(3)],
      ['smith-bp', heavy(6, 10, { warmups: 1, note: 'Giữ chắc bả vai, đặt chốt an toàn.' })],
      [
        'pec-deck',
        light(10, 15, {
          note: `Kiểm soát lúc ngực căng, không để khó chịu ở vai. ${LAST_SET}`,
        }),
      ],
      ['cable-lr', lateralRaise],
      [
        'oh-ext',
        light(10, 15, {
          warmups: 1,
          note: `Giữ yên cánh tay trên, căng ở mức thoải mái. ${LAST_SET}`,
        }),
      ],
    ],
    [INCLINE, ['smith-bp', 'chest-press', 'db-bp']],
  ),
  day('pull-a', 'Pull A', [
    ['LAT', heavy(8, 12, { warmups: 3 })],
    ['chest-row', heavy(8, 12, { warmups: 1 })],
    [
      'single-lat',
      heavy(10, 15, { rest: 120, note: 'Mỗi bên 3 set, ghi số của bên yếu hơn. Không xoay thân.' }),
    ],
    ['reverse-pec', light(12, 20, { warmups: 1 })],
    ['preacher', light(10, 15, { warmups: 1 })],
  ]),
  day('legs-b', 'Legs B', [
    ['RDL', heavy(6, 10, { warmups: 3 })],
    ['seated-lc', light(10, 15, { warmups: 1 })],
    ['LC', light(10, 15)],
    ['hack-squat', heavy(8, 12, { warmups: 2 })],
    ['leg-ext', light(10, 15)],
    ['abduction', light(12, 20, { sets: 2 })],
    ['adduction', light(12, 20, { sets: 2 })],
  ]),
  day(
    'push-b',
    'Push B',
    [
      ['db-bp', heavy(6, 10, { warmups: 3 })],
      ['incline-press', inclinePress(1)],
      ['dip', heavy(8, 12)],
      ['cable-lr', lateralRaise],
      ['PD', light(10, 15, { warmups: 1 })],
    ],
    [INCLINE, ['dip', 'assisted-dip']],
  ),
  day(
    'pull-b',
    'Pull B',
    [
      ['assisted-pull-up', heavy(6, 10)],
      ['upper-row', heavy(8, 12, { warmups: 1 })],
      ['machine-row', heavy(8, 12)],
      ['reverse-pec', light(12, 20, { warmups: 1 })],
      ['bayesian-curl', light(10, 15, { warmups: 1 })],
      ['CR', light(12, 25, { sets: 4 })],
    ],
    [['assisted-pull-up', 'pull-up']],
  ),
];
