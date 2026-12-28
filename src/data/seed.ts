import { daysAgo, today } from '@/lib/date';
import { uid } from '@/lib/format';
import type { AppData, Template, WorkoutSet } from '@/types';
import { exerciseCatalog, foodCatalog } from './catalog';

const split: Omit<Template, 'plan'>[] = [
  {
    id: 'ppl-push',
    name: 'Push',
    ex: ['incline-press', 'chest-press', 'assisted-dip', 'pec-deck', 'LR'],
    swaps: [
      ['incline-press', 'smith-incline', 'db-incline-bp'],
      ['chest-press', 'smith-bp', 'db-bp'],
      ['assisted-dip', 'dip'],
    ],
  },
  {
    id: 'ppl-pull',
    name: 'Pull',
    ex: ['assisted-pull-up', 'chest-row', 'LAT', 'single-lat', 'reverse-pec'],
    swaps: [
      ['chest-row', 'upper-row'],
      ['LAT', 'ROW'],
    ],
  },
  { id: 'ppl-quad', name: 'Leg • Quad', ex: ['SQ', 'leg-ext', 'LC', 'CALF', 'abduction'] },
  { id: 'ppl-ham', name: 'Leg • Hamstring', ex: ['RDL', 'LC', 'leg-ext', 'CALF', 'abduction'] },
];

/** Push / Pull / Leg, mỗi bài 4 set. */
export const sampleTemplates: Template[] = split.map((t) => ({
  ...t,
  plan: Object.fromEntries(t.ex.map((id) => [id, { sets: 4, reps: 10, rest: 90 }])),
}));

const press = { sets: 3, minRir: 1, maxRir: 2, rest: 180 };
const isolation = { sets: 3, reps: 10, maxReps: 15, minRir: 0, maxRir: 1, rest: 120 };

/** Buổi Push ít set hơn (16 set), tập theo khoảng reps. */
export const pushA: Template = {
  id: 'push-a',
  name: 'Push A',
  ex: ['incline-press', 'smith-bp', 'pec-deck', 'cable-lr', 'oh-ext'],
  plan: {
    'incline-press': {
      ...press,
      reps: 8,
      maxReps: 12,
      warmups: 3,
      note: 'Giữ biên độ như nhau ở mọi set, hạ có kiểm soát.',
    },
    'smith-bp': {
      ...press,
      reps: 6,
      maxReps: 10,
      warmups: 1,
      note: 'Giữ chắc bả vai, đặt chốt an toàn.',
    },
    'pec-deck': {
      ...isolation,
      note: 'Kiểm soát lúc ngực căng, không để khó chịu ở vai. Set cuối có thể tập tới hết sức.',
    },
    'cable-lr': {
      ...isolation,
      sets: 4,
      reps: 12,
      maxReps: 20,
      rest: 90,
      warmups: 1,
      note: 'Mỗi bên 4 set, ghi số của bên yếu hơn. Không lấy đà, không nhún vai. Set cuối có thể tập tới hết sức.',
    },
    'oh-ext': {
      ...isolation,
      warmups: 1,
      note: 'Giữ yên cánh tay trên, căng ở mức thoải mái. Set cuối có thể tập tới hết sức.',
    },
  },
  swaps: [
    ['incline-press', 'smith-incline', 'db-incline-bp'],
    ['smith-bp', 'chest-press', 'db-bp'],
  ],
};

const costRows: [string, number, number][] = [
  ['Ức gà sống', 85000, 230],
  ['Trứng gà (10 quả)', 30000, 63],
  ['Thịt lợn nạc sống', 120000, 210],
  ['Whey isolate (2kg)', 1800000, 1660],
  ['Sữa tươi (48 × 180ml)', 350000, 278.4],
];

const demoSets = (ex: string, weight: number, reps: number, count = 3): WorkoutSet[] =>
  Array.from({ length: count }, () => ({ ex, weight, reps, rir: 2, done: true }));

/** Dữ liệu cho lần mở app đầu tiên: danh mục mặc định + nhật ký minh hoạ. */
export function createInitialData(): AppData {
  return {
    version: 1,
    demo: true,
    exercises: exerciseCatalog,
    foods: foodCatalog,
    combos: [],
    templates: structuredClone(sampleTemplates),
    costs: costRows.map(([name, price, protein]) => ({ id: uid(), name, price, protein })),
    workouts: [
      {
        id: 'w1',
        date: daysAgo(6),
        name: 'Leg • Hamstring',
        sets: [
          ...demoSets('RDL', 65, 8),
          ...demoSets('LC', 30, 12),
          ...demoSets('leg-ext', 40, 12),
          ...demoSets('CALF', 50, 15),
          ...demoSets('abduction', 40, 15),
        ],
      },
      {
        id: 'w2',
        date: daysAgo(4),
        name: 'Push',
        sets: [
          ...demoSets('incline-press', 40, 10),
          ...demoSets('chest-press', 50, 10),
          ...demoSets('assisted-dip', 25, 8),
          ...demoSets('pec-deck', 40, 12),
          ...demoSets('LR', 8, 12),
        ],
      },
      {
        id: 'w3',
        date: daysAgo(3),
        name: 'Pull',
        sets: [
          ...demoSets('assisted-pull-up', 30, 8),
          ...demoSets('chest-row', 40, 10),
          ...demoSets('LAT', 45, 10),
          ...demoSets('single-lat', 20, 12),
          ...demoSets('reverse-pec', 30, 12),
        ],
      },
      {
        id: 'w4',
        date: daysAgo(1),
        name: 'Leg • Hamstring',
        sets: [
          ...demoSets('RDL', 70, 8),
          ...demoSets('LC', 35, 10),
          ...demoSets('leg-ext', 45, 12),
          ...demoSets('CALF', 55, 15),
          ...demoSets('abduction', 45, 15),
        ],
      },
    ],
    meals: [
      { id: uid(), date: today(), meal: 'Sáng', food: 'eggs', grams: 150 },
      { id: uid(), date: today(), meal: 'Sáng', food: 'bread', grams: 90 },
      { id: uid(), date: today(), meal: 'Sáng', food: 'milk', grams: 180 },
      { id: uid(), date: today(), meal: 'Trưa', food: 'rice', grams: 250 },
      { id: uid(), date: today(), meal: 'Trưa', food: 'chicken', grams: 200 },
    ],
    goals: { name: 'Bạn', protein: 150, carbs: 280, fat: 70, kcal: 2400 },
    recovery: [
      { id: uid(), date: daysAgo(6), weight: 71.7, sleep: 7.5, energy: 8, soreness: 3 },
      { id: uid(), date: daysAgo(3), weight: 72.1, sleep: 7, energy: 7, soreness: 4 },
      { id: uid(), date: today(), weight: 72, sleep: 7.5, energy: 8, soreness: 3 },
    ],
    measures: [],
    inbody: [],
    schedule: {},
    hasSplit: 2,
    dipsMoved: true,
    pushA: true,
    supplements: [
      { id: uid(), name: 'Whey Isolate', left: 24, total: 60, price: 1800000 },
      { id: uid(), name: 'Creatine', left: 45, total: 60, price: 350000 },
    ],
    draft: null,
  };
}
