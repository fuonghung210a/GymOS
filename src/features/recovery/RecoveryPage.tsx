import { Navigate, Route, Routes } from 'react-router';
import { SubNav } from '@/components/SubNav';
import { PageHeader } from '@/components/ui';
import { BodyView } from './BodyView';
import { HeartView } from './HeartView';
import { SleepView } from './SleepView';
import { DiaryView } from './DiaryView';

const VIEWS = [
  ['/recovery', 'Nhật ký'],
  ['/recovery/sleep', 'Giấc ngủ'],
  ['/recovery/heart', 'Nhịp tim'],
  ['/recovery/body', 'Cơ thể'],
] as const;

export const RecoveryPage = () => (
  <>
    <PageHeader title="Phục hồi" />
    <SubNav label="Các màn của Phục hồi" items={VIEWS} />
    <Routes>
      <Route index element={<DiaryView />} />
      <Route path="sleep" element={<SleepView />} />
      <Route path="heart" element={<HeartView />} />
      <Route path="body" element={<BodyView />} />
      <Route path="*" element={<Navigate to="/recovery" replace />} />
    </Routes>
  </>
);
