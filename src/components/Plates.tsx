import { platesPerSide } from '@/lib/coach';
import { fmt } from '@/lib/format';

/** Hình bánh tạ lắp mỗi bên đòn, màu theo bánh thi đấu. */
export function Plates({ weight }: { weight: number }) {
  const side = platesPerSide(weight);
  if (!side) return null;
  const { plates, rest } = side;
  return (
    <div className="plates">
      <div className="plates-bar" aria-hidden="true">
        {plates.map((kg, i) => (
          <i key={i} data-kg={kg} />
        ))}
      </div>
      <p>
        {plates.length ? (
          <>
            Mỗi bên <b>{plates.map((kg) => fmt(kg, 2)).join(' + ')}</b>
          </>
        ) : (
          'Đòn không'
        )}
        {rest > 0 && `, lẻ ${fmt(rest, 2)} kg`}
        <small>đòn 20 kg</small>
      </p>
    </div>
  );
}
