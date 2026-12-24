import { rankMuscles, type MuscleVolume } from '@/lib/stats';
import { BodyMap } from './BodyMap';

export function MusclePanel({ volume }: { volume: MuscleVolume }) {
  const top = rankMuscles(volume).slice(0, 6);
  // Chung một thước đo cho mọi thanh: 1 set dài như nhau dù trực tiếp hay gián tiếp.
  const max = Math.max(1, ...top.map(([, v]) => v.direct + v.indirect));
  const width = (sets: number) => ({ width: `${(sets / max) * 100}%` });
  return (
    <>
      <div className="muscle-wrap">
        <BodyMap volume={volume} />
        <div>
          {top.map(([group, v]) => (
            <div className="group-row" key={group}>
              <div className="between">
                <span>{group}</span>
                <span className="num">
                  <b>{v.direct} set</b>
                  {v.indirect > 0 && <small> +{v.indirect} phụ</small>}
                </span>
              </div>
              <div className="muscle-bar">
                <i style={width(v.direct)} />
                <i style={width(v.indirect)} />
              </div>
            </div>
          ))}
        </div>
      </div>
      <p className="footnote">
        Đậm là set tập thẳng vào nhóm cơ đó, nhạt là set “phụ” khi cơ chỉ hỗ trợ bài khác. Không
        phải phép đo kích thích cơ.
      </p>
    </>
  );
}
