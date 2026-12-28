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
    weekPlan: 1,
    supplements: [
      { id: uid(), name: 'Whey Isolate', left: 24, total: 60, price: 1800000 },
      { id: uid(), name: 'Creatine', left: 45, total: 60, price: 350000 },
    ],
    draft: null,
  };
}
