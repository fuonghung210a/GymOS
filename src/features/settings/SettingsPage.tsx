import type { ReactNode } from 'react';
import { FormModal } from '@/components/form';
import { Button, Card, PageHeader, Tabs } from '@/components/ui';
import { AiSettingsCard } from '@/features/ai/AiCards';
import { downloadBackup, parseBackup } from '@/lib/backup';
import { fmt } from '@/lib/format';
import { replaceData, useData } from '@/store/data';
import { setTheme, useTheme, type Theme } from '@/store/theme';
import { closeModal, openModal, toast } from '@/store/ui';
import { confirmClearLogs } from './actions';
import { GoalsForm } from './GoalsForm';
import { HealthCard } from './HealthCard';
import { SyncCard } from './SyncCard';
import { WorkoutPrefsCard } from './WorkoutPrefsCard';

function ImportForm() {
  const submit = async (form: HTMLFormElement) => {
    const file = form.querySelector<HTMLInputElement>('[type=file]')?.files?.[0];
    if (!file) return;
    try {
      const data = parseBackup(await file.text());
      if (!confirm('Thay thế dữ liệu hiện tại?')) return;
      // Bản sao lưu cũ không được làm mất kết nối Apple Health đang dùng.
      replaceData({ ...data, health: useData.getState().health ?? data.health });
      closeModal();
      toast('Đã nhập bản sao lưu');
    } catch {
      toast('Tệp không hợp lệ');
    }
  };
  return (
    <FormModal
      title="Nhập bản sao lưu"
      submitLabel="Nhập"
      onSubmit={(_, form) => void submit(form)}
    >
      <div className="field">
        <label htmlFor="backup">Tệp JSON GymOS</label>
        <input id="backup" type="file" accept=".json,application/json" required />
      </div>
      <p className="muted">Nhập sẽ thay thế dữ liệu hiện tại. Hãy xuất bản sao lưu trước.</p>
    </FormModal>
  );
}

const Row = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="row-item">
    <div className="grow">
      <b>{label}</b>
    </div>
    <b>{children}</b>
  </div>
);

const THEMES = [
  ['light', 'Sáng'],
  ['dark', 'Tối'],
  ['system', 'Theo máy'],
] as const;

function ThemeCard() {
  const theme = useTheme((s) => s.theme);
  return (
    <Card title="Giao diện" sub="Lưu riêng trên từng thiết bị">
      <Tabs<Theme> options={THEMES} value={theme} onChange={setTheme} />
    </Card>
  );
}

export function SettingsPage() {
  const goals = useData((d) => d.goals);
  const exportData = () => {
    downloadBackup(useData.getState());
    toast('Đã tạo bản sao lưu');
  };
  return (
    <>
      <PageHeader title="Cài đặt" />
      <div className="grid equal">
        <Card
          title="Hồ sơ & mục tiêu"
          sub="Nhập mục tiêu phù hợp với kế hoạch của bạn"
          action={
            <Button small icon="edit" onClick={() => openModal(<GoalsForm />)}>
              Chỉnh sửa
            </Button>
          }
        >
          <Row label="Tên hiển thị">{goals.name}</Row>
          <Row label="Năng lượng">{fmt(goals.kcal)} kcal</Row>
          <Row label="Protein / Carb / Fat">
            {goals.protein} / {goals.carbs} / {goals.fat}g
          </Row>
        </Card>
        <Card title="Dữ liệu của bạn" sub="Sao lưu và khôi phục bằng tệp">
          <div className="stack">
            <Button onClick={exportData}>Xuất dữ liệu JSON</Button>
            <Button onClick={() => openModal(<ImportForm />)}>Nhập bản sao lưu</Button>
            <Button variant="danger" icon="trash" onClick={confirmClearLogs}>
              Xoá nhật ký & bắt đầu lại
            </Button>
          </div>
          <p className="footnote">
            Hãy xuất bản sao lưu thường xuyên. Xóa dữ liệu trình duyệt có thể làm mất nhật ký.
          </p>
        </Card>
      </div>
      <div className="grid equal">
        <SyncCard />
        <HealthCard />
      </div>
      <div className="grid equal">
        <AiSettingsCard />
        <WorkoutPrefsCard />
      </div>
      <div className="grid equal">
        <ThemeCard />
      </div>
    </>
  );
}
