import { useState } from 'react';
import { Button, Card, DeleteButton, EditButton, Empty } from '@/components/ui';
import { ENERGY_LEVELS, levelOf, SORENESS_LEVELS, type Level } from '@/data/constants';
import { dateLabel } from '@/lib/date';
import { fmt } from '@/lib/format';
import { readinessOn, sorenessText } from '@/lib/readiness';
import { byDateDesc } from '@/lib/stats';
import { logRecovery, removeItem, saveItem, useData } from '@/store/data';
import { openModal, toast } from '@/store/ui';
import type { RecoveryEntry } from '@/types';
import { RecoveryForm } from './RecoveryForm';

const SHORT = 7;

const word = (levels: Level[], value: number | undefined) =>
  value === undefined ? '—' : `${value}, ${levelOf(levels, value).name.toLowerCase()}`;

const blank = (value: number | undefined) => (value === undefined ? 'none' : undefined);

/** Xoá phần đã ghi của một ngày; chi tiết đo bằng đồng hồ thì giữ, vì nằm ở màn khác. */
function removeDay({ id, date, ...values }: RecoveryEntry) {
  const { night, heart } = values;
  removeItem('recovery', id);
  if (night || heart) saveItem('recovery', undefined, { date, night, heart });
  toast('Đã xoá', () => void logRecovery(date, values));
}

/** Các ngày đã ghi: mấy ngày gần nhất, mở rộng khi cần tìm ngày cũ. */
export function DayLog() {
  const [all, setAll] = useState(false);
  const entries = useData((d) => d.recovery);
  // Ngày chỉ có số tự động từ đồng hồ thì không phải ngày đã ghi.
  const logged = byDateDesc(entries).filter((x) =>
    [x.weight, x.sleep, x.energy, x.soreness, x.soreMuscles].some((v) => v !== undefined),
  );
  const shown = (all ? logged : logged.slice(0, SHORT)).map((x) => ({
    ...x,
    recovery: readinessOn({ recovery: entries }, x.date)?.recovery,
  }));

  return (
    <Card
      title="Các ngày đã ghi"
      action={
        <Button small icon="plus" onClick={() => openModal(<RecoveryForm />)}>
          Ghi bù ngày khác
        </Button>
      }
    >
      {!logged.length && <Empty>Chưa ghi ngày nào.</Empty>}
      {logged.length > 0 && (
        <div className="table-wrap">
          <table className="list-table">
            <thead>
              <tr>
                <th>Ngày</th>
                <th>Kg</th>
                <th>Ngủ (h)</th>
                <th>Phục hồi</th>
                <th>Năng lượng</th>
                <th>Đau mỏi</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {shown.map(({ recovery, ...x }) => (
                <tr key={x.id}>
                  <td>{dateLabel(x.date)}</td>
                  <td data-unit="kg" className={blank(x.weight)}>
                    {x.weight === undefined ? '—' : fmt(x.weight, 1)}
                  </td>
                  <td data-unit="giờ ngủ" className={blank(x.sleep)}>
                    {x.sleep === undefined ? '—' : fmt(x.sleep, 1)}
                  </td>
                  <td data-label="Phục hồi" className={recovery ? undefined : 'none'}>
                    {recovery ? `${recovery.score}, ${recovery.name.toLowerCase()}` : '—'}
                  </td>
                  <td data-label="Năng lượng" className={blank(x.energy)}>
                    {word(ENERGY_LEVELS, x.energy)}
                  </td>
                  <td data-label="Đau mỏi" className={sorenessText(x) ? undefined : 'none'}>
                    {x.soreMuscles ? sorenessText(x) : word(SORENESS_LEVELS, x.soreness)}
                  </td>
                  <td>
                    <EditButton
                      of={`ngày ${dateLabel(x.date)}`}
                      onClick={() => openModal(<RecoveryForm entry={x} />)}
                    />
                    <DeleteButton of={`ngày ${dateLabel(x.date)}`} onClick={() => removeDay(x)} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {logged.length > SHORT && (
        <button type="button" className="link more-days" onClick={() => setAll(!all)}>
          {all ? 'Thu gọn' : `Xem cả ${logged.length} ngày`}
        </button>
      )}
    </Card>
  );
}
