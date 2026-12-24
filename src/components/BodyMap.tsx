import type { MuscleVolume } from '@/lib/stats';

// Chỉ vẽ nửa trái (x < 50), nửa phải là ảnh gương nên hai bên luôn khớp nhau.
const BODY =
  'M50.2 25H44.5C44.5 31 44 33 41 35C36 37.5 31 38 28 40.5C23.5 44 22 50 22 56C21 64 19.5 70 18 77C15.5 86 13.5 95 12 106C10.5 110 9.5 114 10 118C11 122.5 14.5 123 16.5 120C18 117 18.5 112 19 108C23 99 26 90 27.5 80C29.5 73 30.5 67 31.3 61C32 68 33.5 75 34 82C34 90 32 96 31 103C28.8 114 28.3 126 30 140C31.5 150 32 155 31.7 163C30 172 30.5 181 33 191C34.5 199 35 203 34.5 208C33.5 212 31.5 214 33 216H42.5C44 213 43.5 209 43 205C43.5 195 46.5 184 46 172C45.5 165 45.5 160 46 154C48.2 142 49.4 128 49.5 113L50.2 111Z';

const SHOULDER =
  'M35.3 40.6C30 39.6 23.6 43 23.3 56C26 57 28.6 55 30.4 52C32.8 48.5 34.4 45 35.3 40.6Z';
const UPPER_ARM =
  'M23 58.4C26 59 28.6 57.2 30.3 54.6C30.8 61 29 69 26.6 76.4C24.6 78.4 21.4 77.8 19.9 75.8C20.8 69 22.2 64 23 58.4Z';

/** Đường vẽ của từng nhóm cơ ở mặt trước và mặt sau. */
const FRONT: [group: string, path: string][] = [
  ['Vai', SHOULDER],
  ['Tay trước', UPPER_ARM],
  [
    'Ngực',
    'M49.2 43C45 40.6 40 40.4 36.8 41.6C35.4 46 33.4 50 32 53.6C33.4 60 40 63 45 61.6C48 60.6 49.2 58.6 49.2 56Z',
  ],
  [
    'Bụng',
    'M49.2 63.4C46 64.6 42.6 65 39.8 64.4C39.2 72 39.6 82 40.8 90C42.2 98 46 105 49.2 108.4Z',
  ],
  [
    'Bụng',
    'M38 63.8C35.8 63 34 61.8 32.8 60C33.6 68 35.6 76 35.6 83C35.5 89 34.2 94 33.3 99C36 101.4 40.4 104 44.2 106.6C41 100 39.4 93 38.8 86C38 78 37.8 70 38 63.8Z',
  ],
  [
    'Đùi trước',
    'M32.3 102.4C36 105.4 42.6 109.6 47.4 114.6C48 124 46.6 138 44.4 150C42.4 155.4 36.4 156 33.6 152C31.6 142 29.8 128 30.4 116C30.8 110 31.5 106 32.3 102.4Z',
  ],
  [
    'Bắp chân',
    'M33 164C31.8 172 32.4 182 34.8 191.6C36.8 194 39.8 193.4 40.8 190C43.6 182 44.8 173 44.2 164.6C40.6 167.2 36.4 167 33 164Z',
  ],
];
const BACK: [group: string, path: string][] = [
  ['Vai', SHOULDER],
  ['Tay sau', UPPER_ARM],
  [
    'Lưng',
    'M49.2 29L46 29.6C45.4 34 41 37.4 36.6 40.2C39 44 42.6 52 45.4 60C46.8 64 48.2 68 49.2 70.6Z',
  ],
  [
    'Lưng',
    'M35.4 45.6C34.4 50 32.8 54 32 58.4C33 67 35.2 75 36 83C40 86.6 45 89.4 49.2 91.2V74.6C45.6 65 41 54 35.4 45.6Z',
  ],
  [
    'Mông',
    'M34.6 92C39.4 93 45 95.6 49.2 99V115.6C45 121 36.4 120.4 30.8 115C31 107 33 99.4 34.6 92Z',
  ],
  [
    'Đùi sau',
    'M30.5 118C36 123.2 44 123.4 48.4 119.4C47.8 132 46.4 142 44.6 152C41.6 156 36.6 156 33.6 153C31.4 142 30 130 30.5 118Z',
  ],
  [
    'Bắp chân',
    'M33 160.6C31.2 170 32 180 34.8 189.6C37.6 192.8 40.6 191.2 41.8 187C44.6 178 45.8 169 44.6 160.6C41 163.4 36.6 163.4 33 160.6Z',
  ],
];

function Body({ volume, back = false }: { volume: MuscleVolume; back?: boolean }) {
  const color = (group: string) => {
    const v = volume[group];
    if (v?.direct >= 6) return 'var(--muscle-high)';
    if (v?.direct > 0) return 'var(--muscle-mid)';
    if (v?.indirect > 0) return 'var(--muscle-low)';
    return 'var(--muscle-none)';
  };
  const half = (
    <>
      <path d={BODY} fill="var(--muscle-body)" />
      {(back ? BACK : FRONT).map(([group, path], i) => (
        <path key={i} d={path} fill={color(group)}>
          <title>{group}</title>
        </path>
      ))}
    </>
  );
  return (
    <figure>
      <svg viewBox="6 0 88 220" role="img" aria-label={back ? 'Mặt sau' : 'Mặt trước'}>
        <ellipse cx="50" cy="15" rx="9.5" ry="12" fill="var(--muscle-body)" />
        <g>{half}</g>
        <g transform="matrix(-1 0 0 1 100 0)">{half}</g>
      </svg>
      <figcaption>{back ? 'Sau' : 'Trước'}</figcaption>
    </figure>
  );
}

export function BodyMap({ volume }: { volume: MuscleVolume }) {
  return (
    <div className="body-map">
      <Body volume={volume} />
      <Body volume={volume} back />
    </div>
  );
}
